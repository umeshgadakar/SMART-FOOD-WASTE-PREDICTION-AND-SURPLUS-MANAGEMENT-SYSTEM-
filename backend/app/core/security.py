from dataclasses import dataclass
import hashlib
from typing import Any

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.cache import get_cached_auth_user, set_cached_auth_user
from app.core.errors import AppError
from app.db.supabase_client import (
    get_supabase_admin,
    get_supabase_auth,
    is_multi_kitchen_ready,
)

# Enables Bearer authentication in Swagger UI
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    id: str
    full_name: str
    role: str
    kitchen_id: str
    kitchen_name: str
    join_code: str | None = None


def load_user_with_kitchen(admin: Any, user_id: str) -> CurrentUser:
    """Load profile and joined kitchen record (or legacy profile) for a verified auth user."""
    if not is_multi_kitchen_ready(admin):
        profile_res = (
            admin.table("profiles")
            .select("id, full_name, role, kitchen_name")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
        rows = profile_res.data or []
        if not rows:
            raise AppError(
                status_code=401,
                detail="User profile not found.",
                code="unauthorized",
            )
        profile = rows[0]
        return CurrentUser(
            id=str(profile["id"]),
            full_name=profile["full_name"],
            role=profile["role"],
            kitchen_id="",
            kitchen_name=profile.get("kitchen_name") or "North Campus Hostel",
            join_code=None,
        )

    profile_res = (
        admin.table("profiles")
        .select("id, full_name, role, kitchen_id")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    rows = profile_res.data or []
    if not rows:
        raise AppError(
            status_code=401,
            detail="User profile not found.",
            code="unauthorized",
        )

    profile = rows[0]
    kitchen_id = profile.get("kitchen_id")
    if not kitchen_id:
        raise AppError(
            status_code=401,
            detail="User account is not assigned to a kitchen.",
            code="unauthorized",
        )

    kitchen_res = (
        admin.table("kitchens")
        .select("id, name, join_code")
        .eq("id", str(kitchen_id))
        .limit(1)
        .execute()
    )
    kitchen_rows = kitchen_res.data or []
    if not kitchen_rows:
        raise AppError(
            status_code=401,
            detail="Assigned kitchen was not found.",
            code="unauthorized",
        )

    kitchen = kitchen_rows[0]
    role = profile["role"]
    return CurrentUser(
        id=str(profile["id"]),
        full_name=profile["full_name"],
        role=role,
        kitchen_id=str(kitchen["id"]),
        kitchen_name=kitchen["name"],
        join_code=kitchen.get("join_code") if role == "manager" else None,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    auth: Any = Depends(get_supabase_auth),
    admin: Any = Depends(get_supabase_admin),
) -> CurrentUser:
    if credentials is None or not credentials.credentials:
        raise AppError(
            status_code=401,
            detail="Authentication required. Provide a Bearer token.",
            code="unauthorized",
        )

    token = credentials.credentials
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    cached = get_cached_auth_user(token_hash)
    if cached is not None:
        return cached

    try:
        auth_resp = auth.auth.get_user(token)
        auth_user = getattr(auth_resp, "user", None)
    except Exception as exc:
        raise AppError(
            status_code=401,
            detail="Invalid or expired access token.",
            code="unauthorized",
        ) from exc

    if not auth_user or not getattr(auth_user, "id", None):
        raise AppError(
            status_code=401,
            detail="Invalid or expired access token.",
            code="unauthorized",
        )

    current = load_user_with_kitchen(admin, str(auth_user.id))
    set_cached_auth_user(token_hash, current)
    return current


def require_manager(
    current_user: CurrentUser = Depends(get_current_user),
) -> CurrentUser:
    if current_user.role != "manager":
        raise AppError(
            status_code=403,
            detail="Manager role is required to access this resource.",
            code="forbidden",
        )
    return current_user
