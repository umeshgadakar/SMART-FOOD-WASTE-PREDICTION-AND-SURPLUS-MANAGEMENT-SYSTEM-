# FreshPlate Backend (FastAPI + Supabase + Scikit-Learn)

Backend REST API for **FreshPlate** — a Smart Food Waste Prediction and Surplus Management System for campus kitchens.

---

## Prerequisites

- Python 3.11+
- A Supabase project (PostgreSQL + Supabase Auth)

---

## Setup & Running Locally

### 1. Create the Supabase Project & Run Schema

1. Create a new project in [Supabase](https://supabase.com).
2. Open **SQL Editor** in the Supabase dashboard.
3. Paste the entire contents of [`sql/schema.sql`](sql/schema.sql) and run it.
   - All tables are created in `snake_case` with Row Level Security (RLS) enabled and **no public policies** (only the backend using the service role key accesses tables).
4. In Supabase **Project Settings -> API**, copy:
   - **Project URL** (`SUPABASE_URL`)
   - **`service_role` secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — **keep this in `backend/.env` only; never expose it to the frontend**.

### 2. Configure Environment Variables

```bash
cd backend
cp .env.example .env
```

Edit `.env` and fill in your Supabase credentials:

```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
CORS_ORIGINS=http://localhost:5173
APP_TIMEZONE=Asia/Kolkata
RETRAIN_EVERY_N_ENTRIES=25
```

### 3. Install Dependencies

```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

### 4. Seed Demo Data & Train Initial Model

```bash
python -m scripts.seed
```

This creates:
- **Demo Users** (printed to console):
  - Staff: `staff@freshplate.in` / `password123` (`Aarav Sharma`)
  - Manager: `manager@freshplate.in` / `password123` (`Priya Nair`)
- 16 standard dishes + INR/kg prices
- 15 inventory items (including expired and use-soon items)
- 90 days of realistic meal waste & consumption history ending yesterday
- Initial trained ML demand model saved in `app/ml/model_store/` and logged in `model_runs`

### 5. Start the API Server

```bash
uvicorn app.main:app --reload
```

- API Base URL: `http://127.0.0.1:8000/api/v1`
- Interactive Docs (Swagger UI): `http://127.0.0.1:8000/docs`

### 6. Run Tests

The test suite uses an in-memory fake Supabase client and runs completely offline without live Supabase keys:

```bash
pytest -v
```

---

## Business Rules & Modeling Assumptions

- **Meals (Demand) Conversion**: `meals = round(total_consumed_kg / kg_per_meal)`, where `kg_per_meal` defaults to `0.45` kg/meal (configurable by managers in `/api/v1/settings`). Daily demand is the sum over all meal types for that date.
- **Cost Lost**: `leftover_kg * price_per_kg` from `item_prices`, falling back to `default_price_per_kg` (`60` INR/kg).
- **Meals Saved**: `max(0, (baseline_waste_rate - current_waste_rate) * total_prepared_kg / kg_per_meal)`.
- **Forecasting & Leakage Prevention**: All lag (`lag_1`, `lag_7`), rolling (`rolling_mean_7`), and past out-of-sample predictions strictly use records dated `< target_date`. If `< 14` unique days of data exist, predictions fall back to a 7-day moving average with `confidence.level = "Low"`.

---

## Mapping `src/api/mockApi.js` to Backend Endpoints

All endpoints below are prefixed with `/api/v1` and accept `Authorization: Bearer <accessToken>` (except `/auth/login` and `/auth/register`).

| Frontend `src/api/mockApi.js` Function | Backend Endpoint | Notes |
| :--- | :--- | :--- |
| `loginUser` | `POST /api/v1/auth/login` | Returns `{ accessToken, user }` |
| `registerUser` | `POST /api/v1/auth/register` | Creates Supabase Auth user + profile |
| *(session check)* | `GET /api/v1/auth/me` | Validates Bearer token & returns profile |
| `getDashboardSummary` | `GET /api/v1/dashboard/summary`<br>`GET /api/v1/dashboard/predicted-vs-actual?days=14`<br>`GET /api/v1/dashboard/waste-by-reason?days=7`<br>`GET /api/v1/dashboard/top-wasted-items?limit=5`<br>`GET /api/v1/dashboard/by-meal`<br>`GET /api/v1/dashboard/expiring-soon?limit=3`<br>`GET /api/v1/dashboard/recommendation` | Split into dedicated dashboard widgets & chart endpoints |
| *(navbar / strip alerts)* | `GET /api/v1/alerts/summary` | Returns `{ expiringCount, predictedDemandTomorrowMeals, wasteChangePct }` |
| *(dish picker)* | `GET /api/v1/dishes`<br>`POST /api/v1/dishes` | Lists dishes and creates custom dishes |
| `getFoodLogs` | `GET /api/v1/entries` or `GET /api/v1/entries/grouped` | Paginated list or date+meal grouped view |
| `addEntries` | `POST /api/v1/entries/batch` | Atomic multi-dish submission sharing one `batchId` |
| `createFoodLog` | `POST /api/v1/entries` | Single-dish compatibility endpoint |
| `updateFoodLog` | `PUT /api/v1/entries/{id}` | Staff limited to own entries; managers any |
| `deleteFoodLog` | `DELETE /api/v1/entries/{id}` | Staff limited to own entries; managers any |
| `predictDemand` | `POST /api/v1/predict` | Returns demand forecast, factors, comparison, dish breakdown |
| *(model metrics / retrain)* | `GET /api/v1/model/metrics`<br>`POST /api/v1/model/retrain` | Retrain is manager-only |
| `getRecommendations` | `GET /api/v1/insights` | Rule-based reduce / reuse / combo insights |
| `getInventory` | `GET /api/v1/inventory` | Supports `search`, `status`, `sort` |
| *(inventory alert bell)* | `GET /api/v1/inventory/alerts` | Returns `{ count, items }` for `useSoon` & `expired` |
| `addInventoryItem` | `POST /api/v1/inventory` | Validates `expiryDate >= dateAdded` |
| `updateInventoryItem` | `PUT /api/v1/inventory/{id}` | Updates stock item |
| `deleteInventoryItem` | `DELETE /api/v1/inventory/{id}` | Deletes stock item |
| `getAnalyticsData` | `GET /api/v1/analytics?from=...&to=...` | Manager-only analytics trends |
| `getReportData` | `GET /api/v1/reports?type=...&from=...&to=...`<br>`GET /api/v1/reports/export?type=...&from=...&to=...` | Manager-only preview table and CSV export |
| `getSettings` | `GET /api/v1/settings`<br>`GET /api/v1/prices` | Threshold/conversion settings & INR dish prices |
| `updateSettings` | `PUT /api/v1/settings`<br>`PUT /api/v1/prices` | Manager-only updates |
| `updateProfile` | `PUT /api/v1/profile` | Updates `fullName` and `kitchenName` |
