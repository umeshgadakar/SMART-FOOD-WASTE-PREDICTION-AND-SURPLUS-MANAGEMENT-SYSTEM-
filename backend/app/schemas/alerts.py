from app.schemas.common import CamelModel


class AlertsSummaryResponse(CamelModel):
    expiring_count: int
    predicted_demand_tomorrow_meals: int
    waste_change_pct: float
