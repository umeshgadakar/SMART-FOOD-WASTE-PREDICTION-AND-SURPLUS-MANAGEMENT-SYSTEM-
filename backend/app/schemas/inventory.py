from datetime import date
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.common import CamelModel


class InventoryBase(CamelModel):
    item_name: str = Field(..., min_length=2, max_length=120)
    quantity: float = Field(..., ge=0)
    unit: str = Field(default="kg", min_length=1, max_length=30)
    date_added: date
    expiry_date: date

    @field_validator("item_name")
    @classmethod
    def clean_item_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Item name must be at least 2 characters.")
        return cleaned

    @model_validator(mode="after")
    def validate_dates(self) -> "InventoryBase":
        if self.expiry_date < self.date_added:
            raise ValueError("Expiry date must not be before date added")
        return self


class InventoryCreate(InventoryBase):
    pass


class InventoryUpdate(InventoryBase):
    pass


class InventoryItemResponse(CamelModel):
    id: str
    item_name: str
    quantity: float
    unit: str
    date_added: date
    expiry_date: date
    days_left: int
    status: Literal["expired", "useSoon", "fresh"]


class InventoryAlertsResponse(CamelModel):
    count: int
    items: list[InventoryItemResponse]
