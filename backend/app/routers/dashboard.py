from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    MealWastePoint,
    PredictedVsActualPoint,
    TopWastedItemPoint,
    WasteByReasonPoint,
)
from app.schemas.insights import InsightResponse
from app.schemas.inventory import InventoryItemResponse
from app.services.dashboard_service import (
    get_by_meal_today,
    get_dashboard_summary,
    get_expiring_soon,
    get_predicted_vs_actual,
    get_top_recommendation,
    get_top_wasted_items,
    get_waste_by_reason,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def dashboard_summary(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return get_dashboard_summary(supabase, current_user.kitchen_id)


@router.get("/predicted-vs-actual", response_model=list[PredictedVsActualPoint])
def predicted_vs_actual(
    days: int = Query(default=14, ge=1, le=90),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return get_predicted_vs_actual(supabase, current_user.kitchen_id, days=days)


@router.get("/waste-by-reason", response_model=list[WasteByReasonPoint])
def waste_by_reason(
    days: int = Query(default=7, ge=1, le=90),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return get_waste_by_reason(supabase, current_user.kitchen_id, days=days)


@router.get("/top-wasted-items", response_model=list[TopWastedItemPoint])
def top_wasted_items(
    limit: int = Query(default=5, ge=1, le=20),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return get_top_wasted_items(supabase, current_user.kitchen_id, limit=limit)


@router.get("/by-meal", response_model=list[MealWastePoint])
def by_meal(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return get_by_meal_today(supabase, current_user.kitchen_id)


@router.get("/expiring-soon", response_model=list[InventoryItemResponse])
def expiring_soon(
    limit: int = Query(default=3, ge=1, le=20),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return get_expiring_soon(supabase, current_user.kitchen_id, limit=limit)


@router.get("/recommendation", response_model=InsightResponse | None)
def top_recommendation(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any] | None:
    return get_top_recommendation(supabase, current_user.kitchen_id)
