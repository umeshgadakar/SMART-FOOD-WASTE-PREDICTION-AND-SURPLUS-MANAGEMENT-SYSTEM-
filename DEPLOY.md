# FreshPlate Deployment Guide

Follow these steps to deploy the **FreshPlate** frontend (Vercel) and backend (Render or Railway) with **Supabase** as the database and auth provider.

> **Security**: Never commit `.env` or `backend/.env` to Git. `.gitignore` already excludes all `.env` files and `SUPABASE_SERVICE_ROLE_KEY`.

---

## 1. Set Up Supabase (Database & Auth)

1. Create a project on [Supabase](https://supabase.com).
2. Open **SQL Editor** and run the full contents of [`backend/sql/schema.sql`](backend/sql/schema.sql).
   - This creates all 8 tables (`profiles`, `dishes`, `food_entries`, `inventory_items`, `item_prices`, `app_settings`, `prediction_logs`, `model_runs`) with Row Level Security (RLS) enabled and **no public policies**.
3. Go to **Project Settings -> API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **`anon` / publishable key** (`SUPABASE_ANON_KEY`)
   - **`service_role` / secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — **backend only, never put this in the frontend**.

---

## 2. Deploy the Backend (Render or Railway)

### Option A: Render (Web Service)

1. Push your repository to GitHub (make sure `.env` and `backend/.env` are NOT committed).
2. In Render, click **New + -> Web Service** and connect your repository.
3. Configure service settings:
   - **Root Directory**: `backend`
   - **Runtime**: `Python`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     *(Alternatively `python -m app.main`, which also reads `PORT` from the environment.)*
4. Add **Environment Variables**:
   - `SUPABASE_URL` = `https://your-project-id.supabase.co`
   - `SUPABASE_ANON_KEY` = `your-supabase-anon-key`
   - `SUPABASE_SERVICE_ROLE_KEY` = `your-supabase-service-role-key`
   - `CORS_ORIGINS` = `http://localhost:5173,https://your-frontend.vercel.app`
   - `APP_TIMEZONE` = `Asia/Kolkata`
   - `RETRAIN_EVERY_N_ENTRIES` = `25`
   - `PYTHON_VERSION` = `3.14.11` *(also declared in `backend/runtime.txt`; if your host uses Python 3.11 or 3.12, regenerate `requirements.txt` in that version if any wheel mismatch occurs)*
5. Deploy and verify `GET https://your-backend-url/health` returns:
   ```json
   { "status": "ok" }
   ```
   > **Note on ML model startup**: `backend/app/ml/model_store/*.joblib` is gitignored. On startup, if no trained `.joblib` model file exists, the backend automatically trains from `food_entries` in Supabase (or falls back gracefully to the 7-day moving average if fewer than 12 rows exist) without crashing.

### Seed Demo Data & Initial Model (One-Time)

Run once from a machine or Render Shell with `backend/.env` configured:

```bash
cd backend
python -m scripts.seed
```

Demo accounts created:
- **Staff**: `staff@freshplate.in` / `password123`
- **Manager**: `manager@freshplate.in` / `password123`

### Option B: Railway

1. Create a new project in [Railway](https://railway.app) from your GitHub repo and set **Root Directory** to `backend`.
2. Add the same environment variables listed above (`Railway` injects `PORT` automatically).
3. Set the Start Command to:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```

---

## 3. Deploy the Frontend (Vercel)

1. In [Vercel](https://vercel.com), click **Add New... -> Project** and import your GitHub repository.
2. Configure build settings:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `.` (project root)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add **Environment Variables**:
   - `VITE_API_URL` = `https://your-backend-url/api/v1`
   - `VITE_USE_MOCK` = `false`
4. Deploy. The included [`vercel.json`](vercel.json) rewrites all routes (`/(.*)`) to `/index.html` so refreshing deep links like `/entry`, `/predict`, or `/inventory` never returns a 404.
5. After Vercel assigns your live domain (e.g. `https://freshplate-app.vercel.app`), add it to `CORS_ORIGINS` on your backend (comma-separated, no trailing slash) and redeploy/restart the backend:
   ```env
   CORS_ORIGINS=http://localhost:5173,https://freshplate-app.vercel.app
   ```

---

## 4. Post-Deploy Verification Checklist

1. `GET https://your-backend-url/health` returns `200` `{"status":"ok"}`.
2. Open your Vercel URL, sign in as `staff@freshplate.in` / `password123`.
3. Navigate to `/entry`, add a meal entry, and click **Save Entry**.
4. Hard-refresh the browser on `/entry` (`Ctrl+Shift+R`) — confirm the page loads without 404 and the newly saved meal still appears under **Recent Entries**.
5. Sign in as `manager@freshplate.in` / `password123` and verify `/analytics`, `/reports`, and `/settings` load cleanly.
