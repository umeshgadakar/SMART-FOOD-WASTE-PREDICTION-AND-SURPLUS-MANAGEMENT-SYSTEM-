from copy import deepcopy
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.security import CurrentUser, get_current_user
from app.db.supabase_client import get_supabase
from app.main import app


class FakeResponse:
    def __init__(self, data: Any, count: int | None = None) -> None:
        self.data = data
        self.count = count


class FakeQuery:
    def __init__(self, store: dict[str, list[dict[str, Any]]], table_name: str) -> None:
        self.store = store
        self.table_name = table_name
        self._op = "select"
        self._filters: list[Any] = []
        self._payload: Any = None
        self._on_conflict: str | None = None
        self._orders: list[tuple[str, bool]] = []
        self._limit: int | None = None
        self._range: tuple[int, int] | None = None
        self._count: str | None = None

    def select(self, _cols: str = "*", count: str | None = None) -> "FakeQuery":
        self._op = "select"
        self._count = count
        return self

    def insert(self, payload: Any) -> "FakeQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def upsert(self, payload: Any, on_conflict: str | None = None) -> "FakeQuery":
        self._op = "upsert"
        self._payload = payload
        self._on_conflict = on_conflict
        return self

    def update(self, payload: dict[str, Any]) -> "FakeQuery":
        self._op = "update"
        self._payload = payload
        return self

    def delete(self) -> "FakeQuery":
        self._op = "delete"
        return self

    def eq(self, col: str, val: Any) -> "FakeQuery":
        self._filters.append(lambda r: str(r.get(col)) == str(val))
        return self

    def neq(self, col: str, val: Any) -> "FakeQuery":
        self._filters.append(lambda r: str(r.get(col)) != str(val))
        return self

    def gte(self, col: str, val: Any) -> "FakeQuery":
        self._filters.append(lambda r: str(r.get(col)) >= str(val))
        return self

    def lte(self, col: str, val: Any) -> "FakeQuery":
        self._filters.append(lambda r: str(r.get(col)) <= str(val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "FakeQuery":
        str_vals = {str(v) for v in vals}
        self._filters.append(lambda r: str(r.get(col)) in str_vals)
        return self

    def order(self, col: str, desc: bool = False) -> "FakeQuery":
        self._orders.append((col, desc))
        return self

    def limit(self, n: int) -> "FakeQuery":
        self._limit = n
        return self

    def range(self, start: int, end: int) -> "FakeQuery":
        self._range = (start, end)
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        return all(fn(row) for fn in self._filters)

    def execute(self) -> FakeResponse:
        rows = self.store.setdefault(self.table_name, [])

        if self._op == "select":
            matched = [deepcopy(r) for r in rows if self._matches(r)]
            for col, desc in reversed(self._orders):
                matched.sort(key=lambda r: str(r.get(col, "")), reverse=desc)
            total = len(matched)
            if self._range is not None:
                s, e = self._range
                matched = matched[s : e + 1]
            if self._limit is not None:
                matched = matched[: self._limit]
            return FakeResponse(matched, count=total if self._count == "exact" else None)

        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            created = []
            for item in items:
                rec = deepcopy(item)
                if self.table_name != "app_settings" and "id" not in rec:
                    rec["id"] = str(uuid4())
                if "created_at" not in rec:
                    rec["created_at"] = datetime.now(timezone.utc).isoformat()
                if self.table_name == "food_entries":
                    rec["leftover"] = round(
                        float(rec["quantity_prepared"]) - float(rec["quantity_consumed"]), 2
                    )
                rows.append(rec)
                created.append(deepcopy(rec))
            return FakeResponse(created)

        if self._op == "upsert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            conflict_cols = [c.strip() for c in (self._on_conflict or "id").split(",") if c.strip()]
            out = []
            for item in items:
                rec = deepcopy(item)
                idx = next(
                    (
                        i
                        for i, existing in enumerate(rows)
                        if all(existing.get(col) == rec.get(col) for col in conflict_cols)
                    ),
                    None,
                )
                if idx is not None:
                    rows[idx].update(rec)
                    out.append(deepcopy(rows[idx]))
                else:
                    if self.table_name != "app_settings" and "id" not in rec:
                        rec["id"] = str(uuid4())
                    if "created_at" not in rec:
                        rec["created_at"] = datetime.now(timezone.utc).isoformat()
                    rows.append(rec)
                    out.append(deepcopy(rec))
            return FakeResponse(out)

        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(deepcopy(self._payload))
                    if self.table_name == "food_entries":
                        r["leftover"] = round(
                            float(r["quantity_prepared"]) - float(r["quantity_consumed"]), 2
                        )
                    updated.append(deepcopy(r))
            return FakeResponse(updated)

        if self._op == "delete":
            kept = []
            deleted = []
            for r in rows:
                if self._matches(r):
                    deleted.append(deepcopy(r))
                else:
                    kept.append(r)
            self.store[self.table_name] = kept
            return FakeResponse(deleted)

        return FakeResponse([])


class FakeSupabaseClient:
    def __init__(self) -> None:
        self.store: dict[str, list[dict[str, Any]]] = {
            "kitchens": [
                {
                    "id": "kitchen-1",
                    "name": "North Campus Hostel",
                    "join_code": "NCH101",
                    "alert_threshold_days": 3,
                    "kg_per_meal": 0.45,
                    "fallback_price": 60.0,
                    "baseline_waste_rate": 0.14,
                    "created_at": "2026-01-01T00:00:00Z",
                }
            ],
            "profiles": [
                {
                    "id": "staff-1",
                    "full_name": "Aarav Sharma",
                    "role": "staff",
                    "kitchen_id": "kitchen-1",
                    "created_at": "2026-01-01T00:00:00Z",
                },
                {
                    "id": "mgr-1",
                    "full_name": "Priya Nair",
                    "role": "manager",
                    "kitchen_id": "kitchen-1",
                    "created_at": "2026-01-01T00:00:00Z",
                },
            ],
            "dishes": [
                {"id": "dish-rice", "kitchen_id": "kitchen-1", "name": "Steamed Rice", "is_custom": False},
                {"id": "dish-sambar", "kitchen_id": "kitchen-1", "name": "Sambar", "is_custom": False},
                {"id": "dish-chapati", "kitchen_id": "kitchen-1", "name": "Chapati", "is_custom": False},
            ],
            "food_entries": [],
            "inventory_items": [],
            "item_prices": [
                {"kitchen_id": "kitchen-1", "item_name": "Steamed Rice", "price_per_kg": 55.0},
                {"kitchen_id": "kitchen-1", "item_name": "Sambar", "price_per_kg": 75.0},
            ],
            "app_settings": [
                {
                    "id": 1,
                    "alert_threshold_days": 3,
                    "kg_per_meal": 0.45,
                    "default_price_per_kg": 60.0,
                    "baseline_waste_rate": 0.14,
                }
            ],
            "prediction_logs": [],
            "model_runs": [],
        }

    def table(self, name: str) -> FakeQuery:
        return FakeQuery(self.store, name)


@pytest.fixture()
def fake_db() -> FakeSupabaseClient:
    return FakeSupabaseClient()


@pytest.fixture()
def staff_user() -> CurrentUser:
    return CurrentUser(
        id="staff-1",
        full_name="Aarav Sharma",
        role="staff",
        kitchen_id="kitchen-1",
        kitchen_name="North Campus Hostel",
        join_code=None,
    )


@pytest.fixture()
def manager_user() -> CurrentUser:
    return CurrentUser(
        id="mgr-1",
        full_name="Priya Nair",
        role="manager",
        kitchen_id="kitchen-1",
        kitchen_name="North Campus Hostel",
        join_code="NCH101",
    )


@pytest.fixture()
def staff_client(fake_db: FakeSupabaseClient, staff_user: CurrentUser) -> TestClient:
    app.dependency_overrides[get_supabase] = lambda: fake_db
    app.dependency_overrides[get_current_user] = lambda: staff_user
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


@pytest.fixture()
def manager_client(fake_db: FakeSupabaseClient, manager_user: CurrentUser) -> TestClient:
    app.dependency_overrides[get_supabase] = lambda: fake_db
    app.dependency_overrides[get_current_user] = lambda: manager_user
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
