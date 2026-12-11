from functools import lru_cache
from typing import Any

from supabase import Client, create_client

from app.core.config import get_settings
from app.core.errors import AppError


@lru_cache(maxsize=1)
def get_supabase_admin() -> Client:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise AppError(
            status_code=500,
            detail="Supabase service role credentials are not configured on the server.",
            code="config_error",
        )
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


@lru_cache(maxsize=1)
def get_supabase_auth() -> Client:
    settings = get_settings()
    key = settings.supabase_anon_key or settings.supabase_service_role_key
    if not settings.supabase_url or not key:
        raise AppError(
            status_code=500,
            detail="Supabase auth credentials are not configured on the server.",
            code="config_error",
        )
    return create_client(settings.supabase_url, key)


def get_supabase() -> Client:
    return get_supabase_admin()


def fetch_all_rows(
    supabase: Any,
    table_name: str,
    select: str = "*",
    order_col: str | None = None,
    desc: bool = False,
    secondary_order_col: str | None = None,
    secondary_desc: bool = False,
    gte_col: str | None = None,
    gte_val: Any = None,
    lte_col: str | None = None,
    lte_val: Any = None,
    page_size: int = 1000,
) -> list[dict[str, Any]]:
    """Fetch all matching rows from Supabase, bypassing PostgREST's 1000-row limit."""
    all_rows: list[dict[str, Any]] = []
    offset = 0

    while True:
        query = supabase.table(table_name).select(select)
        if gte_col and gte_val is not None:
            query = query.gte(gte_col, gte_val)
        if lte_col and lte_val is not None:
            query = query.lte(lte_col, lte_val)
        if order_col:
            query = query.order(order_col, desc=desc)
        if secondary_order_col:
            query = query.order(secondary_order_col, desc=secondary_desc)

        res = query.range(offset, offset + page_size - 1).execute()
        batch = res.data or []
        all_rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size

    return all_rows
