-- SoulNova transport route and vehicle registry.
create table if not exists public.transport_routes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  route_code text not null,
  route_name text not null,
  start_point text not null,
  end_point text not null,
  monthly_fee numeric(12,2) not null default 0 check (monthly_fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transport_route_code_unique unique (school_id, route_code),
  constraint transport_route_id_school_unique unique (id, school_id)
);
create table if not exists public.transport_vehicles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  route_id uuid,
  registration_number text not null,
  vehicle_type text not null,
  capacity integer not null check (capacity > 0),
  driver_name text,
  driver_phone text,
  status text not null default 'active' check (status in ('active','maintenance','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transport_vehicle_registration_unique unique (school_id, registration_number),
  constraint transport_vehicle_route_same_school foreign key (route_id, school_id)
    references public.transport_routes(id, school_id) on delete set null
);
create index if not exists transport_routes_school_active_idx
  on public.transport_routes(school_id, is_active, route_name);
create index if not exists transport_vehicles_school_status_idx
  on public.transport_vehicles(school_id, status);
alter table public.transport_routes enable row level security;
alter table public.transport_vehicles enable row level security;
create policy transport_routes_read on public.transport_routes
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager')
);
create policy transport_routes_manage on public.transport_routes
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager'));
create policy transport_vehicles_read on public.transport_vehicles
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager')
);
create policy transport_vehicles_manage on public.transport_vehicles
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager'));
grant select, insert, update, delete on public.transport_routes, public.transport_vehicles to authenticated;
