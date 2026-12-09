import "server-only";

import { prisma } from "../prisma";
import { createClient } from "../supabase/server";
import { PROPERTY_TYPES } from "../property-types";

const MAX_RESULTS = 50;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

function normalizePublicImages(images) {
  if (
    !Array.isArray(images) ||
    images.some(
      (image) =>
        !image ||
        typeof image.id !== "string" ||
        typeof image.url !== "string",
    )
  ) {
    throw new TypeError("Public property images are invalid.");
  }

  return images.map(({ id, url }) => ({ id, url }));
}

async function getAuthenticatedUser() {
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
      return null;
    }
    if (error) {
      console.error(
        "Public property search authentication lookup failed.",
        getSafeErrorCode(error),
      );
      return null;
    }

    return authenticatedUser;
  } catch (error) {
    console.error(
      "Public property search authentication lookup failed.",
      getSafeErrorCode(error),
    );
    return null;
  }
}

async function hasActiveMembership() {
  const user = await getAuthenticatedUser();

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

function toPublicPropertySearchDto(property) {
  if (!Array.isArray(property.facilities)) {
    throw new TypeError("Public property facilities are invalid.");
  }

  return {
    ...property,
    ownerWhatsapp: property.ownerWhatsapp ?? null,
    images: normalizePublicImages(property.images),
    facilities: property.facilities.map(({ id, name, icon }) => ({
      id,
      name,
      icon,
    })),
  };
}

export async function listPublishedPropertiesNearby({
  latitude,
  longitude,
  radiusKm,
  maxPrice,
  propertyType = null,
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
    maxPrice < 0 ||
    (propertyType !== null && !PROPERTY_TYPES.includes(propertyType))
  ) {
    throw new TypeError("Invalid public property search parameters.");
  }

  const isMember = await hasActiveMembership();

  const properties = await prisma.$queryRaw`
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
      property.owner_whatsapp AS "ownerWhatsapp",
      property.starting_price AS "startingPrice",
      property.property_type AS "propertyType",
      photo_list.images->0->>'url' AS "coverUrl",
      COALESCE(photo_list.images, '[]'::json) AS images,
      COALESCE(property_facilities.facilities, '[]'::json) AS facilities,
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
      SELECT json_agg(
        json_build_object('id', image.id::text, 'url', image.url)
        ORDER BY image.is_cover DESC, image.position ASC, image.id ASC
      ) AS images
      FROM public.property_images AS image
      WHERE image.property_id = property.id
    ) AS photo_list ON TRUE
    LEFT JOIN LATERAL (
      SELECT json_agg(
        json_build_object(
          'id', selected_facility.id::text,
          'name', selected_facility.name,
          'icon', selected_facility.icon
        )
        ORDER BY selected_facility.name, selected_facility.id
      ) AS facilities
      FROM public.property_facilities AS property_facility
      JOIN public.facilities AS selected_facility
        ON selected_facility.id = property_facility.facility_id
      WHERE property_facility.property_id = property.id
    ) AS property_facilities ON TRUE
    WHERE property.listing_status = 'Published'
      AND property.location IS NOT NULL
      AND property.starting_price IS NOT NULL
      AND property.starting_price <= ${maxPrice}
      AND (${propertyType}::text IS NULL OR property.property_type = ${propertyType})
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
  return properties.map(toPublicPropertySearchDto);
}

export async function getPublishedPropertyDetailsById(id) {
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) return null;

  const user = await getAuthenticatedUser();
  const property = await prisma.$queryRaw`
      SELECT
        property.id::text AS id,
        property.name,
        property.description,
        property.owner_whatsapp AS "ownerWhatsapp",
        CASE WHEN (
          SELECT membership.status = 'ACTIVE'
            AND membership.expires_at > NOW()
          FROM public.memberships AS membership
          WHERE membership.user_id = ${user?.id ?? null}::uuid
          ORDER BY membership.created_at DESC, membership.id DESC
          LIMIT 1
        ) THEN property.full_address ELSE NULL END AS "fullAddress",
        property.subdistrict,
        property.district,
        property.city,
        property.starting_price AS "startingPrice",
        property.property_type AS "propertyType",
        photo_list.images->0->>'url' AS "coverUrl",
        COALESCE(photo_list.images, '[]'::json) AS images,
        COALESCE(property_facilities.facilities, '[]'::json) AS facilities
      FROM public.properties AS property
      LEFT JOIN LATERAL (
        SELECT json_agg(
          json_build_object('id', image.id::text, 'url', image.url)
          ORDER BY image.is_cover DESC, image.position ASC, image.id ASC
        ) AS images
        FROM public.property_images AS image
        WHERE image.property_id = property.id
      ) AS photo_list ON TRUE
      LEFT JOIN LATERAL (
        SELECT json_agg(
          json_build_object(
            'id', selected_facility.id::text,
            'name', selected_facility.name,
            'icon', selected_facility.icon
          )
          ORDER BY selected_facility.name, selected_facility.id
        ) AS facilities
        FROM public.property_facilities AS property_facility
        JOIN public.facilities AS selected_facility
          ON selected_facility.id = property_facility.facility_id
        WHERE property_facility.property_id = property.id
      ) AS property_facilities ON TRUE
      WHERE property.id = ${id}::uuid
        AND property.listing_status = 'Published'
      LIMIT 1
    `;
  const [detail] = property;
  if (!detail) return null;

  return {
    ...detail,
    fullAddress: detail.fullAddress ?? "",
    coverUrl: detail.coverUrl ?? null,
    ownerWhatsapp: detail.ownerWhatsapp ?? null,
    images: normalizePublicImages(detail.images),
    facilities: detail.facilities.map(({ id, name, icon }) => ({
      id,
      name,
      icon,
    })),
  };
}
