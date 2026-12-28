-- SoulNova library circulation: issue, return and overdue tracking.
alter table public.library_books
  add constraint library_books_id_school_unique unique (id,school_id);

create table if not exists public.library_loans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  book_id uuid not null,
  student_id uuid not null,
  issued_by uuid not null references public.profiles(id) on delete restrict,
  issued_at timestamptz not null default now(),
  due_on date not null,
  returned_at timestamptz,
  status text not null default 'issued' check (status in ('issued','returned','lost')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint library_loan_book_school foreign key (book_id,school_id)
    references public.library_books(id,school_id) on delete restrict,
  constraint library_loan_student_school foreign key (student_id,school_id)
    references public.students(id,school_id) on delete restrict,
  constraint library_loan_dates check (due_on >= issued_at::date),
  constraint library_loan_return_state check (
    (status='issued' and returned_at is null) or
    (status in ('returned','lost') and returned_at is not null)
  )
);
create index if not exists library_loans_school_status_due_idx
  on public.library_loans(school_id,status,due_on);
create index if not exists library_loans_student_idx
  on public.library_loans(school_id,student_id,issued_at desc);
alter table public.library_loans enable row level security;
create policy library_loans_read on public.library_loans
for select to authenticated using (
  school_id=public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal','librarian')
    or exists (
      select 1 from public.student_profile_links l
      where l.school_id=library_loans.school_id
        and l.student_id=library_loans.student_id
        and l.profile_id=(select auth.uid())
        and l.relationship=public.current_soul_role()
    )
  )
);
create policy library_loans_issue on public.library_loans
for insert to authenticated with check (
  school_id=public.current_soul_school()
  and issued_by=(select auth.uid())
  and public.current_soul_role() in ('school_admin','principal','librarian')
);
create policy library_loans_manage on public.library_loans
for update to authenticated
using (school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','librarian'))
with check (school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','librarian'));
grant select,insert,update on public.library_loans to authenticated;

create or replace function public.maintain_library_available_copies()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  current_available integer;
begin
  if tg_op='INSERT' then
    if new.status <> 'issued' then
      raise exception 'A new library loan must start as issued.';
    end if;
    select b.available_copies into current_available
    from public.library_books b
    where b.id=new.book_id and b.school_id=new.school_id
    for update;
    if current_available is null then
      raise exception 'Book was not found in this school.';
    end if;
    if current_available < 1 then
      raise exception 'No copies of this book are currently available.';
    end if;
    update public.library_books
      set available_copies=available_copies-1, updated_at=now()
      where id=new.book_id and school_id=new.school_id;
    return new;
  elsif tg_op='UPDATE' then
    if new.book_id <> old.book_id or new.school_id <> old.school_id or new.student_id <> old.student_id then
      raise exception 'A loan cannot be reassigned after issue.';
    end if;
    if old.status='issued' and new.status in ('returned','lost') then
      if new.returned_at is null then
        raise exception 'Return timestamp is required when closing a loan.';
      end if;
      if new.status='returned' then
        update public.library_books
          set available_copies=least(total_copies,available_copies+1), updated_at=now()
          where id=old.book_id and school_id=old.school_id;
      end if;
    elsif new.status <> old.status then
      raise exception 'Invalid library loan status transition.';
    end if;
    return new;
  end if;
  return new;
end;
$fn$;
revoke all on function public.maintain_library_available_copies() from public, anon, authenticated;

drop trigger if exists library_loan_copy_counter on public.library_loans;
create trigger library_loan_copy_counter
before insert or update of status,returned_at,book_id,school_id,student_id
on public.library_loans
for each row execute function public.maintain_library_available_copies();
