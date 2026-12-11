from typing import Any

from app.schemas.common import CamelModel


class ReportPreviewResponse(CamelModel):
    columns: list[str]
    rows: list[list[Any]]
