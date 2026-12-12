from datetime import date
from typing import Any

import pandas as pd

from app.core.cache import cached_call
from app.db.supabase_client import apply_kitchen_scope, with_kitchen_payload

DEFAULT_DISH_PRICES_INR = {
    "Steamed Rice": 55.0,
    "Sambar": 75.0,
    "Rasam": 50.0,
    "Chapati": 45.0,
    "Dal Tadka": 95.0,
    "Mixed Veg Curry": 120.0,
    "Curd Rice": 72.0,
    "Idli": 70.0,
    "Dosa": 105.0,
    "Upma": 65.0,
    "Poha": 62.0,
    "Paneer Curry": 235.0,
    "Egg Curry": 165.0,
    "Pulao": 150.0,
    "Curd": 68.0,
    "Payasam": 140.0,
}


def ensure_kitchen_defaults(supabase: Any, kitchen_id: str) -> None:
    """Ensure a kitchen has standard starter dishes and INR valuation rows."""
    existing_dishes = (
        supabase.table("dishes")
        .select("name")
        .eq("kitchen_id", kitchen_id)
        .execute()
        .data
        or []
    )
    existing_dish_names = {r["name"].strip().lower() for r in existing_dishes}
    missing_dishes = [
        {"kitchen_id": kitchen_id, "name": name, "is_custom": False}
        for name in DEFAULT_DISH_PRICES_INR
        if name.lower() not in existing_dish_names
    ]
    if missing_dishes:
        supabase.table("dishes").insert(missing_dishes).execute()

    existing_prices = (
        supabase.table("item_prices")
        .select("item_name")
        .eq("kitchen_id", kitchen_id)
        .execute()
        .data
        or []
    )
    existing_price_names = {r["item_name"].strip().lower() for r in existing_prices}
    missing_prices = [
        {"kitchen_id": kitchen_id, "item_name": name, "price_per_kg": price}
        for name, price in DEFAULT_DISH_PRICES_INR.items()
        if name.lower() not in existing_price_names
    ]
    if missing_prices:
        supabase.table("item_prices").insert(missing_prices).execute()


def get_app_settings(supabase: Any, kitchen_id: str) -> dict[str, Any]:
    cache_key = f"k:{kitchen_id or 'legacy'}:kitchen_settings"

    def _load() -> dict[str, Any]:
        if not kitchen_id:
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
                    "id": "1",
                    "name": "North Campus Hostel",
                    "join_code": None,
                    "alert_threshold_days": 3,
                    "kg_per_meal": 0.45,
                    "default_price_per_kg": 60.0,
                    "baseline_waste_rate": None,
                }
            row = rows[0]
            return {
                "id": str(row.get("id", 1)),
                "name": "North Campus Hostel",
                "join_code": None,
                "alert_threshold_days": int(row.get("alert_threshold_days", 3)),
                "kg_per_meal": float(row.get("kg_per_meal", 0.45)),
                "default_price_per_kg": float(row.get("default_price_per_kg", 60.0)),
                "baseline_waste_rate": (
                    float(row["baseline_waste_rate"])
                    if row.get("baseline_waste_rate") is not None
                    else None
                ),
            }

        res = (
            supabase.table("kitchens")
            .select(
                "id, name, join_code, alert_threshold_days, kg_per_meal, fallback_price, baseline_waste_rate"
            )
            .eq("id", kitchen_id)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            return {
                "id": kitchen_id,
                "name": "FreshPlate Kitchen",
                "join_code": None,
                "alert_threshold_days": 3,
                "kg_per_meal": 0.45,
                "default_price_per_kg": 60.0,
                "baseline_waste_rate": None,
            }
        row = rows[0]
        return {
            "id": str(row.get("id", kitchen_id)),
            "name": row.get("name") or "FreshPlate Kitchen",
            "join_code": row.get("join_code"),
            "alert_threshold_days": int(row.get("alert_threshold_days", 3)),
            "kg_per_meal": float(row.get("kg_per_meal", 0.45)),
            "default_price_per_kg": float(
                row.get("fallback_price")
                if row.get("fallback_price") is not None
                else row.get("default_price_per_kg", 60.0)
            ),
            "baseline_waste_rate": (
                float(row["baseline_waste_rate"])
                if row.get("baseline_waste_rate") is not None
                else None
            ),
        }

    return cached_call(supabase, cache_key, _load)


def get_price_map(supabase: Any, kitchen_id: str) -> dict[str, float]:
    cache_key = f"k:{kitchen_id or 'legacy'}:item_prices_map"

    def _load() -> dict[str, float]:
        q = apply_kitchen_scope(
            supabase.table("item_prices").select("item_name, price_per_kg"),
            kitchen_id,
        )
        res = q.execute()
        return {
            row["item_name"]: float(row["price_per_kg"])
            for row in (res.data or [])
        }

    return cached_call(supabase, cache_key, _load)


def resolve_price(
    dish_name: str, price_map: dict[str, float], default_price: float
) -> float:
    return float(price_map.get(dish_name, default_price))


def compute_baseline_waste_rate(
    entries: list[dict],
    settings: dict[str, Any],
    supabase: Any | None = None,
    kitchen_id: str | None = None,
) -> float:
    configured = settings.get("baseline_waste_rate")
    if configured is not None:
        return float(configured)

    # If baseline_waste_rate is null in kitchen settings, derive from earliest 14 dates of this kitchen
    if supabase is not None:
        def _load_earliest_rate() -> float:
            q = apply_kitchen_scope(
                supabase.table("food_entries").select("entry_date, quantity_prepared, leftover"),
                kitchen_id,
            )
            res = q.order("entry_date").limit(250).execute()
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

        return cached_call(
            supabase,
            f"k:{kitchen_id or 'legacy'}:baseline_waste_rate_fallback",
            _load_earliest_rate,
        )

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
