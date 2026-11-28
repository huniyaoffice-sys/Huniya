"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireAdmin } from "../../../../lib/auth/server";
import {
  createPropertyImage,
  deletePropertyImage,
  getPropertyImageForMutation,
  getPropertyImageUploadState,
  listPropertyImages,
  reorderPropertyImages,
  setPropertyImageCover,
  updatePropertyImageDetails,
} from "../../../../lib/repositories/property-images";
import {
  createPropertyImageSignedUpload,
  deletePropertyImageObject,
  getPropertyImageObjectInfo,
  getPropertyImagePublicUrl,
  MAX_PROPERTY_IMAGE_SIZE,
  PROPERTY_IMAGE_MIME_TYPES,
} from "../../../../lib/storage/property-image-storage";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;
const PROPERTY_IMAGE_CATEGORIES = new Set([
  "EXTERIOR",
  "BEDROOM",
  "BATHROOM",
  "KITCHEN",
  "PARKING",
  "COMMON_AREA",
  "FACILITIES",
  "OTHER",
]);
const STORAGE_KEY_PATTERN =
  /^properties\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidUuid(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

function isValidStorageKey(propertyId, storageKey) {
  return (
    typeof storageKey === "string" &&
    STORAGE_KEY_PATTERN.test(storageKey) &&
    storageKey.startsWith(`properties/${propertyId}/`)
  );
}

function invalidatePropertyImagePages(propertyId) {
  revalidatePath("/admin/properties");
  revalidatePath("/admin");
  revalidatePath(`/admin/properties/${propertyId}/photos`);
}

function validateImageDetails(input) {
  if (!isRecord(input)) return { error: "Data foto tidak valid." };
  if (!PROPERTY_IMAGE_CATEGORIES.has(input.category)) {
    return { error: "Kategori foto tidak valid." };
  }
  const caption = input.caption ?? "";
  if (
    typeof caption !== "string" ||
    caption.length > 200 ||
    CONTROL_CHARACTERS.test(caption)
  ) {
    return { error: "Keterangan foto maksimal 200 karakter." };
  }
  if (
    typeof input.fileName !== "string" ||
    input.fileName.trim().length === 0 ||
    input.fileName.trim().length > 255 ||
    CONTROL_CHARACTERS.test(input.fileName)
  ) {
    return { error: "Nama file foto tidak valid." };
  }
  if (
    typeof input.mimeType !== "string" ||
    !Object.hasOwn(PROPERTY_IMAGE_MIME_TYPES, input.mimeType)
  ) {
    return { error: "Format foto harus JPG, PNG, atau WebP." };
  }
  if (
    !Number.isInteger(input.size) ||
    input.size <= 0 ||
    input.size > MAX_PROPERTY_IMAGE_SIZE
  ) {
    return { error: "Ukuran foto maksimal 5 MB." };
  }

  return {
    value: {
      category: input.category,
      caption: caption.trim(),
      fileName: input.fileName.trim(),
      mimeType: input.mimeType,
      size: input.size,
    },
  };
}

export async function listPropertyImagesAction(propertyId) {
  await requireAdmin();
  if (!isValidUuid(propertyId)) {
    return { status: "error", message: "ID properti tidak valid." };
  }

  try {
    const state = await getPropertyImageUploadState(propertyId);
    if (!state) {
      return { status: "error", message: "Properti tidak ditemukan." };
    }
    const images = await listPropertyImages(propertyId);
    return { status: "success", images };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property image listing failed.", getSafeErrorCode(error));
    return {
      status: "error",
      message: "Foto properti tidak dapat dimuat. Silakan coba lagi.",
    };
  }
}

export async function createPropertyImageUploadAction(propertyId, input) {
  await requireAdmin();
  if (!isValidUuid(propertyId)) {
    return { status: "error", message: "ID properti tidak valid." };
  }
  if (
    !isRecord(input) ||
    typeof input.mimeType !== "string" ||
    !Object.hasOwn(PROPERTY_IMAGE_MIME_TYPES, input.mimeType)
  ) {
    return { status: "error", message: "Format foto harus JPG, PNG, atau WebP." };
  }
  if (
    !Number.isInteger(input.size) ||
    input.size <= 0 ||
    input.size > MAX_PROPERTY_IMAGE_SIZE
  ) {
    return { status: "error", message: "Ukuran foto maksimal 5 MB." };
  }

  try {
    const state = await getPropertyImageUploadState(propertyId);
    if (!state) {
      return { status: "error", message: "Properti tidak ditemukan." };
    }
    if (state.imageCount >= 10) {
      return {
        status: "error",
        message: "Maksimal 10 foto untuk setiap properti.",
      };
    }

    const upload = await createPropertyImageSignedUpload(
      propertyId,
      input.mimeType,
    );
    return { status: "success", upload };
  } catch (error) {
    unstable_rethrow(error);
    console.error(
      "Admin property image upload URL creation failed.",
      getSafeErrorCode(error),
    );
    return {
      status: "error",
      message: "Tautan unggah foto tidak dapat dibuat. Silakan coba lagi.",
    };
  }
}

export async function confirmPropertyImageUploadAction(propertyId, input) {
  await requireAdmin();
  if (!isValidUuid(propertyId)) {
    return { status: "error", message: "ID properti tidak valid." };
  }
  const details = validateImageDetails(input);
  if (details.error) return { status: "error", message: details.error };
  if (!isValidStorageKey(propertyId, input.storageKey)) {
    return { status: "error", message: "Kunci penyimpanan foto tidak valid." };
  }

  let objectNeedsCleanup = true;
  try {
    const objectInfo = await getPropertyImageObjectInfo(
      propertyId,
      input.storageKey,
    );
    const expectedExtension = PROPERTY_IMAGE_MIME_TYPES[details.value.mimeType];
    if (
      !Number.isInteger(objectInfo.size) ||
      objectInfo.size <= 0 ||
      objectInfo.size > MAX_PROPERTY_IMAGE_SIZE ||
      objectInfo.size !== details.value.size ||
      objectInfo.mimeType !== details.value.mimeType ||
      !input.storageKey.endsWith(`.${expectedExtension}`)
    ) {
      await deletePropertyImageObject(propertyId, input.storageKey);
      objectNeedsCleanup = false;
      return {
        status: "error",
        message: "Foto tidak sesuai format atau ukuran yang diizinkan.",
      };
    }

    const url = await getPropertyImagePublicUrl(propertyId, input.storageKey);
    let result;
    try {
      result = await createPropertyImage({
        ...details.value,
        propertyId,
        storageKey: input.storageKey,
        url,
      });
    } catch (error) {
      unstable_rethrow(error);
      try {
        await deletePropertyImageObject(propertyId, input.storageKey);
        objectNeedsCleanup = false;
      } catch (cleanupError) {
        unstable_rethrow(cleanupError);
        console.error(
          "Rejected property image cleanup failed.",
          getSafeErrorCode(cleanupError),
        );
      }
      throw error;
    }

    if (result.status !== "created") {
      await deletePropertyImageObject(propertyId, input.storageKey);
      objectNeedsCleanup = false;
      return {
        status: "error",
        message:
          result.status === "limit_reached"
            ? "Maksimal 10 foto untuk setiap properti."
            : "Properti tidak ditemukan.",
      };
    }

    objectNeedsCleanup = false;
    invalidatePropertyImagePages(propertyId);
    return {
      status: "success",
      message: "Foto properti berhasil disimpan.",
      image: result.image,
    };
  } catch (error) {
    unstable_rethrow(error);
    if (objectNeedsCleanup) {
      try {
        await deletePropertyImageObject(propertyId, input.storageKey);
      } catch (cleanupError) {
        unstable_rethrow(cleanupError);
        console.error(
          "Failed property image upload cleanup failed.",
          getSafeErrorCode(cleanupError),
        );
      }
    }
    console.error(
      "Admin property image upload confirmation failed.",
      getSafeErrorCode(error),
    );
    return {
      status: "error",
      message: "Foto tidak dapat disimpan. Silakan coba lagi.",
    };
  }
}

export async function reorderPropertyImagesAction(propertyId, imageIds) {
  await requireAdmin();
  if (!isValidUuid(propertyId)) {
    return { status: "error", message: "ID properti tidak valid." };
  }
  if (
    !Array.isArray(imageIds) ||
    imageIds.length > 10 ||
    imageIds.some((id) => !isValidUuid(id))
  ) {
    return { status: "error", message: "Urutan foto tidak valid." };
  }

  try {
    const result = await reorderPropertyImages(propertyId, imageIds);
    if (result.status === "not_found") {
      return { status: "error", message: "Properti tidak ditemukan." };
    }
    if (result.status === "invalid_order") {
      return { status: "error", message: "Urutan foto tidak valid." };
    }
    invalidatePropertyImagePages(propertyId);
    return { status: "success", message: "Urutan foto berhasil diperbarui." };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property image reorder failed.", getSafeErrorCode(error));
    return {
      status: "error",
      message: "Urutan foto tidak dapat disimpan. Silakan coba lagi.",
    };
  }
}

export async function setPropertyImageCoverAction(propertyId, imageId) {
  await requireAdmin();
  if (!isValidUuid(propertyId) || !isValidUuid(imageId)) {
    return { status: "error", message: "ID properti atau foto tidak valid." };
  }

  try {
    const result = await setPropertyImageCover(propertyId, imageId);
    if (result.status === "not_found") {
      return { status: "error", message: "Foto properti tidak ditemukan." };
    }
    invalidatePropertyImagePages(propertyId);
    return { status: "success", message: "Sampul properti berhasil diperbarui." };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property image cover update failed.", getSafeErrorCode(error));
    return {
      status: "error",
      message: "Sampul foto tidak dapat diperbarui. Silakan coba lagi.",
    };
  }
}

export async function updatePropertyImageDetailsAction(
  propertyId,
  imageId,
  input,
) {
  await requireAdmin();
  if (!isValidUuid(propertyId) || !isValidUuid(imageId)) {
    return { status: "error", message: "ID properti atau foto tidak valid." };
  }
  if (
    !isRecord(input) ||
    !PROPERTY_IMAGE_CATEGORIES.has(input.category) ||
    typeof input.caption !== "string" ||
    input.caption.length > 200 ||
    CONTROL_CHARACTERS.test(input.caption)
  ) {
    return { status: "error", message: "Kategori atau keterangan foto tidak valid." };
  }

  try {
    const result = await updatePropertyImageDetails(
      propertyId,
      imageId,
      {
        category: input.category,
        caption: input.caption.trim(),
      },
    );
    if (result.status === "not_found") {
      return { status: "error", message: "Foto properti tidak ditemukan." };
    }
    invalidatePropertyImagePages(propertyId);
    return { status: "success", message: "Detail foto berhasil diperbarui." };
  } catch (error) {
    unstable_rethrow(error);
    console.error(
      "Admin property image details update failed.",
      getSafeErrorCode(error),
    );
    return {
      status: "error",
      message: "Detail foto tidak dapat diperbarui. Silakan coba lagi.",
    };
  }
}

export async function deletePropertyImageAction(propertyId, imageId) {
  await requireAdmin();
  if (!isValidUuid(propertyId) || !isValidUuid(imageId)) {
    return { status: "error", message: "ID properti atau foto tidak valid." };
  }

  try {
    const image = await getPropertyImageForMutation(propertyId, imageId);
    if (!image) {
      return { status: "error", message: "Foto properti tidak ditemukan." };
    }

    await deletePropertyImageObject(propertyId, image.storageKey);
    const result = await deletePropertyImage(propertyId, imageId);
    if (result.status === "not_found") {
      return { status: "error", message: "Foto properti tidak ditemukan." };
    }
    invalidatePropertyImagePages(propertyId);
    return { status: "success", message: "Foto properti berhasil dihapus." };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property image deletion failed.", getSafeErrorCode(error));
    return {
      status: "error",
      message: "Foto tidak dapat dihapus. Silakan coba lagi.",
    };
  }
}
