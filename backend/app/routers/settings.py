import secrets
from typing import Any

from fastapi import APIRouter, Depends

from app.core.cache import clear_auth_cache, clear_data_cache
from app.core.errors import AppError
from app.core.security import (
    CurrentUser,
    get_current_user,
    load_user_with_kitchen,
    require_manager,
)
from app.db.supabase_client import get_supabase, is_multi_kitchen_ready, with_kitchen_payload
from app.schemas.auth import UserProfile
from app.schemas.settings import (
    ItemPriceItem,
    KitchenDetailsResponse,
    KitchenTeamResponse,
    KitchenUpdateRequest,
    ProfileUpdateRequest,
    RegenerateJoinCodeResponse,
    SettingsPayload,
)
from app.services.cost_service import get_app_settings, get_price_map

router = APIRouter(tags=["Settings, Kitchen & Profile"])

_JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_unique_join_code(supabase: Any) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(_JOIN_CODE_ALPHABET) for _ in range(6))
        existing = (
            supabase.table("kitchens")
            .select("id")
            .eq("join_code", code)
            .limit(1)
            .execute()
        )
        if not (existing.data or []):
            return code
    raise AppError(
        status_code=500,
        detail="Could not generate a unique kitchen join code.",
        code="server_error",
    )


@router.get("/settings", response_model=SettingsPayload)
def get_settings_endpoint(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    s = get_app_settings(supabase, current_user.kitchen_id)
    return {
        "alert_threshold_days": s["alert_threshold_days"],
        "kg_per_meal": s["kg_per_meal"],
        "default_price_per_kg": s["default_price_per_kg"],
        "kitchen_name": s["name"],
    }


@router.put("/settings", response_model=SettingsPayload)
def update_settings_endpoint(
    payload: SettingsPayload,
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    if not manager.kitchen_id:
        supabase.table("app_settings").upsert(
            {
                "id": 1,
                "alert_threshold_days": payload.alert_threshold_days,
                "kg_per_meal": round(payload.kg_per_meal, 2),
                "default_price_per_kg": round(payload.default_price_per_kg, 2),
            },
            on_conflict="id",
        ).execute()
        clear_data_cache(supabase, None)
        s = get_app_settings(supabase, "")
        return {
            "alert_threshold_days": s["alert_threshold_days"],
            "kg_per_meal": s["kg_per_meal"],
            "default_price_per_kg": s["default_price_per_kg"],
            "kitchen_name": manager.kitchen_name,
        }

    update_fields: dict[str, Any] = {
        "alert_threshold_days": payload.alert_threshold_days,
        "kg_per_meal": round(payload.kg_per_meal, 2),
        "fallback_price": round(payload.default_price_per_kg, 2),
    }
    if payload.kitchen_name and payload.kitchen_name.strip():
        update_fields["name"] = payload.kitchen_name.strip()

    (
        supabase.table("kitchens")
        .update(update_fields)
        .eq("id", manager.kitchen_id)
        .execute()
    )
    clear_data_cache(supabase, manager.kitchen_id)
    clear_auth_cache()
    s = get_app_settings(supabase, manager.kitchen_id)
    return {
        "alert_threshold_days": s["alert_threshold_days"],
        "kg_per_meal": s["kg_per_meal"],
        "default_price_per_kg": s["default_price_per_kg"],
        "kitchen_name": s["name"],
    }


@router.get("/kitchen", response_model=KitchenDetailsResponse)
def get_kitchen_details(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    s = get_app_settings(supabase, current_user.kitchen_id)
    return {
        "id": s["id"],
        "name": current_user.kitchen_name or s["name"],
        "join_code": s.get("join_code") if current_user.role == "manager" else None,
        "alert_threshold_days": s["alert_threshold_days"],
        "kg_per_meal": s["kg_per_meal"],
        "default_price_per_kg": s["default_price_per_kg"],
    }


@router.put("/kitchen", response_model=KitchenDetailsResponse)
def update_kitchen_details(
    payload: KitchenUpdateRequest,
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    if not manager.kitchen_id or not is_multi_kitchen_ready(supabase):
        raise AppError(
            status_code=503,
            detail="Run backend/sql/schema.sql in Supabase SQL Editor to enable Kitchen management.",
            code="migration_required",
        )
    update_fields: dict[str, Any] = {}
    if payload.name is not None:
        cleaned_name = payload.name.strip()
        if len(cleaned_name) < 2:
            raise AppError(
                status_code=422,
                detail="Kitchen name must be at least 2 characters.",
                code="validation_error",
                field="name",
            )
        update_fields["name"] = cleaned_name
    if payload.alert_threshold_days is not None:
        update_fields["alert_threshold_days"] = payload.alert_threshold_days
    if payload.kg_per_meal is not None:
        update_fields["kg_per_meal"] = round(payload.kg_per_meal, 2)
    if payload.default_price_per_kg is not None:
        update_fields["fallback_price"] = round(payload.default_price_per_kg, 2)

    if update_fields:
        (
            supabase.table("kitchens")
            .update(update_fields)
            .eq("id", manager.kitchen_id)
            .execute()
        )
        clear_data_cache(supabase, manager.kitchen_id)
        clear_auth_cache()

    s = get_app_settings(supabase, manager.kitchen_id)
    return {
        "id": s["id"],
        "name": s["name"],
        "join_code": s.get("join_code"),
        "alert_threshold_days": s["alert_threshold_days"],
        "kg_per_meal": s["kg_per_meal"],
        "default_price_per_kg": s["default_price_per_kg"],
    }


@router.get("/kitchen/team", response_model=KitchenTeamResponse)
def get_kitchen_team(
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    if not manager.kitchen_id or not is_multi_kitchen_ready(supabase):
        return {
            "join_code": "",
            "kitchen_name": manager.kitchen_name,
            "members": [],
        }
    settings = get_app_settings(supabase, manager.kitchen_id)
    res = (
        supabase.table("profiles")
        .select("id, full_name, role, created_at")
        .eq("kitchen_id", manager.kitchen_id)
        .order("created_at")
        .execute()
    )
    members = [
        {
            "id": str(r["id"]),
            "full_name": r["full_name"],
            "role": r["role"],
            "created_at": r.get("created_at"),
        }
        for r in (res.data or [])
    ]
    return {
        "join_code": settings.get("join_code") or "",
        "kitchen_name": settings["name"],
        "members": members,
    }


@router.post("/kitchen/regenerate-code", response_model=RegenerateJoinCodeResponse)
def regenerate_kitchen_join_code(
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, str]:
    if not manager.kitchen_id or not is_multi_kitchen_ready(supabase):
        raise AppError(
            status_code=503,
            detail="Run backend/sql/schema.sql in Supabase SQL Editor to enable join codes.",
            code="migration_required",
        )
    new_code = _generate_unique_join_code(supabase)
    (
        supabase.table("kitchens")
        .update({"join_code": new_code})
        .eq("id", manager.kitchen_id)
        .execute()
    )
    clear_data_cache(supabase, manager.kitchen_id)
    clear_auth_cache()
    return {"join_code": new_code}


@router.get("/prices", response_model=list[ItemPriceItem])
def get_prices_endpoint(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    price_map = get_price_map(supabase, current_user.kitchen_id)
    return [
        {"item_name": name, "price_per_kg": price}
        for name, price in sorted(price_map.items(), key=lambda x: x[0].lower())
    ]


@router.put("/prices", response_model=list[ItemPriceItem])
def update_prices_endpoint(
    items: list[ItemPriceItem],
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    if items:
        rows = [
            with_kitchen_payload(
                {
                    "item_name": i.item_name.strip(),
                    "price_per_kg": round(i.price_per_kg, 2),
                },
                manager.kitchen_id,
            )
            for i in items
        ]
        conflict_target = "kitchen_id,item_name" if manager.kitchen_id else "item_name"
        supabase.table("item_prices").upsert(
            rows, on_conflict=conflict_target
        ).execute()
        clear_data_cache(supabase, manager.kitchen_id or None)

    price_map = get_price_map(supabase, manager.kitchen_id)
    return [
        {"item_name": name, "price_per_kg": price}
        for name, price in sorted(price_map.items(), key=lambda x: x[0].lower())
    ]


@router.put("/profile", response_model=UserProfile)
def update_profile_endpoint(
    payload: ProfileUpdateRequest,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    full_name = payload.full_name.strip()
    if len(full_name) < 2:
        raise AppError(
            status_code=422,
            detail="Full name must be at least 2 characters.",
            code="validation_error",
            field="fullName",
        )

    # Users may update ONLY their own full_name, never role or kitchen_id
    (
        supabase.table("profiles")
        .update({"full_name": full_name})
        .eq("id", current_user.id)
        .execute()
    )
    clear_auth_cache()
    loaded = load_user_with_kitchen(supabase, current_user.id)
    return {
        "id": loaded.id,
        "full_name": loaded.full_name,
        "role": loaded.role,
        "kitchen_id": loaded.kitchen_id,
        "kitchen_name": loaded.kitchen_name,
        "join_code": loaded.join_code,
    }
