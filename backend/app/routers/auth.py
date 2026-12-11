
from typing import Any

from fastapi import APIRouter, Depends

from app.core.errors import AppError
from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import (
    get_supabase_admin,
    get_supabase_auth,
)
from app.schemas.auth import (
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    UserProfile,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=UserProfile, status_code=201)
def register(
    payload: RegisterRequest,
    admin: Any = Depends(get_supabase_admin),
) -> UserProfile:
    try:
        auth_res = admin.auth.admin.create_user(
            {
                "email": payload.email.lower(),
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": payload.full_name.strip(),
                    "role": payload.role,
                },
            }
        )

        auth_user = getattr(auth_res, "user", None)

    except Exception as exc:
        msg = str(exc)

        if "already" in msg.lower() or "registered" in msg.lower():
            raise AppError(
                status_code=409,
                detail="An account with this email already exists.",
                code="duplicate_email",
                field="email",
            ) from exc

        raise AppError(
            status_code=400,
            detail="Could not register user account.",
            code="registration_failed",
        ) from exc

    if not auth_user or not getattr(auth_user, "id", None):
        raise AppError(
            status_code=400,
            detail="Could not register user account.",
            code="registration_failed",
        )

    user_id = str(auth_user.id)

    profile_row = {
        "id": user_id,
        "full_name": payload.full_name.strip(),
        "role": payload.role,
        "kitchen_name": "North Campus Hostel",
    }

    admin.table("profiles").upsert(profile_row).execute()

    return UserProfile(
        id=user_id,
        full_name=profile_row["full_name"],
        role=profile_row["role"],
        kitchen_name=profile_row["kitchen_name"],
    )


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    auth: Any = Depends(get_supabase_auth),
    admin: Any = Depends(get_supabase_admin),
) -> LoginResponse:

    try:
        auth_res = auth.auth.sign_in_with_password(
            {
                "email": payload.email.lower(),
                "password": payload.password,
            }
        )

        session = getattr(auth_res, "session", None)
        auth_user = getattr(auth_res, "user", None)

    except Exception as exc:
        raise AppError(
            status_code=401,
            detail="Invalid email or password.",
            code="invalid_credentials",
        ) from exc

    if (
        not session
        or not getattr(session, "access_token", None)
        or not auth_user
    ):
        raise AppError(
            status_code=401,
            detail="Invalid email or password.",
            code="invalid_credentials",
        )

    user_id = str(auth_user.id)

    prof_res = (
        admin.table("profiles")
        .select("id, full_name, role, kitchen_name")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )

    rows = prof_res.data or []

    if not rows:
        raise AppError(
            status_code=404,
            detail="User profile record not found.",
            code="not_found",
        )

    prof = rows[0]

    return LoginResponse(
        access_token=session.access_token,
        user=UserProfile(
            id=str(prof["id"]),
            full_name=prof["full_name"],
            role=prof["role"],
            kitchen_name=prof["kitchen_name"],
        ),
    )


@router.get("/me", response_model=UserProfile)
def me(
    current_user: CurrentUser = Depends(get_current_user),
) -> UserProfile:
    return UserProfile(
        id=current_user.id,
        full_name=current_user.full_name,
        role=current_user.role,
        kitchen_name=current_user.kitchen_name,
    )
