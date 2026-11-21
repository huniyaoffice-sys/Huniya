CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "full_name" TEXT,
    "email" TEXT,
    "normalized_email" TEXT GENERATED ALWAYS AS (pg_catalog.lower(pg_catalog.btrim("email"))) STORED,
    "customer_registration_enabled" BOOLEAN NOT NULL DEFAULT false,
    "password_setup_at" TIMESTAMPTZ(6),
    "registration_claim_id" UUID,
    "registration_claim_email" TEXT,
    "registration_claim_expires_at" TIMESTAMPTZ(6),
    "registration_claim_finalizing" BOOLEAN NOT NULL DEFAULT false,
    "registration_source" TEXT NOT NULL DEFAULT 'LEGACY',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "status" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'MONTHLY',
    "price" INTEGER NOT NULL DEFAULT 50000,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "former_user_id" UUID,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "membership_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "payment_method" TEXT NOT NULL DEFAULT 'LYNK_ID',
    "payment_status" TEXT NOT NULL DEFAULT 'PENDING',
    "external_reference" TEXT,
    "receipt_url" TEXT,
    "paid_at" TIMESTAMPTZ(6),
    "verified_at" TIMESTAMPTZ(6),
    "verified_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "property_type" TEXT,
    "property_category" TEXT,
    "province" TEXT,
    "city" TEXT,
    "district" TEXT,
    "subdistrict" TEXT,
    "postal_code" TEXT,
    "full_address" TEXT,
    "location" extensions.geography(Point,4326),
    "listing_status" TEXT NOT NULL DEFAULT 'Draft',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_deletion_audit" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "target_user_id" UUID NOT NULL,
    "target_role" TEXT NOT NULL,
    "requested_by" UUID,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "deleted_at" TIMESTAMPTZ(6),
    "failure_code" TEXT,

    CONSTRAINT "account_deletion_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

-- CreateIndex
CREATE INDEX "memberships_status_idx" ON "memberships"("status");

-- CreateIndex
CREATE INDEX "memberships_expires_at_idx" ON "memberships"("expires_at");

-- CreateIndex
CREATE INDEX "payments_membership_id_idx" ON "payments"("membership_id");

-- CreateIndex
CREATE INDEX "payments_payment_status_idx" ON "payments"("payment_status");

-- CreateIndex
CREATE INDEX "payments_created_at_idx" ON "payments"("created_at" DESC);

-- CreateIndex
CREATE INDEX "payments_verified_by_idx" ON "payments"("verified_by");

-- CreateIndex
CREATE UNIQUE INDEX "properties_code_unique" ON "properties"("code");

-- CreateIndex
CREATE INDEX "properties_listing_status_idx" ON "properties"("listing_status");

-- CreateIndex
CREATE INDEX "properties_city_idx" ON "properties"("city");

-- CreateIndex
CREATE INDEX "properties_created_at_idx" ON "properties"("created_at" DESC);

-- CreateIndex
CREATE INDEX "account_deletion_audit_requested_at_idx" ON "account_deletion_audit"("requested_at" DESC);

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- Custom SQL retained from the final Supabase migrations.
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'USER')),
  ADD CONSTRAINT profiles_registration_source_check
    CHECK (registration_source IN ('LEGACY', 'ADMIN'));

ALTER TABLE public.memberships
  ADD CONSTRAINT memberships_status_check
    CHECK (status IN ('ACTIVE', 'EXPIRED', 'SUSPENDED')),
  ADD CONSTRAINT memberships_plan_check
    CHECK (plan = 'MONTHLY'),
  ADD CONSTRAINT memberships_price_positive
    CHECK (price > 0),
  ADD CONSTRAINT memberships_period_check
    CHECK (expires_at > started_at);

ALTER TABLE public.payments
  ADD CONSTRAINT payments_amount_positive
    CHECK (amount > 0),
  ADD CONSTRAINT payments_method_check
    CHECK (payment_method = 'LYNK_ID'),
  ADD CONSTRAINT payments_status_check
    CHECK (payment_status IN ('PENDING', 'VERIFIED', 'REJECTED'));

