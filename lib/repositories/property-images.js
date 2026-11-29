import "server-only";

import { measurePerformance } from "../performance/timing";
import { prisma } from "../prisma";

const IMAGE_SELECT = {
  id: true,
  url: true,
  position: true,
  isCover: true,
  category: true,
  caption: true,
  fileName: true,
  mimeType: true,
  size: true,
  createdAt: true,
};

async function lockProperty(client, propertyId) {
  const rows = await measurePerformance(
    "prisma.property_images.lock_property",
    () => client.$queryRaw`
      SELECT id
      FROM public.properties
      WHERE id = ${propertyId}::uuid
      FOR UPDATE
    `,
  );
  return rows.length > 0;
}

function toImageDto(image) {
  return {
    ...image,
    createdAt: image.createdAt.toISOString(),
  };
}

export async function listPropertyImages(propertyId) {
  const rows = await measurePerformance(
    "prisma.property_images.list",
    () => prisma.$queryRaw`
      SELECT
        property.id IS NOT NULL AS "propertyExists",
        image.id::text AS id,
        image.url,
        image.position,
        image.is_cover AS "isCover",
        image.category,
        image.caption,
        image.file_name AS "fileName",
        image.mime_type AS "mimeType",
        image.size,
        image.created_at AS "createdAt"
      FROM (SELECT ${propertyId}::uuid AS id) AS requested
      LEFT JOIN public.properties AS property
        ON property.id = requested.id
      LEFT JOIN LATERAL (
        SELECT
          property_image.id,
          property_image.url,
          property_image.position,
          property_image.is_cover,
          property_image.category,
          property_image.caption,
          property_image.file_name,
          property_image.mime_type,
          property_image.size,
          property_image.created_at
        FROM public.property_images AS property_image
        WHERE property.id IS NOT NULL
          AND property_image.property_id = property.id
        ORDER BY property_image.position ASC, property_image.id ASC
      ) AS image ON TRUE
      ORDER BY image.position ASC NULLS LAST, image.id ASC NULLS LAST
    `,
  );
  if (!rows[0]?.propertyExists) return null;
  return rows.filter((image) => image.id !== null).map(toImageDto);
}

export async function getPropertyImageUploadState(propertyId) {
  const property = await measurePerformance(
    "prisma.property_images.upload_state",
    () =>
      prisma.property.findUnique({
        where: { id: propertyId },
        select: {
          id: true,
          _count: { select: { images: true } },
        },
      }),
  );
  if (!property) return null;
  return { imageCount: property._count.images };
}

export async function createPropertyImage(input) {
  return measurePerformance(
    "prisma.property_images.create_transaction",
    () =>
      prisma.$transaction(async (transaction) => {
        const propertyExists = await lockProperty(transaction, input.propertyId);
        if (!propertyExists) return { status: "not_found" };

        const imageCount = await measurePerformance(
          "prisma.property_images.count",
          () =>
            transaction.propertyImage.count({
              where: { propertyId: input.propertyId },
            }),
        );
        if (imageCount >= 10) return { status: "limit_reached" };

        const lastImage = await measurePerformance(
          "prisma.property_images.last_position",
          () =>
            transaction.propertyImage.findFirst({
              where: { propertyId: input.propertyId },
              select: { position: true },
              orderBy: [{ position: "desc" }, { id: "desc" }],
            }),
        );

        const image = await measurePerformance(
          "prisma.property_images.insert",
          () =>
            transaction.propertyImage.create({
              data: {
                ...input,
                position: (lastImage?.position ?? -1) + 1,
                isCover: imageCount === 0,
              },
              select: IMAGE_SELECT,
            }),
        );

        return { status: "created", image: toImageDto(image) };
      }),
  );
}

export async function getPropertyImageForMutation(propertyId, imageId) {
  return measurePerformance(
    "prisma.property_images.find_for_mutation",
    () =>
      prisma.propertyImage.findFirst({
        where: { id: imageId, propertyId },
        select: {
          id: true,
          storageKey: true,
          isCover: true,
        },
      }),
  );
}

