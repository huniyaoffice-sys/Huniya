# Huniya Customer Registration Security Review

**Scope:** Static, read-only review of the customer registration implementation and its related auth, profile, membership, and payment code.

**Database status:** No SQL was executed and no live database or records were inspected. Findings about existing account data are conditional.

## Findings

### 🟠 HIGH — Password setup does not prove email ownership

**Location:** `app/register/actions.js`, `startCustomerRegistrationAction` and `setCustomerPasswordAction`; migration `supabase/migrations/20261115203000_add_customer_registration_flow.sql`, `begin_customer_registration`.

The public registration action issues a password-setup claim based only on the submitted email. Although the database confirms a matching eligible profile and active membership, it does not verify control of that email address. The claim holder can then set the Auth password and mark the email confirmed. Someone who knows an eligible member's email could take over the account.

**Recommendation:** Require proof of email possession before issuing the claim, and only confirm the email after that proof. This conflicts with the explicit no-OTP/no-email-verification requirement and requires a product decision before remediation.

### 🟡 MEDIUM — Legacy USER profiles are enabled without confirming account provenance

**Location:** `supabase/migrations/20261115203000_add_customer_registration_flow.sql`, profile backfill.

The migration enables registration for every existing `USER` profile. A legacy user with no stored Auth password and an active membership may therefore use this flow even if the account was not created by the admin account-creation process. Whether affected profiles exist was not verified.

**Recommendation:** Enable registration only for profiles positively identified as belonging to the intended admin-created cohort.

### 🟡 MEDIUM — Public responses reveal eligible active-member emails

**Location:** `app/register/actions.js`, `startCustomerRegistrationAction`.

Eligible emails are redirected to `/register/password`, while ineligible emails receive an error response. An unauthenticated requester can distinguish whether an email belongs to an account with an active, unexpired membership.

**Recommendation:** Use a generic public response and avoid distinguishing eligibility before the requester proves email ownership.

## Correctness observation

**Location:** `app/register/actions.js`, `setCustomerPasswordAction`; migration `supabase/migrations/20261115203000_add_customer_registration_flow.sql`, `claim_customer_password_setup` and `complete_customer_password_setup`.

If the Auth password update fails after the database marks a claim as finalizing, the customer cannot immediately retry; the claim expires after 15 minutes. If Auth succeeds but the completion RPC fails, the Auth password may be changed while the profile still appears to need password setup. The Auth Admin API and PostgreSQL RPC cannot participate in one transaction, so this cross-system inconsistency is an unavoidable failure gap in the current design.

## Checks that passed

- Registration claims are HMAC-signed and bind both the user ID and claim ID; verification uses constant-time signature comparison.
- Registration eligibility checks the latest membership for `ACTIVE` status and an expiration later than server time.
- Claim creation/finalization locks the profile row; the migration adds a unique index on trimmed, lowercased email.
- Registration RPC execution is granted only to `service_role`, and `SECURITY DEFINER` functions set an explicit empty `search_path`.
- RLS remains enabled. The migration narrows authenticated profile column-level SELECT grants rather than adding public table access.
- Temporary passwords are generated server-side with cryptographically secure randomness and are not returned, logged, or emailed.
- Admin member creation uses Supabase Admin `createUser`, assigns a fixed `USER` role, handles duplicate email errors, and attempts to delete a newly created Auth account if profile insertion fails.
- Service-role clients are marked `server-only`; reviewed client components do not import them.
- Existing login role checks remain in place. The reviewed `/home` page did not expose member-only data or actions.

## Migration and test status

The migration was reviewed statically only. **It has not been applied.** No SQL was executed, no records were modified, and no live database test was performed.

The flow requires the server-side environment variable `REGISTRATION_SESSION_SECRET`, configured with at least 32 bytes. Existing Supabase server configuration and `SUPABASE_SERVICE_ROLE_KEY` are also required; secret values were not inspected.
