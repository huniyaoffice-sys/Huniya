import "server-only";

import { prisma } from "../prisma";
import { createClient } from "../supabase/server";

const MAX_RESULTS = 50;

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

async function hasActiveMembership() {
  let user;
  try {
    const supabase = await createClient();
    const {
      data: { user: authenticatedUser },
      error,
    } = await supabase.auth.getUser();

    if (
      error?.name === "AuthSessionMissingError" ||
      error?.status === 401
    ) {
      return false;
    }
    if (error) {
      console.error(
        "Public property search authentication lookup failed.",
        getSafeErrorCode(error),
      );
      return false;
    }

    user = authenticatedUser;
  } catch (error) {
    console.error(
      "Public property search authentication lookup failed.",
      getSafeErrorCode(error),
    );
    return false;
  }

  if (!user) return false;

  try {
    const latestMembership = await prisma.membership.findFirst({
      where: { userId: user.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { status: true, expiresAt: true },
    });

    return (
      latestMembership?.status === "ACTIVE" &&
      latestMembership.expiresAt.getTime() > Date.now()
    );
  } catch (error) {
    console.error(
      "Public property search membership lookup failed.",
      getSafeErrorCode(error),
    );
    return false;
  }
}

export async function listPublishedPropertiesNearby({
  latitude,
  longitude,
  radiusKm,
  maxPrice,
}) {
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    !Number.isInteger(radiusKm) ||
    radiusKm < 1 ||
    radiusKm > 20 ||
    !Number.isInteger(maxPrice) ||
    maxPrice < 0
  ) {
    throw new TypeError("Invalid public property search parameters.");
  }

  const isMember = await hasActiveMembership();

  return prisma.$queryRaw`
    SELECT
      property.id::text AS id,
      property.name,
      property.city,
      property.district,
      property.subdistrict,
      CASE
        WHEN ${isMember} THEN property.full_address
        ELSE NULL
      END AS "fullAddress",
      property.starting_price AS "startingPrice",
      property.property_type AS "propertyType",
      cover.url AS "coverUrl",
      (
        extensions.ST_Distance(
          property.location,
          extensions.ST_SetSRID(
            extensions.ST_MakePoint(
              ${longitude}::double precision,
              ${latitude}::double precision
            ),
            4326
          )::extensions.geography
        ) / 1000.0
      )::double precision AS "distanceKm"
    FROM public.properties AS property
    LEFT JOIN LATERAL (
      SELECT image.url
      FROM public.property_images AS image
      WHERE image.property_id = property.id
      ORDER BY image.is_cover DESC, image.position ASC, image.id ASC
      LIMIT 1
    ) AS cover ON TRUE
    WHERE property.listing_status = 'Published'
      AND property.location IS NOT NULL
      AND property.starting_price IS NOT NULL
      AND property.starting_price <= ${maxPrice}
      AND extensions.ST_DWithin(
        property.location,
        extensions.ST_SetSRID(
          extensions.ST_MakePoint(
            ${longitude}::double precision,
            ${latitude}::double precision
          ),
          4326
        )::extensions.geography,
        ${radiusKm * 1000}
      )
    ORDER BY "distanceKm" ASC, property.created_at DESC
    LIMIT ${MAX_RESULTS}
  `;
}
