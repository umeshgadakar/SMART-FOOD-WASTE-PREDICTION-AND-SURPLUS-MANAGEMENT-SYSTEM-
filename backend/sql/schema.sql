-- FreshPlate Database Schema for Supabase (PostgreSQL)
-- Run this entire script in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Profiles (linked to Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'staff' check (role in ('staff', 'manager')),
  kitchen_name text not null default 'North Campus Hostel',
  created_at timestamptz not null default now()
);

-- 2. Dishes catalog
create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  is_custom boolean not null default false,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 3. Food waste & consumption entries
create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null,
  entry_date date not null,
  meal_type text not null check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snacks')),
  dish_id uuid not null references public.dishes(id) on delete restrict,
  quantity_prepared numeric(8,2) not null check (quantity_prepared >= 0),
  quantity_consumed numeric(8,2) not null check (quantity_consumed >= 0),
  leftover numeric(8,2) generated always as (quantity_prepared - quantity_consumed) stored,
  waste_reason text not null default 'None' check (
    waste_reason in ('Overcooked', 'Low Attendance', 'Spoiled', 'Preparation Waste', 'None')
  ),
  special_event boolean not null default false,
  notes text not null default '',
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_entries_consumed_lte_prepared check (quantity_consumed <= quantity_prepared),
  constraint food_entries_unique_date_meal_dish unique (entry_date, meal_type, dish_id)
);

create index if not exists idx_food_entries_entry_date on public.food_entries(entry_date);
create index if not exists idx_food_entries_date_meal on public.food_entries(entry_date, meal_type);
create index if not exists idx_food_entries_dish_id on public.food_entries(dish_id);

-- 4. Inventory items & expiry tracking
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  item_name text not null,
  quantity numeric(8,2) not null check (quantity >= 0),
  unit text not null default 'kg',
  date_added date not null default current_date,
  expiry_date date not null,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint inventory_expiry_gte_added check (expiry_date >= date_added)
);

-- 5. Item prices (INR per kg)
create table if not exists public.item_prices (
  item_name text primary key,
  price_per_kg numeric(8,2) not null check (price_per_kg >= 0)
);

-- 6. Single-row application settings
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  alert_threshold_days integer not null default 3 check (alert_threshold_days >= 0),
  kg_per_meal numeric(4,2) not null default 0.45 check (kg_per_meal > 0),
  default_price_per_kg numeric(8,2) not null default 60 check (default_price_per_kg >= 0),
  baseline_waste_rate numeric(6,4) null
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- 7. Prediction logs
create table if not exists public.prediction_logs (
  id uuid primary key default gen_random_uuid(),
  target_date date not null,
  meal_type text not null check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snacks')),
  predicted_meals integer not null check (predicted_meals >= 0),
  recommended_kg numeric(8,2) not null check (recommended_kg >= 0),
  model_version text not null,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 8. Trained ML model runs
create table if not exists public.model_runs (
  id uuid primary key default gen_random_uuid(),
  trained_at timestamptz not null default now(),
  model_name text not null,
  mae numeric(8,3) not null,
  rmse numeric(8,3) not null,
  baseline_mae numeric(8,3) not null,
  baseline_rmse numeric(8,3) not null,
  rows_used integer not null,
  is_active boolean not null default true
);

-- Enable Row Level Security on every table with NO public policies.
-- Only the FastAPI backend using the Supabase service role key accesses these tables.
alter table public.profiles enable row level security;
alter table public.dishes enable row level security;
alter table public.food_entries enable row level security;
alter table public.inventory_items enable row level security;
alter table public.item_prices enable row level security;
alter table public.app_settings enable row level security;
alter table public.prediction_logs enable row level security;
alter table public.model_runs enable row level security;
