from datetime import date

from app.schemas.common import CamelModel


class DashboardTrends(CamelModel):
    waste_today_pct: float
    predicted_demand_pct: float
    cost_lost_pct: float
    meals_saved_pct: float


class DashboardSparklines(CamelModel):
    waste_today: list[float]
    predicted_demand: list[int]
    cost_lost: list[float]
    meals_saved: list[int]


class DashboardSummaryResponse(CamelModel):
    waste_today_kg: float
    predicted_demand_tomorrow_meals: int
    cost_lost_this_week_inr: float
    meals_saved_this_month: int
    trends: DashboardTrends
    sparklines: DashboardSparklines


class PredictedVsActualPoint(CamelModel):
    date: date
    predicted_meals: int
    actual_meals: int


class WasteByReasonPoint(CamelModel):
    reason: str
    kg: float


class TopWastedItemPoint(CamelModel):
    dish: str
    waste_kg: float
    cost_inr: float


class MealWastePoint(CamelModel):
    meal_type: str
    prepared_kg: float
    consumed_kg: float
    waste_kg: float
