"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "../../../lib/auth/server";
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
  await requireSuperAdmin();

  const fullName = String(formData.get("fullName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();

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

  let profileErrorCode;
  try {
    await prisma.profile.upsert({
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

    const profile = await prisma.profile.findUnique({
      where: { id: createdUser.id },
      select: { id: true, role: true },
    });

    if (!profile || profile.role !== "USER") {
      profileErrorCode = "PROFILE_VERIFICATION_FAILED";
    }
  } catch (error) {
    profileErrorCode = getErrorCode(error);
  }

  if (profileErrorCode) {
    try {
      const { error } = await supabase.auth.admin.deleteUser(createdUser.id);
      if (error) throw error;
    } catch (rollbackError) {
      console.error(
        "Admin member profile provisioning and Auth rollback failed.",
        profileErrorCode,
        getErrorCode(rollbackError),
      );
      return {
        status: "error",
        message:
          "Profil anggota tidak dapat dibuat. Periksa Authentication > Users sebelum mencoba kembali.",
      };
    }

    console.error("Admin member profile provisioning failed.", profileErrorCode);
    return {
      status: "error",
      message: "Akun anggota tidak dapat dibuat. Silakan coba lagi.",
    };
  }

  revalidatePath("/admin/memberships");
  return {
    status: "success",
    message: "Akun anggota berhasil dibuat.",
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

export async function activateMonthlyMembershipAction(_previousState, formData) {
  const admin = await requireSuperAdmin();
  const memberId = String(formData.get("memberId") || "");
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
    const supabase = await createAdminClient();
    const { data, error } = await supabase.rpc(
      "admin_activate_monthly_membership",
      {
        p_user_id: memberId,
        p_verified_by: admin.id,
        p_expected_latest_membership_id: expectedMembershipId || null,
        p_external_reference: externalReference,
        p_receipt_url: receiptUrl,
      },
    );

    if (error) {
      if (error.message?.includes("membership_changed")) {
        return {
          status: "error",
          message:
            "Data membership anggota baru saja berubah. Muat ulang detail sebelum mencoba lagi.",
        };
      }

      console.error("Monthly membership activation failed.", error);
      return {
        status: "error",
        message:
          "Aktivasi tidak dapat diselesaikan. Periksa data anggota dan coba lagi.",
      };
    }

    const activation = data?.[0];
    if (!activation?.membership_id || !activation?.payment_id) {
      console.error("Membership activation RPC returned an incomplete result.");
      return {
        status: "error",
        message:
          "Aktivasi tidak dapat dipastikan. Muat ulang detail sebelum mencoba lagi.",
      };
    }

    revalidatePath("/admin/memberships");
    return {
      status: "success",
      message: "Pembayaran terverifikasi dan membership berhasil diaktifkan.",
    };
  } catch (error) {
    console.error("Monthly membership activation request failed.", error);
    return {
      status: "error",
      message: "Aktivasi tidak dapat diselesaikan. Silakan coba lagi.",
    };
  }
}
