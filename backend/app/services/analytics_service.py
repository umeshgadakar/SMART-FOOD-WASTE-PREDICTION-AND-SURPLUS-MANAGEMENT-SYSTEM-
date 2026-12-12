from datetime import date, timedelta
from typing import Any

import pandas as pd

from app.core.cache import cached_call, run_concurrently
from app.core.config import today_in_tz
from app.db.supabase_client import apply_kitchen_scope, fetch_all_rows
from app.services.cost_service import (
    compute_baseline_waste_rate,
    compute_meals_saved,
    get_app_settings,
    get_price_map,
    resolve_price,
)


def get_analytics(
    supabase: Any,
    kitchen_id: str,
    from_date: date | None = None,
    to_date: date | None = None,
) -> dict[str, Any]:
    today = today_in_tz()
    start = from_date or (today - timedelta(days=29))
    end = to_date or today
    cache_key = f"k:{kitchen_id}:analytics:{start.isoformat()}:{end.isoformat()}"

    def _load() -> dict[str, Any]:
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
                "filtered": lambda: fetch_all_rows(
                    supabase,
                    "food_entries",
                    select="entry_date, dish_id, quantity_prepared, leftover, waste_reason",
                    order_col="entry_date",
                    desc=False,
                    gte_col="entry_date",
                    gte_val=start.isoformat(),
                    lte_col="entry_date",
                    lte_val=end.isoformat(),
                    eq_filters={"kitchen_id": kitchen_id},
                ),
            }
        )

        settings = data["settings"]
        price_map = data["price_map"]
        default_price = settings["default_price_per_kg"]
        kg_per_meal = settings["kg_per_meal"]
        dishes_by_id = {str(r["id"]): r["name"] for r in data["dishes"]}
        filtered = data["filtered"]
        baseline_rate = compute_baseline_waste_rate(
            filtered, settings, supabase=supabase, kitchen_id=kitchen_id
        )

        if not filtered:
            return {
                "waste_trend": [],
                "cost_lost_trend": [],
                "waste_by_reason": [
                    {"reason": r, "kg": 0.0}
                    for r in ("Overcooked", "Low Attendance", "Spoiled", "Preparation Waste")
                ],
                "item_wise_waste": [],
                "meals_saved_trend": [],
            }

        df = pd.DataFrame(filtered)
        df["entry_date_str"] = df["entry_date"].astype(str).str[:10]
        df["dish"] = df["dish_id"].astype(str).map(
            lambda x: dishes_by_id.get(x, "Unknown")
        )
        df["quantity_prepared"] = pd.to_numeric(
            df["quantity_prepared"], errors="coerce"
        ).fillna(0.0)
        df["leftover"] = pd.to_numeric(df["leftover"], errors="coerce").fillna(0.0)
        df["cost_inr"] = df.apply(
            lambda r: float(r["leftover"])
            * resolve_price(r["dish"], price_map, default_price),
            axis=1,
        )

        daily = (
            df.groupby("entry_date_str", as_index=False)
            .agg(
                waste_kg=("leftover", "sum"),
                cost_inr=("cost_inr", "sum"),
                prepared_kg=("quantity_prepared", "sum"),
            )
            .sort_values("entry_date_str")
        )

        waste_trend = [
            {"date": r["entry_date_str"], "waste_kg": round(float(r["waste_kg"]), 1)}
            for _, r in daily.iterrows()
        ]
        cost_lost_trend = [
            {"date": r["entry_date_str"], "cost_inr": round(float(r["cost_inr"]), 0)}
            for _, r in daily.iterrows()
        ]

        meals_saved_trend = []
        for _, r in daily.iterrows():
            day_rows = [
                {
                    "quantity_prepared": float(r["prepared_kg"]),
                    "leftover": float(r["waste_kg"]),
                }
            ]
            meals_saved_trend.append(
                {
                    "date": r["entry_date_str"],
                    "meals_saved": compute_meals_saved(
                        day_rows, baseline_rate, kg_per_meal
                    ),
                }
            )

        reason_totals = {
            r: 0.0 for r in ("Overcooked", "Low Attendance", "Spoiled", "Preparation Waste")
        }
        for _, r in df.iterrows():
            reason = r["waste_reason"]
            if reason in reason_totals:
                reason_totals[reason] = round(
                    reason_totals[reason] + float(r["leftover"]), 1
                )
        waste_by_reason = [{"reason": k, "kg": v} for k, v in reason_totals.items()]

        item_df = (
            df.groupby("dish", as_index=False)
            .agg(waste_kg=("leftover", "sum"))
            .sort_values("waste_kg", ascending=False)
            .head(10)
        )
        item_wise_waste = [
            {"dish": r["dish"], "waste_kg": round(float(r["waste_kg"]), 1)}
            for _, r in item_df.iterrows()
        ]

        return {
            "waste_trend": waste_trend,
            "cost_lost_trend": cost_lost_trend,
            "waste_by_reason": waste_by_reason,
            "item_wise_waste": item_wise_waste,
            "meals_saved_trend": meals_saved_trend,
        }

    return cached_call(supabase, cache_key, _load)
