from typing import Any

from fastapi import APIRouter, Depends

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.schemas.alerts import AlertsSummaryResponse
from app.services.dashboard_service import get_alerts_summary

router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("/summary", response_model=AlertsSummaryResponse)
def alerts_summary(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return get_alerts_summary(supabase, current_user.kitchen_id)
