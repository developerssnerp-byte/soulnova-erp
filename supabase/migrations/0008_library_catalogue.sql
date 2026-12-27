-- SoulNova school library catalogue.
create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  isbn text,
  title text not null,
  author text not null,
  publisher text,
  category text,
  shelf_location text,
  total_copies integer not null default 1 check (total_copies >= 0),
  available_copies integer not null default 1 check (available_copies >= 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint library_book_copies_valid check (available_copies <= total_copies),
  constraint library_book_isbn_unique unique (school_id, isbn)
);
create index if not exists library_books_school_title_idx
  on public.library_books(school_id, title);
alter table public.library_books enable row level security;
create policy library_books_read on public.library_books
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','librarian')
);
create policy library_books_manage on public.library_books
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','librarian'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','librarian'));
grant select, insert, update, delete on public.library_books to authenticated;
