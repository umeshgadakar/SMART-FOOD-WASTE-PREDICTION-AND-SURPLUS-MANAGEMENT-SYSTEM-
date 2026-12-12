"""Seed Supabase with demo users, 90 days of meal history, inventory, prices, and initial ML model.

Run from backend/ directory:
    python -m scripts.seed
"""

from datetime import timedelta
import random
from typing import Any
from uuid import uuid4

from dotenv import load_dotenv

load_dotenv()

from app.core.config import today_in_tz  # noqa: E402
from app.db.supabase_client import get_supabase  # noqa: E402
from app.ml.train import train_and_record  # noqa: E402

DISH_PRICES_INR = {
    "Steamed Rice": 55.0,
    "Sambar": 75.0,
    "Rasam": 50.0,
    "Chapati": 45.0,
    "Dal Tadka": 95.0,
    "Mixed Veg Curry": 120.0,
    "Curd Rice": 72.0,
    "Idli": 70.0,
    "Dosa": 105.0,
    "Upma": 65.0,
    "Poha": 62.0,
    "Paneer Curry": 235.0,
    "Egg Curry": 165.0,
    "Pulao": 150.0,
    "Curd": 68.0,
    "Payasam": 140.0,
}

MEAL_MENUS = {
    "Breakfast": ["Idli", "Dosa", "Upma", "Poha", "Sambar", "Curd"],
    "Lunch": [
        "Steamed Rice",
        "Sambar",
        "Rasam",
        "Chapati",
        "Dal Tadka",
        "Mixed Veg Curry",
        "Curd Rice",
        "Curd",
        "Payasam",
    ],
    "Dinner": [
        "Chapati",
        "Steamed Rice",
        "Dal Tadka",
        "Paneer Curry",
        "Egg Curry",
        "Pulao",
        "Mixed Veg Curry",
        "Curd",
    ],
}

DEMO_USERS = [
    {
        "email": "staff@freshplate.in",
        "password": "password123",
        "full_name": "Aarav Sharma",
        "role": "staff",
        "kitchen_name": "North Campus Hostel",
    },
    {
        "email": "manager@freshplate.in",
        "password": "password123",
        "full_name": "Priya Nair",
        "role": "manager",
        "kitchen_name": "North Campus Hostel",
    },
]


