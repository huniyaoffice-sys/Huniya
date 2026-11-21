alter table public.profiles
  add column registration_source text not null default 'LEGACY',
  add column registration_claim_email text;

alter table public.profiles
  add constraint profiles_registration_source_check
  check (registration_source in ('LEGACY', 'ADMIN'));

update public.profiles as profiles
set
  email = auth_users.email,
  registration_source = case
    when profiles.role = 'USER'
      and auth_users.invited_at is not null
      and coalesce(auth_users.encrypted_password, '') = ''
      then 'ADMIN'
    else 'LEGACY'
  end,
  customer_registration_enabled = profiles.role = 'USER'
    and auth_users.invited_at is not null
    and coalesce(auth_users.encrypted_password, '') = '',
  password_setup_at = case
    when profiles.role = 'USER'
      and coalesce(auth_users.encrypted_password, '') <> ''
      then coalesce(profiles.password_setup_at, pg_catalog.now())
    else null
  end,
  registration_claim_id = null,
  registration_claim_email = null,
  registration_claim_expires_at = null,
  registration_claim_finalizing = false
from auth.users as auth_users
where auth_users.id = profiles.id;

create function public.provision_admin_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'huniya_admin_member' = 'true' then
    insert into public.profiles (
      id,
      role,
      full_name,
      email,
      customer_registration_enabled,
      registration_source
    )
    values (
      new.id,
      'USER',
      nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      new.email,
      true,
      'ADMIN'
    );
  end if;

  return new;
end;
$$;

revoke all on function public.provision_admin_member_profile()
  from public, anon, authenticated;

create trigger on_auth_user_created_admin_member
after insert on auth.users
for each row
execute function public.provision_admin_member_profile();

drop function public.begin_customer_registration(text, uuid);
drop function public.validate_customer_registration(uuid, uuid);

create function public.begin_customer_registration(
  p_email text,
  p_claim_id uuid
)
returns table (
  user_id uuid,
  normalized_email text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_user_id uuid;
  v_email text;
  v_claim_expiration timestamptz;
  v_membership_status text;
  v_membership_expiration timestamptz;
begin
  select
    profiles.id,
    profiles.normalized_email,
    profiles.registration_claim_expires_at
  into v_user_id, v_email, v_claim_expiration
  from public.profiles as profiles
  where profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.registration_source = 'ADMIN'
    and profiles.password_setup_at is null
  for update;

  if not found or v_email is null then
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
    registration_claim_email = v_email,
    registration_claim_expires_at = v_now + interval '15 minutes',
    registration_claim_finalizing = false
  where profiles.id = v_user_id;

  return query
  select v_user_id, v_email, v_now + interval '15 minutes';
end;
$$;

create function public.validate_customer_registration(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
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
      and profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
      and profiles.registration_claim_email = profiles.normalized_email
      and profiles.role = 'USER'
      and profiles.customer_registration_enabled
      and profiles.registration_source = 'ADMIN'
      and profiles.password_setup_at is null
      and profiles.registration_claim_id = p_claim_id
      and profiles.registration_claim_expires_at > pg_catalog.now()
      and not profiles.registration_claim_finalizing
      and latest_membership.status = 'ACTIVE'
      and latest_membership.expires_at > pg_catalog.now()
  );
$$;

drop function public.claim_customer_password_setup(uuid, uuid);

create function public.claim_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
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
    and profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    and profiles.registration_claim_email = profiles.normalized_email
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.registration_source = 'ADMIN'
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

drop function public.complete_customer_password_setup(uuid, uuid);

create function public.complete_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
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
    customer_registration_enabled = false,
    registration_claim_expires_at = null,
    registration_claim_finalizing = false
  where profiles.id = p_user_id
    and profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    and profiles.registration_claim_email = profiles.normalized_email
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.registration_source = 'ADMIN'
    and profiles.password_setup_at is null
    and profiles.registration_claim_id = p_claim_id
    and profiles.registration_claim_finalizing;

  if found then
    return true;
  end if;

  return exists (
    select 1
    from public.profiles as profiles
    where profiles.id = p_user_id
      and profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
      and profiles.registration_claim_email = profiles.normalized_email
      and profiles.registration_claim_id = p_claim_id
      and profiles.registration_source = 'ADMIN'
      and profiles.role = 'USER'
      and profiles.password_setup_at is not null
      and not profiles.customer_registration_enabled
  );
end;
$$;

create function public.release_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles as profiles
  set registration_claim_finalizing = false
  where profiles.id = p_user_id
    and profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    and profiles.registration_claim_email = profiles.normalized_email
    and profiles.role = 'USER'
    and profiles.customer_registration_enabled
    and profiles.registration_source = 'ADMIN'
    and profiles.password_setup_at is null
    and profiles.registration_claim_id = p_claim_id
    and profiles.registration_claim_expires_at > pg_catalog.now()
    and profiles.registration_claim_finalizing;

  return found;
end;
$$;

revoke all on function public.begin_customer_registration(text, uuid)
  from public, anon, authenticated;
grant execute on function public.begin_customer_registration(text, uuid)
  to service_role;

revoke all on function public.validate_customer_registration(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.validate_customer_registration(uuid, uuid, text)
  to service_role;

revoke all on function public.claim_customer_password_setup(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.claim_customer_password_setup(uuid, uuid, text)
  to service_role;

revoke all on function public.complete_customer_password_setup(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.complete_customer_password_setup(uuid, uuid, text)
  to service_role;

revoke all on function public.release_customer_password_setup(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.release_customer_password_setup(uuid, uuid, text)
  to service_role;
