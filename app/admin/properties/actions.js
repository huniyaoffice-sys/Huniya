"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  requireAdmin,
  requireSuperAdmin,
} from "../../../lib/auth/server";
import {
  createProperty,
  deleteProperty,
  getPropertyById,
  updateProperty,
} from "../../../lib/repositories/properties";
import { PROPERTY_TYPES } from "../../../lib/property-types";
import { deletePropertyImageObjects } from "../../../lib/storage/property-image-storage";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;
const VALID_PROPERTY_TYPES = new Set(PROPERTY_TYPES);
const PROPERTY_CATEGORIES = new Set(["Exclusive", "Standard"]);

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

function parseOptionalText(value, label, maxLength) {
  if (value == null) return { value: null };
  if (typeof value !== "string") {
    return { error: `${label} harus berupa teks.` };
  }
  if (CONTROL_CHARACTERS.test(value)) {
    return { error: `${label} tidak boleh berisi karakter kontrol.` };
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return { error: `${label} maksimal ${maxLength} karakter.` };
  }

  return { value: trimmed || null };
}

function parseEnum(value, label, options) {
  const parsed = parseOptionalText(value, label, 32);
  if (parsed.error || parsed.value == null) return parsed;
  if (!options.has(parsed.value)) {
    return { error: `Pilihan ${label.toLowerCase()} tidak valid.` };
  }
  return parsed;
}

function parseCoordinates(input) {
  const latitudeValue = input.latitude;
  const longitudeValue = input.longitude;
  const hasLatitude =
    latitudeValue !== undefined &&
    latitudeValue !== null &&
    latitudeValue !== "";
  const hasLongitude =
    longitudeValue !== undefined &&
    longitudeValue !== null &&
    longitudeValue !== "";

  if (hasLatitude !== hasLongitude) {
    return {
      error: "Latitude dan longitude harus diisi berpasangan.",
    };
  }
  if (!hasLatitude) return { latitude: null, longitude: null };

  if (
    typeof latitudeValue !== "number" ||
    typeof longitudeValue !== "number" ||
    !Number.isFinite(latitudeValue) ||
    !Number.isFinite(longitudeValue) ||
    latitudeValue < -90 ||
    latitudeValue > 90 ||
    longitudeValue < -180 ||
    longitudeValue > 180
  ) {
    return { error: "Koordinat latitude atau longitude tidak valid." };
  }

  return { latitude: latitudeValue, longitude: longitudeValue };
}

function parseStartingPrice(value) {
  if (value == null || value === "") return { value: null };
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 100_000_000
  ) {
    return {
      error: "Harga mulai harus berupa bilangan bulat 0 sampai 100.000.000.",
    };
  }
  return { value };
}

function parseOwnerWhatsapp(value) {
  if (value == null) return { value: null };
  if (typeof value !== "string") {
    return { error: "Nomor WhatsApp pemilik harus berupa teks." };
  }
  if (CONTROL_CHARACTERS.test(value)) {
    return {
      error: "Nomor WhatsApp pemilik tidak boleh berisi karakter kontrol.",
    };
  }

  let normalized = value.trim().replace(/[\s\-()]/g, "").replace(/^\+/, "");
  if (normalized.startsWith("0")) {
    normalized = `62${normalized.slice(1)}`;
  }
  if (normalized === "") return { value: null };
  if (!/^[0-9]{8,15}$/.test(normalized)) {
    return {
      error:
        "Nomor WhatsApp harus berisi 8 sampai 15 digit dengan kode negara.",
    };
  }
  return { value: normalized };
}

