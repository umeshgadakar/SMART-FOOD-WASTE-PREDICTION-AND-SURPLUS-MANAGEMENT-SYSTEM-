import csv
import io
from datetime import date, timedelta
from typing import Any

from app.core.cache import run_concurrently
from app.core.config import today_in_tz
from app.core.errors import AppError
from app.db.supabase_client import fetch_all_rows
from app.ml.features import aggregate_daily_meals
from app.ml.predict import predict_daily_out_of_sample
from app.services.cost_service import get_app_settings, get_price_map, resolve_price
from app.services.inventory_service import list_inventory


def build_report(
    supabase: Any,
    report_type: str,
    from_date: date | None = None,
    to_date: date | None = None,
) -> dict[str, Any]:
    today = today_in_tz()
    start = from_date or (today - timedelta(days=14))
    end = to_date or today

    if report_type == "inventory":
        items = list_inventory(supabase, sort_by="expiry_asc")
        columns = [
            "Item Name",
            "Quantity",
            "Unit",
            "Date Added",
            "Expiry Date",
            "Days Left",
            "Status",
        ]
        rows = [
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
        ]
        return {"columns": columns, "rows": rows}

    if report_type == "waste":
        data = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase),
                "price_map": lambda: get_price_map(supabase),
                "dishes": lambda: (
                    supabase.table("dishes").select("id, name").execute().data or []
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
                ),
            }
        )
        settings = data["settings"]
        price_map = data["price_map"]
        dishes_by_id = {str(r["id"]): r["name"] for r in data["dishes"]}

        columns = [
            "Date",
            "Meal Type",
            "Dish",
            "Prepared (kg)",
            "Consumed (kg)",
            "Leftover (kg)",
            "Waste Reason",
            "Est. Loss (INR)",
        ]
        rows = []
        for e in data["entries"]:
            dish_name = dishes_by_id.get(str(e["dish_id"]), "Unknown")
            rows.append(
                [
                    str(e["entry_date"])[:10],
                    e["meal_type"],
                    dish_name,
                    round(float(e["quantity_prepared"]), 2),
                    round(float(e["quantity_consumed"]), 2),
                    round(float(e["leftover"]), 2),
                    e["waste_reason"],
                    round(
                        float(e["leftover"])
                        * resolve_price(
                            dish_name, price_map, settings["default_price_per_kg"]
                        ),
                        0,
                    ),
                ]
            )
        return {"columns": columns, "rows": rows}

    if report_type == "predictions":
        # Fetch start - 35 days so out-of-sample rolling predictions have history
        history_start = start - timedelta(days=35)
        data = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase),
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
                ),
            }
        )
        kg_per_meal = data["settings"]["kg_per_meal"]
        entries = data["entries"]
        daily_df = aggregate_daily_meals(entries, kg_per_meal)

        columns = [
            "Date",
            "Predicted Meals",
            "Actual Meals",
            "Variance",
        ]
        rows = []
        curr = end
        while curr >= start:
            actual = int(
                daily_df[daily_df["entry_date"] == curr]["demand_meals"].sum()
            )
            predicted = predict_daily_out_of_sample(
                entries, curr, kg_per_meal=kg_per_meal, daily_df=daily_df
            )
            rows.append([curr.isoformat(), predicted, actual, actual - predicted])
            curr -= timedelta(days=1)
        return {"columns": columns, "rows": rows}

    raise AppError(
        status_code=422,
        detail="Report type must be one of: waste, inventory, predictions.",
        code="validation_error",
        field="type",
    )


def report_to_csv(columns: list[str], rows: list[list[Any]]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(columns)
    writer.writerows(rows)
    return buffer.getvalue()
