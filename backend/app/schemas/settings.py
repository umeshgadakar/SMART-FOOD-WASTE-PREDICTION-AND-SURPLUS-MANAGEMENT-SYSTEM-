from pydantic import Field

from app.schemas.common import CamelModel


class SettingsPayload(CamelModel):
    alert_threshold_days: int = Field(..., ge=0, le=30)
    kg_per_meal: float = Field(..., gt=0, le=5)
    default_price_per_kg: float = Field(..., ge=0)


class ItemPriceItem(CamelModel):
    item_name: str = Field(..., min_length=1, max_length=120)
    price_per_kg: float = Field(..., ge=0)


class ProfileUpdateRequest(CamelModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    kitchen_name: str = Field(..., min_length=2, max_length=150)
