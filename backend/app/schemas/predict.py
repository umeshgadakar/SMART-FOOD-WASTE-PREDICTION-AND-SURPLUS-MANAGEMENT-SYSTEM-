from datetime import date, datetime
from typing import Literal

from pydantic import Field

from app.schemas.common import CamelModel


class PredictRequest(CamelModel):
    date: date
    meal_type: Literal["Breakfast", "Lunch", "Dinner", "Snacks"]
    special_event: bool = False


class ConfidenceInfo(CamelModel):
    level: Literal["High", "Medium", "Low"]
    percent: int = Field(..., ge=0, le=100)


class FactorImpact(CamelModel):
    name: str
    impact_percent: int


class ModelComparison(CamelModel):
    model_meals: int
    moving_average_meals: int


class DishBreakdownItem(CamelModel):
    dish: str
    recommended_kg: float


class PredictResponse(CamelModel):
    date: date
    meal_type: str
    predicted_meals: int
    recommended_quantity_kg: float
    expected_waste_kg: float
    confidence: ConfidenceInfo
    factors: list[FactorImpact]
    comparison: ModelComparison
    dish_breakdown: list[DishBreakdownItem]
    model_version: str


class ModelMetricsResponse(CamelModel):
    id: str | None = None
    trained_at: datetime | str | None = None
    model_name: str
    mae: float
    rmse: float
    baseline_mae: float
    baseline_rmse: float
    rows_used: int
    is_active: bool
