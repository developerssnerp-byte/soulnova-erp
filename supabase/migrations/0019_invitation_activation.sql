-- Activate pending invitations only after the invited email is confirmed.
-- Keep the trigger helper outside the exposed API schemas.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.activate_confirmed_invited_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_schema = 'auth' and tg_table_name = 'users' then
    if new.email_confirmed_at is not null then
      update public.profiles
      set account_status = 'active', updated_at = now()
      where id = new.id and account_status = 'invitation_pending';
    end if;
  elsif tg_table_schema = 'public' and tg_table_name = 'profiles' then
    if new.account_status = 'invitation_pending'
      and exists (
        select 1 from auth.users u
        where u.id = new.id and u.email_confirmed_at is not null
      )
    then
      update public.profiles
      set account_status = 'active', updated_at = now()
      where id = new.id and account_status = 'invitation_pending';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.activate_confirmed_invited_profile() from public, anon, authenticated;

drop trigger if exists auth_user_email_confirmed_activate_profile on auth.users;
create trigger auth_user_email_confirmed_activate_profile
after insert or update of email_confirmed_at on auth.users
for each row execute function private.activate_confirmed_invited_profile();

drop trigger if exists invited_profile_confirmed_email_activate on public.profiles;
create trigger invited_profile_confirmed_email_activate
after insert on public.profiles
for each row execute function private.activate_confirmed_invited_profile();
