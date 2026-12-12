from datetime import date, timedelta
from functools import lru_cache
from typing import Any

import joblib
import pandas as pd

from app.ml.features import aggregate_daily_meals, build_inference_row
from app.ml.train import get_model_path


@lru_cache(maxsize=64)
def _load_model_bundle(path_str: str, mtime: float) -> dict[str, Any]:
    return joblib.load(path_str)


def get_cached_model_bundle(kitchen_id: str | None = None) -> dict[str, Any] | None:
    model_path = get_model_path(kitchen_id)
    if not model_path.exists():
        return None
    return _load_model_bundle(str(model_path), model_path.stat().st_mtime)


def _compute_waste_rate_14d(
    daily_df: pd.DataFrame, target_date: date, meal_type: str
) -> float:
    window_start = target_date - timedelta(days=14)
    recent = daily_df[
        (daily_df["entry_date"] >= window_start)
        & (daily_df["entry_date"] < target_date)
        & (daily_df["meal_type"] == meal_type)
    ]
    if recent.empty:
        recent = daily_df[daily_df["entry_date"] < target_date]
    if recent.empty:
        return 0.08
    total_prep = float(recent["total_prepared_kg"].sum())
    total_left = float(recent["total_leftover_kg"].sum())
    if total_prep <= 0:
        return 0.08
    return min(max(total_left / total_prep, 0.01), 0.5)


def _compute_dish_breakdown(
    entries: list[dict],
    dishes_by_id: dict[str, str],
    target_date: date,
    meal_type: str,
    recommended_kg: float,
) -> list[dict[str, Any]]:
    window_start = target_date - timedelta(days=30)
    totals: dict[str, float] = {}
    for row in entries:
        row_date = date.fromisoformat(str(row["entry_date"])[:10])
        if row_date >= target_date or row_date < window_start:
            continue
        if row["meal_type"] != meal_type:
            continue
        dish_name = row.get("dish") or dishes_by_id.get(str(row.get("dish_id")), "Unknown")
        totals[dish_name] = totals.get(dish_name, 0.0) + float(row["quantity_prepared"])

    if not totals:
        return []

    grand_total = sum(totals.values())
    if grand_total <= 0:
        return []

    sorted_dishes = sorted(totals.items(), key=lambda x: x[1], reverse=True)
    return [
        {
            "dish": name,
            "recommended_kg": round((qty / grand_total) * recommended_kg, 1),
        }
        for name, qty in sorted_dishes
    ]


def predict_demand(
    entries: list[dict],
    dishes_by_id: dict[str, str],
    target_date: date,
    meal_type: str,
    special_event: bool = False,
    kg_per_meal: float = 0.45,
    daily_df: pd.DataFrame | None = None,
    include_breakdown: bool = True,
    kitchen_id: str | None = None,
) -> dict[str, Any]:
    """Predict demand for (target_date, meal_type) without same-day data leakage."""
    if daily_df is None:
        daily_df = aggregate_daily_meals(entries, kg_per_meal)

    prior_dates = daily_df[daily_df["entry_date"] < target_date]["entry_date"].nunique()

    features_df, moving_avg_meals = build_inference_row(
        daily_df, target_date, meal_type, special_event
    )

    bundle = get_cached_model_bundle(kitchen_id)
    is_cold_start = prior_dates < 14 or bundle is None

    if is_cold_start:
        predicted_meals = max(0, int(round(moving_avg_meals)))
        if special_event:
            predicted_meals = int(round(predicted_meals * 1.15))
        confidence_percent = 45
        confidence_level = "Low"
        factors_map = {
            "Weekday": 20,
            "Special Event or Holiday": 15 if special_event else 10,
            "Recent Average": 45 if special_event else 50,
            "Meal Type": 15,
            "Season": 5,
        }
        model_version = "cold-start-ma-v1"
    else:
        estimator = bundle["estimator"]
        raw_pred = float(estimator.predict(features_df)[0])
        predicted_meals = max(0, int(round(raw_pred)))

        mape = float(bundle.get("meal_mape", {}).get(meal_type, 18.0))
        confidence_percent = int(min(95, max(40, round(100.0 - mape))))
        if confidence_percent >= 80:
            confidence_level = "High"
        elif confidence_percent >= 60:
            confidence_level = "Medium"
        else:
            confidence_level = "Low"

        factors_map = bundle.get("factor_importances", {})
        model_version = bundle.get("model_version", bundle.get("model_name", "ml-v1"))

    recommended_quantity_kg = round(predicted_meals * kg_per_meal * 1.05, 1)
    waste_rate = _compute_waste_rate_14d(daily_df, target_date, meal_type)
    expected_waste_kg = round(recommended_quantity_kg * waste_rate, 1)

    factors = [
        {"name": name, "impact_percent": int(val)}
        for name, val in factors_map.items()
    ]

    dish_breakdown = (
        _compute_dish_breakdown(
            entries=entries,
            dishes_by_id=dishes_by_id,
            target_date=target_date,
            meal_type=meal_type,
            recommended_kg=recommended_quantity_kg,
        )
        if include_breakdown
        else []
    )

    return {
        "date": target_date,
        "meal_type": meal_type,
        "predicted_meals": predicted_meals,
        "recommended_quantity_kg": recommended_quantity_kg,
        "expected_waste_kg": expected_waste_kg,
        "confidence": {
            "level": confidence_level,
            "percent": confidence_percent,
        },
        "factors": factors,
        "comparison": {
            "model_meals": predicted_meals,
            "moving_average_meals": moving_avg_meals,
        },
        "dish_breakdown": dish_breakdown,
        "model_version": model_version,
    }


def predict_daily_out_of_sample(
    entries: list[dict],
    target_date: date,
    kg_per_meal: float = 0.45,
    daily_df: pd.DataFrame | None = None,
) -> int:
    """Out-of-sample total daily meal prediction strictly from entries < target_date."""
    if daily_df is None:
        daily_df = aggregate_daily_meals(entries, kg_per_meal)

    prior_all = daily_df[daily_df["entry_date"] < target_date]
    if prior_all.empty:
        return 0

    meals_on_target = daily_df[daily_df["entry_date"] == target_date]
    meal_types = (
        meals_on_target["meal_type"].tolist()
        if not meals_on_target.empty
        else ["Breakfast", "Lunch", "Dinner"]
    )

    total_pred = 0
    dow = target_date.weekday()
    for meal in meal_types:
        prior_meal = prior_all[prior_all["meal_type"] == meal].sort_values("entry_date")
        if prior_meal.empty:
            continue
        same_dow = prior_meal[prior_meal["entry_date"].apply(lambda d: d.weekday() == dow)]
        rolling_7 = float(prior_meal.tail(7)["demand_meals"].mean())
        if not same_dow.empty:
            dow_avg = float(same_dow.tail(4)["demand_meals"].mean())
            pred = int(round(0.6 * dow_avg + 0.4 * rolling_7))
        else:
            pred = int(round(rolling_7))
        total_pred += max(0, pred)

    return total_pred
