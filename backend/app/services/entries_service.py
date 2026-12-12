from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from app.core.cache import cached_call, clear_data_cache, run_concurrently
from app.core.config import get_settings, today_in_tz
from app.core.errors import AppError
from app.core.security import CurrentUser
from app.db.supabase_client import (
    apply_kitchen_scope,
    fetch_all_rows,
    with_kitchen_payload,
)
from app.ml.train import train_and_record
from app.schemas.entries import EntryCreate
from app.services.cost_service import format_dd_mm_yyyy, get_app_settings

ENTRY_SELECT_COLS = (
    "id, batch_id, entry_date, meal_type, dish_id, quantity_prepared, "
    "quantity_consumed, leftover, waste_reason, special_event, notes, "
    "created_by, created_at"
)


def _dish_maps(supabase: Any, kitchen_id: str) -> tuple[dict[str, dict], dict[str, str]]:
    cache_key = f"k:{kitchen_id or 'legacy'}:dish_maps"

    def _load() -> tuple[dict[str, dict], dict[str, str]]:
        q = apply_kitchen_scope(
            supabase.table("dishes").select("id, name, is_custom"),
            kitchen_id,
        )
        res = q.execute()
        rows = res.data or []
        by_lower_name = {row["name"].strip().lower(): row for row in rows}
        by_id = {str(row["id"]): row["name"] for row in rows}
        return by_lower_name, by_id

    return cached_call(supabase, cache_key, _load)


def list_dishes(supabase: Any, kitchen_id: str) -> list[dict[str, Any]]:
    cache_key = f"k:{kitchen_id or 'legacy'}:dishes_list"

    def _load() -> list[dict[str, Any]]:
        q = apply_kitchen_scope(
            supabase.table("dishes").select("id, name, is_custom"),
            kitchen_id,
        )
        res = q.order("name").execute()
        return [
            {
                "id": str(r["id"]),
                "name": r["name"],
                "is_custom": bool(r["is_custom"]),
            }
            for r in (res.data or [])
        ]

    return cached_call(supabase, cache_key, _load)


def create_or_get_dish(
    supabase: Any,
    name: str,
    kitchen_id: str,
    created_by: str | None = None,
    is_custom: bool = True,
) -> dict[str, Any]:
    cleaned = name.strip()
    by_lower_name, _ = _dish_maps(supabase, kitchen_id)
    existing = by_lower_name.get(cleaned.lower())
    if existing:
        return {
            "id": str(existing["id"]),
            "name": existing["name"],
            "is_custom": bool(existing["is_custom"]),
        }

    insert_res = (
        supabase.table("dishes")
        .insert(
            with_kitchen_payload(
                {
                    "name": cleaned,
                    "is_custom": is_custom,
                    "created_by": created_by,
                },
                kitchen_id,
            )
        )
        .execute()
    )
    row = (insert_res.data or [])[0]
    clear_data_cache(supabase, kitchen_id or None)
    return {
        "id": str(row["id"]),
        "name": row["name"],
        "is_custom": bool(row["is_custom"]),
    }


def _serialize_entry(row: dict[str, Any], dishes_by_id: dict[str, str]) -> dict[str, Any]:
    prep = float(row["quantity_prepared"])
    cons = float(row["quantity_consumed"])
    leftover = (
        float(row["leftover"])
        if row.get("leftover") is not None
        else round(max(0.0, prep - cons), 2)
    )
    return {
        "id": str(row["id"]),
        "batch_id": str(row["batch_id"]),
        "entry_date": str(row["entry_date"])[:10],
        "meal_type": row["meal_type"],
        "dish": dishes_by_id.get(str(row["dish_id"]), row.get("dish", "Unknown")),
        "quantity_prepared": prep,
        "quantity_consumed": cons,
        "leftover": leftover,
        "waste_reason": row["waste_reason"],
        "special_event": bool(row["special_event"]),
        "notes": row.get("notes") or "",
        "created_by": str(row["created_by"]) if row.get("created_by") else None,
        "created_at": row["created_at"],
    }


