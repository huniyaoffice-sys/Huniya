import "server-only";

import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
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
    createdAt: property.createdAt.toISOString(),
    updatedAt: property.updatedAt.toISOString(),
  };
}

async function readProperty(client, id) {
  const property = await measurePerformance(
    "prisma.properties.read",
    () =>
      client.property.findUnique({
        where: { id },
        select: PROPERTY_SELECT,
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

  const where = normalizedQuery
    ? {
        OR: ["name", "code", "city"].map((field) => ({
          [field]: { contains: normalizedQuery, mode: "insensitive" },
        })),
      }
    : {};

  const [records, total] = await Promise.all([
    prisma.property.findMany({
      where,
      select: PROPERTY_SELECT,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (normalizedPage - 1) * normalizedPageSize,
      take: normalizedPageSize,
    }),
    prisma.property.count({ where }),
  ]);

  if (records.length === 0) return { items: [], total };

  const coordinates = await prisma.$queryRaw`
    SELECT
      id::text AS id,
      extensions.ST_Y(location::extensions.geometry)::double precision AS latitude,
      extensions.ST_X(location::extensions.geometry)::double precision AS longitude
    FROM public.properties
    WHERE id IN (${Prisma.join(
      records.map((record) => Prisma.sql`${record.id}::uuid`),
    )})
  `;
  const coordinatesById = new Map(
    coordinates.map((coordinate) => [coordinate.id, coordinate]),
  );

  return {
    items: records.map((record) =>
      toPropertyDto(record, coordinatesById.get(record.id)),
    ),
    total,
  };
}

export async function getPropertyById(id) {
  if (!isUuid(id)) return null;
  return readProperty(prisma, id);
}

export async function createProperty(property) {
  const data = toWriteData(property);
  const coordinates = getCoordinates(property);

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

            const saved = await readProperty(transaction, created.id);
            verifyPersistedProperty(saved, data, coordinates, code);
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
  if (Object.keys(data).length === 0) {
    throw new TypeError("At least one property field must be provided.");
  }
  const coordinates = getCoordinates(updates, { partial: true });

  return prisma.$transaction(async (transaction) => {
    const existing = await readProperty(transaction, id);
    if (!existing) return null;

    const result = await transaction.property.updateMany({
      where: { id },
      data,
    });
    if (result.count !== 1) return null;

    await writeLocation(transaction, id, coordinates);
    const saved = await readProperty(transaction, id);
    verifyPersistedProperty(saved, data, coordinates);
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
