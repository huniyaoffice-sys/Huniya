import "server-only";

import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { cacheLife } from "next/cache";
import { measurePerformance } from "../performance/timing";
import { prisma } from "../prisma";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PROPERTY_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  startingPrice: true,
  ownerWhatsapp: true,
  propertyType: true,
  propertyCategory: true,
  province: true,
  city: true,
  district: true,
  subdistrict: true,
  postalCode: true,
  fullAddress: true,
  listingStatus: true,
  createdAt: true,
  updatedAt: true,
};

const PROPERTY_WITH_FACILITIES_SELECT = {
  ...PROPERTY_SELECT,
  facilities: {
    select: {
      facilityId: true,
      facility: { select: { name: true } },
    },
  },
};

const WRITABLE_FIELDS = [
  "name",
  "description",
  "startingPrice",
  "ownerWhatsapp",
  "propertyType",
  "propertyCategory",
  "province",
  "city",
  "district",
  "subdistrict",
  "postalCode",
  "fullAddress",
  "listingStatus",
];

const NULLABLE_TEXT_FIELDS = new Set([
  "description",
  "propertyType",
  "propertyCategory",
  "province",
  "city",
  "district",
  "subdistrict",
  "postalCode",
  "fullAddress",
  "ownerWhatsapp",
]);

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

function isUuid(id) {
  return typeof id === "string" && UUID_PATTERN.test(id);
}

function toWriteData(property, { partial = false } = {}) {
  if (!property || typeof property !== "object" || Array.isArray(property)) {
    throw new TypeError("Invalid property input.");
  }

  const data = {};
  for (const field of WRITABLE_FIELDS) {
    if (!partial || Object.hasOwn(property, field)) {
      const value = property[field];
      data[field] =
        NULLABLE_TEXT_FIELDS.has(field) && value === ""
          ? null
          : value === undefined
            ? null
            : value;
    }
  }

  return data;
}

function getCoordinates(property, { partial = false } = {}) {
  const hasLatitude = Object.hasOwn(property, "latitude");
  const hasLongitude = Object.hasOwn(property, "longitude");
  if (partial && !hasLatitude && !hasLongitude) return undefined;
  if (hasLatitude !== hasLongitude) {
    throw new TypeError("Property coordinates must be provided as a pair.");
  }

  const { latitude, longitude } = property;
  if (
    latitude == null ||
    longitude == null ||
    latitude === "" ||
    longitude === ""
  ) {
    if (
      (latitude == null || latitude === "") &&
      (longitude == null || longitude === "")
    ) {
      return null;
    }
    throw new TypeError("Property coordinates must be provided as a pair.");
  }

  if (!isValidCoordinatePair(longitude, latitude)) {
    throw new RangeError("Property coordinates are outside valid bounds.");
  }

  return { latitude, longitude };
}

async function writeLocation(client, id, coordinates) {
  if (coordinates === undefined) return;

  let affectedRows;
  if (coordinates === null) {
    affectedRows = await measurePerformance(
      "prisma.properties.write_location",
      () => client.$executeRaw`
        UPDATE public.properties
        SET location = NULL
        WHERE id = ${id}::uuid
      `,
    );
  } else {
    const { latitude, longitude } = coordinates;
    affectedRows = await measurePerformance(
      "prisma.properties.write_location",
      () => client.$executeRaw`
        UPDATE public.properties
        SET location = extensions.ST_SetSRID(
          extensions.ST_MakePoint(
            ${longitude}::double precision,
            ${latitude}::double precision
          ),
          4326
        )::extensions.geography
        WHERE id = ${id}::uuid
      `,
    );
  }

  if (affectedRows !== 1) {
    throw new Error("Property location write verification failed.");
  }
}

async function readCoordinates(client, id) {
  const rows = await measurePerformance(
    "prisma.properties.read_coordinates",
    () => client.$queryRaw`
      SELECT
        extensions.ST_Y(location::extensions.geometry)::double precision AS latitude,
        extensions.ST_X(location::extensions.geometry)::double precision AS longitude
      FROM public.properties
      WHERE id = ${id}::uuid
    `,
  );
  return rows[0] ?? null;
}

function toPropertyDto(property, coordinates) {
  return {
    id: property.id,
    code: property.code,
    name: property.name,
    description: property.description ?? "",
    startingPrice: property.startingPrice ?? null,
    ownerWhatsapp: property.ownerWhatsapp ?? null,
    propertyType: property.propertyType ?? "",
    propertyCategory: property.propertyCategory ?? "",
    province: property.province ?? "",
    city: property.city ?? "",
    district: property.district ?? "",
    subdistrict: property.subdistrict ?? "",
    postalCode: property.postalCode ?? "",
    fullAddress: property.fullAddress ?? "",
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
    listingStatus: property.listingStatus,
    facilityIds: (property.facilities || [])
      .map(({ facilityId }) => facilityId)
      .sort(),
    facilityNames: (property.facilities || [])
      .map(({ facility }) => facility?.name)
      .filter(Boolean)
      .sort((left, right) => left.localeCompare(right, "id")),
    imageUrl: property.images?.[0]?.url ?? null,
    createdAt: property.createdAt.toISOString(),
    updatedAt: property.updatedAt.toISOString(),
  };
}

