"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "../../../lib/auth/server";
import {
  calculateMembershipPeriod,
  MEMBERSHIP_PLANS,
} from "../../../lib/memberships/plans";
import {
  getMemberDetails,
  getMembershipSummary,
} from "../../../lib/repositories/memberships";
import { prisma } from "../../../lib/prisma";
import { createAdminClient } from "../../../lib/supabase/admin";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isDuplicateEmailError(error) {
  const code = error?.code?.toLowerCase();
  const message = error?.message?.toLowerCase() || "";

  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    message.includes("user already registered") ||
    message.includes("email already exists")
  );
}

function getErrorCode(error) {
  return typeof error?.code === "string" && error.code
    ? error.code
    : "UNKNOWN";
}

export async function createMemberAccountAction(_previousState, formData) {
  const admin = await requireSuperAdmin();

  const fullName = String(formData.get("fullName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const plan = String(formData.get("plan") || "");
  const externalReference = readOptionalText(
    formData.get("externalReference"),
    255,
  );
  const receiptUrl = readOptionalText(formData.get("receiptUrl"), 2048);

  if (!fullName || fullName.length > 120) {
    return {
      status: "error",
      message: "Masukkan nama lengkap (maksimal 120 karakter).",
    };
  }

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return {
      status: "error",
      message: "Masukkan alamat email yang valid.",
    };
  }

  if (!MEMBERSHIP_PLANS.includes(plan)) {
    return { status: "error", message: "Pilih paket membership yang valid." };
  }

  if (formData.get("paymentConfirmed") !== "on") {
    return {
      status: "error",
      message: "Konfirmasi pembayaran anggota sebelum membuat akun.",
    };
  }

  if (
    externalReference === null &&
    String(formData.get("externalReference") || "").trim().length > 255
  ) {
    return { status: "error", message: "Referensi pembayaran terlalu panjang." };
  }

  if (
    receiptUrl === null &&
    String(formData.get("receiptUrl") || "").trim().length > 2048
  ) {
    return { status: "error", message: "URL bukti pembayaran terlalu panjang." };
  }

  if (!isValidReceiptUrl(receiptUrl)) {
    return {
      status: "error",
      message: "URL bukti pembayaran harus menggunakan HTTPS.",
    };
  }

  const supabase = await createAdminClient();
  let createdUser;

  try {
    const temporaryPassword = randomBytes(48).toString("base64url");
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: { huniya_admin_member: "true" },
    });

    if (error) {
      if (isDuplicateEmailError(error)) {
        return {
          status: "error",
          message: "Akun dengan alamat email tersebut sudah terdaftar.",
        };
      }

      console.error(
        "Admin member account creation failed.",
        getErrorCode(error),
      );
      return {
        status: "error",
        message: "Akun anggota tidak dapat dibuat. Silakan coba lagi.",
      };
    }

    createdUser = data.user;
    if (!createdUser?.id) {
      console.error(
        "Admin account creation returned no Auth user.",
        "NO_AUTH_USER_ID",
      );
      return {
        status: "error",
        message: "Akun anggota tidak dapat dibuat. Silakan coba lagi.",
      };
    }
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return {
        status: "error",
        message: "Akun dengan alamat email tersebut sudah terdaftar.",
      };
    }

    console.error(
      "Admin member account creation request failed.",
      getErrorCode(error),
    );
    return {
      status: "error",
      message: "Akun anggota tidak dapat dibuat. Silakan coba lagi.",
    };
  }

  let provisioningErrorCode;
  try {
    const startedAt = new Date();
    const { expiresAt } = calculateMembershipPeriod(startedAt, plan);

    await prisma.$transaction(async (transaction) => {
      await transaction.profile.upsert({
        where: { id: createdUser.id },
        update: {},
        create: {
          id: createdUser.id,
          role: "USER",
          fullName,
          email,
          customerRegistrationEnabled: true,
          registrationSource: "ADMIN",
        },
      });

      const profile = await transaction.profile.findUnique({
        where: { id: createdUser.id },
        select: { id: true, role: true },
      });

      if (!profile || profile.role !== "USER") {
        throw new Error("PROFILE_VERIFICATION_FAILED");
      }

      const membership = await transaction.membership.create({
        data: {
          userId: createdUser.id,
          status: "ACTIVE",
          plan,
          ...(plan === "WEEKLY" ? { price: null } : {}),
          startedAt,
          expiresAt,
        },
        select: { id: true, price: true },
      });

      await transaction.payment.create({
        data: {
          membershipId: membership.id,
          amount: membership.price,
          paymentMethod: "LYNK_ID",
          paymentStatus: "VERIFIED",
          externalReference,
          receiptUrl,
          paidAt: startedAt,
          verifiedAt: startedAt,
          verifiedBy: admin.id,
        },
      });
    });
  } catch (error) {
    provisioningErrorCode = getErrorCode(error);
  }

  if (provisioningErrorCode) {
    try {
      const { error } = await supabase.auth.admin.deleteUser(createdUser.id);
      if (error) throw error;
    } catch (rollbackError) {
      console.error(
        "Admin member profile provisioning and Auth rollback failed.",
        provisioningErrorCode,
        getErrorCode(rollbackError),
      );
      return {
        status: "error",
        message:
          "Profil anggota tidak dapat dibuat. Periksa Authentication > Users sebelum mencoba kembali.",
      };
    }

    console.error(
      "Admin member profile and membership provisioning failed.",
      provisioningErrorCode,
    );
    return {
      status: "error",
      message: "Akun anggota tidak dapat dibuat. Silakan coba lagi.",
    };
  }

  revalidatePath("/admin/memberships");
  return {
    status: "success",
    message: "Akun anggota dan membership berhasil dibuat.",
  };
}