export async function reorderPropertyImages(propertyId, imageIds) {
  return measurePerformance(
    "prisma.property_images.reorder_transaction",
    () =>
      prisma.$transaction(async (transaction) => {
        if (!(await lockProperty(transaction, propertyId))) {
          return { status: "not_found" };
        }

        const images = await measurePerformance(
          "prisma.property_images.list_ids_for_reorder",
          () =>
            transaction.propertyImage.findMany({
              where: { propertyId },
              select: { id: true },
              orderBy: [{ position: "asc" }, { id: "asc" }],
            }),
        );
        const expectedIds = new Set(images.map(({ id }) => id));
        if (
          imageIds.length !== images.length ||
          new Set(imageIds).size !== imageIds.length ||
          imageIds.some((id) => !expectedIds.has(id))
        ) {
          return { status: "invalid_order" };
        }

        for (const [position, id] of imageIds.entries()) {
          await measurePerformance(
            "prisma.property_images.reorder_update",
            () =>
              transaction.propertyImage.update({
                where: { id },
                data: { position },
              }),
          );
        }

        return { status: "updated" };
      }),
  );
}

export async function setPropertyImageCover(propertyId, imageId) {
  return measurePerformance(
    "prisma.property_images.set_cover_transaction",
    () =>
      prisma.$transaction(async (transaction) => {
        if (!(await lockProperty(transaction, propertyId))) {
          return { status: "not_found" };
        }

        const image = await measurePerformance(
          "prisma.property_images.find_cover_target",
          () =>
            transaction.propertyImage.findFirst({
              where: { id: imageId, propertyId },
              select: { id: true },
            }),
        );
        if (!image) return { status: "not_found" };

        await measurePerformance(
          "prisma.property_images.clear_cover",
          () =>
            transaction.propertyImage.updateMany({
              where: { propertyId },
              data: { isCover: false },
            }),
        );
        await measurePerformance(
          "prisma.property_images.set_cover",
          () =>
            transaction.propertyImage.update({
              where: { id: imageId },
              data: { isCover: true },
            }),
        );
        return { status: "updated" };
      }),
  );
}

export async function updatePropertyImageDetails(
  propertyId,
  imageId,
  { category, caption },
) {
  return measurePerformance(
    "prisma.property_images.update_details_transaction",
    () =>
      prisma.$transaction(async (transaction) => {
        if (!(await lockProperty(transaction, propertyId))) {
          return { status: "not_found" };
        }

        const result = await measurePerformance(
          "prisma.property_images.update_details",
          () =>
            transaction.propertyImage.updateMany({
              where: { id: imageId, propertyId },
              data: { category, caption },
            }),
        );
        return result.count === 1
          ? { status: "updated" }
          : { status: "not_found" };
      }),
  );
}

export async function deletePropertyImage(propertyId, imageId) {
  return measurePerformance(
    "prisma.property_images.delete_transaction",
    () =>
      prisma.$transaction(async (transaction) => {
        if (!(await lockProperty(transaction, propertyId))) {
          return { status: "not_found" };
        }

        const image = await measurePerformance(
          "prisma.property_images.find_for_delete",
          () =>
            transaction.propertyImage.findFirst({
              where: { id: imageId, propertyId },
              select: { id: true, isCover: true },
            }),
        );
        if (!image) return { status: "not_found" };

        const nextCover = image.isCover
          ? await measurePerformance(
              "prisma.property_images.find_next_cover",
              () =>
                transaction.propertyImage.findFirst({
                  where: { propertyId, id: { not: imageId } },
                  select: { id: true },
                  orderBy: [{ position: "asc" }, { id: "asc" }],
                }),
            )
          : null;

        await measurePerformance(
          "prisma.property_images.delete",
          () => transaction.propertyImage.delete({ where: { id: imageId } }),
        );
        if (nextCover) {
          await measurePerformance(
            "prisma.property_images.promote_cover",
            () =>
              transaction.propertyImage.update({
                where: { id: nextCover.id },
                data: { isCover: true },
              }),
          );
        }

        return { status: "deleted" };
      }),
  );
}
