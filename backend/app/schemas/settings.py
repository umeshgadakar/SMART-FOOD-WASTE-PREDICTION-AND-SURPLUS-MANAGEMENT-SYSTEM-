from datetime import datetime
from typing import Literal

from pydantic import Field

from app.schemas.common import CamelModel


class SettingsPayload(CamelModel):
    alert_threshold_days: int = Field(..., ge=0, le=30)
    kg_per_meal: float = Field(..., gt=0, le=5)
    default_price_per_kg: float = Field(..., ge=0)
    kitchen_name: str | None = Field(default=None, min_length=2, max_length=150)


class KitchenDetailsResponse(CamelModel):
    id: str
    name: str
    join_code: str | None = None
    alert_threshold_days: int
    kg_per_meal: float
    default_price_per_kg: float


class KitchenUpdateRequest(CamelModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    alert_threshold_days: int | None = Field(default=None, ge=0, le=30)
    kg_per_meal: float | None = Field(default=None, gt=0, le=5)
    default_price_per_kg: float | None = Field(default=None, ge=0)


class TeamMemberItem(CamelModel):
    id: str
    full_name: str
    role: Literal["staff", "manager"]
    created_at: datetime | str | None = None


class KitchenTeamResponse(CamelModel):
    join_code: str
    kitchen_name: str
    members: list[TeamMemberItem]


class RegenerateJoinCodeResponse(CamelModel):
    join_code: str


class ItemPriceItem(CamelModel):
    item_name: str = Field(..., min_length=1, max_length=120)
    price_per_kg: float = Field(..., ge=0)


class ProfileUpdateRequest(CamelModel):
    full_name: str = Field(..., min_length=2, max_length=120)
