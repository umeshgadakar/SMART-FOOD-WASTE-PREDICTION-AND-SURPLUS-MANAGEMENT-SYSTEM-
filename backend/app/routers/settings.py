from typing import Any

from fastapi import APIRouter, Depends

from app.core.cache import clear_auth_cache, clear_data_cache
from app.core.security import CurrentUser, get_current_user, require_manager
from app.db.supabase_client import get_supabase
from app.schemas.auth import UserProfile
from app.schemas.settings import ItemPriceItem, ProfileUpdateRequest, SettingsPayload
from app.services.cost_service import get_app_settings, get_price_map

router = APIRouter(tags=["Settings & Profile"])


@router.get("/settings", response_model=SettingsPayload)
def read_settings(
    _user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    s = get_app_settings(supabase)
    return {
        "alert_threshold_days": s["alert_threshold_days"],
        "kg_per_meal": s["kg_per_meal"],
        "default_price_per_kg": s["default_price_per_kg"],
    }


@router.put("/settings", response_model=SettingsPayload)
def save_settings(
    payload: SettingsPayload,
    _manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    row = {
        "id": 1,
        "alert_threshold_days": payload.alert_threshold_days,
        "kg_per_meal": payload.kg_per_meal,
        "default_price_per_kg": payload.default_price_per_kg,
    }
    supabase.table("app_settings").upsert(row).execute()
    clear_data_cache(supabase)
    return {
        "alert_threshold_days": payload.alert_threshold_days,
        "kg_per_meal": payload.kg_per_meal,
        "default_price_per_kg": payload.default_price_per_kg,
    }


@router.get("/prices", response_model=list[ItemPriceItem])
def read_prices(
    _user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    price_map = get_price_map(supabase)
    return [
        {"item_name": name, "price_per_kg": price}
        for name, price in sorted(price_map.items())
    ]


@router.put("/prices", response_model=list[ItemPriceItem])
def save_prices(
    payload: list[ItemPriceItem],
    _manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    rows = [
        {"item_name": p.item_name.strip(), "price_per_kg": round(p.price_per_kg, 2)}
        for p in payload
    ]
    if rows:
        supabase.table("item_prices").upsert(rows, on_conflict="item_name").execute()
    clear_data_cache(supabase)
    return read_prices(_user=_manager, supabase=supabase)


@router.put("/profile", response_model=UserProfile)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> UserProfile:
    full_name = payload.full_name.strip()
    kitchen_name = payload.kitchen_name.strip()
    supabase.table("profiles").update(
        {"full_name": full_name, "kitchen_name": kitchen_name}
    ).eq("id", current_user.id).execute()
    clear_auth_cache()
    return UserProfile(
        id=current_user.id,
        full_name=full_name,
        role=current_user.role,
        kitchen_name=kitchen_name,
    )
