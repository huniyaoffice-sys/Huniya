alter table public.profiles
  drop constraint profiles_role_check,
  add constraint profiles_role_check
    check (role in ('SUPER_ADMIN', 'ADMIN', 'USER'));

alter table public.memberships
  alter column user_id drop not null,
  drop constraint memberships_user_id_fkey,
  add constraint memberships_user_id_fkey
    foreign key (user_id)
    references public.profiles (id)
    on delete set null,
  add column former_user_id uuid;

create table public.account_deletion_audit (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null,
  target_role text not null
    check (target_role in ('USER', 'ADMIN', 'SUPER_ADMIN')),
  requested_by uuid,
  requested_at timestamptz not null default now(),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'DELETED', 'FAILED')),
  deleted_at timestamptz,
  failure_code text
);

create unique index account_deletion_audit_one_pending_target_idx
  on public.account_deletion_audit (target_user_id)
  where status = 'PENDING';

create index account_deletion_audit_requested_at_idx
  on public.account_deletion_audit (requested_at desc);

alter table public.account_deletion_audit enable row level security;
revoke all on public.account_deletion_audit from public, anon, authenticated;
grant select on public.account_deletion_audit to service_role;

create function public.begin_account_deletion(
  p_target_user_id uuid,
  p_actor_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_role text;
  v_target_role text;
  v_admin_count bigint;
  v_audit_id uuid;
begin
  select profiles.role
    into v_actor_role
  from public.profiles as profiles
  where profiles.id = p_actor_user_id;

  if v_actor_role is null
    or v_actor_role not in ('ADMIN', 'SUPER_ADMIN') then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if p_actor_user_id = p_target_user_id then
    raise exception 'cannot_delete_self' using errcode = '42501';
  end if;

  select profiles.role
    into v_target_role
  from public.profiles as profiles
  where profiles.id = p_target_user_id;

  if v_target_role is null then
    raise exception 'account_not_found' using errcode = 'P0002';
  end if;

  if v_target_role in ('ADMIN', 'SUPER_ADMIN') then
    perform pg_catalog.pg_advisory_xact_lock(827341, 1);
    select pg_catalog.count(*)
      into v_admin_count
    from public.profiles as profiles
    where profiles.role in ('ADMIN', 'SUPER_ADMIN');

    if v_admin_count <= 1 then
      raise exception 'last_admin_account' using errcode = '23514';
    end if;
  end if;

  select audit.id
    into v_audit_id
  from public.account_deletion_audit as audit
  where audit.target_user_id = p_target_user_id
    and audit.status = 'PENDING'
  for update;

  if v_audit_id is not null then
    update public.account_deletion_audit
    set requested_by = p_actor_user_id
    where id = v_audit_id;
    return v_audit_id;
  end if;

  insert into public.account_deletion_audit (
    target_user_id,
    target_role,
    requested_by
  )
  values (
    p_target_user_id,
    v_target_role,
    p_actor_user_id
  )
  returning id into v_audit_id;

  return v_audit_id;
end;
$$;

create function public.fail_account_deletion(
  p_audit_id uuid,
  p_failure_code text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.account_deletion_audit
  set
    status = 'FAILED',
    failure_code = case
      when p_failure_code in ('AUTH_DELETE_FAILED', 'AUTH_DELETE_UNCONFIRMED')
        then p_failure_code
      else 'AUTH_DELETE_FAILED'
    end
  where id = p_audit_id
    and status = 'PENDING';

  return found;
end;
$$;

create function public.audit_profile_account_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_audit_id uuid;
begin
  if old.role in ('ADMIN', 'SUPER_ADMIN') then
    perform pg_catalog.pg_advisory_xact_lock(827341, 1);
    if (
      select pg_catalog.count(*)
      from public.profiles as profiles
      where profiles.role in ('ADMIN', 'SUPER_ADMIN')
    ) <= 1 then
      raise exception 'last_admin_account' using errcode = '23514';
    end if;
  end if;

  update public.memberships
  set former_user_id = coalesce(former_user_id, old.id)
  where user_id = old.id;

  select audit.id
    into v_audit_id
  from public.account_deletion_audit as audit
  where audit.target_user_id = old.id
    and audit.status = 'PENDING'
  order by audit.requested_at desc
  limit 1
  for update;

  if v_audit_id is null then
    insert into public.account_deletion_audit (
      target_user_id,
      target_role,
      status,
      deleted_at
    )
    values (
      old.id,
      old.role,
      'DELETED',
      pg_catalog.now()
    );
  else
    update public.account_deletion_audit
    set
      status = 'DELETED',
      deleted_at = pg_catalog.now(),
      failure_code = null
    where id = v_audit_id;
  end if;

  return old;
end;
$$;

create trigger profiles_audit_account_deletion
before delete on public.profiles
for each row
execute function public.audit_profile_account_deletion();

revoke all on function public.begin_account_deletion(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.begin_account_deletion(uuid, uuid)
  to service_role;

revoke all on function public.fail_account_deletion(uuid, text)
  from public, anon, authenticated;
grant execute on function public.fail_account_deletion(uuid, text)
  to service_role;

revoke all on function public.audit_profile_account_deletion()
  from public, anon, authenticated;
