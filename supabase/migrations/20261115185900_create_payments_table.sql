create table public.payments (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships (id) on delete restrict,
  amount integer not null,
  payment_method text not null default 'LYNK_ID',
  payment_status text not null default 'PENDING',
  external_reference text,
  receipt_url text,
  paid_at timestamptz,
  verified_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),

  constraint payments_amount_positive
    check (amount > 0),
  constraint payments_method_check
    check (payment_method = 'LYNK_ID'),
  constraint payments_status_check
    check (payment_status in ('PENDING', 'VERIFIED', 'REJECTED'))
);

create index payments_membership_id_idx
  on public.payments (membership_id);

create index payments_payment_status_idx
  on public.payments (payment_status);

create index payments_created_at_idx
  on public.payments (created_at desc);

create index payments_verified_by_idx
  on public.payments (verified_by);

alter table public.payments enable row level security;

revoke all on public.payments from anon, authenticated;
grant select, insert, update on public.payments to authenticated;

create policy "Users can read their own payments"
on public.payments
for select
to authenticated
using (
  exists (
    select 1
    from public.memberships
    where memberships.id = payments.membership_id
      and memberships.user_id = (select auth.uid())
  )
);

create policy "Super admins can read all payments"
on public.payments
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

create policy "Super admins can create payments"
on public.payments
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

create policy "Super admins can update payments"
on public.payments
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
