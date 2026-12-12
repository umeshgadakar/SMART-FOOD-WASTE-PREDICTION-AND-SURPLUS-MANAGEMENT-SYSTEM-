from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.schemas.entries import (
    BatchEntryCreate,
    BatchEntryResponse,
    EntriesPageResponse,
    EntryCreate,
    EntryResponse,
    GroupedEntryResponse,
)
from app.services.entries_service import (
    create_batch_entries,
    delete_entry,
    list_entries,
    list_grouped_entries,
    update_entry,
)

router = APIRouter(prefix="/entries", tags=["Daily Data Entry"])


@router.post("/batch", response_model=BatchEntryResponse, status_code=201)
def create_entries_batch(
    payload: BatchEntryCreate,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return create_batch_entries(supabase, payload.entries, current_user)


@router.post("", response_model=EntryResponse, status_code=201)
def create_single_entry(
    payload: EntryCreate,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    res = create_batch_entries(supabase, [payload], current_user)
    return res["entries"][0]


@router.get("", response_model=EntriesPageResponse)
def get_entries(
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    meal_type: str | None = Query(default=None, alias="mealType"),
    dish: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, alias="pageSize", ge=1, le=500),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return list_entries(
        supabase,
        kitchen_id=current_user.kitchen_id,
        from_date=from_date,
        to_date=to_date,
        meal_type=meal_type,
        dish=dish,
        page=page,
        page_size=page_size,
    )


@router.get("/grouped", response_model=list[GroupedEntryResponse])
def get_grouped_entries(
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return list_grouped_entries(
        supabase,
        kitchen_id=current_user.kitchen_id,
        from_date=from_date,
        to_date=to_date,
    )


@router.put("/{entry_id}", response_model=EntryResponse)
def edit_entry(
    entry_id: str,
    payload: EntryCreate,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return update_entry(supabase, entry_id, payload, current_user)


@router.delete("/{entry_id}", status_code=204)
def remove_entry(
    entry_id: str,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> None:
    delete_entry(supabase, entry_id, current_user)
