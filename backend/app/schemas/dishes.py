from pydantic import Field, field_validator

from app.schemas.common import CamelModel


class DishCreate(CamelModel):
    name: str = Field(..., min_length=2, max_length=100)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Dish name must be at least 2 characters.")
        return cleaned


class DishResponse(CamelModel):
    id: str
    name: str
    is_custom: bool
