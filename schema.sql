-- ==============================================================
-- Axomগণিত Pro (Axomganit Chatbot) - Supabase Database Schema
-- Run this in Supabase SQL Editor to enable User Auth & Subscriptions
-- ==============================================================

-- 1. Create public profiles table linked to Supabase auth.users
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  full_name text,
  avatar_url text,
  mobile text,
  is_blocked boolean default false,
  plan text default 'free' check (plan in (
    'free', 
    'school_daily', 'school_monthly_basic', 'school_monthly_pro', 'school_6month',
    'competitive_monthly', 'competitive_3month',
    'pro_daily', 'pro_monthly', 'pro_annual'
  )),
  pro_valid_until timestamp with time zone,
  daily_solve_count integer default 0,
  last_solve_date date default current_date,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Migration support for existing profiles table (if updated from legacy plan schema)
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'profiles_plan_check') then
    alter table public.profiles drop constraint profiles_plan_check;
  end if;
  alter table public.profiles add constraint profiles_plan_check check (plan in (
    'free', 
    'school_daily', 'school_monthly_basic', 'school_monthly_pro', 'school_6month',
    'competitive_monthly', 'competitive_3month',
    'pro_daily', 'pro_monthly', 'pro_annual'
  ));
exception when others then null;
end $$;

-- 2. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;

-- Policy: Users can view their own profile
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" 
  on public.profiles for select 
  using (auth.uid() = id);

-- Policy: Users can update their own profile
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" 
  on public.profiles for update 
  using (auth.uid() = id);

-- Policy: Service role can do everything
drop policy if exists "Service role full access" on public.profiles;
create policy "Service role full access"
  on public.profiles for all
  using (auth.role() = 'service_role');

-- 3. Automatic Profile Creation Trigger on Supabase Sign Up (Google / Email)
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, mobile, plan)
  values (
    new.id, 
    new.email, 
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), 
    new.raw_user_meta_data->>'avatar_url',
    new.raw_user_meta_data->>'mobile',
    'free'
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, profiles.avatar_url);
  return new;
end;
$$ language plpgsql security definer;

-- Drop trigger if exists and recreate
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 4. Atomic Daily Solve Counter Function (RPC)
create or replace function public.increment_daily_solve(user_id uuid)
returns void as $$
declare
  today date := current_date;
begin
  update public.profiles
  set 
    daily_solve_count = case when last_solve_date = today then coalesce(daily_solve_count, 0) + 1 else 1 end,
    last_solve_date = today
  where id = user_id;
end;
$$ language plpgsql security definer;

-- 5. Create public payments table to track UPI transactions & prevent duplicate UTR redemption
create table if not exists public.payments (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete set null,
  user_email text,
  plan text not null,
  amount integer not null,
  order_id text unique not null,
  utr text unique not null,
  status text default 'pending',
  valid_until timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.payments enable row level security;

drop policy if exists "Users can view own payments" on public.payments;
create policy "Users can view own payments" 
  on public.payments for select 
  using (auth.uid() = user_id);

drop policy if exists "Service role full access payments" on public.payments;
create policy "Service role full access payments" 
  on public.payments for all 
  using (auth.role() = 'service_role');
