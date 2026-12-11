from datetime import date

import numpy as np
import pandas as pd

MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snacks"]

FEATURE_COLUMNS = [
    "day_of_week",
    "is_weekend",
    "special_event",
    "month",
    "lag_1",
    "lag_7",
    "rolling_mean_7",
    "meal_Breakfast",
    "meal_Lunch",
    "meal_Dinner",
    "meal_Snacks",
]


def aggregate_daily_meals(entries: list[dict], kg_per_meal: float) -> pd.DataFrame:
    """Aggregate raw food_entries rows into (entry_date, meal_type) meal demand."""
    if not entries:
        return pd.DataFrame(
            columns=[
                "entry_date",
                "meal_type",
                "total_prepared_kg",
                "total_consumed_kg",
                "total_leftover_kg",
                "special_event",
                "demand_meals",
            ]
        )

    df = pd.DataFrame(entries)
    df["entry_date"] = pd.to_datetime(df["entry_date"]).dt.date
    df["quantity_prepared"] = pd.to_numeric(df["quantity_prepared"], errors="coerce").fillna(0.0)
    df["quantity_consumed"] = pd.to_numeric(df["quantity_consumed"], errors="coerce").fillna(0.0)
    df["leftover"] = pd.to_numeric(
        df.get("leftover", df["quantity_prepared"] - df["quantity_consumed"]),
        errors="coerce",
    ).fillna(0.0)
    df["special_event"] = df["special_event"].astype(bool)

    grouped = (
        df.groupby(["entry_date", "meal_type"], as_index=False)
        .agg(
            total_prepared_kg=("quantity_prepared", "sum"),
            total_consumed_kg=("quantity_consumed", "sum"),
            total_leftover_kg=("leftover", "sum"),
            special_event=("special_event", "max"),
        )
        .sort_values(["entry_date", "meal_type"])
        .reset_index(drop=True)
    )

    safe_kg_per_meal = max(float(kg_per_meal), 0.1)
    grouped["demand_meals"] = np.round(grouped["total_consumed_kg"] / safe_kg_per_meal).astype(int)
    return grouped


def build_training_frame(daily_df: pd.DataFrame) -> pd.DataFrame:
    """Create leak-free lag and calendar features per (entry_date, meal_type)."""
    if daily_df.empty:
        return pd.DataFrame(columns=FEATURE_COLUMNS + ["entry_date", "meal_type", "demand_meals"])

    df = daily_df.sort_values(["meal_type", "entry_date"]).copy()
    dates = pd.to_datetime(df["entry_date"])
    df["day_of_week"] = dates.dt.dayofweek
    df["is_weekend"] = df["day_of_week"].isin([5, 6]).astype(int)
    df["special_event"] = df["special_event"].astype(int)
    df["month"] = dates.dt.month

    # Strict shift(1) guarantees zero same-day leakage
    df["lag_1"] = df.groupby("meal_type")["demand_meals"].shift(1)
    df["lag_7"] = df.groupby("meal_type")["demand_meals"].shift(7)
    df["rolling_mean_7"] = df.groupby("meal_type")["demand_meals"].transform(
        lambda s: s.shift(1).rolling(7, min_periods=1).mean()
    )

    # Drop the very first row per meal type where no prior data exists
    df = df.dropna(subset=["lag_1", "rolling_mean_7"]).copy()
    df["lag_7"] = df["lag_7"].fillna(df["rolling_mean_7"])

    for m in MEAL_TYPES:
        df[f"meal_{m}"] = (df["meal_type"] == m).astype(int)

    return df.sort_values(["entry_date", "meal_type"]).reset_index(drop=True)


def build_inference_row(
    daily_df: pd.DataFrame,
    target_date: date,
    meal_type: str,
    special_event: bool,
) -> tuple[pd.DataFrame, int]:
    """Build single-row inference features strictly from history < target_date."""
    prior = daily_df[
        (daily_df["entry_date"] < target_date) & (daily_df["meal_type"] == meal_type)
    ].sort_values("entry_date")

    if prior.empty:
        prior_any = daily_df[daily_df["entry_date"] < target_date].sort_values("entry_date")
        fallback_mean = float(prior_any["demand_meals"].mean()) if not prior_any.empty else 120.0
        lag_1 = fallback_mean
        lag_7 = fallback_mean
        rolling_mean_7 = fallback_mean
    else:
        lag_1 = float(prior.iloc[-1]["demand_meals"])
        rolling_mean_7 = float(prior.tail(7)["demand_meals"].mean())

        exact_week_ago = target_date.toordinal() - 7
        match_7 = prior[prior["entry_date"].apply(lambda d: d.toordinal()) == exact_week_ago]
        if not match_7.empty:
            lag_7 = float(match_7.iloc[-1]["demand_meals"])
        else:
            same_dow = prior[
                prior["entry_date"].apply(lambda d: d.weekday() == target_date.weekday())
            ]
            lag_7 = float(same_dow.tail(4)["demand_meals"].mean()) if not same_dow.empty else rolling_mean_7

    row = {
        "day_of_week": target_date.weekday(),
        "is_weekend": int(target_date.weekday() in (5, 6)),
        "special_event": int(bool(special_event)),
        "month": target_date.month,
        "lag_1": lag_1,
        "lag_7": lag_7,
        "rolling_mean_7": rolling_mean_7,
    }
    for m in MEAL_TYPES:
        row[f"meal_{m}"] = int(meal_type == m)

    return pd.DataFrame([row], columns=FEATURE_COLUMNS), int(round(rolling_mean_7))
