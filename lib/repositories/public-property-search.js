import "server-only";

import { prisma } from "../prisma";

const MAX_RESULTS = 50;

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

  return prisma.$queryRaw`
    SELECT
      property.id::text AS id,
      property.name,
      property.city,
      property.district,
      property.subdistrict,
      property.full_address AS "fullAddress",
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
