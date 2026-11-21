"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/auth/server";
import { createAccountAdminClient } from "../../../lib/supabase/admin";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FAILURE_MESSAGE =
  "Akun tidak dapat dihapus atau hasilnya belum dapat dipastikan. Periksa kembali daftar akun sebelum mencoba lagi.";

export async function deleteAccountAction(_previousState, formData) {
  const actor = await requireAdmin();
  const targetUserId = String(formData.get("targetUserId") || "");

  if (!UUID_PATTERN.test(targetUserId)) {
    return { status: "error", message: "Akun yang dipilih tidak valid." };
  }

  if (targetUserId === actor.id) {
    return {
      status: "error",
      message: "Anda tidak dapat menghapus akun yang sedang digunakan.",
    };
  }

  const supabase = await createAccountAdminClient();
  const { data: target, error: targetError } =
    await supabase.auth.admin.getUserById(targetUserId);

  if (targetError || !target.user) {
    if (targetError) console.error("Could not resolve account for deletion.", targetError);
    return { status: "error", message: "Akun tidak ditemukan." };
  }

  const { data: auditId, error: beginError } = await supabase.rpc(
    "begin_account_deletion",
    {
      p_target_user_id: targetUserId,
      p_actor_user_id: actor.id,
    },
  );

  if (beginError || !auditId) {
    const message = beginError?.message || "";
    if (message.includes("last_admin_account")) {
      return {
        status: "error",
        message: "Akun ini tidak dapat dihapus karena merupakan admin terakhir.",
      };
    }
    if (message.includes("cannot_delete_self")) {
      return {
        status: "error",
        message: "Anda tidak dapat menghapus akun yang sedang digunakan.",
      };
    }
    if (beginError) console.error("Could not start account deletion.", beginError);
    return { status: "error", message: FAILURE_MESSAGE };
  }

  let deleteError;
  try {
    const result = await supabase.auth.admin.deleteUser(targetUserId);
    deleteError = result.error;
  } catch (error) {
    deleteError = error;
    console.error("Supabase Auth account deletion request failed.", error);
  }

  if (deleteError) {
    if (!(deleteError instanceof Error)) {
      console.error("Supabase Auth account deletion failed.", deleteError);
    }
    const { data: audit, error: auditReadError } = await supabase
      .from("account_deletion_audit")
      .select("status")
      .eq("id", auditId)
      .maybeSingle();

    if (auditReadError) {
      console.error("Could not verify account deletion audit state.", auditReadError);
      return { status: "error", message: FAILURE_MESSAGE };
    }

    if (audit?.status !== "DELETED") {
      const { error: failError } = await supabase.rpc(
        "fail_account_deletion",
        {
          p_audit_id: auditId,
          p_failure_code: "AUTH_DELETE_FAILED",
        },
      );
      if (failError) {
        console.error("Could not finalize failed account deletion audit.", failError);
      }
      if (!failError) {
        const { data: finalAudit, error: finalAuditReadError } = await supabase
          .from("account_deletion_audit")
          .select("status")
          .eq("id", auditId)
          .maybeSingle();

        if (finalAuditReadError) {
          console.error(
            "Could not verify final account deletion audit state.",
            finalAuditReadError,
          );
        } else if (finalAudit?.status === "DELETED") {
          revalidatePath("/admin/accounts");
          return { status: "success", message: "Akun berhasil dihapus." };
        }
      }
      return { status: "error", message: FAILURE_MESSAGE };
    }
  } else {
    const { data: audit, error: auditReadError } = await supabase
      .from("account_deletion_audit")
      .select("status")
      .eq("id", auditId)
      .maybeSingle();

    if (auditReadError || audit?.status !== "DELETED") {
      if (auditReadError) {
        console.error("Could not verify completed account deletion.", auditReadError);
      }
      return { status: "error", message: FAILURE_MESSAGE };
    }
  }

  revalidatePath("/admin/accounts");
  return { status: "success", message: "Akun berhasil dihapus." };
}
