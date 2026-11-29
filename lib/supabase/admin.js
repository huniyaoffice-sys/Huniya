import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { isVerifiedAdminUser, requireSuperAdmin } from "../auth/server";

function createServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export async function createAdminClient() {
  await requireSuperAdmin();
  return createServiceRoleClient();
}

export function createAccountAdminClient(adminUser) {
  if (!isVerifiedAdminUser(adminUser)) {
    throw new TypeError("A verified admin user is required.");
  }
  return createServiceRoleClient();
}