function toPropertyListDto(property) {
  return {
    id: property.id,
    code: property.code,
    name: property.name,
    city: property.city ?? "",
    propertyType: property.propertyType ?? "",
    listingStatus: property.listingStatus,
    createdAt: property.createdAt.toISOString(),
    facilityNames: property.facilityNames.sort((left, right) =>
      left.localeCompare(right, "id"),
    ),
    imageUrl: property.imageUrl,
  };
}

function getFacilityIds(property, { partial = false } = {}) {
  if (partial && !Object.hasOwn(property, "facilityIds")) return undefined;
  const facilityIds = property.facilityIds ?? [];
  if (
    !Array.isArray(facilityIds) ||
    facilityIds.some((id) => !isUuid(id))
  ) {
    throw new TypeError("Property facility IDs are invalid.");
  }
  return [...new Set(facilityIds)].sort();
}

async function replacePropertyFacilities(client, propertyId, facilityIds) {
  const availableFacilities = await client.facility.findMany({
    where: { id: { in: facilityIds } },
    select: { id: true },
  });
  if (availableFacilities.length !== facilityIds.length) {
    throw new TypeError("One or more selected facilities do not exist.");
  }

  await client.propertyFacility.deleteMany({ where: { propertyId } });
  if (facilityIds.length > 0) {
    await client.propertyFacility.createMany({
      data: facilityIds.map((facilityId) => ({ propertyId, facilityId })),
    });
  }
}

function verifyFacilityAssignments(property, facilityIds) {
  if (
    facilityIds !== undefined &&
    (property.facilityIds.length !== facilityIds.length ||
      property.facilityIds.some((id, index) => id !== facilityIds[index]))
  ) {
    throw new Error("Property facility assignment verification failed.");
  }
}

async function readProperty(client, id, { includeFacilities = false } = {}) {
  const property = await measurePerformance(
    "prisma.properties.read",
    () =>
      client.property.findUnique({
        where: { id },
        select: includeFacilities
          ? PROPERTY_WITH_FACILITIES_SELECT
          : PROPERTY_SELECT,
      }),
  );
  if (!property) return null;

  const coordinates = await readCoordinates(client, id);
  return toPropertyDto(property, coordinates);
}

function mapExpectedValue(field, value) {
  if (field === "ownerWhatsapp") return value ?? null;
  if (NULLABLE_TEXT_FIELDS.has(field)) return value ?? "";
  if (field === "startingPrice") return value ?? null;
  return value;
}

function verifyPersistedProperty(property, data, coordinates, code) {
  if (!property || (code !== undefined && property.code !== code)) {
    throw new Error("Property read-back verification failed.");
  }

  for (const field of Object.keys(data)) {
    if (property[field] !== mapExpectedValue(field, data[field])) {
      throw new Error("Property read-back verification failed.");
    }
  }

  const coordinatesMatch = (actual, expected) =>
    expected === null
      ? actual === null
      : typeof actual === "number" &&
        Math.abs(actual - expected) <= 1e-9;

  if (
    coordinates !== undefined &&
    (!coordinatesMatch(property.latitude, coordinates?.latitude ?? null) ||
      !coordinatesMatch(property.longitude, coordinates?.longitude ?? null))
  ) {
    throw new Error("Property coordinate verification failed.");
  }
}

