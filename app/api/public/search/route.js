import { NextResponse } from "next/server";
import { PROPERTY_TYPES } from "../../../../lib/property-types";
import { listPublishedPropertiesNearby } from "../../../../lib/repositories/public-property-search";

const MAX_RADIUS_KM = 20;
const MAX_PRICE = 10_000_000;

function parseNumber(value, { min, max, integer = false }) {
  if (
    typeof value !== "string" ||
    !/^-?\d+(?:\.\d+)?$/.test(value)
  ) {
    return null;
  }

  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    parsed < min ||
    parsed > max ||
    (integer && !Number.isInteger(parsed))
  ) {
    return null;
  }
  return parsed;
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

export async function GET(request) {
  const parameters = new URL(request.url).searchParams;
  const latitude = parseNumber(parameters.get("latitude"), {
    min: -90,
    max: 90,
  });
  const longitude = parseNumber(parameters.get("longitude"), {
    min: -180,
    max: 180,
  });
  const radiusKm = parseNumber(parameters.get("radiusKm"), {
    min: 1,
    max: MAX_RADIUS_KM,
    integer: true,
  });
  const maxPrice = parseNumber(parameters.get("maxPrice"), {
    min: 0,
    max: MAX_PRICE,
    integer: true,
  });
  const propertyType = parameters.get("propertyType") || null;

  if (
    latitude === null ||
    longitude === null ||
    radiusKm === null ||
    maxPrice === null ||
    (propertyType !== null && !PROPERTY_TYPES.includes(propertyType))
  ) {
    return NextResponse.json(
      { error: "Parameter pencarian tidak valid." },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    const properties = await listPublishedPropertiesNearby({
      latitude,
      longitude,
      radiusKm,
      maxPrice,
      propertyType,
    });

    return NextResponse.json(
      { properties },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Public property search API failed.", getSafeErrorCode(error));
    return NextResponse.json(
      { error: "Hasil pencarian tidak dapat dimuat. Silakan coba lagi." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
