"""End-to-end smoke test against the running FreshPlate FastAPI + Supabase backend.

Run from backend/ directory:
    python -m scripts.check_connection
"""

from datetime import date
import os
import sys

from dotenv import load_dotenv
import httpx

load_dotenv()

BASE_URL = os.getenv("CHECK_API_URL", "http://127.0.0.1:8000/api/v1").rstrip("/")
STAFF_EMAIL = os.getenv("DEMO_STAFF_EMAIL", "staff@freshplate.in")
STAFF_PASSWORD = os.getenv("DEMO_STAFF_PASSWORD", "password123")


def main() -> int:
    today_iso = date.today().isoformat()
    print(f"Checking FreshPlate API at {BASE_URL} ...")

    with httpx.Client(timeout=15.0) as client:
        # 1. Login as demo staff
        login_res = client.post(
            f"{BASE_URL}/auth/login",
            json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD},
        )
        if login_res.status_code != 200:
            print(f"[FAIL] Login failed ({login_res.status_code}): {login_res.text}")
            return 1

        login_data = login_res.json()
        token = login_data["accessToken"]
        user = login_data["user"]
        headers = {"Authorization": f"Bearer {token}"}
        print(f"[OK] Logged in as {user['fullName']} (role={user['role']})")

        # 2. Post a test entry through /entries/batch
        test_payload = {
            "entries": [
                {
                    "entryDate": today_iso,
                    "mealType": "Snacks",
                    "dish": "Poha",
                    "quantityPrepared": 12.0,
                    "quantityConsumed": 10.5,
                    "wasteReason": "Low Attendance",
                    "specialEvent": False,
                    "notes": "Connection check test entry",
                }
            ]
        }
        batch_res = client.post(
            f"{BASE_URL}/entries/batch",
            json=test_payload,
            headers=headers,
        )
        if batch_res.status_code != 201:
            print(f"[FAIL] POST /entries/batch failed ({batch_res.status_code}): {batch_res.text}")
            return 1

        batch_data = batch_res.json()
        created_entry = batch_data["entries"][0]
        entry_id = created_entry["id"]
        print(f"[OK] Created test entry id={entry_id} batchId={batch_data['batchId']}")

        try:
            # 3. Read it back through GET /entries
            get_res = client.get(
                f"{BASE_URL}/entries",
                params={"from": today_iso, "to": today_iso, "mealType": "Snacks"},
                headers=headers,
            )
            if get_res.status_code != 200:
                print(f"[FAIL] GET /entries failed ({get_res.status_code}): {get_res.text}")
                return 1

            items = get_res.json().get("items", [])
            found = next((i for i in items if i["id"] == entry_id), None)
            if not found:
                print("[FAIL] Created test entry was not returned by GET /entries")
                return 1

            print("[OK] Read back from GET /entries:")
            print(f"     {found}")
        finally:
            # 4. Clean up the test entry
            del_res = client.delete(f"{BASE_URL}/entries/{entry_id}", headers=headers)
            if del_res.status_code in (200, 204):
                print(f"[OK] Deleted test entry id={entry_id}")
            else:
                print(f"[WARN] Could not delete test entry ({del_res.status_code}): {del_res.text}")

    print("All connection checks passed!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
