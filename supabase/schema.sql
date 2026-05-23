create extension if not exists pgcrypto;

create type user_role as enum ('ADMIN', 'EMPLOYEE');
create type service_type as enum ('REPAIR', 'SERVICING', 'GAS_REFILL', 'INSTALLATION', 'CLEANING', 'OTHER');
create type work_status as enum ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
create type repair_location as enum ('CUSTOMER_HOUSE', 'SHOP');
create type payment_method as enum ('CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_BANKING', 'OTHER');
create type payment_status as enum ('PAID', 'PARTIAL', 'DUE');

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  phone text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text unique,
  phone text,
  role user_role not null default 'EMPLOYEE',
  shop_id uuid references public.shops(id),
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  address text,
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  employee_id uuid not null references public.profiles(id),
  shop_id uuid not null references public.shops(id),
  service_type service_type not null,
  status work_status not null default 'PENDING',
  repair_location repair_location not null,
  total_amount numeric(10,2) not null default 0,
  paid_amount numeric(10,2) not null default 0,
  due_amount numeric(10,2) generated always as (greatest(total_amount - paid_amount, 0)) stored,
  payment_method payment_method not null default 'CASH',
  payment_status payment_status not null default 'DUE',
  notes text,
  service_date timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index jobs_employee_id_idx on public.jobs(employee_id);
create index jobs_shop_id_idx on public.jobs(shop_id);
create index jobs_customer_id_idx on public.jobs(customer_id);
create index jobs_service_date_idx on public.jobs(service_date desc);
create index customers_phone_idx on public.customers(phone);

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
    and role = 'ADMIN'
  );
$$;

alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.jobs enable row level security;

create policy "admins manage shops"
on public.shops for all
using (public.is_admin())
with check (public.is_admin());

create policy "employees view own shop"
on public.shops for select
using (
  public.is_admin()
  or id in (select shop_id from public.profiles where id = auth.uid())
);

create policy "admins manage profiles"
on public.profiles for all
using (public.is_admin())
with check (public.is_admin());

create policy "employees view own profile"
on public.profiles for select
using (id = auth.uid() or public.is_admin());

create policy "admins manage customers"
on public.customers for all
using (public.is_admin())
with check (public.is_admin());

create policy "employees view customers from own jobs"
on public.customers for select
using (
  public.is_admin()
  or exists (
    select 1
    from public.jobs
    where jobs.customer_id = customers.id
    and jobs.employee_id = auth.uid()
  )
);

create policy "employees create customers"
on public.customers for insert
with check (auth.uid() is not null);

create policy "employees update customers from own jobs"
on public.customers for update
using (
  public.is_admin()
  or exists (
    select 1
    from public.jobs
    where jobs.customer_id = customers.id
    and jobs.employee_id = auth.uid()
  )
)
with check (auth.uid() is not null);

create policy "admins manage jobs"
on public.jobs for all
using (public.is_admin())
with check (public.is_admin());

create policy "employees view own jobs"
on public.jobs for select
using (employee_id = auth.uid());

create policy "employees create own jobs"
on public.jobs for insert
with check (employee_id = auth.uid());

create policy "employees update own jobs"
on public.jobs for update
using (employee_id = auth.uid())
with check (employee_id = auth.uid());

insert into public.shops (name, address, phone)
values
  ('Al Nujha Electronics Repairs', 'Marfa, Abu Dhabi, UAE', '+971 50 100 2001');
