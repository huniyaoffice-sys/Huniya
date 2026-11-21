import "server-only";

import { createClient } from "../supabase/server";

const FRONTEND_TO_DATABASE_FIELDS = {
  id: "id",
  code: "code",
  name: "name",
  description: "description",
  propertyType: "property_type",
  propertyCategory: "property_category",
  province: "province",
  city: "city",
  district: "district",
  subdistrict: "subdistrict",
  postalCode: "postal_code",
  fullAddress: "full_address",
  listingStatus: "listing_status",
  createdAt: "created_at",
  updatedAt: "updated_at",
};

function isValidCoordinatePair(longitude, latitude) {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

function coordinatesFromLocation(location) {
  if (location == null) return null;

  if (typeof location === "object" && location.type === "Point") {
    const [longitude, latitude] = location.coordinates ?? [];
    if (isValidCoordinatePair(longitude, latitude)) {
      return { longitude, latitude };
    }
  }

  if (typeof location === "string") {
    const pointMatch = location.match(
      /(?:SRID=\d+;)?POINT\s*\(\s*(-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s+(-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*\)/i,
    );
    if (pointMatch) {
      const longitude = Number(pointMatch[1]);
      const latitude = Number(pointMatch[2]);
      if (isValidCoordinatePair(longitude, latitude)) {
        return { longitude, latitude };
      }
    }

    const hex = location.replace(/^\\x/i, "");
    if (/^(?:[0-9a-f]{2})+$/i.test(hex) && hex.length >= 42) {
      const bytes = Uint8Array.from(
        hex.match(/.{2}/g),
        (byte) => Number.parseInt(byte, 16),
      );
      const littleEndian = bytes[0] === 1;
      const view = new DataView(bytes.buffer);
      const type = view.getUint32(1, littleEndian);
      const hasSrid = (type & 0x20000000) !== 0;
      const baseType = type & 0x0fffffff;
      if (bytes[0] <= 1 && baseType === 1) {
        const coordinateOffset = hasSrid ? 9 : 5;
        if (bytes.length >= coordinateOffset + 16) {
          const longitude = view.getFloat64(coordinateOffset, littleEndian);
          const latitude = view.getFloat64(coordinateOffset + 8, littleEndian);
          if (isValidCoordinatePair(longitude, latitude)) {
            return { longitude, latitude };
          }
        }
      }
    }
  }

  throw new Error("Supabase returned an unsupported PostGIS location value.");
}

export function mapPropertyFromDatabase(property) {
  const coordinates = coordinatesFromLocation(property.location);

  return {
    id: property.id,
    code: property.code,
    name: property.name,
    description: property.description ?? "",
    propertyType: property.property_type ?? "",
    propertyCategory: property.property_category ?? "",
    province: property.province ?? "",
    city: property.city ?? "",
    district: property.district ?? "",
    subdistrict: property.subdistrict ?? "",
    postalCode: property.postal_code ?? "",
    fullAddress: property.full_address ?? "",
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
    listingStatus: property.listing_status,
    createdAt: property.created_at,
    updatedAt: property.updated_at,
  };
}

export function mapPropertyToDatabase(property, { partial = false } = {}) {
  if (!property || typeof property !== "object" || Array.isArray(property)) {
    throw new TypeError("Property must be an object.");
  }

  const databaseProperty = {};
  for (const [frontendField, databaseField] of Object.entries(
    FRONTEND_TO_DATABASE_FIELDS,
  )) {
    if (Object.hasOwn(property, frontendField)) {
      const value = property[frontendField];
      databaseProperty[databaseField] =
        (frontendField === "propertyType" ||
          frontendField === "propertyCategory") &&
        value === ""
          ? null
          : value;
    }
  }

  const hasLatitude = Object.hasOwn(property, "latitude");
  const hasLongitude = Object.hasOwn(property, "longitude");
  if (!partial || hasLatitude || hasLongitude) {
    const longitude = property.longitude;
    const latitude = property.latitude;
    if (
      longitude == null ||
      latitude == null ||
      longitude === "" ||
      latitude === ""
    ) {
      databaseProperty.location = null;
    } else {
      const numericLongitude = Number(longitude);
      const numericLatitude = Number(latitude);
      if (!isValidCoordinatePair(numericLongitude, numericLatitude)) {
        throw new RangeError(
          "Property coordinates must be valid longitude and latitude values.",
        );
      }
      databaseProperty.location = `SRID=4326;POINT(${numericLongitude} ${numericLatitude})`;
    }
  }

  return databaseProperty;
}

function throwRequestError(action, error) {
  const code = error.code ? ` (${error.code})` : "";
  throw new Error(`Failed to ${action}: ${error.message}${code}`, {
    cause: error,
  });
}

export async function listProperties() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throwRequestError("list properties", error);
  return data.map(mapPropertyFromDatabase);
}

export async function getPropertyById(id) {
  if (!id) throw new TypeError("A property ID is required.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throwRequestError("get property", error);
  return data ? mapPropertyFromDatabase(data) : null;
}

export async function createProperty(property) {
  const databaseProperty = mapPropertyToDatabase(property);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .insert(databaseProperty)
    .select("*")
    .single();

  if (error) throwRequestError("create property", error);
  return mapPropertyFromDatabase(data);
}

export async function updateProperty(id, updates) {
  if (!id) throw new TypeError("A property ID is required.");

  const databaseUpdates = mapPropertyToDatabase(updates, { partial: true });
  if (Object.keys(databaseUpdates).length === 0) {
    throw new TypeError("At least one property field must be provided.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .update(databaseUpdates)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) throwRequestError("update property", error);
  return data ? mapPropertyFromDatabase(data) : null;
}
