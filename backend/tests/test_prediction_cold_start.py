from datetime import timedelta

from fastapi.testclient import TestClient

from app.core.config import today_in_tz
from tests.conftest import FakeSupabaseClient


def test_prediction_cold_start_fallback_under_14_days(
    staff_client: TestClient, fake_db: FakeSupabaseClient
) -> None:
    today = today_in_tz()
    # Add only 5 days of history (< 14 days threshold)
    for offset in range(1, 6):
        d = today - timedelta(days=offset)
        fake_db.store["food_entries"].append(
            {
                "id": f"seed-{offset}",
                "kitchen_id": "kitchen-1",
                "batch_id": f"b-{offset}",
                "entry_date": d.isoformat(),
                "meal_type": "Lunch",
                "dish_id": "dish-rice",
                "quantity_prepared": 50.0,
                "quantity_consumed": 45.0,  # 45 / 0.45 = 100 meals
                "leftover": 5.0,
                "waste_reason": "Overcooked",
                "special_event": False,
                "notes": "",
                "created_by": "staff-1",
                "created_at": d.isoformat(),
            }
        )

    tomorrow = today + timedelta(days=1)
    res = staff_client.post(
        "/api/v1/predict",
        json={"date": tomorrow.isoformat(), "mealType": "Lunch", "specialEvent": False},
    )
    assert res.status_code == 200
    body = res.json()

    assert body["confidence"]["level"] == "Low"
    assert body["modelVersion"] == "cold-start-ma-v1"
    assert body["predictedMeals"] == 100
    assert body["comparison"]["movingAverageMeals"] == 100
    assert body["recommendedQuantityKg"] == round(100 * 0.45 * 1.05, 1)
    assert sum(f["impactPercent"] for f in body["factors"]) == 100
    assert len(fake_db.store["prediction_logs"]) == 1
