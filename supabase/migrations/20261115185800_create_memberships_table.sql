create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  status text not null,
  plan text not null default 'MONTHLY',
  price integer not null default 50000,
  started_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint memberships_status_check
    check (status in ('ACTIVE', 'EXPIRED', 'SUSPENDED')),
  constraint memberships_plan_check
    check (plan = 'MONTHLY'),
  constraint memberships_price_positive
    check (price > 0),
  constraint memberships_period_check
    check (expires_at > started_at)
);

create index memberships_user_id_idx
  on public.memberships (user_id);

create index memberships_status_idx
  on public.memberships (status);

create index memberships_expires_at_idx
  on public.memberships (expires_at);

create function public.set_memberships_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger memberships_set_updated_at
before update on public.memberships
for each row
execute function public.set_memberships_updated_at();

alter table public.memberships enable row level security;

revoke all on public.memberships from anon, authenticated;
grant select, insert, update on public.memberships to authenticated;

create policy "Users can read their own memberships"
on public.memberships
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Super admins can read all memberships"
on public.memberships
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'SUPER_ADMIN'
  )
);

create policy "Super admins can create memberships"
on public.memberships
for insert
to authenticated
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'SUPER_ADMIN'
  )
);

create policy "Super admins can update memberships"
on public.memberships
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'SUPER_ADMIN'
  )
)
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'SUPER_ADMIN'
  )
);
