REVOKE TRUNCATE, TRIGGER, REFERENCES
  ON TABLE
    public.profiles,
    public.memberships,
    public.payments,
    public.properties,
    public.account_deletion_audit
  FROM anon, authenticated;

REVOKE ALL
  ON TABLE public.properties, public.account_deletion_audit
  FROM anon, authenticated;

ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;

REVOKE ALL
  ON TABLE public._prisma_migrations
  FROM anon, authenticated;
