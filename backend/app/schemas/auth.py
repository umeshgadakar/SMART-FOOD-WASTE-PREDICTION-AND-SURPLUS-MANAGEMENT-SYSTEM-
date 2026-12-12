from typing import Literal

from pydantic import EmailStr, Field

from app.schemas.common import CamelModel


class RegisterRequest(CamelModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: Literal["staff", "manager"] = "staff"
    kitchen_name: str | None = Field(default=None, max_length=150)
    join_code: str | None = Field(default=None, max_length=16)


class LoginRequest(CamelModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserProfile(CamelModel):
    id: str
    full_name: str
    role: Literal["staff", "manager"]
    kitchen_id: str
    kitchen_name: str
    join_code: str | None = None


class LoginResponse(CamelModel):
    access_token: str
    user: UserProfile
