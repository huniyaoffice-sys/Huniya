BEGIN;

ALTER TABLE public.memberships
  DROP CONSTRAINT memberships_plan_check,
  ADD CONSTRAINT memberships_plan_check
    CHECK (plan IN ('MONTHLY', 'WEEKLY'));

ALTER TABLE public.memberships
  ALTER COLUMN price DROP NOT NULL,
  DROP CONSTRAINT memberships_price_positive,
  ADD CONSTRAINT memberships_price_positive
    CHECK (price IS NULL OR price > 0);

ALTER TABLE public.payments
  ALTER COLUMN amount DROP NOT NULL,
  DROP CONSTRAINT payments_amount_positive,
  ADD CONSTRAINT payments_amount_positive
    CHECK (amount IS NULL OR amount > 0);

DROP FUNCTION IF EXISTS public.admin_activate_monthly_membership(
  uuid, uuid, uuid, text, text
);

COMMIT;
