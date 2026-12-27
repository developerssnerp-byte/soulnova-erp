-- SoulNova fee billing foundation. Amounts use fixed-precision numeric, never floating point.
create table if not exists public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  academic_year_id uuid not null,
  invoice_number text not null,
  title text not null,
  description text,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  status text not null default 'issued'
    check (status in ('draft','issued','partially_paid','paid','overdue','cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fee_invoice_number_unique unique (school_id, invoice_number),
  constraint fee_invoice_student_same_school foreign key (student_id, school_id)
    references public.students(id, school_id) on delete restrict,
  constraint fee_invoice_year_same_school foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  constraint fee_invoice_id_school_unique unique (id, school_id)
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  invoice_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash','bank_transfer','upi','card','cheque','other')),
  reference_number text,
  received_by uuid references public.profiles(id) on delete set null,
  paid_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  constraint fee_payment_invoice_same_school foreign key (invoice_id, school_id)
    references public.fee_invoices(id, school_id) on delete restrict
);

create index if not exists fee_invoices_school_due_idx
  on public.fee_invoices(school_id, due_date, status);
create index if not exists fee_invoices_student_idx
  on public.fee_invoices(school_id, student_id, created_at desc);
create index if not exists fee_payments_invoice_idx
  on public.fee_payments(school_id, invoice_id, paid_at desc);

alter table public.fee_invoices enable row level security;
alter table public.fee_payments enable row level security;

create policy fee_invoices_read on public.fee_invoices
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant')
);
create policy fee_invoices_manage on public.fee_invoices
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant'));

create policy fee_payments_read on public.fee_payments
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant')
);
create policy fee_payments_insert on public.fee_payments
for insert to authenticated with check (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant')
);
grant select, insert, update, delete on public.fee_invoices to authenticated;
grant select, insert on public.fee_payments to authenticated;
