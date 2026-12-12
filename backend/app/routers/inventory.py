from typing import Any

from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.schemas.inventory import (
    InventoryAlertsResponse,
    InventoryCreate,
    InventoryItemResponse,
    InventoryUpdate,
)
from app.services.inventory_service import (
    create_inventory_item,
    delete_inventory_item,
    get_inventory_alerts,
    list_inventory,
    update_inventory_item,
)

router = APIRouter(prefix="/inventory", tags=["Inventory & Expiry Alerts"])


@router.get("", response_model=list[InventoryItemResponse])
def get_inventory(
    search: str | None = Query(default=None),
    status: str | None = Query(default=None),
    sort: str = Query(default="expiry_asc"),
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> list[dict[str, Any]]:
    return list_inventory(
        supabase,
        kitchen_id=current_user.kitchen_id,
        search=search,
        status_filter=status,
        sort_by=sort,
    )


@router.get("/alerts", response_model=InventoryAlertsResponse)
def inventory_alerts(
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return get_inventory_alerts(supabase, current_user.kitchen_id)


@router.post("", response_model=InventoryItemResponse, status_code=201)
def add_inventory_item(
    payload: InventoryCreate,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return create_inventory_item(supabase, payload, current_user)


@router.put("/{item_id}", response_model=InventoryItemResponse)
def edit_inventory_item(
    item_id: str,
    payload: InventoryUpdate,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> dict[str, Any]:
    return update_inventory_item(supabase, item_id, payload, current_user.kitchen_id)


@router.delete("/{item_id}", status_code=204)
def remove_inventory_item(
    item_id: str,
    current_user: CurrentUser = Depends(get_current_user),
    supabase: Any = Depends(get_supabase),
) -> None:
    delete_inventory_item(supabase, item_id, current_user.kitchen_id)
