-- FreshPlate Idempotent Multi-Kitchen Migration (migration_latest.sql)
-- Safe to paste and run in the Supabase SQL Editor on an existing database.
-- Preserves all existing data and assigns existing users/records to "North Campus Hostel".

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Create kitchens table (missing in pre-migration database)
-- ============================================================================
create table if not exists public.kitchens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text unique not null,
  alert_threshold_days int not null default 3 check (alert_threshold_days between 0 and 30),
  kg_per_meal numeric(4,2) not null default 0.45 check (kg_per_meal > 0 and kg_per_meal <= 5),
  fallback_price numeric(8,2) not null default 60.00 check (fallback_price >= 0),
  baseline_waste_rate numeric null,
  created_at timestamptz not null default now()
);

create index if not exists idx_kitchens_join_code on public.kitchens (upper(join_code));

-- ============================================================================
-- 2. Ensure profiles table exists and add kitchen_id
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'staff' check (role in ('manager', 'staff')),
  kitchen_id uuid references public.kitchens(id) on delete restrict,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete restrict;

-- Keep legacy kitchen_name nullable if present so new multi-kitchen inserts never fail
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'kitchen_name'
  ) then
    alter table public.profiles alter column kitchen_name drop not null;
  end if;
end $$;

-- ============================================================================
-- 3. Helper functions & join-code RPCs
-- ============================================================================
create or replace function public.current_kitchen_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select kitchen_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid() and role = 'manager'
  )
$$;

create or replace function public.generate_join_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.kitchens where join_code = code);
  end loop;
  return code;
end;
$$;

create or replace function public.regenerate_join_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kitchen_id uuid;
  v_new_code text;
begin
  if not public.is_manager() then
    raise exception 'Only managers can regenerate the kitchen join code';
  end if;

  v_kitchen_id := public.current_kitchen_id();
  if v_kitchen_id is null then
    raise exception 'No kitchen assigned to your profile';
  end if;

  v_new_code := public.generate_join_code();
  update public.kitchens
     set join_code = v_new_code
   where id = v_kitchen_id;

  return v_new_code;
end;
$$;

grant execute on function public.current_kitchen_id() to authenticated;
grant execute on function public.is_manager() to authenticated;
grant execute on function public.regenerate_join_code() to authenticated;

-- ============================================================================
-- 4. Ensure all existing data tables exist & add kitchen_id with safe default
-- ============================================================================
create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id(),
  name text not null,
  is_custom boolean not null default false,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id(),
  batch_id uuid not null,
  entry_date date not null,
  meal_type text not null check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snacks')),
  dish_id uuid not null references public.dishes(id) on delete restrict,
  quantity_prepared numeric(8,2) not null check (quantity_prepared >= 0),
  quantity_consumed numeric(8,2) not null check (quantity_consumed >= 0),
  leftover numeric(8,2) generated always as (quantity_prepared - quantity_consumed) stored,
  waste_reason text not null default 'None'
    check (waste_reason in ('Overcooked', 'Low Attendance', 'Spoiled', 'Preparation Waste', 'None')),
  special_event boolean not null default false,
  notes text not null default '',
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_entries_consumed_lte_prepared check (quantity_consumed <= quantity_prepared)
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id(),
  item_name text not null,
  quantity numeric(8,2) not null check (quantity >= 0),
  unit text not null default 'kg',
  date_added date not null default current_date,
  expiry_date date not null,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint inventory_expiry_gte_added check (expiry_date >= date_added)
);

create table if not exists public.item_prices (
  kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id(),
  item_name text not null,
  price_per_kg numeric(8,2) not null check (price_per_kg >= 0),
  primary key (kitchen_id, item_name)
);

create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  alert_threshold_days int not null default 3 check (alert_threshold_days between 0 and 30),
  kg_per_meal numeric(4,2) not null default 0.45 check (kg_per_meal > 0 and kg_per_meal <= 5),
  default_price_per_kg numeric(8,2) not null default 60.00 check (default_price_per_kg >= 0),
  baseline_waste_rate numeric null
);

