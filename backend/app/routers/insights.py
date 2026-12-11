from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.schemas.insights import InsightResponse
from app.services.insights_service import generate_insights

router = APIRouter(prefix="/insights", tags=["Insights"])


@router.get("", response_model=list[InsightResponse])
def get_insights(
    meal_type: str | None = Query(default=None, alias="mealType"),
    priority: str | None = Query(default=None),
    _user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return generate_insights(supabase, meal_type=meal_type, priority=priority)
