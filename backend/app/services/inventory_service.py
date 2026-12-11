from datetime import date
from typing import Any

from app.core.cache import cached_call, clear_data_cache, run_concurrently
from app.core.config import today_in_tz
from app.core.errors import AppError
from app.core.security import CurrentUser
from app.schemas.inventory import InventoryCreate, InventoryUpdate
from app.services.cost_service import get_app_settings

INVENTORY_SELECT_COLS = "id, item_name, quantity, unit, date_added, expiry_date"


def compute_inventory_status(
    expiry_date: date,
    threshold_days: int,
    reference_today: date | None = None,
) -> tuple[int, str]:
    """Return (days_left, status) using FreshPlate expiry rules."""
    today = reference_today or today_in_tz()
    days_left = (expiry_date - today).days
    if days_left <= 0:
        return days_left, "expired"
    if 1 <= days_left < threshold_days:
        return days_left, "useSoon"
    return days_left, "fresh"


def _serialize_inventory_item(
    row: dict[str, Any],
    threshold_days: int,
    reference_today: date | None = None,
) -> dict[str, Any]:
    expiry = date.fromisoformat(str(row["expiry_date"])[:10])
    added = date.fromisoformat(str(row["date_added"])[:10])
    days_left, status = compute_inventory_status(expiry, threshold_days, reference_today)
    return {
        "id": str(row["id"]),
        "item_name": row["item_name"],
        "quantity": float(row["quantity"]),
        "unit": row["unit"],
        "date_added": added.isoformat(),
        "expiry_date": expiry.isoformat(),
        "days_left": days_left,
        "status": status,
    }


def _load_all_inventory_sorted(supabase: Any) -> list[dict[str, Any]]:
    def _load() -> list[dict[str, Any]]:
        results = run_concurrently(
            {
                "settings": lambda: get_app_settings(supabase),
                "rows": lambda: (
                    supabase.table("inventory_items")
                    .select(INVENTORY_SELECT_COLS)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        threshold = results["settings"]["alert_threshold_days"]
        items = [_serialize_inventory_item(r, threshold) for r in results["rows"]]
        items.sort(key=lambda i: i["days_left"])
        return items

    return cached_call(supabase, "inventory_all_sorted", _load)


def list_inventory(
    supabase: Any,
    search: str | None = None,
    status_filter: str | None = None,
    sort_by: str = "expiry_asc",
) -> list[dict[str, Any]]:
    items = list(_load_all_inventory_sorted(supabase))

    if search:
        q = search.strip().lower()
        items = [i for i in items if q in i["item_name"].lower()]
    if status_filter and status_filter != "all":
        items = [i for i in items if i["status"] == status_filter]

    if sort_by == "expiry_desc":
        items.sort(key=lambda i: i["days_left"], reverse=True)
    elif sort_by == "name_asc":
        items.sort(key=lambda i: i["item_name"].lower())
    else:
        items.sort(key=lambda i: i["days_left"])

    return items


def get_inventory_alerts(supabase: Any) -> dict[str, Any]:
    def _load() -> dict[str, Any]:
        items = _load_all_inventory_sorted(supabase)
        alert_items = [i for i in items if i["status"] in ("useSoon", "expired")]
        return {
            "count": len(alert_items),
            "items": alert_items,
        }

    return cached_call(supabase, "inventory_alerts", _load)


def create_inventory_item(
    supabase: Any, payload: InventoryCreate, current_user: CurrentUser
) -> dict[str, Any]:
    settings = get_app_settings(supabase)
    res = (
        supabase.table("inventory_items")
        .insert(
            {
                "item_name": payload.item_name,
                "quantity": round(payload.quantity, 2),
                "unit": payload.unit.strip(),
                "date_added": payload.date_added.isoformat(),
                "expiry_date": payload.expiry_date.isoformat(),
                "created_by": current_user.id,
            }
        )
        .execute()
    )
    row = (res.data or [])[0]
    clear_data_cache(supabase)
    return _serialize_inventory_item(row, settings["alert_threshold_days"])


def update_inventory_item(
    supabase: Any, item_id: str, payload: InventoryUpdate
) -> dict[str, Any]:
    existing = (
        supabase.table("inventory_items")
        .select("id")
        .eq("id", item_id)
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise AppError(status_code=404, detail="Inventory item not found.", code="not_found")

    settings = get_app_settings(supabase)
    res = (
        supabase.table("inventory_items")
        .update(
            {
                "item_name": payload.item_name,
                "quantity": round(payload.quantity, 2),
                "unit": payload.unit.strip(),
                "date_added": payload.date_added.isoformat(),
                "expiry_date": payload.expiry_date.isoformat(),
            }
        )
        .eq("id", item_id)
        .execute()
    )
    clear_data_cache(supabase)
    return _serialize_inventory_item((res.data or [])[0], settings["alert_threshold_days"])


def delete_inventory_item(supabase: Any, item_id: str) -> None:
    existing = (
        supabase.table("inventory_items")
        .select("id")
        .eq("id", item_id)
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise AppError(status_code=404, detail="Inventory item not found.", code="not_found")
    supabase.table("inventory_items").delete().eq("id", item_id).execute()
    clear_data_cache(supabase)