export async function getMemberDetailsAction(memberId) {
  await requireSuperAdmin();

  if (typeof memberId !== "string" || !UUID_PATTERN.test(memberId)) {
    return { error: "Anggota tidak ditemukan." };
  }

  return getMemberDetails(memberId);
}

export async function getMembershipSummaryAction() {
  const admin = await requireSuperAdmin();
  return getMembershipSummary(admin.id);
}

function readOptionalText(value, maxLength) {
  const text = String(value || "").trim();
  if (text.length > maxLength) return null;
  return text || null;
}

function isValidReceiptUrl(value) {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export async function activateMembershipAction(_previousState, formData) {
  const admin = await requireSuperAdmin();
  const memberId = String(formData.get("memberId") || "");
  const plan = String(formData.get("plan") || "");
  const expectedMembershipId = String(
    formData.get("expectedMembershipId") || "",
  );
  const externalReference = readOptionalText(
    formData.get("externalReference"),
    255,
  );
  const receiptUrl = readOptionalText(formData.get("receiptUrl"), 2048);

  if (!UUID_PATTERN.test(memberId)) {
    return { status: "error", message: "Anggota tidak valid." };
  }

  if (!MEMBERSHIP_PLANS.includes(plan)) {
    return { status: "error", message: "Pilih paket membership yang valid." };
  }

  if (expectedMembershipId && !UUID_PATTERN.test(expectedMembershipId)) {
    return { status: "error", message: "Data membership tidak valid. Muat ulang detail anggota." };
  }

  if (
    externalReference === null &&
    String(formData.get("externalReference") || "").trim().length > 255
  ) {
    return { status: "error", message: "Referensi pembayaran terlalu panjang." };
  }

  if (
    receiptUrl === null &&
    String(formData.get("receiptUrl") || "").trim().length > 2048
  ) {
    return { status: "error", message: "URL bukti pembayaran terlalu panjang." };
  }

  if (!isValidReceiptUrl(receiptUrl)) {
    return {
      status: "error",
      message: "URL bukti pembayaran harus menggunakan HTTPS.",
    };
  }

  if (formData.get("paymentConfirmed") !== "on") {
    return {
      status: "error",
      message: "Konfirmasi bahwa pembayaran telah diterima sebelum aktivasi.",
    };
  }

  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT id
        FROM public.profiles
        WHERE id = ${memberId}::uuid
        FOR UPDATE
      `;
      const profile = await transaction.profile.findUnique({
        where: { id: memberId },
        select: { id: true, role: true },
      });
      if (!profile || profile.role !== "USER") {
        throw new Error("MEMBER_NOT_FOUND");
      }

      const latest = await transaction.membership.findFirst({
        where: { userId: memberId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, status: true, expiresAt: true },
      });
      if ((latest?.id ?? "") !== expectedMembershipId) {
        throw new Error("MEMBERSHIP_CHANGED");
      }

      const now = new Date();
      const startedAt =
        latest?.status === "ACTIVE" && latest.expiresAt > now
          ? latest.expiresAt
          : now;
      const { expiresAt } = calculateMembershipPeriod(startedAt, plan);
      const membership = await transaction.membership.create({
        data: {
          userId: memberId,
          status: "ACTIVE",
          plan,
          ...(plan === "WEEKLY" ? { price: null } : {}),
          startedAt,
          expiresAt,
        },
        select: { id: true, price: true },
      });
      await transaction.payment.create({
        data: {
          membershipId: membership.id,
          amount: membership.price,
          paymentMethod: "LYNK_ID",
          paymentStatus: "VERIFIED",
          externalReference,
          receiptUrl,
          paidAt: now,
          verifiedAt: now,
          verifiedBy: admin.id,
        },
      });
    });

    revalidatePath("/admin/memberships");
    return {
      status: "success",
      message: "Pembayaran terverifikasi dan membership berhasil disimpan.",
    };
  } catch (error) {
    if (error?.message === "MEMBERSHIP_CHANGED") {
      return {
        status: "error",
        message:
          "Data membership anggota baru saja berubah. Muat ulang detail sebelum mencoba lagi.",
      };
    }

    console.error("Membership activation request failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Aktivasi tidak dapat diselesaikan. Silakan coba lagi.",
    };
  }
}