def _ensure_kitchen(supabase: Any) -> dict[str, Any]:
    """Ensure the North Campus Hostel demo kitchen exists and return it."""
    existing = (
        supabase.table("kitchens")
        .select("id, name, join_code")
        .eq("name", "North Campus Hostel")
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing:
        k_id = str(existing[0]["id"])
        supabase.table("kitchens").update(
            {
                "alert_threshold_days": 3,
                "kg_per_meal": 0.45,
                "fallback_price": 60.0,
                "baseline_waste_rate": 0.14,
            }
        ).eq("id", k_id).execute()
        return existing[0]

    created = (
        supabase.table("kitchens")
        .insert(
            {
                "name": "North Campus Hostel",
                "join_code": "NCH101",
                "alert_threshold_days": 3,
                "kg_per_meal": 0.45,
                "fallback_price": 60.0,
                "baseline_waste_rate": 0.14,
            }
        )
        .execute()
    )
    return (created.data or [])[0]


def _ensure_user(supabase: Any, spec: dict[str, str], kitchen_id: str) -> str:
    """Create or fetch Supabase Auth user and ensure matching profiles row."""
    existing_users = supabase.auth.admin.list_users()
    user_list = getattr(existing_users, "users", existing_users) or []
    user_id: str | None = None

    for u in user_list:
        if getattr(u, "email", "").lower() == spec["email"].lower():
            user_id = str(u.id)
            break

    if not user_id:
        created = supabase.auth.admin.create_user(
            {
                "email": spec["email"],
                "password": spec["password"],
                "email_confirm": True,
                "user_metadata": {
                    "full_name": spec["full_name"],
                    "role": spec["role"],
                },
                "app_metadata": {
                    "kitchen_id": kitchen_id,
                },
            }
        )
        user_id = str(created.user.id)

    supabase.table("profiles").upsert(
        {
            "id": user_id,
            "full_name": spec["full_name"],
            "role": spec["role"],
            "kitchen_id": kitchen_id,
        }
    ).execute()
    return user_id


def _seed_dishes_and_prices(supabase: Any, kitchen_id: str) -> dict[str, str]:
    existing_dishes = (
        supabase.table("dishes")
        .select("id, name")
        .eq("kitchen_id", kitchen_id)
        .execute()
        .data
        or []
    )
    existing_names = {r["name"].strip().lower() for r in existing_dishes}
    missing_dishes = [
        {"kitchen_id": kitchen_id, "name": name, "is_custom": False}
        for name in DISH_PRICES_INR
        if name.lower() not in existing_names
    ]
    if missing_dishes:
        supabase.table("dishes").insert(missing_dishes).execute()

    price_rows = [
        {"kitchen_id": kitchen_id, "item_name": name, "price_per_kg": price}
        for name, price in DISH_PRICES_INR.items()
    ]
    supabase.table("item_prices").upsert(
        price_rows, on_conflict="kitchen_id,item_name"
    ).execute()

    dishes_res = (
        supabase.table("dishes")
        .select("id, name")
        .eq("kitchen_id", kitchen_id)
        .execute()
    )
    return {r["name"]: str(r["id"]) for r in (dishes_res.data or [])}


def _seed_inventory(supabase: Any, kitchen_id: str, manager_id: str) -> None:
    today = today_in_tz()
    # 15 items; 7 items within threshold (< 3 days left, including expired/today)
    items = [
        ("Full Cream Milk", 24.0, "liters", -3, -1),
        ("Fresh Paneer", 9.5, "kg", -2, 0),
        ("Idli / Dosa Batter", 18.0, "kg", -2, 1),
        ("Coriander & Mint Leaves", 4.0, "kg", -1, 1),
        ("Fresh Tomatoes", 22.0, "kg", -3, 2),
        ("Curd / Yogurt Tubs", 14.0, "kg", -2, 2),
        ("Sweet Corn Kernels", 6.5, "kg", -2, 2),
        ("Cauliflower Florets", 15.0, "kg", -1, 4),
        ("Green Peas (Chilled)", 12.0, "kg", -2, 5),
        ("Unsalted Butter", 6.0, "kg", -3, 7),
        ("Agra Red Potatoes", 65.0, "kg", -5, 10),
        ("Nashik Onions", 55.0, "kg", -5, 12),
        ("Whole Wheat Atta", 95.0, "kg", -7, 14),
        ("Toor Dal", 48.0, "kg", -6, 14),
        ("Sona Masoori Rice", 140.0, "kg", -8, 14),
    ]

    supabase.table("inventory_items").delete().eq("kitchen_id", kitchen_id).execute()
    rows = [
        {
            "kitchen_id": kitchen_id,
            "item_name": name,
            "quantity": qty,
            "unit": unit,
            "date_added": (today + timedelta(days=added_off)).isoformat(),
            "expiry_date": (today + timedelta(days=exp_off)).isoformat(),
            "created_by": manager_id,
        }
        for name, qty, unit, added_off, exp_off in items
    ]
    supabase.table("inventory_items").insert(rows).execute()


def _seed_food_entries(
    supabase: Any,
    kitchen_id: str,
    dishes_by_name: dict[str, str],
    staff_id: str,
    manager_id: str,
) -> int:
    rng = random.Random(42)
    today = today_in_tz()
    start_date = today - timedelta(days=90)
    end_date = today - timedelta(days=1)

    # Clear existing entries only for this kitchen so seed can run idempotently
    supabase.table("food_entries").delete().eq("kitchen_id", kitchen_id).execute()

    entries_to_insert: list[dict[str, Any]] = []
    curr = start_date
    day_index = 0

    while curr <= end_date:
        is_weekend = curr.weekday() in (5, 6)
        is_special_event = day_index in (14, 33, 52, 71, 84)
        weekend_factor = 0.78 if is_weekend else 1.0
        event_factor = 1.22 if is_special_event else 1.0

        # Early 14 days had slightly higher baseline waste (~14%); recent days improved (~7-9%)
        efficiency_gain = max(0.0, (day_index - 14) / 76.0) * 0.055

        for meal_type, pool in MEAL_MENUS.items():
            batch_id = str(uuid4())
            num_dishes = rng.randint(4, min(6, len(pool)))
            chosen_dishes = rng.sample(pool, num_dishes)

            base_meal_prep = {"Breakfast": 14.0, "Lunch": 22.0, "Dinner": 18.0}[meal_type]

            for dish_name in chosen_dishes:
                prep = round(
                    base_meal_prep * weekend_factor * event_factor * rng.uniform(0.82, 1.22),
                    1,
                )

                # Make Rice & Paneer slightly higher waste on some days so insights trigger cleanly
                extra_surplus = 0.06 if dish_name in ("Steamed Rice", "Paneer Curry") else 0.0
                base_waste_pct = max(0.03, 0.125 + extra_surplus - efficiency_gain)
                if is_weekend:
                    base_waste_pct += 0.035

                waste_ratio = min(0.32, max(0.0, rng.gauss(base_waste_pct, 0.03)))
                leftover = round(prep * waste_ratio, 1)
                consumed = round(max(0.0, prep - leftover), 1)
                actual_left = round(prep - consumed, 1)

                if actual_left == 0:
                    reason = "None"
                elif is_weekend:
                    reason = rng.choice(["Low Attendance", "Overcooked", "Low Attendance"])
                elif is_special_event:
                    reason = rng.choice(["Overcooked", "Preparation Waste"])
                else:
                    reason = rng.choice(
                        ["Overcooked", "Low Attendance", "Spoiled", "Preparation Waste"]
                    )

                entries_to_insert.append(
                    {
                        "kitchen_id": kitchen_id,
                        "batch_id": batch_id,
                        "entry_date": curr.isoformat(),
                        "meal_type": meal_type,
                        "dish_id": dishes_by_name[dish_name],
                        "quantity_prepared": prep,
                        "quantity_consumed": consumed,
                        "waste_reason": reason,
                        "special_event": is_special_event,
                        "notes": (
                            "Campus cultural fest service"
                            if is_special_event
                            else ("Weekend hostel dip" if is_weekend else "Standard service")
                        ),
                        "created_by": staff_id if rng.random() < 0.8 else manager_id,
                    }
                )

        curr += timedelta(days=1)
        day_index += 1

    # Insert in chunks of 250 rows for reliable PostgREST batching
    chunk_size = 250
    for i in range(0, len(entries_to_insert), chunk_size):
        chunk = entries_to_insert[i : i + chunk_size]
        supabase.table("food_entries").insert(chunk).execute()

    return len(entries_to_insert)


def main() -> None:
    supabase = get_supabase()
    print("Seeding FreshPlate database...")

    kitchen = _ensure_kitchen(supabase)
    kitchen_id = str(kitchen["id"])
    staff_id = _ensure_user(supabase, DEMO_USERS[0], kitchen_id)
    manager_id = _ensure_user(supabase, DEMO_USERS[1], kitchen_id)
    dishes_by_name = _seed_dishes_and_prices(supabase, kitchen_id)
    _seed_inventory(supabase, kitchen_id, manager_id)
    inserted_entries = _seed_food_entries(
        supabase, kitchen_id, dishes_by_name, staff_id, manager_id
    )

    print(
        f"Seeded kitchen '{kitchen['name']}' (join code: {kitchen['join_code']}): "
        f"{len(dishes_by_name)} dishes, 15 inventory items, and {inserted_entries} food entries."
    )
    print("Training initial demand forecasting model...")
    metrics = train_and_record(supabase, kitchen_id=kitchen_id, kg_per_meal=0.45)
    print(
        f"Model trained: {metrics['model_name']} | MAE={metrics['mae']} (baseline {metrics['baseline_mae']}) "
        f"| RMSE={metrics['rmse']} (baseline {metrics['baseline_rmse']})"
    )
    print("\nDemo Credentials:")
    for u in DEMO_USERS:
        print(f"  [{u['role'].upper()}] email={u['email']} | password={u['password']} | name={u['full_name']}")


if __name__ == "__main__":
    main()
