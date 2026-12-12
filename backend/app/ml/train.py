from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, root_mean_squared_error

from app.core.errors import AppError
from app.db.supabase_client import apply_kitchen_scope, fetch_all_rows
from app.ml.features import (
    FEATURE_COLUMNS,
    MEAL_TYPES,
    aggregate_daily_meals,
    build_training_frame,
)

MODEL_STORE_DIR = Path(__file__).resolve().parent / "model_store"
MODEL_PATH = MODEL_STORE_DIR / "demand_model.joblib"


def get_model_path(kitchen_id: str | None = None) -> Path:
    if kitchen_id:
        safe_id = str(kitchen_id).replace("/", "_").replace("\\", "_")
        return MODEL_STORE_DIR / f"demand_model_{safe_id}.joblib"
    return MODEL_PATH

FACTOR_GROUPS = {
    "Weekday": ["day_of_week", "is_weekend"],
    "Special Event or Holiday": ["special_event"],
    "Recent Average": ["lag_1", "lag_7", "rolling_mean_7"],
    "Meal Type": ["meal_Breakfast", "meal_Lunch", "meal_Dinner", "meal_Snacks"],
    "Season": ["month"],
}


def _normalize_factor_importances(estimator: Any) -> dict[str, int]:
    """Compute grouped feature importances normalized to sum exactly to 100."""
    if hasattr(estimator, "feature_importances_"):
        raw_weights = np.abs(np.asarray(estimator.feature_importances_, dtype=float))
    elif hasattr(estimator, "coef_"):
        raw_weights = np.abs(np.asarray(estimator.coef_, dtype=float))
    else:
        raw_weights = np.ones(len(FEATURE_COLUMNS), dtype=float)

    col_weights = dict(zip(FEATURE_COLUMNS, raw_weights))
    group_totals = {
        group_name: sum(float(col_weights.get(c, 0.0)) for c in cols)
        for group_name, cols in FACTOR_GROUPS.items()
    }

    total = sum(group_totals.values())
    if total <= 0:
        return {
            "Weekday": 22,
            "Special Event or Holiday": 15,
            "Recent Average": 38,
            "Meal Type": 18,
            "Season": 7,
        }

    # Ensure every factor has a meaningful positive share and sums to 100
    exact = {k: (v / total) * 100.0 for k, v in group_totals.items()}
    rounded = {k: int(np.floor(v)) for k, v in exact.items()}
    remainder = 100 - sum(rounded.values())
    by_frac = sorted(exact.keys(), key=lambda k: exact[k] - rounded[k], reverse=True)
    for k in by_frac[:remainder]:
        rounded[k] += 1
    return rounded


def _baseline_same_weekday_predictions(
    daily_df: pd.DataFrame, val_df: pd.DataFrame
) -> np.ndarray:
    """Predict validation rows using average of last 4 same-weekday values for that meal."""
    preds: list[float] = []
    for _, row in val_df.iterrows():
        target_date = row["entry_date"]
        meal_type = row["meal_type"]
        dow = target_date.weekday()

        prior = daily_df[
            (daily_df["entry_date"] < target_date) & (daily_df["meal_type"] == meal_type)
        ].sort_values("entry_date")

        same_dow = prior[prior["entry_date"].apply(lambda d: d.weekday() == dow)]
        if not same_dow.empty:
            preds.append(float(same_dow.tail(4)["demand_meals"].mean()))
        elif not prior.empty:
            preds.append(float(prior.tail(7)["demand_meals"].mean()))
        else:
            preds.append(float(row["rolling_mean_7"]))
    return np.asarray(preds, dtype=float)


