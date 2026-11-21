alter table public.profiles
  add column email text,
  add column customer_registration_enabled boolean not null default false,
  add column password_setup_at timestamptz,
  add column registration_claim_id uuid,
  add column registration_claim_expires_at timestamptz,
  add column registration_claim_finalizing boolean not null default false;

alter table public.profiles
  add column normalized_email text
    generated always as (pg_catalog.lower(pg_catalog.btrim(email))) stored;

update public.profiles as profiles
set
  email = auth_users.email,
  customer_registration_enabled = profiles.role = 'USER',
  password_setup_at = case
    when profiles.role = 'USER'
      and coalesce(auth_users.encrypted_password, '') <> ''
      then pg_catalog.now()
    else null
  end
from auth.users as auth_users
where auth_users.id = profiles.id;

create unique index profiles_normalized_email_unique_idx
  on public.profiles (normalized_email)
  where normalized_email is not null;

revoke select on public.profiles from authenticated;
grant select (id, role, full_name, created_at, updated_at)
  on public.profiles to authenticated;

create function public.validate_customer_registration(
  p_user_id uuid,
  p_claim_id uuid
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profiles
    join lateral (
      select memberships.status, memberships.expires_at
      from public.memberships as memberships
      where memberships.user_id = profiles.id
      order by memberships.created_at desc, memberships.id desc
      limit 1
    ) as latest_membership on true
    where profiles.id = p_user_id
      and profiles.role = 'USER'
      and profiles.customer_registration_enabled
      and profiles.password_setup_at is null
      and profiles.registration_claim_id = p_claim_id
      and profiles.registration_claim_expires_at > pg_catalog.now()
      and not profiles.registration_claim_finalizing
      and latest_membership.status = 'ACTIVE'
      and latest_membership.expires_at > pg_catalog.now()
  );
$$;

create function public.begin_customer_registration(
  p_email text,
  p_claim_id uuid
)
returns table (
  user_id uuid,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_user_id uuid;
  v_claim_expiration timestamptz;
  v_membership_status text;
  v_membership_expiration timestamptz;
begin
  select
    profiles.id,
    profiles.registration_claim_expires_at
  into v_user_id, v_claim_expiration
  from public.profiles as profiles
  where profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.password_setup_at is null
  for update;

  if not found then
    return;
  end if;

  if v_claim_expiration > v_now then
    return;
  end if;

  select memberships.status, memberships.expires_at
  into v_membership_status, v_membership_expiration
  from public.memberships as memberships
  where memberships.user_id = v_user_id
  order by memberships.created_at desc, memberships.id desc
  limit 1;

  if v_membership_status is distinct from 'ACTIVE'
    or v_membership_expiration is null
    or v_membership_expiration <= v_now then
    return;
  end if;

  update public.profiles as profiles
  set
    registration_claim_id = p_claim_id,
    registration_claim_expires_at = v_now + interval '15 minutes',
    registration_claim_finalizing = false
  where profiles.id = v_user_id;

  return query
  select v_user_id, v_now + interval '15 minutes';
end;
$$;

create function public.claim_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_membership_status text;
  v_membership_expiration timestamptz;
begin
  perform 1
  from public.profiles as profiles
  where profiles.id = p_user_id
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.password_setup_at is null
    and profiles.registration_claim_id = p_claim_id
    and profiles.registration_claim_expires_at > v_now
    and not profiles.registration_claim_finalizing
  for update;

  if not found then
    return false;
  end if;

  select memberships.status, memberships.expires_at
  into v_membership_status, v_membership_expiration
  from public.memberships as memberships
  where memberships.user_id = p_user_id
  order by memberships.created_at desc, memberships.id desc
  limit 1;

  if v_membership_status is distinct from 'ACTIVE'
    or v_membership_expiration is null
    or v_membership_expiration <= v_now then
    return false;
  end if;

  update public.profiles as profiles
  set registration_claim_finalizing = true
  where profiles.id = p_user_id;

  return true;
end;
$$;

create function public.complete_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles as profiles
  set
    password_setup_at = pg_catalog.now(),
    registration_claim_id = null,
    registration_claim_expires_at = null,
    registration_claim_finalizing = false
  where profiles.id = p_user_id
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.password_setup_at is null
    and profiles.registration_claim_id = p_claim_id
    and profiles.registration_claim_finalizing;

  return found;
end;
$$;

revoke all on function public.begin_customer_registration(text, uuid)
  from public, anon, authenticated;
grant execute on function public.begin_customer_registration(text, uuid)
  to service_role;

revoke all on function public.validate_customer_registration(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.validate_customer_registration(uuid, uuid)
  to service_role;

revoke all on function public.claim_customer_password_setup(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_customer_password_setup(uuid, uuid)
  to service_role;

revoke all on function public.complete_customer_password_setup(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.complete_customer_password_setup(uuid, uuid)
  to service_role;
