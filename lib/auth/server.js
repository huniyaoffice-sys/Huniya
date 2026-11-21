import "server-only";

import { redirect } from "next/navigation";
import { prisma } from "../prisma";
import { createClient } from "../supabase/server";

export async function requireSuperAdmin() {
  const { user, role } = await getAuthorizedProfile();
  if (role !== "SUPER_ADMIN") redirect("/home");
  return user;
}

export async function requireAdmin() {
  const { user, role } = await getAuthorizedProfile();
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") redirect("/home");
  return user;
}

function getShortErrorCode(error) {
  return typeof error?.code === "string" &&
    /^[A-Za-z0-9_-]{1,32}$/.test(error.code)
    ? error.code
    : "UNKNOWN";
}

export async function getAdminAccess() {
  let user;
  try {
    const supabase = await createClient();
    const {
      data: { user: authenticatedUser },
      error: authError,
    } = await supabase.auth.getUser();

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
    profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { role: true },
    });
  } catch (error) {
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
  } = await supabase.auth.getUser();

  if (authError && authError.name !== "AuthSessionMissingError") {
    throw new Error("Unable to verify the authenticated user.", {
      cause: authError,
    });
  }

  if (!user) redirect("/login");

  let profile;
  try {
    profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { role: true },
    });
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