function parsePropertyInput(input) {
  if (!isRecord(input)) {
    return { error: "Data properti tidak valid." };
  }

  const parsedName = parseOptionalText(input.name, "Nama properti", 150);
  if (parsedName.error) return parsedName;
  if (!parsedName.value) {
    return { error: "Nama properti wajib diisi (1 sampai 150 karakter)." };
  }

  const parsedDescription = parseOptionalText(
    input.description,
    "Deskripsi",
    1200,
  );
  if (parsedDescription.error) return parsedDescription;

  const parsedType = parseEnum(
    input.propertyType,
    "Tipe properti",
    VALID_PROPERTY_TYPES,
  );
  if (parsedType.error) return parsedType;

  const parsedCategory = parseEnum(
    input.propertyCategory,
    "Kategori properti",
    PROPERTY_CATEGORIES,
  );
  if (parsedCategory.error) return parsedCategory;

  const parsedListingStatus = parseOptionalText(
    input.listingStatus,
    "Status publikasi",
    16,
  );
  if (parsedListingStatus.error) return parsedListingStatus;
  if (!["Draft", "Published"].includes(parsedListingStatus.value)) {
    return { error: "Status publikasi harus Draft atau Published." };
  }

  const textFields = {};
  for (const [field, label, maxLength] of [
    ["province", "Provinsi", 100],
    ["city", "Kota", 100],
    ["district", "Kecamatan", 100],
    ["subdistrict", "Kelurahan", 100],
    ["postalCode", "Kode pos", 100],
    ["fullAddress", "Alamat lengkap", 500],
  ]) {
    const parsed = parseOptionalText(input[field], label, maxLength);
    if (parsed.error) return parsed;
    textFields[field] = parsed.value;
  }

  const coordinates = parseCoordinates(input);
  if (coordinates.error) return coordinates;
  if (
    parsedListingStatus.value === "Published" &&
    coordinates.latitude === null
  ) {
    return {
      error:
        "Pilih alamat dari saran agar koordinat terisi sebelum menerbitkan.",
    };
  }

  const startingPrice = parseStartingPrice(input.startingPrice);
  if (startingPrice.error) return startingPrice;

  const ownerWhatsapp = parseOwnerWhatsapp(input.ownerWhatsapp);
  if (ownerWhatsapp.error) return ownerWhatsapp;

  const facilityIds = input.facilityIds ?? [];
  if (
    !Array.isArray(facilityIds) ||
    facilityIds.length > 500 ||
    facilityIds.some(
      (facilityId) =>
        typeof facilityId !== "string" || !UUID_PATTERN.test(facilityId),
    )
  ) {
    return { error: "Daftar fasilitas yang dipilih tidak valid." };
  }

  return {
    value: {
      name: parsedName.value,
      description: parsedDescription.value,
      propertyType: parsedType.value,
      propertyCategory: parsedCategory.value,
      ...textFields,
      ...coordinates,
      startingPrice: startingPrice.value,
      ownerWhatsapp: ownerWhatsapp.value,
      listingStatus: parsedListingStatus.value,
      facilityIds: [...new Set(facilityIds)],
    },
  };
}

function isValidPropertyId(propertyId) {
  return typeof propertyId === "string" && UUID_PATTERN.test(propertyId);
}

function invalidatePropertyPages() {
  revalidatePath("/admin/properties");
  revalidatePath("/admin");
}

export async function createPropertyAction(input) {
  await requireAdmin();

  const parsed = parsePropertyInput(input);
  if (parsed.error) return { status: "error", message: parsed.error };

  try {
    const property = await createProperty(parsed.value);
    invalidatePropertyPages();
    return {
      status: "success",
      message: "Properti berhasil disimpan.",
      property,
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property creation failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Properti tidak dapat disimpan. Silakan coba lagi.",
    };
  }
}

export async function updatePropertyAction(propertyId, input) {
  await requireAdmin();

  if (!isValidPropertyId(propertyId)) {
    return { status: "error", message: "ID properti tidak valid." };
  }

  const parsed = parsePropertyInput(input);
  if (parsed.error) return { status: "error", message: parsed.error };

  try {
    const property = await updateProperty(propertyId, parsed.value);
    if (!property) {
      return { status: "error", message: "Properti tidak ditemukan." };
    }

    invalidatePropertyPages();
    return {
      status: "success",
      message: "Perubahan properti berhasil disimpan.",
      property,
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property update failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Perubahan properti tidak dapat disimpan. Silakan coba lagi.",
    };
  }
}

export async function deletePropertyAction(propertyId) {
  await requireSuperAdmin();

  if (!isValidPropertyId(propertyId)) {
    return { status: "error", message: "ID properti tidak valid." };
  }

  try {
    const property = await getPropertyById(propertyId);
    if (!property) {
      await deletePropertyImageObjects(admin, propertyId);
      invalidatePropertyPages();
      return {
        status: "success",
        message: "Properti sudah dihapus; pembersihan fotonya selesai.",
      };
    }

    await deletePropertyImageObjects(admin, propertyId);
    const deleted = await deleteProperty(propertyId);
    if (!deleted) {
      await deletePropertyImageObjects(admin, propertyId);
      invalidatePropertyPages();
      return {
        status: "success",
        message: "Properti sudah dihapus; pembersihan fotonya selesai.",
      };
    }
    await deletePropertyImageObjects(admin, propertyId);

    invalidatePropertyPages();
    return { status: "success", message: "Properti berhasil dihapus." };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin property deletion failed.", getErrorCode(error));
    return {
      status: "error",
      message: "Properti tidak dapat dihapus. Silakan coba lagi.",
    };
  }
}
