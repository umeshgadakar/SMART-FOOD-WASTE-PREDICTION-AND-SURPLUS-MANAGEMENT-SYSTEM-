from fastapi.testclient import TestClient

from tests.conftest import FakeSupabaseClient


def test_batch_insert_succeeds_with_single_batch_id(
    staff_client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    res = staff_client.post(
        "/api/v1/entries/batch",
        json={
            "entries": [
                {
                    "entryDate": "2026-12-09",
                    "mealType": "Lunch",
                    "dish": "Steamed Rice",
                    "quantityPrepared": 30,
                    "quantityConsumed": 27,
                    "wasteReason": "Overcooked",
                    "specialEvent": False,
                    "notes": "Normal service",
                },
                {
                    "entryDate": "2026-12-09",
                    "mealType": "Lunch",
                    "dish": "Bisibelebath",
                    "quantityPrepared": 18,
                    "quantityConsumed": 18,
                    "wasteReason": "None",
                    "specialEvent": False,
                    "notes": "Normal service",
                },
            ]
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["count"] == 2
    assert len(body["entries"]) == 2
    assert body["entries"][0]["batchId"] == body["batchId"]
    assert body["entries"][1]["batchId"] == body["batchId"]
    # Custom dish created automatically
    assert any(d["name"] == "Bisibelebath" for d in fake_db.store["dishes"])


def test_batch_atomicity_rejects_whole_batch_on_row_error(
    staff_client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    res = staff_client.post(
        "/api/v1/entries/batch",
        json={
            "entries": [
                {
                    "entryDate": "2026-12-09",
                    "mealType": "Dinner",
                    "dish": "Chapati",
                    "quantityPrepared": 20,
                    "quantityConsumed": 18,
                    "wasteReason": "Overcooked",
                },
                {
                    "entryDate": "2026-12-09",
                    "mealType": "Dinner",
                    "dish": "Sambar",
                    "quantityPrepared": 12,
                    "quantityConsumed": 15,  # Invalid: consumed > prepared
                    "wasteReason": "Overcooked",
                },
            ]
        },
    )
    assert res.status_code == 422
    body = res.json()
    assert body["index"] == 1
    assert len(fake_db.store["food_entries"]) == 0


def test_batch_atomicity_rejects_whole_batch_on_duplicate_row(
    staff_client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    # Pre-log Steamed Rice for Lunch
    staff_client.post(
        "/api/v1/entries",
        json={
            "entryDate": "2026-12-09",
            "mealType": "Lunch",
            "dish": "Steamed Rice",
            "quantityPrepared": 25,
            "quantityConsumed": 24,
            "wasteReason": "Overcooked",
        },
    )
    before_count = len(fake_db.store["food_entries"])

    res = staff_client.post(
        "/api/v1/entries/batch",
        json={
            "entries": [
                {
                    "entryDate": "2026-12-09",
                    "mealType": "Lunch",
                    "dish": "Chapati",
                    "quantityPrepared": 15,
                    "quantityConsumed": 14,
                    "wasteReason": "Overcooked",
                },
                {
                    "entryDate": "2026-12-09",
                    "mealType": "Lunch",
                    "dish": "Steamed Rice",
                    "quantityPrepared": 25,
                    "quantityConsumed": 23,
                    "wasteReason": "Overcooked",
                },
            ]
        },
    )
    assert res.status_code == 409
    assert res.json()["index"] == 1
    # Neither Chapati nor duplicate Steamed Rice was inserted
    assert len(fake_db.store["food_entries"]) == before_count
