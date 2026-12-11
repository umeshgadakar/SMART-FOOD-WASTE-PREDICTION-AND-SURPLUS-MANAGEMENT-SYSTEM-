# FreshPlate — Smart Food Waste Prediction & Surplus Management

Full-stack web application for campus kitchens, hostels, and canteens to log daily meal preparation & leftovers, forecast meal demand, track ingredient expiry alerts, and review analytics and audit reports.

---

## Running the project

### 1. Environment Variables

#### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

| Variable | Description | Example |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Supabase project URL | `https://your-project-id.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only, never exposed to frontend) | `eyJ...` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173` |
| `APP_TIMEZONE` | Kitchen local timezone for "today" calculations | `Asia/Kolkata` |
| `RETRAIN_EVERY_N_ENTRIES` | Auto-retrain interval after new entries | `25` |

#### Frontend (`.env`)

Copy `.env.example` to `.env`:

| Variable | Description | Default |
| :--- | :--- | :--- |
| `VITE_API_URL` | FastAPI backend base URL | `http://localhost:8000/api/v1` |
| `VITE_USE_MOCK` | Set to `true` to use local offline mock data instead of the backend API | `false` |

---

### 2. Start the Backend (FastAPI + Supabase)

1. Run `backend/sql/schema.sql` in the Supabase SQL Editor.
2. Install dependencies, seed demo data, and start Uvicorn:

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
python -m scripts.seed
uvicorn app.main:app --reload
```

Backend API runs at `http://localhost:8000/api/v1` (Swagger docs at `http://localhost:8000/docs`).

Run backend tests:

```bash
pytest -v
```

---

### 3. Start the Frontend (React + Vite)

From the project root (`d:\Mini Project`):

```bash
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

### Demo Accounts (seeded by `scripts/seed.py`)

- **Staff**: `staff@freshplate.in` / `password123`
- **Manager**: `manager@freshplate.in` / `password123`
