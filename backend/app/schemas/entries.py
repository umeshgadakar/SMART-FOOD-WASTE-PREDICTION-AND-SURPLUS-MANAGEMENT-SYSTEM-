from datetime import date, datetime
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.common import CamelModel

ALLOWED_MEAL_TYPES = ("Breakfast", "Lunch", "Dinner", "Snacks")
ALLOWED_WASTE_REASONS = (
    "Overcooked",
    "Low Attendance",
    "Spoiled",
    "Preparation Waste",
    "None",
)


class EntryCreate(CamelModel):
    entry_date: date
    meal_type: Literal["Breakfast", "Lunch", "Dinner", "Snacks"]
    dish: str = Field(..., min_length=2, max_length=100)
    quantity_prepared: float = Field(..., ge=0)
    quantity_consumed: float = Field(..., ge=0)
    waste_reason: Literal[
        "Overcooked",
        "Low Attendance",
        "Spoiled",
        "Preparation Waste",
        "None",
    ] = "None"
    special_event: bool = False
    notes: str = ""

    @field_validator("dish")
    @classmethod
    def validate_dish(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Dish name is required.")
        return cleaned

    @model_validator(mode="after")
    def validate_quantities_and_reason(self) -> "EntryCreate":
        if self.quantity_consumed > self.quantity_prepared:
            raise ValueError("Consumed cannot be greater than prepared")
        leftover = round(self.quantity_prepared - self.quantity_consumed, 2)
        if leftover == 0:
            self.waste_reason = "None"
        return self


class BatchEntryCreate(CamelModel):
    entries: list[EntryCreate] = Field(..., min_length=1)


class EntryResponse(CamelModel):
    id: str
    batch_id: str
    entry_date: date
    meal_type: str
    dish: str
    quantity_prepared: float
    quantity_consumed: float
    leftover: float
    waste_reason: str
    special_event: bool
    notes: str
    created_by: str | None = None
    created_at: datetime | str


class BatchEntryResponse(CamelModel):
    batch_id: str
    count: int
    entries: list[EntryResponse]


class EntriesPageResponse(CamelModel):
    items: list[EntryResponse]
    total: int


class GroupTotals(CamelModel):
    prepared: float
    consumed: float
    leftover: float


class GroupedEntryResponse(CamelModel):
    entry_date: date
    meal_type: str
    special_event: bool
    totals: GroupTotals
    items: list[EntryResponse]
