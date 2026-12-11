from typing import Literal

from app.schemas.common import CamelModel


class InsightResponse(CamelModel):
    id: str
    type: Literal["reduce", "reuse", "combo"]
    title: str
    reason: str
    suggested_action: str
    expected_saving_inr: float
    priority: Literal["high", "medium", "low"]
    meal_type: str