create table if not exists public.prediction_logs (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id(),
  target_date date not null,
  meal_type text not null check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snacks')),
  predicted_meals int not null,
  recommended_kg numeric(8,2) not null,
  model_version text not null,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.model_runs (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id(),
  trained_at timestamptz not null default now(),
  model_name text not null,
  mae numeric(8,3) not null,
  rmse numeric(8,3) not null,
  baseline_mae numeric(8,3) not null,
  baseline_rmse numeric(8,3) not null,
  rows_used int not null,
  is_active boolean not null default true
);

alter table public.dishes
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id();
alter table public.food_entries
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id();
alter table public.inventory_items
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id();
alter table public.item_prices
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id();
alter table public.prediction_logs
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id();
alter table public.model_runs
  add column if not exists kitchen_id uuid references public.kitchens(id) on delete cascade default public.current_kitchen_id();

-- ============================================================================
-- 5. Default dish/price seeder helper & backfill existing rows safely
-- ============================================================================
create or replace function public.seed_kitchen_defaults(p_kitchen_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.dishes (kitchen_id, name, is_custom)
  values
    (p_kitchen_id, 'Steamed Rice', false),
    (p_kitchen_id, 'Sambar', false),
    (p_kitchen_id, 'Rasam', false),
    (p_kitchen_id, 'Chapati', false),
    (p_kitchen_id, 'Dal Tadka', false),
    (p_kitchen_id, 'Mixed Veg Curry', false),
    (p_kitchen_id, 'Curd Rice', false),
    (p_kitchen_id, 'Idli', false),
    (p_kitchen_id, 'Dosa', false),
    (p_kitchen_id, 'Upma', false),
    (p_kitchen_id, 'Poha', false),
    (p_kitchen_id, 'Paneer Curry', false),
    (p_kitchen_id, 'Egg Curry', false),
    (p_kitchen_id, 'Pulao', false),
    (p_kitchen_id, 'Curd', false),
    (p_kitchen_id, 'Payasam', false)
  on conflict do nothing;

  insert into public.item_prices (kitchen_id, item_name, price_per_kg)
  values
    (p_kitchen_id, 'Steamed Rice', 55.0),
    (p_kitchen_id, 'Sambar', 75.0),
    (p_kitchen_id, 'Rasam', 50.0),
    (p_kitchen_id, 'Chapati', 45.0),
    (p_kitchen_id, 'Dal Tadka', 95.0),
    (p_kitchen_id, 'Mixed Veg Curry', 120.0),
    (p_kitchen_id, 'Curd Rice', 72.0),
    (p_kitchen_id, 'Idli', 70.0),
    (p_kitchen_id, 'Dosa', 105.0),
    (p_kitchen_id, 'Upma', 65.0),
    (p_kitchen_id, 'Poha', 62.0),
    (p_kitchen_id, 'Paneer Curry', 235.0),
    (p_kitchen_id, 'Egg Curry', 165.0),
    (p_kitchen_id, 'Pulao', 150.0),
    (p_kitchen_id, 'Curd', 68.0),
    (p_kitchen_id, 'Payasam', 140.0)
  on conflict do nothing;
end;
$$;

do $$
declare
  v_default_kitchen_id uuid;
  v_threshold int := 3;
  v_kg_per_meal numeric(4,2) := 0.45;
  v_fallback_price numeric(8,2) := 60.00;
  v_baseline numeric := null;
  v_join_code text;
  v_constraint_name text;
begin
  -- Copy legacy kitchen parameters from app_settings if present
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'app_settings') then
    select alert_threshold_days, kg_per_meal, default_price_per_kg, baseline_waste_rate
      into v_threshold, v_kg_per_meal, v_fallback_price, v_baseline
      from public.app_settings
     where id = 1
     limit 1;
  end if;

  -- Create or update default "North Campus Hostel" kitchen
  select id into v_default_kitchen_id
    from public.kitchens
   where lower(name) = lower('North Campus Hostel')
   limit 1;

  if v_default_kitchen_id is null then
    if exists (select 1 from public.kitchens where upper(join_code) = 'NCH101') then
      v_join_code := public.generate_join_code();
    else
      v_join_code := 'NCH101';
    end if;

    insert into public.kitchens (
      name,
      join_code,
      alert_threshold_days,
      kg_per_meal,
      fallback_price,
      baseline_waste_rate
    )
    values (
      'North Campus Hostel',
      v_join_code,
      coalesce(v_threshold, 3),
      coalesce(v_kg_per_meal, 0.45),
      coalesce(v_fallback_price, 60.00),
      v_baseline
    )
    returning id into v_default_kitchen_id;
  else
    update public.kitchens
       set alert_threshold_days = coalesce(v_threshold, alert_threshold_days),
           kg_per_meal = coalesce(v_kg_per_meal, kg_per_meal),
           fallback_price = coalesce(v_fallback_price, fallback_price),
           baseline_waste_rate = coalesce(v_baseline, baseline_waste_rate)
     where id = v_default_kitchen_id;
  end if;

  -- Assign all existing profiles (demo users & any unlinked accounts) to default kitchen
  update public.profiles
     set kitchen_id = v_default_kitchen_id
   where kitchen_id is null;

  -- Assign all existing records across every data table to default kitchen
  update public.dishes set kitchen_id = v_default_kitchen_id where kitchen_id is null;
  update public.food_entries set kitchen_id = v_default_kitchen_id where kitchen_id is null;
  update public.inventory_items set kitchen_id = v_default_kitchen_id where kitchen_id is null;
  update public.item_prices set kitchen_id = v_default_kitchen_id where kitchen_id is null;
  update public.prediction_logs set kitchen_id = v_default_kitchen_id where kitchen_id is null;
  update public.model_runs set kitchen_id = v_default_kitchen_id where kitchen_id is null;

  -- Replace legacy global unique constraints with per-kitchen constraints
  select c.conname into v_constraint_name
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'dishes'
     and c.contype = 'u'
     and pg_get_constraintdef(c.oid) = 'UNIQUE (name)'
   limit 1;
  if v_constraint_name is not null then
    execute format('alter table public.dishes drop constraint %I', v_constraint_name);
  end if;

  select c.conname into v_constraint_name
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'food_entries'
     and c.contype = 'u'
     and pg_get_constraintdef(c.oid) like 'UNIQUE (entry_date,%'
   limit 1;
  if v_constraint_name is not null then
    execute format('alter table public.food_entries drop constraint %I', v_constraint_name);
  end if;

  select c.conname into v_constraint_name
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'item_prices'
     and c.contype = 'p'
     and pg_get_constraintdef(c.oid) = 'PRIMARY KEY (item_name)'
   limit 1;
  if v_constraint_name is not null then
    execute format('alter table public.item_prices drop constraint %I', v_constraint_name);
    alter table public.item_prices add primary key (kitchen_id, item_name);
  end if;
end $$;

-- ============================================================================
-- 6. Constraints, defaults, and indexes after backfill
-- ============================================================================
alter table public.profiles alter column kitchen_id set not null;
alter table public.dishes alter column kitchen_id set not null;
alter table public.dishes alter column kitchen_id set default public.current_kitchen_id();
alter table public.food_entries alter column kitchen_id set not null;
alter table public.food_entries alter column kitchen_id set default public.current_kitchen_id();
alter table public.inventory_items alter column kitchen_id set not null;
alter table public.inventory_items alter column kitchen_id set default public.current_kitchen_id();
alter table public.item_prices alter column kitchen_id set not null;
alter table public.item_prices alter column kitchen_id set default public.current_kitchen_id();
alter table public.prediction_logs alter column kitchen_id set not null;
alter table public.prediction_logs alter column kitchen_id set default public.current_kitchen_id();
alter table public.model_runs alter column kitchen_id set not null;
alter table public.model_runs alter column kitchen_id set default public.current_kitchen_id();

create unique index if not exists uq_dishes_kitchen_lower_name
  on public.dishes (kitchen_id, lower(name));
create unique index if not exists uq_food_entries_kitchen_date_meal_dish
  on public.food_entries (kitchen_id, entry_date, meal_type, dish_id);

create index if not exists idx_profiles_kitchen on public.profiles (kitchen_id);
create index if not exists idx_dishes_kitchen on public.dishes (kitchen_id);
create index if not exists idx_food_entries_kitchen_date on public.food_entries (kitchen_id, entry_date desc);
create index if not exists idx_food_entries_kitchen_date_meal on public.food_entries (kitchen_id, entry_date, meal_type);
create index if not exists idx_food_entries_dish_id on public.food_entries (dish_id);
create index if not exists idx_inventory_kitchen_expiry on public.inventory_items (kitchen_id, expiry_date asc);
create index if not exists idx_prediction_logs_kitchen_date on public.prediction_logs (kitchen_id, target_date desc);
create index if not exists idx_model_runs_kitchen_trained on public.model_runs (kitchen_id, trained_at desc);

-- ============================================================================
-- 7. Signup & privilege-protection triggers
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_full_name text;
  v_kitchen_id uuid;
  v_kitchen_name text;
  v_join_code text;
begin
  v_role := lower(coalesce(nullif(trim(new.raw_user_meta_data->>'role'), ''), 'staff'));
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    split_part(new.email, '@', 1)
  );

  if v_role not in ('manager', 'staff') then
    raise exception 'Invalid role. Must be manager or staff.';
  end if;

  if nullif(trim(new.raw_app_meta_data->>'kitchen_id'), '') is not null then
    v_kitchen_id := (new.raw_app_meta_data->>'kitchen_id')::uuid;
  elsif v_role = 'manager' then
    v_kitchen_name := nullif(trim(new.raw_user_meta_data->>'kitchen_name'), '');
    if v_kitchen_name is null or length(v_kitchen_name) < 2 then
      raise exception 'Kitchen / Hotel name is required for manager signup.';
    end if;

    insert into public.kitchens (name, join_code)
    values (v_kitchen_name, public.generate_join_code())
    returning id into v_kitchen_id;

    perform public.seed_kitchen_defaults(v_kitchen_id);
  else
    v_join_code := upper(trim(coalesce(new.raw_user_meta_data->>'join_code', '')));
    if v_join_code = '' then
      raise exception 'Kitchen join code is required for staff signup.';
    end if;

    select id into v_kitchen_id
      from public.kitchens
     where upper(join_code) = v_join_code
     limit 1;

    if v_kitchen_id is null then
      raise exception 'Invalid kitchen join code. Please check with your kitchen manager.';
    end if;
  end if;

  insert into public.profiles (id, full_name, role, kitchen_id)
  values (new.id, v_full_name, v_role, v_kitchen_id)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.prevent_profile_role_kitchen_change()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.role is distinct from old.role then
      raise exception 'You cannot change your own role.';
    end if;
    if new.kitchen_id is distinct from old.kitchen_id then
      raise exception 'You cannot change your assigned kitchen.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role_kitchen on public.profiles;
