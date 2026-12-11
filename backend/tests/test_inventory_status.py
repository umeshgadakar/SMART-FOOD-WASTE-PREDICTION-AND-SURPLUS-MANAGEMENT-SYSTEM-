from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.core.config import today_in_tz
from app.services.inventory_service import compute_inventory_status


def test_compute_inventory_status_boundaries() -> None:
    ref = date(2026, 12, 10)
    threshold = 3

    assert compute_inventory_status(date(2026, 12, 9), threshold, ref) == (-1, "expired")
    assert compute_inventory_status(date(2026, 12, 10), threshold, ref) == (0, "expired")
    assert compute_inventory_status(date(2026, 12, 11), threshold, ref) == (1, "useSoon")
    assert compute_inventory_status(date(2026, 12, 12), threshold, ref) == (2, "useSoon")
    assert compute_inventory_status(date(2026, 12, 13), threshold, ref) == (3, "fresh")


def test_inventory_rejects_expiry_before_added(staff_client: TestClient) -> None:
    today = today_in_tz()
    res = staff_client.post(
        "/api/v1/inventory",
        json={
            "itemName": "Milk",
            "quantity": 10,
            "unit": "liters",
            "dateAdded": today.isoformat(),
            "expiryDate": (today - timedelta(days=1)).isoformat(),
        },
    )
    assert res.status_code == 422
    assert res.json()["code"] == "validation_error"


def test_inventory_alerts_count_matches_use_soon_and_expired(
    staff_client: TestClient,
) -> None:
    today = today_in_tz()
    items = [
        ("Paneer", 5, today - timedelta(days=2), today),              # expired (0d)
        ("Tomatoes", 10, today - timedelta(days=2), today + timedelta(days=2)),  # useSoon (2d < 3)
        ("Rice", 50, today - timedelta(days=2), today + timedelta(days=10)),     # fresh (10d >= 3)
    ]
    for name, qty, added, exp in items:
        r = staff_client.post(
            "/api/v1/inventory",
            json={
                "itemName": name,
                "quantity": qty,
                "unit": "kg",
                "dateAdded": added.isoformat(),
                "expiryDate": exp.isoformat(),
            },
        )
        assert r.status_code == 201

    alerts_res = staff_client.get("/api/v1/inventory/alerts")
    assert alerts_res.status_code == 200
    body = alerts_res.json()
    assert body["count"] == 2
    assert [i["status"] for i in body["items"]] == ["expired", "useSoon"]
