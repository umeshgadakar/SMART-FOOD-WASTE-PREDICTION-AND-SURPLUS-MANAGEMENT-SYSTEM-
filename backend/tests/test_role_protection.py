from fastapi.testclient import TestClient

from app.main import app


def test_unauthenticated_request_returns_401() -> None:
    app.dependency_overrides.clear()
    with TestClient(app) as client:
        res = client.get("/api/v1/entries")
        assert res.status_code == 401
        assert res.json()["code"] == "unauthorized"


def test_staff_cannot_access_manager_routes(staff_client: TestClient) -> None:
    manager_routes = [
        ("GET", "/api/v1/analytics", None),
        ("GET", "/api/v1/reports?type=waste", None),
        ("GET", "/api/v1/reports/export?type=waste", None),
        (
            "PUT",
            "/api/v1/settings",
            {"alertThresholdDays": 3, "kgPerMeal": 0.45, "defaultPricePerKg": 60},
        ),
        (
            "PUT",
            "/api/v1/prices",
            [{"itemName": "Steamed Rice", "pricePerKg": 55}],
        ),
        ("POST", "/api/v1/model/retrain", None),
        ("PUT", "/api/v1/kitchen", {"name": "Tampered Kitchen"}),
        ("GET", "/api/v1/kitchen/team", None),
        ("POST", "/api/v1/kitchen/regenerate-code", None),
    ]
    for method, url, payload in manager_routes:
        res = staff_client.request(method, url, json=payload)
        assert res.status_code == 403, f"Expected 403 for {method} {url}, got {res.status_code}"
        assert res.json()["code"] == "forbidden"


def test_manager_can_access_manager_routes(manager_client: TestClient) -> None:
    assert manager_client.get("/api/v1/analytics").status_code == 200
    assert manager_client.get("/api/v1/reports?type=waste").status_code == 200
    export_res = manager_client.get("/api/v1/reports/export?type=waste")
    assert export_res.status_code == 200
    assert "text/csv" in export_res.headers["content-type"]

    settings_res = manager_client.put(
        "/api/v1/settings",
        json={"alertThresholdDays": 4, "kgPerMeal": 0.45, "defaultPricePerKg": 65},
    )
    assert settings_res.status_code == 200
    assert settings_res.json()["alertThresholdDays"] == 4