function createPropertyCode() {
  return `HUN-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

function getPropertyWhere(normalizedQuery) {
  return normalizedQuery
    ? {
        OR: ["name", "code", "city"].map((field) => ({
          [field]: { contains: normalizedQuery, mode: "insensitive" },
        })),
      }
    : {};
}

async function getCachedPropertyCount(normalizedQuery) {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 60 });
  return measurePerformance("prisma.properties.count", () =>
    prisma.property.count({ where: getPropertyWhere(normalizedQuery) }),
  );
}

function isPropertyCodeConflict(error) {
  if (error?.code !== "P2002") return false;

  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return (
      target.length === 1 &&
      (target[0] === "code" || target[0] === "properties_code_unique")
    );
  }
  return target === "code" || target === "properties_code_unique";
}

export async function listProperties({
  query,
  page = 1,
  pageSize = 10,
} = {}) {
  const normalizedQuery =
    typeof query === "string" ? query.trim().slice(0, 100) : "";
  const normalizedPage =
    Number.isInteger(page) && page > 0 ? page : 1;
  const normalizedPageSize =
    Number.isInteger(pageSize) && pageSize > 0
      ? Math.min(pageSize, 50)
      : 10;

  const queryFilter = normalizedQuery
    ? Prisma.sql`
        AND (
          property.name ILIKE ${`%${normalizedQuery}%`}
          OR property.code ILIKE ${`%${normalizedQuery}%`}
          OR property.city ILIKE ${`%${normalizedQuery}%`}
        )
      `
    : Prisma.empty;

  const [records, total] = await Promise.all([
    measurePerformance("prisma.properties.list_rows", () =>
      prisma.$queryRaw`
        SELECT
          property.id::text AS id,
          property.code,
          property.name,
          property.city,
          property.property_type AS "propertyType",
          property.listing_status AS "listingStatus",
          property.created_at AS "createdAt",
          COALESCE(facility_names.names, ARRAY[]::text[]) AS "facilityNames",
          cover.url AS "imageUrl"
        FROM public.properties AS property
        LEFT JOIN LATERAL (
          SELECT ARRAY_AGG(selected_facility.name ORDER BY selected_facility.name) AS names
          FROM public.property_facilities AS assignment
          JOIN public.facilities AS selected_facility
            ON selected_facility.id = assignment.facility_id
          WHERE assignment.property_id = property.id
        ) AS facility_names ON TRUE
        LEFT JOIN LATERAL (
          SELECT image.url
          FROM public.property_images AS image
          WHERE image.property_id = property.id
          ORDER BY image.position ASC, image.id ASC
          LIMIT 1
        ) AS cover ON TRUE
        WHERE TRUE
          ${queryFilter}
        ORDER BY property.created_at DESC, property.id DESC
        LIMIT ${normalizedPageSize}
        OFFSET ${(normalizedPage - 1) * normalizedPageSize}
      `,
    ),
    getCachedPropertyCount(normalizedQuery),
  ]);

  return {
    items: records.map(toPropertyListDto),
    total,
  };
}

export async function getPropertyById(id) {
  if (!isUuid(id)) return null;
  return readProperty(prisma, id, { includeFacilities: true });
}

export async function createProperty(property) {
  const data = toWriteData(property);
  const coordinates = getCoordinates(property);
  const facilityIds = getFacilityIds(property);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = createPropertyCode();

    try {
      return await measurePerformance(
        "prisma.properties.create_transaction",
        () =>
          prisma.$transaction(async (transaction) => {
            const created = await measurePerformance(
              "prisma.properties.create_row",
              () =>
                transaction.property.create({
                  data: { ...data, code },
                  select: PROPERTY_SELECT,
                }),
            );
            await writeLocation(transaction, created.id, coordinates);
            await replacePropertyFacilities(
              transaction,
              created.id,
              facilityIds,
            );

            const saved = await readProperty(transaction, created.id, {
              includeFacilities: true,
            });
            verifyPersistedProperty(saved, data, coordinates, code);
            verifyFacilityAssignments(saved, facilityIds);
            return saved;
          }, { maxWait: 5000, timeout: 15000 }),
      );
    } catch (error) {
      if (!isPropertyCodeConflict(error) || attempt === 4) throw error;
    }
  }

  throw new Error("Unable to generate a unique property code.");
}

export async function updateProperty(id, updates) {
  if (!isUuid(id)) return null;

  const data = toWriteData(updates, { partial: true });
  const facilityIds = getFacilityIds(updates, { partial: true });
  if (Object.keys(data).length === 0 && facilityIds === undefined) {
    throw new TypeError("At least one property field must be provided.");
  }
  const coordinates = getCoordinates(updates, { partial: true });

  return prisma.$transaction(async (transaction) => {
    const existing = await readProperty(transaction, id);
    if (!existing) return null;

    if (Object.keys(data).length > 0) {
      const result = await transaction.property.updateMany({
        where: { id },
        data,
      });
      if (result.count !== 1) return null;
    }

    await writeLocation(transaction, id, coordinates);
    if (facilityIds !== undefined) {
      await replacePropertyFacilities(transaction, id, facilityIds);
    }
    const saved = await readProperty(transaction, id, {
      includeFacilities: true,
    });
    verifyPersistedProperty(saved, data, coordinates);
    verifyFacilityAssignments(saved, facilityIds);
    if (
      saved.id !== existing.id ||
      saved.code !== existing.code ||
      saved.createdAt !== existing.createdAt
    ) {
      throw new Error("Immutable property fields changed during update.");
    }

    return saved;
  }, { maxWait: 5000, timeout: 15000 });
}

export async function deleteProperty(id) {
  if (!isUuid(id)) return false;

  return prisma.$transaction(async (transaction) => {
    const deleted = await transaction.property.deleteMany({ where: { id } });
    if (deleted.count === 0) return false;

    const remaining = await transaction.property.findUnique({
      where: { id },
      select: { id: true },
    });
    if (remaining) {
      throw new Error("Property deletion verification failed.");
    }

    return true;
  });
}