create trigger protect_profile_role_kitchen
  before update on public.profiles
  for each row execute function public.prevent_profile_role_kitchen_change();

-- ============================================================================
-- 8. Row Level Security on every table
-- ============================================================================
alter table public.kitchens enable row level security;
alter table public.profiles enable row level security;
alter table public.dishes enable row level security;
alter table public.food_entries enable row level security;
alter table public.inventory_items enable row level security;
alter table public.item_prices enable row level security;
alter table public.app_settings enable row level security;
alter table public.prediction_logs enable row level security;
alter table public.model_runs enable row level security;

drop policy if exists kitchens_select_own on public.kitchens;
drop policy if exists kitchens_update_manager on public.kitchens;
create policy kitchens_select_own on public.kitchens
  for select to authenticated
  using (id = public.current_kitchen_id());
create policy kitchens_update_manager on public.kitchens
  for update to authenticated
  using (id = public.current_kitchen_id() and public.is_manager())
  with check (id = public.current_kitchen_id() and public.is_manager());

drop policy if exists profiles_select_same_kitchen on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_same_kitchen on public.profiles
  for select to authenticated
  using (kitchen_id = public.current_kitchen_id());
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and kitchen_id = public.current_kitchen_id());

drop policy if exists dishes_kitchen_all on public.dishes;
create policy dishes_kitchen_all on public.dishes
  for all to authenticated
  using (kitchen_id = public.current_kitchen_id())
  with check (kitchen_id = public.current_kitchen_id());