ALTER TABLE public.properties
  ADD CONSTRAINT properties_code_not_empty
    CHECK (btrim(code) <> ''),
  ADD CONSTRAINT properties_name_not_empty
    CHECK (btrim(name) <> ''),
  ADD CONSTRAINT properties_property_type_check
    CHECK (property_type IS NULL OR property_type IN ('Male', 'Female', 'Mixed')),
  ADD CONSTRAINT properties_property_category_check
    CHECK (property_category IS NULL OR property_category IN ('Exclusive', 'Standard')),
  ADD CONSTRAINT properties_listing_status_check
    CHECK (listing_status IN ('Draft', 'Published'));

COMMENT ON COLUMN public.properties.location IS
  'Optional WGS84 point. Build from coordinates with ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::extensions.geography.';

ALTER TABLE public.account_deletion_audit
  ADD CONSTRAINT account_deletion_audit_target_role_check
    CHECK (target_role IN ('USER', 'ADMIN', 'SUPER_ADMIN')),
  ADD CONSTRAINT account_deletion_audit_status_check
    CHECK (status IN ('PENDING', 'DELETED', 'FAILED'));

CREATE UNIQUE INDEX profiles_normalized_email_unique_idx
  ON public.profiles (normalized_email)
  WHERE normalized_email IS NOT NULL;

CREATE INDEX properties_location_gist_idx
  ON public.properties USING gist (location);

CREATE UNIQUE INDEX account_deletion_audit_one_pending_target_idx
  ON public.account_deletion_audit (target_user_id)
  WHERE status = 'PENDING';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_id_fkey
  FOREIGN KEY (id)
  REFERENCES auth.users (id)
  ON DELETE CASCADE;

CREATE FUNCTION public.set_properties_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER properties_set_updated_at
BEFORE UPDATE ON public.properties
FOR EACH ROW
EXECUTE FUNCTION public.set_properties_updated_at();

CREATE FUNCTION public.set_profiles_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_profiles_updated_at();

CREATE FUNCTION public.set_memberships_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER memberships_set_updated_at
BEFORE UPDATE ON public.memberships
FOR EACH ROW
EXECUTE FUNCTION public.set_memberships_updated_at();

ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_deletion_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profiles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM authenticated;
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO postgres, service_role;
GRANT SELECT (
  id,
  role,
  full_name,
  email,
  created_at,
  updated_at
) ON public.profiles TO authenticated;

CREATE POLICY "Users can read their own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = id);

CREATE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  );
$$;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

CREATE POLICY "Super admins can read all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING ((SELECT public.is_super_admin()));

REVOKE ALL ON public.memberships FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.memberships TO authenticated;

CREATE POLICY "Users can read their own memberships"
ON public.memberships
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Super admins can read all memberships"
ON public.memberships
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
);

CREATE POLICY "Super admins can create memberships"
ON public.memberships
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
);

CREATE POLICY "Super admins can update memberships"
ON public.memberships
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
);

REVOKE ALL ON public.payments FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.payments TO authenticated;

CREATE POLICY "Users can read their own payments"
ON public.payments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.memberships
    WHERE memberships.id = payments.membership_id
      AND memberships.user_id = (SELECT auth.uid())
  )
);

CREATE POLICY "Super admins can read all payments"
ON public.payments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
);

CREATE POLICY "Super admins can create payments"
ON public.payments
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
);

CREATE POLICY "Super admins can update payments"
ON public.payments
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND profiles.role = 'SUPER_ADMIN'
  )
);

REVOKE ALL ON public.account_deletion_audit FROM public, anon, authenticated;
GRANT SELECT ON public.account_deletion_audit TO service_role;

