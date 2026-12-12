from datetime import timedelta
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.cache import clear_auth_cache, clear_data_cache
from app.core.config import today_in_tz
from app.core.security import CurrentUser, get_current_user, load_user_with_kitchen
from app.db.supabase_client import get_supabase, get_supabase_admin
from app.main import app
from tests.conftest import FakeSupabaseClient


class FakeAdminAuthClient(FakeSupabaseClient):
    """Extends FakeSupabaseClient with minimal in-memory admin.create_user for signup tests."""

    def __init__(self) -> None:
        super().__init__()
        self._emails: set[str] = set()
        self.auth = SimpleNamespace(
            admin=SimpleNamespace(create_user=self._create_user)
        )

    def _create_user(self, attrs: dict[str, Any]) -> Any:
        email = attrs["email"].lower()
        if email in self._emails:
            raise Exception("User already registered")
        self._emails.add(email)
        return SimpleNamespace(user=SimpleNamespace(id=str(uuid4()), email=email))


def _with_user(db: FakeSupabaseClient, user: CurrentUser) -> None:
    app.dependency_overrides[get_supabase] = lambda: db
    app.dependency_overrides[get_supabase_admin] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user


def test_registration_and_multi_kitchen_isolation() -> None:
    clear_data_cache()
    clear_auth_cache()
    db = FakeAdminAuthClient()
    app.dependency_overrides[get_supabase] = lambda: db
    app.dependency_overrides[get_supabase_admin] = lambda: db

    try:
        with TestClient(app) as client:
            # 1. Manager A registers -> creates Kitchen "Hotel A" with auto join code
            mgr_a_res = client.post(
                "/api/v1/auth/register",
                json={
                    "fullName": "Manager A",
                    "email": "mgra@hotela.in",
                    "password": "password123",
                    "role": "manager",
                    "kitchenName": "Hotel A",
                },
            )
            assert mgr_a_res.status_code == 201, mgr_a_res.text
            mgr_a_body = mgr_a_res.json()
            assert mgr_a_body["kitchenName"] == "Hotel A"
            assert mgr_a_body["role"] == "manager"
            code_a = mgr_a_body["joinCode"]
            assert code_a and len(code_a) == 6
            kitchen_a_id = mgr_a_body["kitchenId"]

            # 2. Invalid join code is rejected for staff registration
            bad_staff_res = client.post(
                "/api/v1/auth/register",
                json={
                    "fullName": "Bad Staff",
                    "email": "badstaff@hotela.in",
                    "password": "password123",
                    "role": "staff",
                    "joinCode": "ZZZZZZ",
                },
            )
            assert bad_staff_res.status_code == 400
            assert bad_staff_res.json()["code"] == "invalid_join_code"
            assert bad_staff_res.json()["field"] == "joinCode"

            # 3. Staff A joins Hotel A with valid join code (case-insensitive)
            staff_a_res = client.post(
                "/api/v1/auth/register",
                json={
                    "fullName": "Staff A",
                    "email": "staffa@hotela.in",
                    "password": "password123",
                    "role": "staff",
                    "joinCode": code_a.lower(),
                },
            )
            assert staff_a_res.status_code == 201, staff_a_res.text
            staff_a_body = staff_a_res.json()
            assert staff_a_body["kitchenId"] == kitchen_a_id
            assert staff_a_body["kitchenName"] == "Hotel A"
            assert staff_a_body["joinCode"] is None  # hidden from staff

            # 4. Manager B creates Kitchen "Hotel B"
            mgr_b_res = client.post(
                "/api/v1/auth/register",
                json={
                    "fullName": "Manager B",
                    "email": "mgrb@hotelb.in",
                    "password": "password123",
                    "role": "manager",
                    "kitchenName": "Hotel B",
                },
            )
            assert mgr_b_res.status_code == 201, mgr_b_res.text
            mgr_b_body = mgr_b_res.json()
            kitchen_b_id = mgr_b_body["kitchenId"]
            assert kitchen_b_id != kitchen_a_id

            mgr_a_user = load_user_with_kitchen(db, mgr_a_body["id"])
            staff_a_user = load_user_with_kitchen(db, staff_a_body["id"])
            mgr_b_user = load_user_with_kitchen(db, mgr_b_body["id"])

            today = today_in_tz()
            tomorrow = today + timedelta(days=1)

            # 5. Staff A logs today's Lunch & adds inventory in Hotel A
            _with_user(db, staff_a_user)
            entry_res = client.post(
                "/api/v1/entries/batch",
                json={
                    "entries": [
                        {
                            "entryDate": today.isoformat(),
                            "mealType": "Lunch",
                            "dish": "Steamed Rice",
                            "quantityPrepared": 50,
                            "quantityConsumed": 45,
                            "wasteReason": "Overcooked",
                        }
                    ]
                },
            )
            assert entry_res.status_code == 201
            entry_id_a = entry_res.json()["entries"][0]["id"]

            inv_res = client.post(
                "/api/v1/inventory",
                json={
                    "itemName": "Hotel A Milk",
                    "quantity": 12,
                    "unit": "liters",
                    "dateAdded": today.isoformat(),
                    "expiryDate": (today + timedelta(days=1)).isoformat(),
                },
            )
            assert inv_res.status_code == 201
            inv_id_a = inv_res.json()["id"]

            staff_dash = client.get("/api/v1/dashboard/summary").json()
            staff_pred = client.post(
                "/api/v1/predict",
                json={"date": tomorrow.isoformat(), "mealType": "Lunch"},
            ).json()

            # 6. Manager A sees identical data and tomorrow prediction as Staff A
            _with_user(db, mgr_a_user)
            mgr_a_dash = client.get("/api/v1/dashboard/summary").json()
            mgr_a_pred = client.post(
                "/api/v1/predict",
                json={"date": tomorrow.isoformat(), "mealType": "Lunch"},
            ).json()
            assert mgr_a_dash == staff_dash
            assert (
                mgr_a_pred["predictedMeals"] == staff_pred["predictedMeals"]
            )
            assert len(client.get("/api/v1/entries/grouped").json()) == 1
            assert len(client.get("/api/v1/inventory").json()) == 1

            # 7. Manager B sees ZERO data from Hotel A across every endpoint
            _with_user(db, mgr_b_user)
            assert client.get("/api/v1/entries").json()["total"] == 0
            assert client.get("/api/v1/entries/grouped").json() == []
            assert client.get("/api/v1/inventory").json() == []
            assert client.get("/api/v1/inventory/alerts").json()["count"] == 0
            mgr_b_dash = client.get("/api/v1/dashboard/summary").json()
            assert mgr_b_dash["wasteTodayKg"] == 0.0
            assert mgr_b_dash["costLostThisWeekInr"] == 0.0
            assert mgr_b_dash["predictedDemandTomorrowMeals"] != staff_dash["predictedDemandTomorrowMeals"]
            assert client.get("/api/v1/analytics").json()["wasteTrend"] == []
            assert client.get("/api/v1/reports?type=waste").json()["rows"] == []

            # 8. Manager B cannot edit or delete Hotel A's entries or inventory
            assert (
                client.put(
                    f"/api/v1/entries/{entry_id_a}",
                    json={
                        "entryDate": today.isoformat(),
                        "mealType": "Lunch",
                        "dish": "Steamed Rice",
                        "quantityPrepared": 10,
                        "quantityConsumed": 10,
                    },
                ).status_code
                == 404
            )
            assert client.delete(f"/api/v1/entries/{entry_id_a}").status_code == 404
            assert client.delete(f"/api/v1/inventory/{inv_id_a}").status_code == 404

            # 9. Manager B CAN log Steamed Rice on the same date & meal (isolated uniqueness)
            mgr_b_entry = client.post(
                "/api/v1/entries",
                json={
                    "entryDate": today.isoformat(),
                    "mealType": "Lunch",
                    "dish": "Steamed Rice",
                    "quantityPrepared": 20,
                    "quantityConsumed": 18,
                    "wasteReason": "Low Attendance",
                },
            )
            assert mgr_b_entry.status_code == 201

            # 10. Staff A can update own fullName, NEVER role or kitchen
            _with_user(db, staff_a_user)
            prof_upd = client.put(
                "/api/v1/profile",
                json={
                    "fullName": "Staff A Updated",
                    "role": "manager",
                    "kitchenId": kitchen_b_id,
                    "kitchenName": "Hotel B",
                },
            )
            assert prof_upd.status_code == 200
            upd_body = prof_upd.json()
            assert upd_body["fullName"] == "Staff A Updated"
            assert upd_body["role"] == "staff"
            assert upd_body["kitchenId"] == kitchen_a_id
            assert upd_body["kitchenName"] == "Hotel A"

            # Staff A blocked from manager kitchen/team/settings endpoints
            assert client.put("/api/v1/kitchen", json={"name": "Hijacked"}).status_code == 403
            assert client.get("/api/v1/kitchen/team").status_code == 403
            assert client.post("/api/v1/kitchen/regenerate-code").status_code == 403

            # 11. Manager A can list team (only Hotel A), rename kitchen, and regenerate join code
            _with_user(db, mgr_a_user)
            team_res = client.get("/api/v1/kitchen/team")
            assert team_res.status_code == 200
            member_names = {m["fullName"] for m in team_res.json()["members"]}
            assert member_names == {"Manager A", "Staff A Updated"}

            regen_res = client.post("/api/v1/kitchen/regenerate-code")
            assert regen_res.status_code == 200
            new_code = regen_res.json()["joinCode"]
            assert new_code != code_a and len(new_code) == 6

            rename_res = client.put(
                "/api/v1/kitchen",
                json={"name": "Hotel A Grand Kitchen", "alertThresholdDays": 5},
            )
            assert rename_res.status_code == 200
            assert rename_res.json()["name"] == "Hotel A Grand Kitchen"

            # Old join code no longer works
            old_code_attempt = client.post(
                "/api/v1/auth/register",
                json={
                    "fullName": "Late Staff",
                    "email": "latestaff@hotela.in",
                    "password": "password123",
                    "role": "staff",
                    "joinCode": code_a,
                },
            )
            assert old_code_attempt.status_code == 400
            assert old_code_attempt.json()["code"] == "invalid_join_code"
    finally:
        app.dependency_overrides.clear()
        clear_data_cache()
        clear_auth_cache()
