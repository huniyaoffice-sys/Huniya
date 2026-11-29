import "server-only";

import { randomUUID } from "node:crypto";
import { measurePerformance } from "../performance/timing";
import { createAccountAdminClient } from "../supabase/admin";

export const PROPERTY_IMAGE_BUCKET = "property-images";
export const MAX_PROPERTY_IMAGE_SIZE = 5 * 1024 * 1024;
export const PROPERTY_IMAGE_MIME_TYPES = Object.freeze({
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
});

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OBJECT_NAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

function isValidPropertyId(propertyId) {
  return typeof propertyId === "string" && UUID_PATTERN.test(propertyId);
}

function isAllowedPropertyStorageKey(propertyId, storageKey) {
  if (!isValidPropertyId(propertyId) || typeof storageKey !== "string") {
    return false;
  }
  const prefix = `properties/${propertyId}/`;
  return (
    storageKey.startsWith(prefix) &&
    OBJECT_NAME_PATTERN.test(storageKey.slice(prefix.length))
  );
}

function throwStorageError(error) {
  if (error) throw error;
}

export async function createPropertyImageSignedUpload(
  adminUser,
  propertyId,
  mimeType,
) {
  if (!isValidPropertyId(propertyId)) {
    throw new TypeError("Invalid property id.");
  }
  const extension = PROPERTY_IMAGE_MIME_TYPES[mimeType];
  if (!extension) {
    throw new TypeError("Unsupported property image MIME type.");
  }

  const supabase = createAccountAdminClient(adminUser);
  const storageKey = `properties/${propertyId}/${randomUUID()}.${extension}`;
  const { data, error } = await measurePerformance(
    "storage.create_signed_upload_url",
    () =>
      supabase.storage
        .from(PROPERTY_IMAGE_BUCKET)
        .createSignedUploadUrl(storageKey, { upsert: false }),
  );
  throwStorageError(error);
  if (!data?.signedUrl || !data.token) {
    throw new Error("Property image signed upload URL was not returned.");
  }

  const { data: publicUrlData } = supabase.storage
    .from(PROPERTY_IMAGE_BUCKET)
    .getPublicUrl(storageKey);

  return {
    storageKey,
    signedUrl: data.signedUrl,
    token: data.token,
    url: publicUrlData.publicUrl,
  };
}

export async function getPropertyImageObjectInfo(
  adminUser,
  propertyId,
  storageKey,
) {
  if (!isAllowedPropertyStorageKey(propertyId, storageKey)) {
    throw new TypeError("Invalid property image storage key.");
  }

  const supabase = createAccountAdminClient(adminUser);
  const { data, error } = await measurePerformance(
    "storage.get_object_info",
    () => supabase.storage.from(PROPERTY_IMAGE_BUCKET).info(storageKey),
  );
  throwStorageError(error);
  if (!data) {
    throw new Error("Property image object metadata was not returned.");
  }

  return {
    size: data.size,
    mimeType: data.contentType,
  };
}

export async function getPropertyImagePublicUrl(
  adminUser,
  propertyId,
  storageKey,
) {
  if (!isAllowedPropertyStorageKey(propertyId, storageKey)) {
    throw new TypeError("Invalid property image storage key.");
  }

  const supabase = createAccountAdminClient(adminUser);
  const { data } = await measurePerformance(
    "storage.build_public_url",
    async () =>
      supabase.storage
        .from(PROPERTY_IMAGE_BUCKET)
        .getPublicUrl(storageKey),
  );
  if (!data?.publicUrl) {
    throw new Error("Property image public URL was not returned.");
  }
  return data.publicUrl;
}

export async function deletePropertyImageObject(
  adminUser,
  propertyId,
  storageKey,
) {
  if (!isAllowedPropertyStorageKey(propertyId, storageKey)) {
    throw new TypeError("Invalid property image storage key.");
  }

  const supabase = createAccountAdminClient(adminUser);
  const { error } = await measurePerformance(
    "storage.delete_object",
    () => supabase.storage.from(PROPERTY_IMAGE_BUCKET).remove([storageKey]),
  );
  throwStorageError(error);
}

export async function deletePropertyImageObjects(adminUser, propertyId) {
  if (!isValidPropertyId(propertyId)) {
    throw new TypeError("Invalid property id.");
  }

  const supabase = createAccountAdminClient(adminUser);
  const bucket = supabase.storage.from(PROPERTY_IMAGE_BUCKET);
  const prefix = `properties/${propertyId}/`;
  const objectKeys = [];
  const pageSize = 100;
  let offset = 0;

  while (true) {
    const { data, error } = await measurePerformance(
      "storage.list_property_objects",
      () =>
        bucket.list(prefix, {
          limit: pageSize,
          offset,
          sortBy: { column: "name", order: "asc" },
        }),
    );
    throwStorageError(error);

    for (const entry of data ?? []) {
      if (entry.id && OBJECT_NAME_PATTERN.test(entry.name)) {
        objectKeys.push(`${prefix}${entry.name}`);
      }
    }

    if (!data || data.length < pageSize) break;
    offset += pageSize;
  }

  for (let start = 0; start < objectKeys.length; start += pageSize) {
    const { error } = await measurePerformance(
      "storage.delete_property_objects",
      () => bucket.remove(objectKeys.slice(start, start + pageSize)),
    );
    throwStorageError(error);
  }
}
