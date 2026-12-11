from datetime import date

from app.schemas.common import CamelModel


class WasteTrendPoint(CamelModel):
    date: date
    waste_kg: float


class CostLostTrendPoint(CamelModel):
    date: date
    cost_inr: float


class AnalyticsReasonPoint(CamelModel):
    reason: str
    kg: float


class ItemWiseWastePoint(CamelModel):
    dish: str
    waste_kg: float


class MealsSavedTrendPoint(CamelModel):
    date: date
    meals_saved: int


class AnalyticsResponse(CamelModel):
    waste_trend: list[WasteTrendPoint]
    cost_lost_trend: list[CostLostTrendPoint]
    waste_by_reason: list[AnalyticsReasonPoint]
    item_wise_waste: list[ItemWiseWastePoint]
    meals_saved_trend: list[MealsSavedTrendPoint]
