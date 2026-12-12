from fastapi.testclient import TestClient

from tests.conftest import FakeSupabaseClient


def test_reject_negative_prepared_quantity(staff_client: TestClient) -> None:
    res = staff_client.post(
        "/api/v1/entries",
        json={
            "entryDate": "2026-12-09",
            "mealType": "Lunch",
            "dish": "Steamed Rice",
            "quantityPrepared": -5,
            "quantityConsumed": 0,
            "wasteReason": "None",
        },
    )
    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "validation_error"
    assert body["field"] == "quantityPrepared"


def test_reject_consumed_greater_than_prepared(staff_client: TestClient) -> None:
    res = staff_client.post(
        "/api/v1/entries",
        json={
            "entryDate": "2026-12-09",
            "mealType": "Lunch",
            "dish": "Steamed Rice",
            "quantityPrepared": 10,
            "quantityConsumed": 12.5,
            "wasteReason": "Overcooked",
        },
    )
    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "validation_error"
    assert "Consumed cannot be greater than prepared" in body["detail"]


def test_zero_leftover_defaults_waste_reason_to_none(staff_client: TestClient) -> None:
    res = staff_client.post(
        "/api/v1/entries",
        json={
            "entryDate": "2026-12-09",
            "mealType": "Breakfast",
            "dish": "Steamed Rice",
            "quantityPrepared": 15,
            "quantityConsumed": 15,
            "wasteReason": "Overcooked",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["leftover"] == 0.0
    assert body["wasteReason"] == "None"


def test_reject_duplicate_dish_same_date_and_meal(staff_client: TestClient) -> None:
    payload = {
        "entryDate": "2026-12-09",
        "mealType": "Lunch",
        "dish": "Steamed Rice",
        "quantityPrepared": 25,
        "quantityConsumed": 22,
        "wasteReason": "Overcooked",
    }
    first = staff_client.post("/api/v1/entries", json=payload)
    assert first.status_code == 201

    second = staff_client.post("/api/v1/entries", json=payload)
    assert second.status_code == 409
    body = second.json()
    assert body["code"] == "duplicate_entry"
    assert "Steamed Rice is already logged for Lunch on 09-12-2026" in body["detail"]


def test_staff_cannot_delete_other_users_entry(
    staff_client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    fake_db.store["food_entries"].append(
        {
            "id": "entry-other",
            "kitchen_id": "kitchen-1",
            "batch_id": "batch-1",
            "entry_date": "2026-12-08",
            "meal_type": "Dinner",
            "dish_id": "dish-sambar",
            "quantity_prepared": 20.0,
            "quantity_consumed": 18.0,
            "leftover": 2.0,
            "waste_reason": "Low Attendance",
            "special_event": False,
            "notes": "",
            "created_by": "mgr-1",
            "created_at": "2026-12-08T12:00:00Z",
        }
    )
    res = staff_client.delete("/api/v1/entries/entry-other")
    assert res.status_code == 403
    assert res.json()["code"] == "forbidden"
