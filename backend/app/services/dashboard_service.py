from datetime import date, timedelta
from typing import Any

from app.core.cache import cached_call, run_concurrently
from app.core.config import today_in_tz
from app.db.supabase_client import apply_kitchen_scope, fetch_all_rows
from app.ml.features import MEAL_TYPES, aggregate_daily_meals
from app.ml.predict import predict_daily_out_of_sample, predict_demand
from app.services.cost_service import (
    compute_baseline_waste_rate,
    compute_meals_saved,
    get_app_settings,
    get_price_map,
    resolve_price,
)
from app.services.insights_service import generate_insights
from app.services.inventory_service import get_inventory_alerts, list_inventory


def _pct_change(current: float, previous: float) -> float:
    if previous <= 0:
        return 0.0 if current <= 0 else 100.0
    return round(((current - previous) / previous) * 100.0, 1)


def _fetch_dish_map(supabase: Any, kitchen_id: str) -> dict[str, str]:
    cache_key = f"k:{kitchen_id or 'legacy'}:dishes_id_name_map"

    def _load() -> dict[str, str]:
        q = apply_kitchen_scope(
            supabase.table("dishes").select("id, name"),
            kitchen_id,
        )
        res = q.execute()
        return {str(r["id"]): r["name"] for r in (res.data or [])}

    return cached_call(supabase, cache_key, _load)


def _fetch_entries_range(
    supabase: Any,
    kitchen_id: str,
    start_date: date,
    end_date: date,
    select_cols: str,
    dishes_by_id: dict[str, str] | None = None,
) -> list[dict[str, Any]]:
    rows = fetch_all_rows(
        supabase,
        "food_entries",
        select=select_cols,
        order_col="entry_date",
        desc=False,
        gte_col="entry_date",
        gte_val=start_date.isoformat(),
        lte_col="entry_date",
        lte_val=end_date.isoformat(),
        eq_filters={"kitchen_id": kitchen_id},
    )
    if dishes_by_id is not None:
        for e in rows:
            e["dish"] = dishes_by_id.get(str(e.get("dish_id")), "Unknown")
    return rows


