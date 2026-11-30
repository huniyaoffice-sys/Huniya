"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireAdmin } from "../../../lib/auth/server";
import {
  createFacility,
  deleteFacility,
  importLegacyFacilities,
  listFacilities,
  setFacilityActive,
  updateFacility,
} from "../../../lib/repositories/facilities";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ICONS = new Set([
  "properties",
  "bed",
  "window",
  "wifi",
  "kitchen",
  "parking",
  "security",
  "laundry",
  "service",
  "ac",
  "gym",
  "kolamrenang",
  "kursi",
  "lemari",
  "meja",
  "shower",
  "toilet",
  "tv",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

function parseFacilityInput(input) {
  if (!isRecord(input)) return { error: "Data fasilitas tidak valid." };
  if (typeof input.name !== "string" || !input.name.trim()) {
    return { error: "Nama fasilitas wajib diisi." };
  }
  const name = input.name.trim();
  if (name.length > 100) {
    return { error: "Nama fasilitas maksimal 100 karakter." };
  }
  if (typeof input.icon !== "string" || !ICONS.has(input.icon)) {
    return { error: "Ikon fasilitas tidak valid." };
  }
  if (typeof input.description !== "string" || input.description.length > 500) {
    return { error: "Deskripsi fasilitas maksimal 500 karakter." };
  }

  return {
    value: { name, icon: input.icon, description: input.description.trim() },
  };
}

function invalidateFacilityPages() {
  revalidatePath("/admin/facilities");
  revalidatePath("/admin/properties");
  revalidatePath("/admin/properties/new");
}

export async function listFacilitiesAction() {
  await requireAdmin();
  try {
    return { status: "success", facilities: await listFacilities() };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin facility list failed.", getErrorCode(error));
    return { status: "error", message: "Fasilitas tidak dapat dimuat." };
  }
}

export async function importLegacyFacilitiesAction(input) {
  await requireAdmin();
  if (!Array.isArray(input) || input.length > 500) {
    return { status: "error", message: "Data fasilitas lama tidak valid." };
  }

  const facilities = [];
  for (const item of input) {
    const parsed = parseFacilityInput(item);
    if (
      parsed.error ||
      typeof item.id !== "string" ||
      !UUID_PATTERN.test(item.id)
    ) {
      return {
        status: "error",
        message: parsed.error || "ID fasilitas lama tidak valid.",
      };
    }

    const createdAt =
      typeof item.createdAt === "string" &&
      !Number.isNaN(Date.parse(item.createdAt))
        ? new Date(item.createdAt)
        : undefined;
    facilities.push({
      id: item.id,
      ...parsed.value,
      isActive: item.isActive !== false,
      ...(createdAt ? { createdAt } : {}),
    });
  }

  try {
    await importLegacyFacilities(facilities);
    invalidateFacilityPages();
    return { status: "success" };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Legacy facility import failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Katalog fasilitas lama tidak dapat dipindahkan.",
    };
  }
}

export async function createFacilityAction(input) {
  await requireAdmin();
  const parsed = parseFacilityInput(input);
  if (parsed.error) return { status: "error", message: parsed.error };

  try {
    const facility = await createFacility(parsed.value);
    invalidateFacilityPages();
    return { status: "success", facility };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof Error && error.message.includes("sudah ada")) {
      return { status: "error", message: error.message };
    }
    console.error("Admin facility creation failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Fasilitas tidak dapat disimpan. Silakan coba lagi.",
    };
  }
}

export async function updateFacilityAction(id, input) {
  await requireAdmin();
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    return { status: "error", message: "ID fasilitas tidak valid." };
  }
  const parsed = parseFacilityInput(input);
  if (parsed.error) return { status: "error", message: parsed.error };

  try {
    const facility = await updateFacility(id, parsed.value);
    if (!facility) {
      return { status: "error", message: "Fasilitas tidak ditemukan." };
    }
    invalidateFacilityPages();
    return { status: "success", facility };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof Error && error.message.includes("sudah ada")) {
      return { status: "error", message: error.message };
    }
    console.error("Admin facility update failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Fasilitas tidak dapat diperbarui. Silakan coba lagi.",
    };
  }
}

export async function setFacilityActiveAction(id, isActive) {
  await requireAdmin();
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    return { status: "error", message: "ID fasilitas tidak valid." };
  }
  if (typeof isActive !== "boolean") {
    return { status: "error", message: "Status fasilitas tidak valid." };
  }

  try {
    const facility = await setFacilityActive(id, isActive);
    if (!facility) {
      return { status: "error", message: "Fasilitas tidak ditemukan." };
    }
    invalidateFacilityPages();
    return { status: "success", facility };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin facility status update failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Status fasilitas tidak dapat diperbarui.",
    };
  }
}

export async function deleteFacilityAction(id) {
  await requireAdmin();
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    return { status: "error", message: "ID fasilitas tidak valid." };
  }

  try {
    const result = await deleteFacility(id);
    if (!result.deleted) {
      return {
        status: "error",
        message: result.assignmentCount
          ? "Fasilitas masih digunakan oleh properti. Nonaktifkan fasilitas, bukan menghapusnya."
          : "Fasilitas tidak ditemukan.",
      };
    }
    invalidateFacilityPages();
    return { status: "success" };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin facility deletion failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Fasilitas tidak dapat dihapus. Silakan coba lagi.",
    };
  }
}