drop policy if exists food_entries_kitchen_select on public.food_entries;
drop policy if exists food_entries_kitchen_insert on public.food_entries;
drop policy if exists food_entries_kitchen_update on public.food_entries;
drop policy if exists food_entries_kitchen_delete on public.food_entries;
create policy food_entries_kitchen_select on public.food_entries
  for select to authenticated
  using (kitchen_id = public.current_kitchen_id());
create policy food_entries_kitchen_insert on public.food_entries
  for insert to authenticated
  with check (kitchen_id = public.current_kitchen_id());
create policy food_entries_kitchen_update on public.food_entries
  for update to authenticated
  using (kitchen_id = public.current_kitchen_id() and (public.is_manager() or created_by = auth.uid()))
  with check (kitchen_id = public.current_kitchen_id());
create policy food_entries_kitchen_delete on public.food_entries
  for delete to authenticated
  using (kitchen_id = public.current_kitchen_id() and (public.is_manager() or created_by = auth.uid()));

drop policy if exists inventory_kitchen_all on public.inventory_items;
create policy inventory_kitchen_all on public.inventory_items
  for all to authenticated
  using (kitchen_id = public.current_kitchen_id())
  with check (kitchen_id = public.current_kitchen_id());

drop policy if exists item_prices_kitchen_select on public.item_prices;
drop policy if exists item_prices_kitchen_manager_write on public.item_prices;
create policy item_prices_kitchen_select on public.item_prices
  for select to authenticated
  using (kitchen_id = public.current_kitchen_id());
create policy item_prices_kitchen_manager_write on public.item_prices
  for all to authenticated
  using (kitchen_id = public.current_kitchen_id() and public.is_manager())
  with check (kitchen_id = public.current_kitchen_id() and public.is_manager());

drop policy if exists prediction_logs_kitchen_all on public.prediction_logs;
create policy prediction_logs_kitchen_all on public.prediction_logs
  for all to authenticated
  using (kitchen_id = public.current_kitchen_id())
  with check (kitchen_id = public.current_kitchen_id());

drop policy if exists model_runs_kitchen_select on public.model_runs;
drop policy if exists model_runs_kitchen_manager_write on public.model_runs;
create policy model_runs_kitchen_select on public.model_runs
  for select to authenticated
  using (kitchen_id = public.current_kitchen_id());
create policy model_runs_kitchen_manager_write on public.model_runs
  for all to authenticated
  using (kitchen_id = public.current_kitchen_id() and public.is_manager())
  with check (kitchen_id = public.current_kitchen_id() and public.is_manager());

drop policy if exists app_settings_authenticated_read on public.app_settings;
create policy app_settings_authenticated_read on public.app_settings
  for select to authenticated
  using (true);

notify pgrst, 'reload schema';