def _maybe_retrain(supabase: Any, kitchen_id: str, new_count: int) -> None:
    threshold = get_settings().retrain_every_n_entries
    if threshold <= 0:
        return
    try:
        q = apply_kitchen_scope(
            supabase.table("food_entries").select("id", count="exact"),
            kitchen_id,
        )
        count_res = q.limit(1).execute()
        total = int(count_res.count or 0)
        prev_bucket = max(0, total - new_count) // threshold
        curr_bucket = total // threshold
        if curr_bucket > prev_bucket and total >= 20:
            app_settings = get_app_settings(supabase, kitchen_id)
            train_and_record(
                supabase,
                kitchen_id=kitchen_id,
                kg_per_meal=app_settings["kg_per_meal"],
            )
    except Exception:
        pass


def create_batch_entries(
    supabase: Any,
    entries: list[EntryCreate],
    current_user: CurrentUser,
) -> dict[str, Any]:
    if not entries:
        raise AppError(
            status_code=422,
            detail="Select at least one dish before saving.",
            code="validation_error",
            field="entries",
        )

    kitchen_id = current_user.kitchen_id
    by_lower_name, by_id = _dish_maps(supabase, kitchen_id)
    by_id = dict(by_id)

    seen_keys: dict[tuple[str, str, str], int] = {}
    for idx, item in enumerate(entries):
        key = (item.entry_date.isoformat(), item.meal_type, item.dish.strip().lower())
        if key in seen_keys:
            raise AppError(
                status_code=409,
                detail=f"{item.dish} is listed more than once for {item.meal_type} on {format_dd_mm_yyyy(item.entry_date)}.",
                code="duplicate_entry",
                field="dish",
                index=idx,
            )
        seen_keys[key] = idx

    existing_dish_ids_to_check: list[tuple[int, EntryCreate, str]] = []
    for idx, item in enumerate(entries):
        existing_dish = by_lower_name.get(item.dish.strip().lower())
        if existing_dish:
            existing_dish_ids_to_check.append((idx, item, str(existing_dish["id"])))

    if existing_dish_ids_to_check:
        dates_to_check = list(
            {item.entry_date.isoformat() for _, item, _ in existing_dish_ids_to_check}
        )
        existing_res = (
            apply_kitchen_scope(
                supabase.table("food_entries").select("entry_date, meal_type, dish_id"),
                kitchen_id,
            )
            .in_("entry_date", dates_to_check)
            .execute()
        )
        existing_set = {
            (str(r["entry_date"])[:10], r["meal_type"], str(r["dish_id"]))
            for r in (existing_res.data or [])
        }
        for idx, item, dish_id in existing_dish_ids_to_check:
            db_key = (item.entry_date.isoformat(), item.meal_type, dish_id)
            if db_key in existing_set:
                raise AppError(
                    status_code=409,
                    detail=f"{item.dish} is already logged for {item.meal_type} on {format_dd_mm_yyyy(item.entry_date)}. Edit it instead.",
                    code="duplicate_entry",
                    field="dish",
                    index=idx,
                )

    batch_id = str(uuid4())
    rows_to_insert: list[dict[str, Any]] = []
    for item in entries:
        dish_rec = create_or_get_dish(
            supabase,
            item.dish,
            kitchen_id=kitchen_id,
            created_by=current_user.id,
            is_custom=True,
        )
        by_id[dish_rec["id"]] = dish_rec["name"]
        leftover = round(item.quantity_prepared - item.quantity_consumed, 2)
        reason = "None" if leftover == 0 else item.waste_reason

        rows_to_insert.append(
            with_kitchen_payload(
                {
                    "batch_id": batch_id,
                    "entry_date": item.entry_date.isoformat(),
                    "meal_type": item.meal_type,
                    "dish_id": dish_rec["id"],
                    "quantity_prepared": round(item.quantity_prepared, 2),
                    "quantity_consumed": round(item.quantity_consumed, 2),
                    "waste_reason": reason,
                    "special_event": item.special_event,
                    "notes": item.notes.strip(),
                    "created_by": current_user.id,
                },
                kitchen_id,
            )
        )

    insert_res = supabase.table("food_entries").insert(rows_to_insert).execute()
    inserted_rows = insert_res.data or []
    serialized = [_serialize_entry(r, by_id) for r in inserted_rows]

    clear_data_cache(supabase, kitchen_id or None)
    _maybe_retrain(supabase, kitchen_id, len(serialized))

    return {
        "batch_id": batch_id,
        "count": len(serialized),
        "entries": serialized,
    }


