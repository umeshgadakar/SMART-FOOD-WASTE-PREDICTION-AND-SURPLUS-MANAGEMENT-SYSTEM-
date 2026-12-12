import csv
import io
from datetime import date, timedelta
from typing import Any

from app.core.cache import cached_call, run_concurrently
from app.core.config import today_in_tz
from app.db.supabase_client import apply_kitchen_scope, fetch_all_rows
from app.ml.features import aggregate_daily_meals
from app.ml.predict import predict_daily_out_of_sample
from app.services.cost_service import get_app_settings, get_price_map, resolve_price
from app.services.inventory_service import list_inventory


def build_report(
    supabase: Any,
    kitchen_id: str,
    report_type: str = "waste",
    from_date: date | None = None,
    to_date: date | None = None,
) -> dict[str, Any]:
    today = today_in_tz()
    start = from_date or (today - timedelta(days=29))
    end = to_date or today
    cache_key = f"k:{kitchen_id}:report:{report_type}:{start.isoformat()}:{end.isoformat()}"

    def _load() -> dict[str, Any]:
        if report_type == "inventory":
            items = list_inventory(supabase, kitchen_id, sort_by="expiry_asc")
            return {
                "columns": [
                    "Item Name",
                    "Quantity",
                    "Unit",
                    "Date Added",
                    "Expiry Date",
                    "Days Left",
                    "Status",
                ],
                "rows": [
                    [
                        i["item_name"],
                        i["quantity"],
                        i["unit"],
                        i["date_added"],
                        i["expiry_date"],
                        i["days_left"],
                        i["status"],
                    ]
                    for i in items
                ],
            }

        if report_type == "predictions":
            history_start = start - timedelta(days=35)
            data = run_concurrently(
                {
                    "settings": lambda: get_app_settings(supabase, kitchen_id),
                    "entries": lambda: fetch_all_rows(
                        supabase,
                        "food_entries",
                        select="entry_date, meal_type, quantity_prepared, quantity_consumed, leftover, special_event",
                        order_col="entry_date",
                        desc=False,
                        gte_col="entry_date",
                        gte_val=history_start.isoformat(),
                        lte_col="entry_date",
                        lte_val=end.isoformat(),
                        eq_filters={"kitchen_id": kitchen_id},
                    ),
                }
            )
            kg_per_meal = data["settings"]["kg_per_meal"]
            entries = data["entries"]
            daily_df = aggregate_daily_meals(entries, kg_per_meal)

            rows: list[list[Any]] = []
            curr = start
            while curr <= end:
                day_df = daily_df[daily_df["entry_date"] == curr]
                if not day_df.empty:
                    actual_meals = int(day_df["demand_meals"].sum())
                    pred_meals = predict_daily_out_of_sample(
                        entries, curr, kg_per_meal=kg_per_meal, daily_df=daily_df
                    )
                    rows.append(
                        [
                            curr.isoformat(),
                            pred_meals,
                            actual_meals,
                            actual_meals - pred_meals,
                        ]
                    )
                curr += timedelta(days=1)

            return {
                "columns": ["Date", "Predicted Meals", "Actual Meals", "Variance"],
                "rows": rows,
            }

        # Default: waste log report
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
                    select="entry_date, meal_type, dish_id, quantity_prepared, quantity_consumed, leftover, waste_reason",
                    order_col="entry_date",
                    desc=True,
                    gte_col="entry_date",
                    gte_val=start.isoformat(),
                    lte_col="entry_date",
                    lte_val=end.isoformat(),
                    eq_filters={"kitchen_id": kitchen_id},
                ),
            }
        )
        default_price = data["settings"]["default_price_per_kg"]
        price_map = data["price_map"]
        dishes_by_id = {str(r["id"]): r["name"] for r in data["dishes"]}

        rows = []
        for e in data["entries"]:
            dish_name = dishes_by_id.get(str(e["dish_id"]), "Unknown")
            prep = float(e["quantity_prepared"])
            cons = float(e["quantity_consumed"])
            left = (
                float(e["leftover"])
                if e.get("leftover") is not None
                else round(max(0.0, prep - cons), 2)
            )
            loss_inr = round(left * resolve_price(dish_name, price_map, default_price), 0)
            rows.append(
                [
                    str(e["entry_date"])[:10],
                    e["meal_type"],
                    dish_name,
                    prep,
                    cons,
                    left,
                    e["waste_reason"],
                    loss_inr,
                ]
            )

        return {
            "columns": [
                "Date",
                "Meal Type",
                "Dish",
                "Prepared (kg)",
                "Consumed (kg)",
                "Leftover (kg)",
                "Waste Reason",
                "Est. Loss (INR)",
            ],
            "rows": rows,
        }

    return cached_call(supabase, cache_key, _load)


def report_to_csv(report: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(report.get("columns", []))
    for row in report.get("rows", []):
        writer.writerow(row)
    return buf.getvalue()
