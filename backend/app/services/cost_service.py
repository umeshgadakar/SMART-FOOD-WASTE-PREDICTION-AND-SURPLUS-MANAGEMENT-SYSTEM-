from datetime import date
from typing import Any

import pandas as pd

from app.core.cache import cached_call


def get_app_settings(supabase: Any) -> dict[str, Any]:
    def _load() -> dict[str, Any]:
        res = (
            supabase.table("app_settings")
            .select(
                "id, alert_threshold_days, kg_per_meal, default_price_per_kg, baseline_waste_rate"
            )
            .eq("id", 1)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            return {
                "id": 1,
                "alert_threshold_days": 3,
                "kg_per_meal": 0.45,
                "default_price_per_kg": 60.0,
                "baseline_waste_rate": None,
            }
        row = rows[0]
        return {
            "id": int(row.get("id", 1)),
            "alert_threshold_days": int(row.get("alert_threshold_days", 3)),
            "kg_per_meal": float(row.get("kg_per_meal", 0.45)),
            "default_price_per_kg": float(row.get("default_price_per_kg", 60.0)),
            "baseline_waste_rate": (
                float(row["baseline_waste_rate"])
                if row.get("baseline_waste_rate") is not None
                else None
            ),
        }

    return cached_call(supabase, "app_settings", _load)


def get_price_map(supabase: Any) -> dict[str, float]:
    def _load() -> dict[str, float]:
        res = supabase.table("item_prices").select("item_name, price_per_kg").execute()
        return {
            row["item_name"]: float(row["price_per_kg"])
            for row in (res.data or [])
        }

    return cached_call(supabase, "item_prices_map", _load)


def resolve_price(
    dish_name: str, price_map: dict[str, float], default_price: float
) -> float:
    return float(price_map.get(dish_name, default_price))


def compute_baseline_waste_rate(
    entries: list[dict],
    settings: dict[str, Any],
    supabase: Any | None = None,
) -> float:
    configured = settings.get("baseline_waste_rate")
    if configured is not None:
        return float(configured)

    # If baseline_waste_rate is null in settings, derive from earliest 14 dates cleanly
    if supabase is not None:
        def _load_earliest_rate() -> float:
            res = (
                supabase.table("food_entries")
                .select("entry_date, quantity_prepared, leftover")
                .order("entry_date")
                .limit(250)
                .execute()
            )
            rows = res.data or []
            if not rows:
                return 0.12
            df = pd.DataFrame(rows)
            df["entry_date"] = pd.to_datetime(df["entry_date"]).dt.date
            first_14 = sorted(df["entry_date"].unique())[:14]
            subset = df[df["entry_date"].isin(first_14)]
            prep = float(pd.to_numeric(subset["quantity_prepared"], errors="coerce").sum())
            left = float(pd.to_numeric(subset["leftover"], errors="coerce").sum())
            return (left / prep) if prep > 0 else 0.12

        return cached_call(supabase, "baseline_waste_rate_fallback", _load_earliest_rate)

    if not entries:
        return 0.12
    df = pd.DataFrame(entries)
    df["entry_date"] = pd.to_datetime(df["entry_date"]).dt.date
    first_14_dates = sorted(df["entry_date"].unique())[:14]
    subset = df[df["entry_date"].isin(first_14_dates)]
    total_prep = float(pd.to_numeric(subset["quantity_prepared"], errors="coerce").sum())
    total_left = float(pd.to_numeric(subset["leftover"], errors="coerce").sum())
    if total_prep <= 0:
        return 0.12
    return total_left / total_prep


def compute_meals_saved(
    entries_in_period: list[dict],
    baseline_waste_rate: float,
    kg_per_meal: float,
) -> int:
    if not entries_in_period or kg_per_meal <= 0:
        return 0
    total_prep = sum(float(e["quantity_prepared"]) for e in entries_in_period)
    total_left = sum(float(e["leftover"]) for e in entries_in_period)
    if total_prep <= 0:
        return 0
    current_rate = total_left / total_prep
    saved = (baseline_waste_rate - current_rate) * total_prep / kg_per_meal
    return max(0, int(round(saved)))


def format_dd_mm_yyyy(d: date) -> str:
    return d.strftime("%d-%m-%Y")
