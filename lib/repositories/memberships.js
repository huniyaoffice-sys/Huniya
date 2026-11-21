import "server-only";

import { connection } from "next/server";
import { createAdminClient } from "../supabase/admin";

export const MEMBERSHIP_PAGE_SIZE = 20;

function isMissingAuthUser(error) {
  return error?.code === "user_not_found" || error?.status === 404;
}

function getDisplayStatus(membership, now) {
  if (
    membership?.status === "ACTIVE" &&
    membership.expires_at &&
    new Date(membership.expires_at).getTime() <= now
  ) {
    return "EXPIRED";
  }
  return membership?.status ?? null;
}

async function loadMemberSummary(supabase, profile, now) {
  const [authResult, membershipResult] = await Promise.all([
    supabase.auth.admin.getUserById(profile.id),
    supabase
      .from("memberships")
      .select("id, status, started_at, expires_at, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (authResult.error && !isMissingAuthUser(authResult.error)) {
    console.error("Membership member Auth lookup failed.", authResult.error);
    return { error: "Data anggota tidak dapat dimuat. Silakan coba lagi." };
  }

  if (membershipResult.error) {
    console.error("Membership latest-record lookup failed.", membershipResult.error);
    return { error: "Data membership tidak dapat dimuat. Silakan coba lagi." };
  }

  const membership = membershipResult.data;
  return {
    member: {
      id: profile.id,
      fullName: profile.full_name,
      email: authResult.data?.user?.email ?? null,
      createdAt: authResult.data?.user?.created_at ?? profile.created_at,
      latestMembershipId: membership?.id ?? null,
      membershipStatus: getDisplayStatus(membership, now),
      membershipStartedAt: membership?.started_at ?? null,
      membershipExpiresAt: membership?.expires_at ?? null,
    },
  };
}

export async function listMembershipMembers(page = 1) {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new TypeError("Membership page must be a positive integer.");
  }

  await connection();
  const now = Date.now();
  const supabase = await createAdminClient();
  const from = (page - 1) * MEMBERSHIP_PAGE_SIZE;
  const to = from + MEMBERSHIP_PAGE_SIZE - 1;

  try {
    const { data: profiles, count, error } = await supabase
      .from("profiles")
      .select("id, full_name, created_at", { count: "exact" })
      .eq("role", "USER")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error) {
      console.error("Membership profile page query failed.", error);
      return { error: "Data anggota tidak dapat dimuat. Silakan coba lagi." };
    }

    if (count === null) {
      throw new Error("Supabase did not return the exact member count.");
    }

    const results = await Promise.all(
      profiles.map((profile) => loadMemberSummary(supabase, profile, now)),
    );
    const memberError = results.find((result) => result.error)?.error;
    if (memberError) return { error: memberError };

    return {
      members: results.map((result) => result.member),
      page,
      pageSize: MEMBERSHIP_PAGE_SIZE,
      totalMembers: count,
    };
  } catch (error) {
    console.error("Membership page request failed.", error);
    return { error: "Data anggota tidak dapat dimuat. Silakan coba lagi." };
  }
}

export async function getMembershipSummary(adminId) {
  const supabase = await createAdminClient();
  const { data, error } = await supabase.rpc("admin_membership_summary", {
    p_admin_id: adminId,
  });

  if (error) {
    console.error("Membership summary request failed.", error);
    return { error: "Ringkasan membership tidak dapat dimuat. Silakan coba lagi." };
  }

  return { summary: data?.[0] ?? null };
}

export async function getMemberDetails(memberId) {
  const supabase = await createAdminClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, created_at")
    .eq("id", memberId)
    .eq("role", "USER")
    .maybeSingle();

  if (profileError) {
    console.error("Membership profile details lookup failed.", profileError);
    return { error: "Detail anggota tidak dapat dimuat. Silakan coba lagi." };
  }

  if (!profile) return { error: "Anggota tidak ditemukan." };

  const [authResult, membershipsResult] = await Promise.all([
    supabase.auth.admin.getUserById(profile.id),
    supabase
      .from("memberships")
      .select("id, status, plan, price, started_at, expires_at, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
  ]);

  if (authResult.error && !isMissingAuthUser(authResult.error)) {
    console.error("Membership member Auth lookup failed.", authResult.error);
    return { error: "Detail akun anggota tidak dapat dimuat. Silakan coba lagi." };
  }

  if (membershipsResult.error) {
    console.error("Membership history lookup failed.", membershipsResult.error);
    return { error: "Riwayat membership tidak dapat dimuat. Silakan coba lagi." };
  }

  const now = Date.now();
  const memberships = (membershipsResult.data ?? []).map((membership) => ({
    ...membership,
    displayStatus: getDisplayStatus(membership, now),
  }));
  let payments = [];

  if (memberships.length > 0) {
    const { data, error } = await supabase
      .from("payments")
      .select(
        "id, membership_id, amount, payment_method, payment_status, external_reference, receipt_url, paid_at, verified_at, verified_by, created_at",
      )
      .in(
        "membership_id",
        memberships.map((membership) => membership.id),
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (error) {
      console.error("Membership payment history lookup failed.", error);
      return { error: "Riwayat pembayaran tidak dapat dimuat. Silakan coba lagi." };
    }
    payments = data ?? [];
  }

  const latestMembership = memberships[0] ?? null;

  return {
    member: {
      id: profile.id,
      fullName: profile.full_name,
      email: authResult.data?.user?.email ?? null,
      createdAt: authResult.data?.user?.created_at ?? profile.created_at,
      latestMembership: latestMembership
        ? {
            ...latestMembership,
          }
        : null,
      memberships,
      payments,
      serverNow: new Date(now).toISOString(),
    },
  };
}
