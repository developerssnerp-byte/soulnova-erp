-- Enforce active route/vehicle eligibility and vehicle capacity under concurrent assignment writes.
create index if not exists transport_assignments_active_vehicle_idx
  on public.transport_student_assignments(vehicle_id)
  where is_active and vehicle_id is not null;

create or replace function public.validate_transport_assignment_capacity()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  route_is_active boolean;
  vehicle_capacity integer;
  vehicle_status text;
  vehicle_route uuid;
  occupied integer;
begin
  if not new.is_active then
    return new;
  end if;

  select r.is_active into route_is_active
  from public.transport_routes r
  where r.id = new.route_id and r.school_id = new.school_id
  for share;

  if route_is_active is distinct from true then
    raise exception 'The selected transport route is not active in this school.';
  end if;

  if new.vehicle_id is not null then
    select v.capacity, v.status, v.route_id
      into vehicle_capacity, vehicle_status, vehicle_route
    from public.transport_vehicles v
    where v.id = new.vehicle_id and v.school_id = new.school_id
    for update;

    if not found then
      raise exception 'The selected vehicle was not found in this school.';
    end if;
    if vehicle_status <> 'active' then
      raise exception 'The selected vehicle is not active.';
    end if;
    if vehicle_route is not null and vehicle_route <> new.route_id then
      raise exception 'The selected vehicle is assigned to a different route.';
    end if;

    select count(*)::integer into occupied
    from public.transport_student_assignments a
    where a.vehicle_id = new.vehicle_id
      and a.is_active
      and a.id is distinct from new.id;

    if occupied >= vehicle_capacity then
      raise exception 'The selected vehicle has reached its seating capacity.';
    end if;
  end if;

  return new;
end;
$fn$;

revoke all on function public.validate_transport_assignment_capacity() from public, anon, authenticated;

drop trigger if exists transport_assignment_capacity_guard on public.transport_student_assignments;
create trigger transport_assignment_capacity_guard
before insert or update of school_id, student_id, academic_year_id, route_id, vehicle_id, is_active
on public.transport_student_assignments
for each row execute function public.validate_transport_assignment_capacity();
