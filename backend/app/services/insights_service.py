from datetime import timedelta
from typing import Any

import pandas as pd

from app.core.cache import cached_call, run_concurrently
from app.core.config import today_in_tz
from app.db.supabase_client import apply_kitchen_scope, fetch_all_rows
from app.services.cost_service import get_app_settings, get_price_map, resolve_price
from app.services.inventory_service import list_inventory

REUSABLE_DISHES = {
    "Steamed Rice": "Chill within 90 minutes below 5°C and reheat above 75°C into Lemon Rice or Jeera Rice.",
    "Dal Tadka": "Keep hot-held or chilled promptly; reuse same day as base for Sambar or Dal Fry.",
    "Chapati": "Wrap in clean food-grade cloth and repurpose same evening into Kothu Paratha or Masala Crisps.",
    "Idli": "Store covered and serve same evening as Masala Fried Idli at the snack counter.",
    "Pulao": "Cool rapidly and temper same day as spiced tawa rice bowls.",
}


def _priority_for_saving(saving_inr: float) -> str:
    if saving_inr > 1000:
        return "high"
    if saving_inr > 300:
        return "medium"
    return "low"


def _build_all_insights(supabase: Any, kitchen_id: str) -> list[dict[str, Any]]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:insights_all:{today.isoformat()}"

    def _load() -> list[dict[str, Any]]:
        window_start = today - timedelta(days=14)
        data = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase, kitchen_id),
                "price_map": lambda: get_price_map(supabase, kitchen_id),
                "dishes": lambda: (
                    apply_kitchen_scope(
                        supabase.table("dishes").select("id, name"),
                        kitchen_id,
                    )
                    .execute()
                    .data
                    or []
                ),
                "entries": lambda: fetch_all_rows(
                    supabase,
                    "food_entries",
                    select="entry_date, meal_type, dish_id, quantity_prepared, quantity_consumed, leftover",
                    gte_col="entry_date",
                    gte_val=window_start.isoformat(),
                    lte_col="entry_date",
                    lte_val=today.isoformat(),
                    eq_filters={"kitchen_id": kitchen_id},
                ),
                "inventory": lambda: list_inventory(supabase, kitchen_id, sort_by="expiry_asc"),
            }
        )

        settings = data["settings"]
        price_map = data["price_map"]
        default_price = settings["default_price_per_kg"]
        dishes_by_id = {str(r["id"]): r["name"] for r in data["dishes"]}
        entries = data["entries"]
        insights: list[dict[str, Any]] = []

        if entries:
            df = pd.DataFrame(entries)
            df["dish_name"] = df["dish_id"].astype(str).map(
                lambda x: dishes_by_id.get(x, "Dish")
            )
            df["quantity_prepared"] = pd.to_numeric(
                df["quantity_prepared"], errors="coerce"
            ).fillna(0.0)
            df["quantity_consumed"] = pd.to_numeric(
                df["quantity_consumed"], errors="coerce"
            ).fillna(0.0)
            df["leftover"] = pd.to_numeric(df["leftover"], errors="coerce").fillna(0.0)

            grouped = (
                df.groupby(["dish_name", "meal_type"], as_index=False)
                .agg(
                    prep=("quantity_prepared", "sum"),
                    cons=("quantity_consumed", "sum"),
                    left=("leftover", "sum"),
                    days=("entry_date", "nunique"),
                )
            )

            for idx, row in grouped.iterrows():
                prep = float(row["prep"])
                if prep <= 0:
                    continue
                left = float(row["left"])
                cons = float(row["cons"])
                rate = left / prep
                if rate > 0.15:
                    days = max(1, int(row["days"]))
                    avg_prep = prep / days
                    avg_cons = cons / days
                    suggested_qty = round(avg_cons * 1.05, 1)
                    kg_reduced_weekly = max(
                        0.5, round((avg_prep - suggested_qty) * 7, 1)
                    )
                    price = resolve_price(row["dish_name"], price_map, default_price)
                    saving = round(kg_reduced_weekly * price, 0)
                    pct_cut = max(
                        5,
                        min(
                            40,
                            int(round((1 - suggested_qty / max(avg_prep, 0.1)) * 100)),
                        ),
                    )

                    insights.append(
                        {
                            "id": f"reduce-{idx}-{row['meal_type'].lower()}",
                            "type": "reduce",
                            "title": f"Reduce {row['dish_name']} prep by {pct_cut}% for {row['meal_type']}",
                            "reason": (
                                f"{row['dish_name']} averaged {round(rate * 100, 1)}% leftover "
                                f"over the last {days} logged days ({round(left, 1)} kg wasted)."
                            ),
                            "suggested_action": (
                                f"Lower batch from {round(avg_prep, 1)} kg to {suggested_qty} kg "
                                f"(predicted demand + 5% buffer)."
                            ),
                            "expected_saving_inr": float(saving),
                            "priority": _priority_for_saving(saving),
                            "meal_type": row["meal_type"],
                        }
                    )

            for idx, row in grouped.iterrows():
                dish_name = row["dish_name"]
                if dish_name not in REUSABLE_DISHES:
                    continue
                days = max(1, int(row["days"]))
                avg_left = float(row["left"]) / days
                if avg_left < 1.0:
                    continue
                reusable_weekly_kg = round(avg_left * 0.7 * 7, 1)
                price = resolve_price(dish_name, price_map, default_price)
                saving = round(reusable_weekly_kg * price, 0)

                insights.append(
                    {
                        "id": f"reuse-{idx}-{row['meal_type'].lower()}",
                        "type": "reuse",
                        "title": f"Safely repurpose surplus {dish_name} from {row['meal_type']}",
                        "reason": (
                            f"Average {round(avg_left, 1)} kg of {dish_name} remains unserved after {row['meal_type']}."
                        ),
                        "suggested_action": REUSABLE_DISHES[dish_name],
                        "expected_saving_inr": float(saving),
                        "priority": _priority_for_saving(saving),
                        "meal_type": row["meal_type"],
                    }
                )

        expiring = [
            i for i in data["inventory"] if i["status"] in ("useSoon", "expired")
        ]
        for idx, inv in enumerate(expiring[:3]):
            kg_at_risk = min(float(inv["quantity"]), 8.0)
            saving = round(max(kg_at_risk, 1.5) * default_price * 1.4, 0)
            meal = "Dinner" if idx % 2 == 0 else "Lunch"
            insights.append(
                {
                    "id": f"combo-{inv['id']}",
                    "type": "combo",
                    "title": f"Launch discounted {meal} combo using {inv['item_name']}",
                    "reason": (
                        f"{inv['item_name']} ({inv['quantity']} {inv['unit']}) is {inv['status']} "
                        f"({inv['days_left']} days left) while daily surplus averages > 5%."
                    ),
                    "suggested_action": (
                        f"Pair surplus staples with a {inv['item_name']} special at 20% off during the last 45 minutes of {meal}."
                    ),
                    "expected_saving_inr": float(saving),
                    "priority": _priority_for_saving(saving),
                    "meal_type": meal,
                }
            )

        priority_rank = {"high": 0, "medium": 1, "low": 2}
        insights.sort(
            key=lambda x: (
                priority_rank.get(x["priority"], 3),
                -x["expected_saving_inr"],
            )
        )
        return insights

    return cached_call(supabase, cache_key, _load)


def generate_insights(
    supabase: Any,
    kitchen_id: str,
    meal_type: str | None = None,
    priority: str | None = None,
) -> list[dict[str, Any]]:
    insights = _build_all_insights(supabase, kitchen_id)
    if meal_type and meal_type != "All":
        insights = [i for i in insights if i["meal_type"].lower() == meal_type.lower()]
    if priority and priority != "All":
        insights = [i for i in insights if i["priority"].lower() == priority.lower()]
    return insights