def list_entries(
    supabase: Any,
    kitchen_id: str,
    from_date: date | None = None,
    to_date: date | None = None,
    meal_type: str | None = None,
    dish: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> dict[str, Any]:
    by_lower_name, by_id = _dish_maps(supabase, kitchen_id)
    query = apply_kitchen_scope(
        supabase.table("food_entries").select(ENTRY_SELECT_COLS, count="exact"),
        kitchen_id,
    )

    if from_date:
        query = query.gte("entry_date", from_date.isoformat())
    if to_date:
        query = query.lte("entry_date", to_date.isoformat())
    if meal_type:
        query = query.eq("meal_type", meal_type)
    if dish:
        matched = by_lower_name.get(dish.strip().lower())
        if not matched:
            return {"items": [], "total": 0}
        query = query.eq("dish_id", str(matched["id"]))

    start = (page - 1) * page_size
    end = start + page_size - 1
    res = (
        query.order("entry_date", desc=True)
        .order("created_at", desc=True)
        .range(start, end)
        .execute()
    )
    rows = res.data or []
    total = int(res.count if res.count is not None else len(rows))
    return {
        "items": [_serialize_entry(r, by_id) for r in rows],
        "total": total,
    }


def list_grouped_entries(
    supabase: Any,
    kitchen_id: str,
    from_date: date | None = None,
    to_date: date | None = None,
) -> list[dict[str, Any]]:
    effective_from = from_date or (today_in_tz() - timedelta(days=30))
    cache_key = (
        f"k:{kitchen_id or 'legacy'}:entries_grouped:{effective_from.isoformat()}:{to_date.isoformat() if to_date else ''}"
    )

    def _load() -> list[dict[str, Any]]:
        results = run_concurrently(
            {
                "dishes": lambda: _dish_maps(supabase, kitchen_id),
                "rows": lambda: fetch_all_rows(
                    supabase,
                    "food_entries",
                    select=ENTRY_SELECT_COLS,
                    order_col="entry_date",
                    desc=True,
                    secondary_order_col="created_at",
                    secondary_desc=True,
                    gte_col="entry_date",
                    gte_val=effective_from.isoformat(),
                    lte_col="entry_date" if to_date else None,
                    lte_val=to_date.isoformat() if to_date else None,
                    eq_filters={"kitchen_id": kitchen_id},
                ),
            }
        )
        _, by_id = results["dishes"]
        rows = results["rows"]

        groups: dict[tuple[str, str], dict[str, Any]] = {}
        meal_order = {"Dinner": 0, "Lunch": 1, "Snacks": 2, "Breakfast": 3}

        for r in rows:
            entry = _serialize_entry(r, by_id)
            key = (entry["entry_date"], entry["meal_type"])
            if key not in groups:
                groups[key] = {
                    "entry_date": entry["entry_date"],
                    "meal_type": entry["meal_type"],
                    "special_event": entry["special_event"],
                    "totals": {"prepared": 0.0, "consumed": 0.0, "leftover": 0.0},
                    "items": [],
                }
            grp = groups[key]
            grp["items"].append(entry)
            grp["special_event"] = grp["special_event"] or entry["special_event"]
            grp["totals"]["prepared"] = round(
                grp["totals"]["prepared"] + entry["quantity_prepared"], 2
            )
            grp["totals"]["consumed"] = round(
                grp["totals"]["consumed"] + entry["quantity_consumed"], 2
            )
            grp["totals"]["leftover"] = round(
                grp["totals"]["leftover"] + entry["leftover"], 2
            )

        return sorted(
            groups.values(),
            key=lambda g: (g["entry_date"], -meal_order.get(g["meal_type"], 9)),
            reverse=True,
        )

    return cached_call(supabase, cache_key, _load)


def update_entry(
    supabase: Any,
    entry_id: str,
    patch: EntryCreate,
    current_user: CurrentUser,
) -> dict[str, Any]:
    kitchen_id = current_user.kitchen_id
    existing_res = (
        apply_kitchen_scope(
            supabase.table("food_entries").select("id, created_by").eq("id", entry_id),
            kitchen_id,
        )
        .limit(1)
        .execute()
    )
    rows = existing_res.data or []
    if not rows:
        raise AppError(status_code=404, detail="Food log entry not found.", code="not_found")

    existing = rows[0]
    if current_user.role != "manager" and str(existing.get("created_by")) != current_user.id:
        raise AppError(
            status_code=403,
            detail="Staff members can only edit their own entries.",
            code="forbidden",
        )

    dish_rec = create_or_get_dish(
        supabase,
        patch.dish,
        kitchen_id=kitchen_id,
        created_by=current_user.id,
        is_custom=True,
    )

    dup_res = (
        apply_kitchen_scope(
            supabase.table("food_entries").select("id"),
            kitchen_id,
        )
        .eq("entry_date", patch.entry_date.isoformat())
        .eq("meal_type", patch.meal_type)
        .eq("dish_id", dish_rec["id"])
        .neq("id", entry_id)
        .execute()
    )
    if dup_res.data:
        raise AppError(
            status_code=409,
            detail=f"{patch.dish} is already logged for {patch.meal_type} on {format_dd_mm_yyyy(patch.entry_date)}. Edit it instead.",
            code="duplicate_entry",
            field="dish",
        )

    leftover = round(patch.quantity_prepared - patch.quantity_consumed, 2)
    reason = "None" if leftover == 0 else patch.waste_reason

    upd_res = (
        apply_kitchen_scope(
            supabase.table("food_entries")
            .update(
                {
                    "entry_date": patch.entry_date.isoformat(),
                    "meal_type": patch.meal_type,
                    "dish_id": dish_rec["id"],
                    "quantity_prepared": round(patch.quantity_prepared, 2),
                    "quantity_consumed": round(patch.quantity_consumed, 2),
                    "waste_reason": reason,
                    "special_event": patch.special_event,
                    "notes": patch.notes.strip(),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            .eq("id", entry_id),
            kitchen_id,
        )
        .execute()
    )
    clear_data_cache(supabase, kitchen_id or None)
    _, by_id = _dish_maps(supabase, kitchen_id)
    return _serialize_entry((upd_res.data or [])[0], by_id)


def delete_entry(
    supabase: Any,
    entry_id: str,
    current_user: CurrentUser,
) -> None:
    kitchen_id = current_user.kitchen_id
    existing_res = (
        apply_kitchen_scope(
            supabase.table("food_entries").select("id, created_by").eq("id", entry_id),
            kitchen_id,
        )
        .limit(1)
        .execute()
    )
    rows = existing_res.data or []
    if not rows:
        raise AppError(status_code=404, detail="Food log entry not found.", code="not_found")

    existing = rows[0]
    if current_user.role != "manager" and str(existing.get("created_by")) != current_user.id:
        raise AppError(
            status_code=403,
            detail="Staff members can only delete their own entries.",
            code="forbidden",
        )

    apply_kitchen_scope(
        supabase.table("food_entries").delete().eq("id", entry_id),
        kitchen_id,
    ).execute()
    clear_data_cache(supabase, kitchen_id or None)