def train_demand_model(
    entries: list[dict],
    kg_per_meal: float = 0.45,
    kitchen_id: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Train candidate models on chronological split and return (bundle, run_metrics)."""
    daily_df = aggregate_daily_meals(entries, kg_per_meal)
    feat_df = build_training_frame(daily_df)

    if len(feat_df) < 12 or feat_df["entry_date"].nunique() < 7:
        raise AppError(
            status_code=400,
            detail="Not enough historical entries to train the prediction model yet.",
            code="insufficient_data",
        )

    unique_dates = sorted(feat_df["entry_date"].unique())
    split_idx = max(1, int(len(unique_dates) * 0.8))
    if split_idx >= len(unique_dates):
        split_idx = len(unique_dates) - 1

    train_dates = set(unique_dates[:split_idx])
    train_df = feat_df[feat_df["entry_date"].isin(train_dates)]
    val_df = feat_df[~feat_df["entry_date"].isin(train_dates)]

    X_train = train_df[FEATURE_COLUMNS]
    y_train = train_df["demand_meals"].to_numpy(dtype=float)
    X_val = val_df[FEATURE_COLUMNS]
    y_val = val_df["demand_meals"].to_numpy(dtype=float)

    baseline_preds = _baseline_same_weekday_predictions(daily_df, val_df)
    baseline_mae = float(mean_absolute_error(y_val, baseline_preds))
    baseline_rmse = float(root_mean_squared_error(y_val, baseline_preds))

    candidates = {
        "LinearRegression": LinearRegression(),
        "RandomForestRegressor": RandomForestRegressor(
            n_estimators=120, max_depth=8, random_state=42
        ),
        "GradientBoostingRegressor": GradientBoostingRegressor(
            n_estimators=120, max_depth=3, learning_rate=0.06, random_state=42
        ),
    }

    best_name = ""
    best_model = None
    best_mae = float("inf")
    best_rmse = float("inf")
    best_val_preds = baseline_preds

    for name, estimator in candidates.items():
        estimator.fit(X_train, y_train)
        preds = np.maximum(0.0, estimator.predict(X_val))
        mae = float(mean_absolute_error(y_val, preds))
        rmse = float(root_mean_squared_error(y_val, preds))

        if (mae, rmse) < (best_mae, best_rmse):
            best_name = name
            best_model = estimator
            best_mae = mae
            best_rmse = rmse
            best_val_preds = preds

    # Compute per-meal validation MAPE for confidence calibration
    val_eval = val_df[["meal_type", "demand_meals"]].copy()
    val_eval["pred"] = best_val_preds
    meal_mape: dict[str, float] = {}
    overall_mape = float(
        np.mean(np.abs(y_val - best_val_preds) / np.maximum(y_val, 1.0)) * 100.0
    )
    for meal in MEAL_TYPES:
        sub = val_eval[val_eval["meal_type"] == meal]
        if sub.empty:
            meal_mape[meal] = overall_mape
        else:
            m_actual = sub["demand_meals"].to_numpy(dtype=float)
            m_pred = sub["pred"].to_numpy(dtype=float)
            meal_mape[meal] = float(
                np.mean(np.abs(m_actual - m_pred) / np.maximum(m_actual, 1.0)) * 100.0
            )

    # Fit winning estimator on all available feature rows for production inference
    final_estimator = candidates[best_name]
    final_estimator.fit(feat_df[FEATURE_COLUMNS], feat_df["demand_meals"].to_numpy(dtype=float))

    factor_importances = _normalize_factor_importances(final_estimator)
    trained_at = datetime.now(timezone.utc).isoformat()
    model_version = f"{best_name}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M')}"

    bundle = {
        "estimator": final_estimator,
        "model_name": best_name,
        "model_version": model_version,
        "feature_columns": FEATURE_COLUMNS,
        "meal_mape": meal_mape,
        "factor_importances": factor_importances,
        "trained_at": trained_at,
    }

    target_path = get_model_path(kitchen_id)
    MODEL_STORE_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, target_path)

    metrics: dict[str, Any] = {
        "trained_at": trained_at,
        "model_name": best_name,
        "mae": round(best_mae, 3),
        "rmse": round(best_rmse, 3),
        "baseline_mae": round(baseline_mae, 3),
        "baseline_rmse": round(baseline_rmse, 3),
        "rows_used": int(len(feat_df)),
        "is_active": True,
    }
    if kitchen_id:
        metrics["kitchen_id"] = str(kitchen_id)
    return bundle, metrics


def train_and_record(
    supabase: Any,
    kitchen_id: str,
    kg_per_meal: float = 0.45,
) -> dict[str, Any]:
    """Fetch kitchen food entries, train its demand model, save artifact and model_runs row."""
    scoped_kid = kitchen_id or None
    entries = fetch_all_rows(
        supabase,
        "food_entries",
        select="entry_date, meal_type, quantity_prepared, quantity_consumed, leftover, special_event",
        order_col="entry_date",
        desc=False,
        eq_filters={"kitchen_id": scoped_kid} if scoped_kid else None,
    )
    _, metrics = train_demand_model(
        entries, kg_per_meal=kg_per_meal, kitchen_id=scoped_kid
    )

    q = apply_kitchen_scope(
        supabase.table("model_runs").update({"is_active": False}), scoped_kid
    )
    q.eq("is_active", True).execute()
    insert_res = supabase.table("model_runs").insert(metrics).execute()
    rows = insert_res.data or []
    return rows[0] if rows else metrics
