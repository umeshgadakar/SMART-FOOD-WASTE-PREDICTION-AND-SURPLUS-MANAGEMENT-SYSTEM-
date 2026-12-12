import secrets
from typing import Any

from fastapi import APIRouter, Depends

from app.core.errors import AppError
from app.core.security import CurrentUser, get_current_user, load_user_with_kitchen
from app.db.supabase_client import (
    get_supabase_admin,
    get_supabase_auth,
    is_multi_kitchen_ready,
)
from app.schemas.auth import LoginRequest, LoginResponse, RegisterRequest, UserProfile
from app.services.cost_service import ensure_kitchen_defaults

router = APIRouter(prefix="/auth", tags=["Authentication"])

_JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_unique_join_code(admin: Any) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(_JOIN_CODE_ALPHABET) for _ in range(6))
        existing = (
            admin.table("kitchens")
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


def _to_user_profile(user: CurrentUser) -> dict[str, Any]:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "role": user.role,
        "kitchen_id": user.kitchen_id,
        "kitchen_name": user.kitchen_name,
        "join_code": user.join_code,
    }


@router.post("/register", response_model=UserProfile, status_code=201)
def register(
    payload: RegisterRequest,
    admin: Any = Depends(get_supabase_admin),
) -> dict[str, Any]:
    if not is_multi_kitchen_ready(admin):
        raise AppError(
            status_code=503,
            detail="Run backend/sql/schema.sql in Supabase SQL Editor before registering new kitchens or staff.",
            code="migration_required",
        )
    email = payload.email.strip().lower()
    full_name = payload.full_name.strip()
    kitchen_name = (payload.kitchen_name or "").strip()
    join_code = (payload.join_code or "").strip().upper()

    target_kitchen_id: str | None = None
    if payload.role == "manager":
        if len(kitchen_name) < 2:
            raise AppError(
                status_code=422,
                detail="Please enter your Kitchen / Hotel name (at least 2 characters).",
                code="validation_error",
                field="kitchenName",
            )
    else:
        if len(join_code) < 4:
            raise AppError(
                status_code=422,
                detail="Please enter your kitchen's 6-character join code.",
                code="validation_error",
                field="joinCode",
            )
        kitchen_res = (
            admin.table("kitchens")
            .select("id, name, join_code")
            .eq("join_code", join_code)
            .limit(1)
            .execute()
        )
        matched_kitchens = kitchen_res.data or []
        if not matched_kitchens:
            raise AppError(
                status_code=400,
                detail="Invalid kitchen join code. Please check the code with your kitchen manager.",
                code="invalid_join_code",
                field="joinCode",
            )
        target_kitchen_id = str(matched_kitchens[0]["id"])

    metadata: dict[str, Any] = {
        "full_name": full_name,
        "role": payload.role,
    }
    if payload.role == "manager":
        metadata["kitchen_name"] = kitchen_name
    else:
        metadata["join_code"] = join_code

    try:
        created = admin.auth.admin.create_user(
            {
                "email": email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": metadata,
            }
        )
    except Exception as exc:
        msg = str(exc)
        lowered = msg.lower()
        if "already registered" in lowered or "already exists" in lowered or "duplicate" in lowered:
            raise AppError(
                status_code=409,
                detail="An account with this email already exists.",
                code="conflict",
                field="email",
            ) from exc
        if "join code" in lowered:
            raise AppError(
                status_code=400,
                detail="Invalid kitchen join code. Please check the code with your kitchen manager.",
                code="invalid_join_code",
                field="joinCode",
            ) from exc
        raise AppError(
            status_code=400,
            detail=f"Registration failed: {msg}",
            code="registration_failed",
        ) from exc

    auth_user = getattr(created, "user", None)
    if not auth_user or not getattr(auth_user, "id", None):
        raise AppError(
            status_code=500,
            detail="Supabase Auth did not return a created user.",
            code="auth_error",
        )

    user_id = str(auth_user.id)

    # Check if the DB trigger already created profile & kitchen
    existing_prof = (
        admin.table("profiles")
        .select("id, kitchen_id")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if existing_prof.data:
        kitchen_id = str(existing_prof.data[0]["kitchen_id"])
    else:
        if payload.role == "manager":
            new_code = _generate_unique_join_code(admin)
            kitchen_ins = (
                admin.table("kitchens")
                .insert(
                    {
                        "name": kitchen_name,
                        "join_code": new_code,
                        "alert_threshold_days": 3,
                        "kg_per_meal": 0.45,
                        "fallback_price": 60.0,
                    }
                )
                .execute()
            )
            kitchen_id = str((kitchen_ins.data or [])[0]["id"])
        else:
            kitchen_id = str(target_kitchen_id)

        admin.table("profiles").upsert(
            {
                "id": user_id,
                "full_name": full_name,
                "role": payload.role,
                "kitchen_id": kitchen_id,
            }
        ).execute()

    ensure_kitchen_defaults(admin, kitchen_id)
    loaded = load_user_with_kitchen(admin, user_id)
    return _to_user_profile(loaded)


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    auth: Any = Depends(get_supabase_auth),
    admin: Any = Depends(get_supabase_admin),
) -> dict[str, Any]:
    email = payload.email.strip().lower()
    try:
        auth_resp = auth.auth.sign_in_with_password(
            {"email": email, "password": payload.password}
        )
    except Exception as exc:
        raise AppError(
            status_code=401,
            detail="Invalid email or password.",
            code="invalid_credentials",
        ) from exc

    session = getattr(auth_resp, "session", None)
    user = getattr(auth_resp, "user", None)
    if not session or not getattr(session, "access_token", None) or not user:
        raise AppError(
            status_code=401,
            detail="Invalid email or password.",
            code="invalid_credentials",
        )

    loaded = load_user_with_kitchen(admin, str(user.id))
    return {
        "access_token": session.access_token,
        "user": _to_user_profile(loaded),
    }


@router.get("/me", response_model=UserProfile)
def get_me(current_user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    return _to_user_profile(current_user)
