import "server-only";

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
  const rows = await client.$queryRaw`
    SELECT id
    FROM public.properties
    WHERE id = ${propertyId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

function toImageDto(image) {
  return {
    ...image,
    createdAt: image.createdAt.toISOString(),
  };
}

export async function listPropertyImages(propertyId) {
  const images = await prisma.propertyImage.findMany({
    where: { propertyId },
    select: IMAGE_SELECT,
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  return images.map(toImageDto);
}

export async function getPropertyImageUploadState(propertyId) {
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: {
      id: true,
      _count: { select: { images: true } },
    },
  });
  if (!property) return null;
  return { imageCount: property._count.images };
}

export async function createPropertyImage(input) {
  return prisma.$transaction(async (transaction) => {
    const propertyExists = await lockProperty(transaction, input.propertyId);
    if (!propertyExists) return { status: "not_found" };

    const imageCount = await transaction.propertyImage.count({
      where: { propertyId: input.propertyId },
    });
    if (imageCount >= 10) return { status: "limit_reached" };

    const lastImage = await transaction.propertyImage.findFirst({
      where: { propertyId: input.propertyId },
      select: { position: true },
      orderBy: [{ position: "desc" }, { id: "desc" }],
    });

    const image = await transaction.propertyImage.create({
      data: {
        ...input,
        position: (lastImage?.position ?? -1) + 1,
        isCover: imageCount === 0,
      },
      select: IMAGE_SELECT,
    });

    return { status: "created", image: toImageDto(image) };
  });
}

export async function getPropertyImageForMutation(propertyId, imageId) {
  return prisma.propertyImage.findFirst({
    where: { id: imageId, propertyId },
    select: {
      id: true,
      storageKey: true,
      isCover: true,
    },
  });
}

export async function reorderPropertyImages(propertyId, imageIds) {
  return prisma.$transaction(async (transaction) => {
    if (!(await lockProperty(transaction, propertyId))) {
      return { status: "not_found" };
    }

    const images = await transaction.propertyImage.findMany({
      where: { propertyId },
      select: { id: true },
      orderBy: [{ position: "asc" }, { id: "asc" }],
    });
    const expectedIds = new Set(images.map(({ id }) => id));
    if (
      imageIds.length !== images.length ||
      new Set(imageIds).size !== imageIds.length ||
      imageIds.some((id) => !expectedIds.has(id))
    ) {
      return { status: "invalid_order" };
    }

    for (const [position, id] of imageIds.entries()) {
      await transaction.propertyImage.update({
        where: { id },
        data: { position },
      });
    }

    return { status: "updated" };
  });
}

export async function setPropertyImageCover(propertyId, imageId) {
  return prisma.$transaction(async (transaction) => {
    if (!(await lockProperty(transaction, propertyId))) {
      return { status: "not_found" };
    }

    const image = await transaction.propertyImage.findFirst({
      where: { id: imageId, propertyId },
      select: { id: true },
    });
    if (!image) return { status: "not_found" };

    await transaction.propertyImage.updateMany({
      where: { propertyId },
      data: { isCover: false },
    });
    await transaction.propertyImage.update({
      where: { id: imageId },
      data: { isCover: true },
    });
    return { status: "updated" };
  });
}

export async function updatePropertyImageDetails(
  propertyId,
  imageId,
  { category, caption },
) {
  return prisma.$transaction(async (transaction) => {
    if (!(await lockProperty(transaction, propertyId))) {
      return { status: "not_found" };
    }

    const result = await transaction.propertyImage.updateMany({
      where: { id: imageId, propertyId },
      data: { category, caption },
    });
    return result.count === 1
      ? { status: "updated" }
      : { status: "not_found" };
  });
}

export async function deletePropertyImage(propertyId, imageId) {
  return prisma.$transaction(async (transaction) => {
    if (!(await lockProperty(transaction, propertyId))) {
      return { status: "not_found" };
    }

    const image = await transaction.propertyImage.findFirst({
      where: { id: imageId, propertyId },
      select: { id: true, isCover: true },
    });
    if (!image) return { status: "not_found" };

    const nextCover = image.isCover
      ? await transaction.propertyImage.findFirst({
          where: { propertyId, id: { not: imageId } },
          select: { id: true },
          orderBy: [{ position: "asc" }, { id: "asc" }],
        })
      : null;

    await transaction.propertyImage.delete({ where: { id: imageId } });
    if (nextCover) {
      await transaction.propertyImage.update({
        where: { id: nextCover.id },
        data: { isCover: true },
      });
    }

    return { status: "deleted" };
  });
}