def get_dashboard_summary(supabase: Any, kitchen_id: str) -> dict[str, Any]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:dashboard_summary:{today.isoformat()}"

    def _load() -> dict[str, Any]:
        tomorrow = today + timedelta(days=1)
        week_ago = today - timedelta(days=7)
        # 60 days covers 30-day Meals Saved + previous 30-day trend + 45-day ML lags
        history_start = today - timedelta(days=59)

        data = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase, kitchen_id),
                "price_map": lambda: get_price_map(supabase, kitchen_id),
                "dishes_by_id": lambda: _fetch_dish_map(supabase, kitchen_id),
                "entries": lambda: _fetch_entries_range(
                    supabase,
                    kitchen_id=kitchen_id or None,
                    start_date=history_start,
                    end_date=today,
                    select_cols="entry_date, meal_type, dish_id, quantity_prepared, quantity_consumed, leftover, special_event",
                ),
            }
        )

        settings = data["settings"]
        price_map = data["price_map"]
        dishes_by_id = data["dishes_by_id"]
        entries = data["entries"]
        for e in entries:
            e["dish"] = dishes_by_id.get(str(e["dish_id"]), "Unknown")

        kg_per_meal = settings["kg_per_meal"]
        default_price = settings["default_price_per_kg"]
        baseline_rate = compute_baseline_waste_rate(
            entries, settings, supabase=supabase, kitchen_id=kitchen_id
        )

        # Pre-aggregate daily meals ONCE instead of repeating inside predict_demand
        daily_df = aggregate_daily_meals(entries, kg_per_meal)

        def _entry_date(e: dict) -> date:
            return date.fromisoformat(str(e["entry_date"])[:10])

        today_entries = [e for e in entries if _entry_date(e) == today]
        prev_day_entries = [e for e in entries if _entry_date(e) == week_ago]
        waste_today_kg = round(sum(float(e["leftover"]) for e in today_entries), 1)
        waste_prev_day_kg = round(sum(float(e["leftover"]) for e in prev_day_entries), 1)

        def _predict_day(target: date) -> int:
            total = 0
            for meal in ("Breakfast", "Lunch", "Dinner"):
                pred = predict_demand(
                    entries=entries,
                    dishes_by_id=dishes_by_id,
                    target_date=target,
                    meal_type=meal,
                    special_event=False,
                    kg_per_meal=kg_per_meal,
                    daily_df=daily_df,
                    include_breakdown=False,
                    kitchen_id=kitchen_id or None,
                )
                total += int(pred["predicted_meals"])
            return total

        predicted_tomorrow = _predict_day(tomorrow)
        predicted_prev_week = _predict_day(tomorrow - timedelta(days=7))

        week_start = today - timedelta(days=6)
        prev_week_start = today - timedelta(days=13)
        prev_week_end = today - timedelta(days=7)

        this_week_entries = [e for e in entries if week_start <= _entry_date(e) <= today]
        prev_week_entries = [
            e for e in entries if prev_week_start <= _entry_date(e) <= prev_week_end
        ]

        cost_this_week = round(
            sum(
                float(e["leftover"]) * resolve_price(e["dish"], price_map, default_price)
                for e in this_week_entries
            ),
            0,
        )
        cost_prev_week = round(
            sum(
                float(e["leftover"]) * resolve_price(e["dish"], price_map, default_price)
                for e in prev_week_entries
            ),
            0,
        )

        month_start = today - timedelta(days=29)
        prev_month_start = today - timedelta(days=59)
        prev_month_end = today - timedelta(days=30)

        month_entries = [e for e in entries if month_start <= _entry_date(e) <= today]
        prev_month_entries = [
            e for e in entries if prev_month_start <= _entry_date(e) <= prev_month_end
        ]

        meals_saved_month = compute_meals_saved(month_entries, baseline_rate, kg_per_meal)
        meals_saved_prev = compute_meals_saved(
            prev_month_entries, baseline_rate, kg_per_meal
        )

        waste_spark: list[float] = []
        demand_spark: list[int] = []
        cost_spark: list[float] = []
        saved_spark: list[int] = []

        for offset in range(6, -1, -1):
            d = today - timedelta(days=offset)
            day_rows = [e for e in entries if _entry_date(e) == d]
            waste_spark.append(round(sum(float(e["leftover"]) for e in day_rows), 1))
            cost_spark.append(
                round(
                    sum(
                        float(e["leftover"])
                        * resolve_price(e["dish"], price_map, default_price)
                        for e in day_rows
                    ),
                    0,
                )
            )
            demand_spark.append(
                int(
                    round(
                        sum(float(e["quantity_consumed"]) for e in day_rows)
                        / max(kg_per_meal, 0.1)
                    )
                )
            )
            saved_spark.append(compute_meals_saved(day_rows, baseline_rate, kg_per_meal))

        return {
            "waste_today_kg": waste_today_kg,
            "predicted_demand_tomorrow_meals": predicted_tomorrow,
            "cost_lost_this_week_inr": float(cost_this_week),
            "meals_saved_this_month": meals_saved_month,
            "trends": {
                "waste_today_pct": _pct_change(waste_today_kg, waste_prev_day_kg),
                "predicted_demand_pct": _pct_change(
                    predicted_tomorrow, predicted_prev_week
                ),
                "cost_lost_pct": _pct_change(cost_this_week, cost_prev_week),
                "meals_saved_pct": _pct_change(meals_saved_month, meals_saved_prev),
            },
            "sparklines": {
                "waste_today": waste_spark,
                "predicted_demand": demand_spark,
                "cost_lost": cost_spark,
                "meals_saved": saved_spark,
            },
        }

    return cached_call(supabase, cache_key, _load)


def get_predicted_vs_actual(
    supabase: Any, kitchen_id: str, days: int = 14
) -> list[dict[str, Any]]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:dashboard_pva:{today.isoformat()}:{days}"

    def _load() -> list[dict[str, Any]]:
        # Need days + 35 prior days so 4-week same-weekday out-of-sample baseline has full history
        fetch_start = today - timedelta(days=days + 35)
        data = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase, kitchen_id),
                "entries": lambda: _fetch_entries_range(
                    supabase,
                    kitchen_id=kitchen_id or None,
                    start_date=fetch_start,
                    end_date=today,
                    select_cols="entry_date, meal_type, quantity_prepared, quantity_consumed, leftover, special_event",
                ),
            }
        )
        kg_per_meal = data["settings"]["kg_per_meal"]
        entries = data["entries"]
        daily_df = aggregate_daily_meals(entries, kg_per_meal)

        points: list[dict[str, Any]] = []
        for offset in range(days - 1, -1, -1):
            d = today - timedelta(days=offset)
            day_actual_df = daily_df[daily_df["entry_date"] == d]
            actual_meals = (
                int(day_actual_df["demand_meals"].sum()) if not day_actual_df.empty else 0
            )
            pred_meals = predict_daily_out_of_sample(
                entries, d, kg_per_meal=kg_per_meal, daily_df=daily_df
            )
            points.append(
                {
                    "date": d.isoformat(),
                    "predicted_meals": pred_meals,
                    "actual_meals": actual_meals,
                }
            )
        return points

    return cached_call(supabase, cache_key, _load)


