import "server-only";

import { redirect, unstable_rethrow } from "next/navigation";
import { prisma } from "../prisma";
import { measurePerformance } from "../performance/timing";
import { createClient } from "../supabase/server";

const verifiedAdminUsers = new WeakSet();
const verifiedAdminRoles = new WeakMap();

export async function requireSuperAdmin() {
  const { user, role } = await getAuthorizedProfile();
  if (role !== "SUPER_ADMIN") redirect("/home");
  verifiedAdminUsers.add(user);
  verifiedAdminRoles.set(user, role);
  return user;
}

export async function requireAdmin() {
  const { user, role } = await getAuthorizedProfile();
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") redirect("/home");
  verifiedAdminUsers.add(user);
  verifiedAdminRoles.set(user, role);
  return user;
}

export function isVerifiedAdminUser(user) {
  return user !== null && typeof user === "object" && verifiedAdminUsers.has(user);
}

export function isVerifiedSuperAdminUser(user) {
  return isVerifiedAdminUser(user) && verifiedAdminRoles.get(user) === "SUPER_ADMIN";
}

export async function getCurrentAdminRole() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await measurePerformance("auth.supabase.getUser", () =>
      supabase.auth.getUser(),
    );

    if (authError) {
      console.error(
        "Admin UI role lookup failed.",
        getShortErrorCode(authError),
      );
      return null;
    }
    if (!user) return null;

    const profile = await measurePerformance(
      "auth.prisma.role_lookup",
      () =>
        prisma.profile.findUnique({
          where: { id: user.id },
          select: { role: true },
        }),
    );

    return profile?.role === "ADMIN" || profile?.role === "SUPER_ADMIN"
      ? profile.role
      : null;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin UI role lookup failed.", getShortErrorCode(error));
    return null;
  }
}

function getShortErrorCode(error) {
  const safeValue = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value)
      ? value
      : null;

  return safeValue(error?.code) ?? safeValue(error?.name) ?? "UNKNOWN";
}

export async function getAdminAccess() {
  let user;
  try {
    const supabase = await createClient();
    const {
      data: { user: authenticatedUser },
      error: authError,
    } = await measurePerformance("auth.supabase.getUser", () =>
      supabase.auth.getUser(),
    );

    if (authError) {
      if (
        authError.name === "AuthSessionMissingError" ||
        authError.status === 401
      ) {
        return { ok: false, status: 401 };
      }

      console.error(
        "Admin access authentication check failed.",
        getShortErrorCode(authError),
      );
      return { ok: false, status: 503 };
    }

    user = authenticatedUser;
  } catch (error) {
    unstable_rethrow(error);

    if (
      error?.name === "AuthSessionMissingError" ||
      error?.status === 401
    ) {
      return { ok: false, status: 401 };
    }

    console.error(
      "Admin access authentication check failed.",
      getShortErrorCode(error),
    );
    return { ok: false, status: 503 };
  }

  if (!user) return { ok: false, status: 401 };

  let profile;
  try {
    profile = await measurePerformance(
      "auth.prisma.role_lookup",
      () =>
        prisma.profile.findUnique({
          where: { id: user.id },
          select: { role: true },
        }),
    );
  } catch (error) {
    unstable_rethrow(error);

    console.error(
      "Admin access role lookup failed.",
      getShortErrorCode(error),
    );
    return { ok: false, status: 503 };
  }

  if (!profile || (profile.role !== "ADMIN" && profile.role !== "SUPER_ADMIN")) {
    return { ok: false, status: 403 };
  }

  return { ok: true };
}

async function getAuthorizedProfile() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await measurePerformance("auth.supabase.getUser", () =>
    supabase.auth.getUser(),
  );

  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error("Unable to verify the authenticated user.", {
      cause: authError,
    });
  }

  if (!user) redirect("/login");

  let profile;
  try {
    profile = await measurePerformance(
      "auth.prisma.role_lookup",
      () =>
        prisma.profile.findUnique({
          where: { id: user.id },
          select: { role: true },
        }),
    );
  } catch (error) {
    const errorCode =
      typeof error?.code === "string" &&
      /^[A-Za-z0-9_-]{1,32}$/.test(error.code)
        ? error.code
        : error instanceof Error
          ? error.name
          : "UnknownError";
    console.error("Prisma authorization role lookup failed.", errorCode);
    throw new Error("Unable to verify the user's authorization role.");
  }

  if (!profile) redirect("/home");

  return { user, role: profile.role };
}
