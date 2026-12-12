from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, require_manager
from app.db.supabase_client import get_supabase
from app.schemas.analytics import AnalyticsResponse
from app.services.analytics_service import get_analytics

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("", response_model=AnalyticsResponse)
def analytics(
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return get_analytics(
        supabase,
        kitchen_id=manager.kitchen_id,
        from_date=from_date,
        to_date=to_date,
    )
