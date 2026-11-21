# Huniya Customer Registration Security Review

**Status:** Remediation implemented in source; migrations are pending.

## Accepted, unresolved limitations

### 🟠 HIGH — Email-only registration permits account takeover

**Location:** `app/register/actions.js`, `startCustomerRegistrationAction` and `setCustomerPasswordAction`; `supabase/migrations/20261115203000_add_customer_registration_flow.sql`, `begin_customer_registration`.

The public flow authorizes initial password setup using only the submitted email plus eligibility checks. It does not prove control of that email. Someone who knows the email address of an eligible, active member can obtain a registration claim and set that account's password. The product owner explicitly approved retaining email-only registration without OTP, email verification, or magic links. Therefore this risk is accepted but not technically resolved.

### 🟡 MEDIUM — Eligibility can be inferred from public registration responses

**Location:** `app/register/actions.js`, `startCustomerRegistrationAction`.

Eligible emails can reach the password page; ineligible emails receive an error and remain on the entry page. This allows unauthenticated probing for emails with an eligible active membership. This limitation follows from email-only self-service and is also accepted for this flow.

## Resolved in source; requires migration

### Legacy account eligibility

**Location:** `supabase/migrations/20261115211600_harden_customer_registration_claims.sql`, profile backfill and `begin_customer_registration`.

The forward migration sets legacy profiles to `registration_source = 'LEGACY'` by default. Only uncompleted Supabase-invited legacy users (`invited_at` set and no password hash) are retained as registration-eligible. Existing users with a password are marked as already set up and remain able to log in. All eligibility RPCs require `registration_source = 'ADMIN'`, a USER role, registration enabled, and an active, unexpired latest membership. Existing profiles and membership/payment history are not deleted.

### Auth/profile creation consistency

**Location:** migration `20261115211600_harden_customer_registration_claims.sql`, trigger `provision_admin_member_profile`; `app/admin/memberships/actions.js`, `createMemberAccountAction`.

Admin creation now sets a service-role-controlled `app_metadata` marker. An `auth.users` trigger creates exactly one USER profile in the same PostgreSQL transaction as Auth user insertion. If profile creation fails, Auth creation fails with the transaction instead of leaving a profile-less user. The random temporary password remains server-generated and is not returned, logged, or emailed.

### Claim retry, identity binding, and replay

**Location:** `lib/auth/registration-session.js`; `app/register/actions.js`, `setCustomerPasswordAction`; migration `20261115211600_harden_customer_registration_claims.sql`.

The signed session binds user ID, claim ID, and normalized email; the database claim stores and checks that email. Failed password updates release the finalizing claim for retry. Successful completion disables registration and expires the claim; completion is idempotent for retry if the RPC response is lost. The claim expires after 15 minutes.

## Remaining cross-system consistency gap

**Location:** `app/register/actions.js`, `setCustomerPasswordAction`.

Supabase Auth Admin password updates and PostgreSQL claim completion cannot share a transaction. The completion RPC is retried and is idempotent if its first response was lost. If both completion attempts fail before the database commits, the Auth password may be changed while the profile still shows registration pending. The action releases the claim when possible; if the RPC result is uncertain, the 15-minute expiry permits starting again. No automatic transaction or reconciler spans these two services. This is a bounded operational limitation, not full atomicity.

## Other checks

- Eligibility is checked by server-only `service_role` RPCs at claim issuance, page access, and immediately before the Auth password update.
- RPCs revoke execution from `PUBLIC`, `anon`, and `authenticated`; `SECURITY DEFINER` functions set `search_path = ''`.
- The profile email backfill uses `auth.users`; a unique generated normalized email index enforces case-insensitive uniqueness.
- RLS remains enabled. No public table-write policy is added; authenticated profile column SELECT access remains narrowed.
- Password and confirmation are validated server-side; Auth updates use only the user ID from the signed registration cookie.
- Admin member creation rejects duplicate Auth emails and never accepts a role from the client.
- Service-role clients remain `server-only`.
- Existing login routes and member/payment records are not changed by the remediation migration.

## Migration, environment, and testing status

Two migrations are needed in order: `20261115203000_add_customer_registration_flow.sql`, then `20261115211600_harden_customer_registration_claims.sql`. **Neither migration has been executed as part of this remediation.** Deploy the migrations before the updated application code; the Auth profile trigger must exist before admins create new accounts.

Required server environment: `REGISTRATION_SESSION_SECRET` with at least 32 bytes, plus existing Supabase URL/publishable key and `SUPABASE_SERVICE_ROLE_KEY`. Secret values were not inspected or changed.

No live database test was performed. SQL was not executed and no database records were modified.
