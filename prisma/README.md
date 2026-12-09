# Prisma database schema

The Prisma schema is the source for the application tables. The migration
`20261121100859_0_init` was generated with `prisma migrate dev --create-only`;
its SQL has not been applied to Supabase.

The legacy files in `supabase/migrations/` remain reference material. The
baseline consolidates their final schema state rather than replaying their
intermediate `ALTER`, `DROP`, and replacement steps.

## Models and legacy tables

| Prisma model | Database table | Legacy source | Baseline |
| --- | --- | --- | --- |
| `Profile` | `public.profiles` | `20261115161000`, `20261115203000`, `20261115211600`, `20261115220000`, `20261118230800` | Final role, registration, email, and profile access shape retained. `normalized_email` is a stored generated column in SQL and is `@ignore`d in Prisma Client to prevent writes. |
| `Membership` | `public.memberships` | `20261115185800`, `20261115220000`, `20261209213000` | Weekly/monthly checks, nullable price with the existing monthly default, nullable user reference, `former_user_id`, and delete behavior retained. |
| `Payment` | `public.payments` | `20261115185900`, `20261209213000` | Nullable amount for unconfigured package prices, Lynk ID method, payment status checks, and relations retained. |
| `Property` | `public.properties` | `20261115080000` | PostGIS geography, checks, indexes, update trigger, and RLS retained. |
| `PropertyImage` | `public.property_images` | `20261122184026` | Property photo metadata and storage references. |
| `Facility` | `public.facilities` | `20261130193000` | Shared facility catalog used by property assignments. |
| `PropertyFacility` | `public.property_facilities` | `20261130193000` | Property-to-facility join table with a composite primary key. |
| `AccountDeletionAudit` | `public.account_deletion_audit` | `20261115220000` | Role/status checks, pending-target uniqueness, and audit behavior retained. |

The legacy columns with allowed-value constraints are PostgreSQL `text`, not
native enums. The schema therefore keeps them as `String`; equivalent `CHECK`
constraints are in the baseline SQL rather than changing the stored types.

## Custom SQL retained from the final legacy state

| Object | Legacy migration(s) | Baseline status |
| --- | --- | --- |
| Facility catalog and property assignments | `20261130193000` | Facility tables, foreign keys, composite assignment key, RLS, and grants included. |
| `extensions` schema and PostGIS extension | `20261115080000` | Included before the property table. |
| `profiles.id` foreign key to `auth.users(id)` | `20261115161000` | Included with `ON DELETE CASCADE`; intentionally not modeled as a Prisma `auth` schema. |
| Stored `profiles.normalized_email` and partial unique index | `20261115203000`, `20261115211600` | Included in SQL. |
| Role, registration, membership, payment, property, and deletion-audit checks | `20261115080000`, `20261115161000`, `20261115185800`, `20261115185900`, `20261115211600`, `20261115220000`, `20261130193000`, `20261209213000` | Final constraints included, including weekly memberships, nullable unconfigured prices, and the `Texas` property type. |
| Property GIST index and location comment | `20261115080000` | Included in SQL. |
| Timestamp triggers | `20261115080000`, `20261115161000`, `20261115185800` | Property, profile, and membership triggers included. |
| Auth profile-provisioning trigger | `20261115211600` | Included with the admin-member metadata marker. |
| Profile deletion audit trigger | `20261115220000` | Included, including last-admin protection and membership history retention. |
| `admin_activate_monthly_membership`, `admin_membership_summary` | `20261115194000`, `20261209213000` | The legacy monthly-only activation function is removed; the summary function and service-role grant are retained. |
| Registration claim/validation/completion/release functions | `20261115203000`, `20261115211600` | Latest three-argument email-bound signatures and service-role grants included. |
| `is_super_admin` | `20261115190500` | Function, authenticated execute grant, and profile policy included. |
| Account-deletion start/failure functions | `20261115220000` | Function bodies and service-role grants included. |
| RLS policies and table/column grants | `20261115080000`, `20261115161000`, `20261115185800`, `20261115185900`, `20261115190500`, `20261115203000`, `20261115220000`, `20261118230800` | Final effective policies and grants included; `properties` intentionally has no policies. |

Because Prisma does not represent every PostGIS, generated-column, check,
trigger, policy, and function detail in this schema, those objects must remain
in the SQL migration. Review future schema diffs against this SQL before
creating additional migrations.

RLS is retained for access paths using Supabase roles. Prisma uses the database
role directly, so server-side callers still need explicit authorization checks.