def get_waste_by_reason(
    supabase: Any, kitchen_id: str, days: int = 7
) -> list[dict[str, Any]]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:dashboard_reason:{today.isoformat()}:{days}"

    def _load() -> list[dict[str, Any]]:
        start_date = today - timedelta(days=days - 1)
        rows = _fetch_entries_range(
            supabase,
            kitchen_id=kitchen_id,
            start_date=start_date,
            end_date=today,
            select_cols="waste_reason, leftover",
        )
        reasons = ["Overcooked", "Low Attendance", "Spoiled", "Preparation Waste"]
        totals = {r: 0.0 for r in reasons}
        for row in rows:
            r = row.get("waste_reason")
            if r in totals:
                totals[r] = round(totals[r] + float(row.get("leftover") or 0.0), 1)
        return [{"reason": r, "kg": totals[r]} for r in reasons]

    return cached_call(supabase, cache_key, _load)


def get_top_wasted_items(
    supabase: Any, kitchen_id: str, limit: int = 5
) -> list[dict[str, Any]]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:dashboard_top_items:{today.isoformat()}:{limit}"

    def _load() -> list[dict[str, Any]]:
        start_date = today - timedelta(days=13)
        data = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase, kitchen_id),
                "price_map": lambda: get_price_map(supabase, kitchen_id),
                "dishes_by_id": lambda: _fetch_dish_map(supabase, kitchen_id),
                "rows": lambda: _fetch_entries_range(
                    supabase,
                    kitchen_id=kitchen_id or None,
                    start_date=start_date,
                    end_date=today,
                    select_cols="dish_id, leftover",
                ),
            }
        )
        settings = data["settings"]
        price_map = data["price_map"]
        dishes_by_id = data["dishes_by_id"]

        totals: dict[str, dict[str, float]] = {}
        for row in data["rows"]:
            dish = dishes_by_id.get(str(row["dish_id"]), "Unknown")
            if dish not in totals:
                totals[dish] = {"waste_kg": 0.0, "cost_inr": 0.0}
            left = float(row["leftover"])
            totals[dish]["waste_kg"] += left
            totals[dish]["cost_inr"] += left * resolve_price(
                dish, price_map, settings["default_price_per_kg"]
            )

        ranked = sorted(totals.items(), key=lambda x: x[1]["waste_kg"], reverse=True)[:limit]
        return [
            {
                "dish": dish,
                "waste_kg": round(vals["waste_kg"], 1),
                "cost_inr": round(vals["cost_inr"], 0),
            }
            for dish, vals in ranked
        ]

    return cached_call(supabase, cache_key, _load)


def get_by_meal_today(supabase: Any, kitchen_id: str) -> list[dict[str, Any]]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:dashboard_by_meal:{today.isoformat()}"

    def _load() -> list[dict[str, Any]]:
        res = (
            apply_kitchen_scope(
                supabase.table("food_entries")
                .select("meal_type, quantity_prepared, quantity_consumed, leftover"),
                kitchen_id,
            )
            .eq("entry_date", today.isoformat())
            .execute()
        )
        by_meal = {
            m: {"prepared_kg": 0.0, "consumed_kg": 0.0, "waste_kg": 0.0}
            for m in MEAL_TYPES
        }
        for r in res.data or []:
            m = r["meal_type"]
            if m in by_meal:
                by_meal[m]["prepared_kg"] = round(
                    by_meal[m]["prepared_kg"] + float(r["quantity_prepared"]), 1
                )
                by_meal[m]["consumed_kg"] = round(
                    by_meal[m]["consumed_kg"] + float(r["quantity_consumed"]), 1
                )
                by_meal[m]["waste_kg"] = round(
                    by_meal[m]["waste_kg"] + float(r["leftover"]), 1
                )
        return [{"meal_type": m, **by_meal[m]} for m in MEAL_TYPES]

    return cached_call(supabase, cache_key, _load)


def get_expiring_soon(
    supabase: Any, kitchen_id: str, limit: int = 3
) -> list[dict[str, Any]]:
    return list_inventory(supabase, kitchen_id, sort_by="expiry_asc")[:limit]


def get_top_recommendation(supabase: Any, kitchen_id: str) -> dict[str, Any] | None:
    insights = generate_insights(supabase, kitchen_id)
    return insights[0] if insights else None


def get_alerts_summary(supabase: Any, kitchen_id: str) -> dict[str, Any]:
    today = today_in_tz()
    cache_key = f"k:{kitchen_id}:alerts_summary:{today.isoformat()}"

    def _load() -> dict[str, Any]:
        results = run_concurrently(
            {
                "alerts": lambda: get_inventory_alerts(supabase, kitchen_id),
                "summary": lambda: get_dashboard_summary(supabase, kitchen_id),
            }
        )
        return {
            "expiring_count": results["alerts"]["count"],
            "predicted_demand_tomorrow_meals": results["summary"][
                "predicted_demand_tomorrow_meals"
            ],
            "waste_change_pct": results["summary"]["trends"]["waste_today_pct"],
        }

    return cached_call(supabase, cache_key, _load)
