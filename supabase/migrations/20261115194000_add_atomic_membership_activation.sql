create function public.admin_activate_monthly_membership(
  p_user_id uuid,
  p_verified_by uuid,
  p_expected_latest_membership_id uuid,
  p_external_reference text default null,
  p_receipt_url text default null
)
returns table (
  membership_id uuid,
  payment_id uuid,
  started_at timestamptz,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_latest_id uuid;
  v_latest_status text;
  v_latest_expires_at timestamptz;
  v_started_at timestamptz;
  v_expires_at timestamptz;
  v_membership_id uuid;
  v_payment_id uuid;
begin
  if not exists (
    select 1
    from public.profiles
    where id = p_verified_by
      and role = 'SUPER_ADMIN'
  ) then
    raise exception using errcode = '42501', message = 'super_admin_required';
  end if;

  perform 1
  from public.profiles
  where id = p_user_id
    and role = 'USER'
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'member_not_found';
  end if;

  select memberships.id, memberships.status, memberships.expires_at
  into v_latest_id, v_latest_status, v_latest_expires_at
  from public.memberships
  where memberships.user_id = p_user_id
  order by memberships.created_at desc, memberships.id desc
  limit 1;

  if v_latest_id is distinct from p_expected_latest_membership_id then
    raise exception using errcode = 'P0001', message = 'membership_changed';
  end if;

  if p_external_reference is not null
    and pg_catalog.length(p_external_reference) > 255 then
    raise exception using errcode = '22023', message = 'external_reference_too_long';
  end if;

  if p_receipt_url is not null
    and pg_catalog.length(p_receipt_url) > 2048 then
    raise exception using errcode = '22023', message = 'receipt_url_too_long';
  end if;

  if v_latest_status = 'ACTIVE' and v_latest_expires_at > v_now then
    v_started_at := v_latest_expires_at;
  else
    v_started_at := v_now;
  end if;

  v_expires_at := v_started_at + interval '1 month';

  insert into public.memberships (
    user_id,
    status,
    plan,
    price,
    started_at,
    expires_at
  )
  values (
    p_user_id,
    'ACTIVE',
    'MONTHLY',
    50000,
    v_started_at,
    v_expires_at
  )
  returning id into v_membership_id;

  insert into public.payments (
    membership_id,
    amount,
    payment_method,
    payment_status,
    external_reference,
    receipt_url,
    paid_at,
    verified_at,
    verified_by
  )
  values (
    v_membership_id,
    50000,
    'LYNK_ID',
    'VERIFIED',
    nullif(pg_catalog.btrim(p_external_reference), ''),
    nullif(pg_catalog.btrim(p_receipt_url), ''),
    v_now,
    v_now,
    p_verified_by
  )
  returning id into v_payment_id;

  return query
  select v_membership_id, v_payment_id, v_started_at, v_expires_at;
end;
$$;

revoke all on function public.admin_activate_monthly_membership(
  uuid, uuid, uuid, text, text
) from public, anon, authenticated;
grant execute on function public.admin_activate_monthly_membership(
  uuid, uuid, uuid, text, text
) to service_role;

create function public.admin_membership_summary(p_admin_id uuid)
returns table (
  total_members bigint,
  active_members bigint,
  expired_members bigint,
  suspended_members bigint,
  no_membership bigint
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles
    where id = p_admin_id
      and role = 'SUPER_ADMIN'
  ) then
    raise exception using errcode = '42501', message = 'super_admin_required';
  end if;

  return query
  with member_latest as (
    select
      profiles.id,
      latest.status,
      latest.expires_at
    from public.profiles
    left join lateral (
      select memberships.status, memberships.expires_at
      from public.memberships
      where memberships.user_id = profiles.id
      order by memberships.created_at desc, memberships.id desc
      limit 1
    ) as latest on true
    where profiles.role = 'USER'
  )
  select
    pg_catalog.count(*)::bigint,
    pg_catalog.count(*) filter (
      where status = 'ACTIVE' and expires_at > pg_catalog.now()
    )::bigint,
    pg_catalog.count(*) filter (
      where status = 'EXPIRED'
        or (status = 'ACTIVE' and expires_at <= pg_catalog.now())
    )::bigint,
    pg_catalog.count(*) filter (where status = 'SUSPENDED')::bigint,
    pg_catalog.count(*) filter (where status is null)::bigint
  from member_latest;
end;
$$;

revoke all on function public.admin_membership_summary(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_membership_summary(uuid)
  to service_role;