CREATE FUNCTION public.admin_activate_monthly_membership(
  p_user_id uuid,
  p_verified_by uuid,
  p_expected_latest_membership_id uuid,
  p_external_reference text DEFAULT NULL,
  p_receipt_url text DEFAULT NULL
)
RETURNS TABLE (
  membership_id uuid,
  payment_id uuid,
  started_at timestamptz,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := pg_catalog.now();
  v_latest_id uuid;
  v_latest_status text;
  v_latest_expires_at timestamptz;
  v_started_at timestamptz;
  v_expires_at timestamptz;
  v_membership_id uuid;
  v_payment_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_verified_by
      AND role = 'SUPER_ADMIN'
  ) THEN
    RAISE EXCEPTION USING errcode = '42501', message = 'super_admin_required';
  END IF;

  PERFORM 1
  FROM public.profiles
  WHERE id = p_user_id
    AND role = 'USER'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING errcode = 'P0002', message = 'member_not_found';
  END IF;

  SELECT memberships.id, memberships.status, memberships.expires_at
  INTO v_latest_id, v_latest_status, v_latest_expires_at
  FROM public.memberships
  WHERE memberships.user_id = p_user_id
  ORDER BY memberships.created_at DESC, memberships.id DESC
  LIMIT 1;

  IF v_latest_id IS DISTINCT FROM p_expected_latest_membership_id THEN
    RAISE EXCEPTION USING errcode = 'P0001', message = 'membership_changed';
  END IF;

  IF p_external_reference IS NOT NULL
    AND pg_catalog.length(p_external_reference) > 255 THEN
    RAISE EXCEPTION USING errcode = '22023', message = 'external_reference_too_long';
  END IF;

  IF p_receipt_url IS NOT NULL
    AND pg_catalog.length(p_receipt_url) > 2048 THEN
    RAISE EXCEPTION USING errcode = '22023', message = 'receipt_url_too_long';
  END IF;

  IF v_latest_status = 'ACTIVE' AND v_latest_expires_at > v_now THEN
    v_started_at := v_latest_expires_at;
  ELSE
    v_started_at := v_now;
  END IF;

  v_expires_at := v_started_at + INTERVAL '1 month';

  INSERT INTO public.memberships (
    user_id,
    status,
    plan,
    price,
    started_at,
    expires_at
  )
  VALUES (
    p_user_id,
    'ACTIVE',
    'MONTHLY',
    50000,
    v_started_at,
    v_expires_at
  )
  RETURNING id INTO v_membership_id;

  INSERT INTO public.payments (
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
  VALUES (
    v_membership_id,
    50000,
    'LYNK_ID',
    'VERIFIED',
    NULLIF(pg_catalog.btrim(p_external_reference), ''),
    NULLIF(pg_catalog.btrim(p_receipt_url), ''),
    v_now,
    v_now,
    p_verified_by
  )
  RETURNING id INTO v_payment_id;

  RETURN QUERY
  SELECT v_membership_id, v_payment_id, v_started_at, v_expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_activate_monthly_membership(
  uuid, uuid, uuid, text, text
) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_activate_monthly_membership(
  uuid, uuid, uuid, text, text
) TO service_role;

CREATE FUNCTION public.admin_membership_summary(p_admin_id uuid)
RETURNS TABLE (
  total_members bigint,
  active_members bigint,
  expired_members bigint,
  suspended_members bigint,
  no_membership bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_admin_id
      AND role = 'SUPER_ADMIN'
  ) THEN
    RAISE EXCEPTION USING errcode = '42501', message = 'super_admin_required';
  END IF;

  RETURN QUERY
  WITH member_latest AS (
    SELECT
      profiles.id,
      latest.status,
      latest.expires_at
    FROM public.profiles
    LEFT JOIN LATERAL (
      SELECT memberships.status, memberships.expires_at
      FROM public.memberships
      WHERE memberships.user_id = profiles.id
      ORDER BY memberships.created_at DESC, memberships.id DESC
      LIMIT 1
    ) AS latest ON TRUE
    WHERE profiles.role = 'USER'
  )
  SELECT
    pg_catalog.count(*)::bigint,
    pg_catalog.count(*) FILTER (
      WHERE status = 'ACTIVE' AND expires_at > pg_catalog.now()
    )::bigint,
    pg_catalog.count(*) FILTER (
      WHERE status = 'EXPIRED'
        OR (status = 'ACTIVE' AND expires_at <= pg_catalog.now())
    )::bigint,
    pg_catalog.count(*) FILTER (WHERE status = 'SUSPENDED')::bigint,
    pg_catalog.count(*) FILTER (WHERE status IS NULL)::bigint
  FROM member_latest;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_membership_summary(uuid)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_membership_summary(uuid)
  TO service_role;

UPDATE public.profiles AS profiles
SET
  email = auth_users.email,
  registration_source = CASE
    WHEN profiles.role = 'USER'
      AND auth_users.invited_at IS NOT NULL
      AND COALESCE(auth_users.encrypted_password, '') = ''
      THEN 'ADMIN'
    ELSE 'LEGACY'
  END,
  customer_registration_enabled = profiles.role = 'USER'
    AND auth_users.invited_at IS NOT NULL
    AND COALESCE(auth_users.encrypted_password, '') = '',
  password_setup_at = CASE
    WHEN profiles.role = 'USER'
      AND COALESCE(auth_users.encrypted_password, '') <> ''
      THEN COALESCE(profiles.password_setup_at, pg_catalog.now())
    ELSE NULL
  END,
  registration_claim_id = NULL,
  registration_claim_email = NULL,
  registration_claim_expires_at = NULL,
  registration_claim_finalizing = FALSE
FROM auth.users AS auth_users
WHERE auth_users.id = profiles.id;

CREATE FUNCTION public.provision_admin_member_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.raw_app_meta_data ->> 'huniya_admin_member' = 'true' THEN
    INSERT INTO public.profiles (
      id,
      role,
      full_name,
      email,
      customer_registration_enabled,
      registration_source
    )
    VALUES (
      NEW.id,
      'USER',
      NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
      NEW.email,
      TRUE,
      'ADMIN'
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.provision_admin_member_profile()
  FROM public, anon, authenticated;

CREATE TRIGGER on_auth_user_created_admin_member
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.provision_admin_member_profile();

CREATE FUNCTION public.begin_customer_registration(
  p_email text,
  p_claim_id uuid
)
RETURNS TABLE (
  user_id uuid,
  normalized_email text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := pg_catalog.now();
  v_user_id uuid;
  v_email text;
  v_claim_expiration timestamptz;
  v_membership_status text;
  v_membership_expiration timestamptz;
BEGIN
  SELECT
    profiles.id,
    profiles.normalized_email,
    profiles.registration_claim_expires_at
  INTO v_user_id, v_email, v_claim_expiration
  FROM public.profiles AS profiles
  WHERE profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    AND profiles.role = 'USER'
    AND profiles.customer_registration_enabled
    AND profiles.registration_source = 'ADMIN'
    AND profiles.password_setup_at IS NULL
  FOR UPDATE;

  IF NOT FOUND OR v_email IS NULL THEN
    RETURN;
  END IF;

  IF v_claim_expiration > v_now THEN
    RETURN;
  END IF;

  SELECT memberships.status, memberships.expires_at
  INTO v_membership_status, v_membership_expiration
  FROM public.memberships AS memberships
  WHERE memberships.user_id = v_user_id
  ORDER BY memberships.created_at DESC, memberships.id DESC
  LIMIT 1;

  IF v_membership_status IS DISTINCT FROM 'ACTIVE'
    OR v_membership_expiration IS NULL
    OR v_membership_expiration <= v_now THEN
    RETURN;
  END IF;

  UPDATE public.profiles AS profiles
  SET
    registration_claim_id = p_claim_id,
    registration_claim_email = v_email,
    registration_claim_expires_at = v_now + INTERVAL '15 minutes',
    registration_claim_finalizing = FALSE
  WHERE profiles.id = v_user_id;

  RETURN QUERY
  SELECT v_user_id, v_email, v_now + INTERVAL '15 minutes';
END;
$$;

CREATE FUNCTION public.validate_customer_registration(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profiles
    JOIN LATERAL (
      SELECT memberships.status, memberships.expires_at
      FROM public.memberships AS memberships
      WHERE memberships.user_id = profiles.id
      ORDER BY memberships.created_at DESC, memberships.id DESC
      LIMIT 1
    ) AS latest_membership ON TRUE
    WHERE profiles.id = p_user_id
      AND profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
      AND profiles.registration_claim_email = profiles.normalized_email
      AND profiles.role = 'USER'
      AND profiles.customer_registration_enabled
      AND profiles.registration_source = 'ADMIN'
      AND profiles.password_setup_at IS NULL
      AND profiles.registration_claim_id = p_claim_id
      AND profiles.registration_claim_expires_at > pg_catalog.now()
      AND NOT profiles.registration_claim_finalizing
      AND latest_membership.status = 'ACTIVE'
      AND latest_membership.expires_at > pg_catalog.now()
  );
$$;

CREATE FUNCTION public.claim_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := pg_catalog.now();
  v_membership_status text;
  v_membership_expiration timestamptz;
BEGIN
  PERFORM 1
  FROM public.profiles AS profiles
  WHERE profiles.id = p_user_id
    AND profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    AND profiles.registration_claim_email = profiles.normalized_email
    AND profiles.role = 'USER'
    AND profiles.customer_registration_enabled
    AND profiles.registration_source = 'ADMIN'
    AND profiles.password_setup_at IS NULL
    AND profiles.registration_claim_id = p_claim_id
    AND profiles.registration_claim_expires_at > v_now
    AND NOT profiles.registration_claim_finalizing
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  SELECT memberships.status, memberships.expires_at
  INTO v_membership_status, v_membership_expiration
  FROM public.memberships AS memberships
  WHERE memberships.user_id = p_user_id
  ORDER BY memberships.created_at DESC, memberships.id DESC
  LIMIT 1;

  IF v_membership_status IS DISTINCT FROM 'ACTIVE'
    OR v_membership_expiration IS NULL
    OR v_membership_expiration <= v_now THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles AS profiles
  SET registration_claim_finalizing = TRUE
  WHERE profiles.id = p_user_id;

  RETURN TRUE;
END;
$$;

CREATE FUNCTION public.complete_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles AS profiles
  SET
    password_setup_at = pg_catalog.now(),
    customer_registration_enabled = FALSE,
    registration_claim_expires_at = NULL,
    registration_claim_finalizing = FALSE
  WHERE profiles.id = p_user_id
    AND profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    AND profiles.registration_claim_email = profiles.normalized_email
    AND profiles.role = 'USER'
    AND profiles.customer_registration_enabled
    AND profiles.registration_source = 'ADMIN'
    AND profiles.password_setup_at IS NULL
    AND profiles.registration_claim_id = p_claim_id
    AND profiles.registration_claim_finalizing;

  IF FOUND THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles AS profiles
    WHERE profiles.id = p_user_id
      AND profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
      AND profiles.registration_claim_email = profiles.normalized_email
      AND profiles.registration_claim_id = p_claim_id
      AND profiles.registration_source = 'ADMIN'
      AND profiles.role = 'USER'
      AND profiles.password_setup_at IS NOT NULL
      AND NOT profiles.customer_registration_enabled
  );
END;
$$;

CREATE FUNCTION public.release_customer_password_setup(
  p_user_id uuid,
  p_claim_id uuid,
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles AS profiles
  SET registration_claim_finalizing = FALSE
  WHERE profiles.id = p_user_id
    AND profiles.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))
    AND profiles.registration_claim_email = profiles.normalized_email
    AND profiles.role = 'USER'
    AND profiles.customer_registration_enabled
    AND profiles.registration_source = 'ADMIN'
    AND profiles.password_setup_at IS NULL
    AND profiles.registration_claim_id = p_claim_id
    AND profiles.registration_claim_expires_at > pg_catalog.now()
    AND profiles.registration_claim_finalizing;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.begin_customer_registration(text, uuid)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_customer_registration(text, uuid)
  TO service_role;

REVOKE ALL ON FUNCTION public.validate_customer_registration(uuid, uuid, text)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_customer_registration(uuid, uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.claim_customer_password_setup(uuid, uuid, text)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_customer_password_setup(uuid, uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.complete_customer_password_setup(uuid, uuid, text)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_customer_password_setup(uuid, uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.release_customer_password_setup(uuid, uuid, text)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_customer_password_setup(uuid, uuid, text)
  TO service_role;

CREATE FUNCTION public.begin_account_deletion(
  p_target_user_id uuid,
  p_actor_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_role text;
  v_target_role text;
  v_admin_count bigint;
  v_audit_id uuid;
BEGIN
  SELECT profiles.role
    INTO v_actor_role
  FROM public.profiles AS profiles
  WHERE profiles.id = p_actor_user_id;

  IF v_actor_role IS NULL
    OR v_actor_role NOT IN ('ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'not_authorized' USING errcode = '42501';
  END IF;

  IF p_actor_user_id = p_target_user_id THEN
    RAISE EXCEPTION 'cannot_delete_self' USING errcode = '42501';
  END IF;

  SELECT profiles.role
    INTO v_target_role
  FROM public.profiles AS profiles
  WHERE profiles.id = p_target_user_id;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'account_not_found' USING errcode = 'P0002';
  END IF;

  IF v_target_role IN ('ADMIN', 'SUPER_ADMIN') THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(827341, 1);
    SELECT pg_catalog.count(*)
      INTO v_admin_count
    FROM public.profiles AS profiles
    WHERE profiles.role IN ('ADMIN', 'SUPER_ADMIN');

    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'last_admin_account' USING errcode = '23514';
    END IF;
  END IF;

  SELECT audit.id
    INTO v_audit_id
  FROM public.account_deletion_audit AS audit
  WHERE audit.target_user_id = p_target_user_id
    AND audit.status = 'PENDING'
  FOR UPDATE;

  IF v_audit_id IS NOT NULL THEN
    UPDATE public.account_deletion_audit
    SET requested_by = p_actor_user_id
    WHERE id = v_audit_id;
    RETURN v_audit_id;
  END IF;

  INSERT INTO public.account_deletion_audit (
    target_user_id,
    target_role,
    requested_by
  )
  VALUES (
    p_target_user_id,
    v_target_role,
    p_actor_user_id
  )
  RETURNING id INTO v_audit_id;

  RETURN v_audit_id;
END;
$$;

CREATE FUNCTION public.fail_account_deletion(
  p_audit_id uuid,
  p_failure_code text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.account_deletion_audit
  SET
    status = 'FAILED',
    failure_code = CASE
      WHEN p_failure_code IN ('AUTH_DELETE_FAILED', 'AUTH_DELETE_UNCONFIRMED')
        THEN p_failure_code
      ELSE 'AUTH_DELETE_FAILED'
    END
  WHERE id = p_audit_id
    AND status = 'PENDING';

  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.audit_profile_account_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_audit_id uuid;
BEGIN
  IF OLD.role IN ('ADMIN', 'SUPER_ADMIN') THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(827341, 1);
    IF (
      SELECT pg_catalog.count(*)
      FROM public.profiles AS profiles
      WHERE profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    ) <= 1 THEN
      RAISE EXCEPTION 'last_admin_account' USING errcode = '23514';
    END IF;
  END IF;

  UPDATE public.memberships
  SET former_user_id = coalesce(former_user_id, OLD.id)
  WHERE user_id = OLD.id;

  SELECT audit.id
    INTO v_audit_id
  FROM public.account_deletion_audit AS audit
  WHERE audit.target_user_id = OLD.id
    AND audit.status = 'PENDING'
  ORDER BY audit.requested_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_audit_id IS NULL THEN
    INSERT INTO public.account_deletion_audit (
      target_user_id,
      target_role,
      status,
      deleted_at
    )
    VALUES (
      OLD.id,
      OLD.role,
      'DELETED',
      pg_catalog.now()
    );
  ELSE
    UPDATE public.account_deletion_audit
    SET
      status = 'DELETED',
      deleted_at = pg_catalog.now(),
      failure_code = NULL
    WHERE id = v_audit_id;
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER profiles_audit_account_deletion
BEFORE DELETE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.audit_profile_account_deletion();

REVOKE ALL ON FUNCTION public.begin_account_deletion(uuid, uuid)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_account_deletion(uuid, uuid)
  TO service_role;

REVOKE ALL ON FUNCTION public.fail_account_deletion(uuid, text)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_account_deletion(uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.audit_profile_account_deletion()
  FROM public, anon, authenticated;
