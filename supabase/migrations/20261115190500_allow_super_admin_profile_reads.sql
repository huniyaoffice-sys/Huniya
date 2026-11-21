create function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'SUPER_ADMIN'
  );
$$;

revoke all on function public.is_super_admin() from public, anon, authenticated;
grant execute on function public.is_super_admin() to authenticated;

create policy "Super admins can read all profiles"
on public.profiles
for select
to authenticated
using ((select public.is_super_admin()));
