CREATE OR REPLACE FUNCTION public.begin_account_deletion(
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
  v_super_admin_count bigint;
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

    IF v_target_role = 'SUPER_ADMIN' THEN
      SELECT pg_catalog.count(*)
        INTO v_super_admin_count
      FROM public.profiles AS profiles
      WHERE profiles.role = 'SUPER_ADMIN';

      IF v_super_admin_count <= 1 THEN
        RAISE EXCEPTION 'last_super_admin_account' USING errcode = '23514';
      END IF;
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

CREATE OR REPLACE FUNCTION public.prevent_last_super_admin_account_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_super_admin_count bigint;
BEGIN
  IF OLD.role = 'SUPER_ADMIN' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(827341, 1);
    SELECT pg_catalog.count(*)
      INTO v_super_admin_count
    FROM public.profiles AS profiles
    WHERE profiles.role = 'SUPER_ADMIN';

    IF v_super_admin_count <= 1 THEN
      RAISE EXCEPTION 'last_super_admin_account' USING errcode = '23514';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_last_super_admin_account_deletion()
  FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_prevent_last_super_admin_deletion
  ON public.profiles;
CREATE TRIGGER profiles_prevent_last_super_admin_deletion
BEFORE DELETE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_last_super_admin_account_deletion();
