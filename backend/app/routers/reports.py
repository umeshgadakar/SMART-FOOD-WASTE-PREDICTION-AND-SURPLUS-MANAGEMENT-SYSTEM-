from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response

from app.core.config import today_in_tz
from app.core.security import CurrentUser, require_manager
from app.db.supabase_client import get_supabase
from app.schemas.reports import ReportPreviewResponse
from app.services.reports_service import build_report, report_to_csv

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("", response_model=ReportPreviewResponse)
def preview_report(
    report_type: Literal["waste", "inventory", "predictions"] = Query(
        default="waste", alias="type"
    ),
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return build_report(
        supabase,
        kitchen_id=manager.kitchen_id,
        report_type=report_type,
        from_date=from_date,
        to_date=to_date,
    )


@router.get("/export")
def export_report_csv(
    report_type: Literal["waste", "inventory", "predictions"] = Query(
        default="waste", alias="type"
    ),
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    manager: CurrentUser = Depends(require_manager),
    supabase: Any = Depends(get_supabase),
) -> Response:
    report = build_report(
        supabase,
        kitchen_id=manager.kitchen_id,
        report_type=report_type,
        from_date=from_date,
        to_date=to_date,
    )
    csv_body = report_to_csv(report)
    filename = f"freshplate-{report_type}-report-{today_in_tz().isoformat()}.csv"
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
