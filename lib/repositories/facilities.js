import "server-only";

import { prisma } from "../prisma";

const FACILITY_SELECT = {
  id: true,
  name: true,
  icon: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { propertyAssignments: true } },
};

function toFacilityDto(facility) {
  return {
    id: facility.id,
    name: facility.name,
    icon: facility.icon,
    description: facility.description,
    isActive: facility.isActive,
    createdAt: facility.createdAt.toISOString(),
    updatedAt: facility.updatedAt.toISOString(),
    propertyAssignmentCount: facility._count.propertyAssignments,
  };
}

async function ensureUniqueFacilityName(name, id) {
  const existing = await prisma.facility.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(id ? { id: { not: id } } : {}),
    },
    select: { id: true },
  });
  if (existing) throw new Error("Fasilitas dengan nama ini sudah ada.");
}

export async function listFacilities() {
  const facilities = await prisma.facility.findMany({
    select: FACILITY_SELECT,
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return facilities.map(toFacilityDto);
}

export async function createFacility(input) {
  await ensureUniqueFacilityName(input.name);
  const facility = await prisma.facility.create({
    data: input,
    select: FACILITY_SELECT,
  });
  return toFacilityDto(facility);
}

export async function updateFacility(id, input) {
  const existing = await prisma.facility.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;

  await ensureUniqueFacilityName(input.name, id);
  const facility = await prisma.facility.update({
    where: { id },
    data: input,
    select: FACILITY_SELECT,
  });
  return toFacilityDto(facility);
}

export async function setFacilityActive(id, isActive) {
  const result = await prisma.facility.updateMany({
    where: { id },
    data: { isActive },
  });
  if (result.count !== 1) return null;

  const facility = await prisma.facility.findUnique({
    where: { id },
    select: FACILITY_SELECT,
  });
  return toFacilityDto(facility);
}

export async function deleteFacility(id) {
  const facility = await prisma.facility.findUnique({
    where: { id },
    select: {
      id: true,
      _count: { select: { propertyAssignments: true } },
    },
  });
  if (!facility) return { deleted: false, assignmentCount: 0 };
  if (facility._count.propertyAssignments > 0) {
    return {
      deleted: false,
      assignmentCount: facility._count.propertyAssignments,
    };
  }

  await prisma.facility.delete({ where: { id } });
  return { deleted: true, assignmentCount: 0 };
}

export async function importLegacyFacilities(facilities) {
  if (facilities.length === 0) return 0;
  const result = await prisma.facility.createMany({
    data: facilities,
    skipDuplicates: true,
  });
  return result.count;
}
