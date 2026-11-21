revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;

grant select on public.profiles to postgres, service_role;
grant select (
  id,
  role,
  full_name,
  email,
  created_at,
  updated_at
) on public.profiles to authenticated;
