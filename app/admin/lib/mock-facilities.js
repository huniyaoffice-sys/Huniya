import { loadMockProperties } from "./mock-properties";
import { loadMockRooms } from "./mock-rooms";
import {
  facilityHasAssignments,
  loadFacilityAssignments,
  targetHasFacilityAssignments,
} from "./mock-facility-assignment-store";

const FACILITIES_KEY = "huniya-admin-facilities";
const ASSIGNMENTS_KEY = "huniya-admin-facility-assignments";
const FACILITY_EVENT = "huniya-admin-facilities-changed";
const ASSIGNMENT_EVENT = "huniya-admin-facility-assignments-changed";
const SERVER_FACILITIES_SNAPSHOT = {
  facilities: [],
  error: null,
  isLoading: true,
};
const SERVER_ASSIGNMENTS_SNAPSHOT = {
  assignments: [],
  error: null,
  isLoading: true,
};

let lastFacilitiesRawValue;
let cachedFacilitiesSnapshot = SERVER_FACILITIES_SNAPSHOT;
let lastAssignmentsRawValue;
let cachedAssignmentsSnapshot = SERVER_ASSIGNMENTS_SNAPSHOT;

export const FACILITY_CATEGORIES = [
  "Bedroom",
  "Bathroom",
  "Internet",
  "Kitchen",
  "Parking",
  "Security",
  "Laundry",
  "Common Area",
  "Services",
];

export function getServerFacilitiesSnapshot() {
  return SERVER_FACILITIES_SNAPSHOT;
}

export function getFacilitiesSnapshot() {
  if (typeof window === "undefined") return SERVER_FACILITIES_SNAPSHOT;

  try {
    const rawValue = window.localStorage.getItem(FACILITIES_KEY);
    if (rawValue === lastFacilitiesRawValue) return cachedFacilitiesSnapshot;
    lastFacilitiesRawValue = rawValue;
    const facilities = parseArray(rawValue, "Data fasilitas");
    cachedFacilitiesSnapshot = { facilities, error: null, isLoading: false };
  } catch (error) {
    cachedFacilitiesSnapshot = {
      facilities: [],
      error: errorMessage(error, "Data fasilitas tidak dapat dimuat."),
      isLoading: false,
    };
  }

  return cachedFacilitiesSnapshot;
}

export function subscribeToFacilities(onChange) {
  return subscribeToStorage(FACILITIES_KEY, FACILITY_EVENT, onChange);
}

export function getServerAssignmentsSnapshot() {
  return SERVER_ASSIGNMENTS_SNAPSHOT;
}

export function getAssignmentsSnapshot() {
  if (typeof window === "undefined") return SERVER_ASSIGNMENTS_SNAPSHOT;

  try {
    const rawValue = window.localStorage.getItem(ASSIGNMENTS_KEY);
    if (rawValue === lastAssignmentsRawValue) return cachedAssignmentsSnapshot;
    lastAssignmentsRawValue = rawValue;
    const assignments = parseArray(rawValue, "Data penugasan fasilitas");
    cachedAssignmentsSnapshot = {
      assignments,
      error: null,
      isLoading: false,
    };
  } catch (error) {
    cachedAssignmentsSnapshot = {
      assignments: [],
      error: errorMessage(error, "Data penugasan fasilitas tidak dapat dimuat."),
      isLoading: false,
    };
  }

  return cachedAssignmentsSnapshot;
}

export function subscribeToAssignments(onChange) {
  return subscribeToStorage(ASSIGNMENTS_KEY, ASSIGNMENT_EVENT, onChange);
}

export function loadMockFacilities() {
  return parseArray(window.localStorage.getItem(FACILITIES_KEY), "Data fasilitas");
}

export function loadMockFacilityAssignments() {
  return loadFacilityAssignments();
}

export function saveMockFacility(facility) {
  validateFacility(facility);
  const facilities = loadMockFacilities();
  ensureUniqueFacilityName(facilities, facility.name);
  const newFacility = {
    ...facility,
    id: facility.id || window.crypto.randomUUID(),
    isActive: facility.isActive !== false,
    createdAt: facility.createdAt || new Date().toISOString(),
  };
  persistFacilities([newFacility, ...facilities]);
  return newFacility;
}

export function updateMockFacility(id, updates) {
  const facilities = loadMockFacilities();
  const index = facilities.findIndex((facility) => facility.id === id);
  if (index === -1) throw new Error("Fasilitas tidak ditemukan.");
  const mergedUpdates = { ...facilities[index], ...updates };
  validateFacility(mergedUpdates);
  ensureUniqueFacilityName(
    facilities.filter((facility) => facility.id !== id),
    mergedUpdates.name,
  );
  const assignments = loadMockFacilityAssignments().filter(
    (assignment) => assignment.facilityId === id,
  );
  if (
    assignments.some((assignment) => {
      const requiredScope =
        assignment.targetType === "property" ? "Property" : "Room";
      return mergedUpdates.scope !== "Both" && mergedUpdates.scope !== requiredScope;
    })
  ) {
    throw new Error(
      "Fasilitas ini ditugaskan pada tingkat yang tidak didukung oleh cakupan yang dipilih.",
    );
  }

  const updated = [...facilities];
  updated[index] = { ...facilities[index], ...updates, id };
  persistFacilities(updated);
  return updated[index];
}

export function deleteMockFacility(id) {
  if (facilityHasAssignments(id)) {
    throw new Error(
      "Fasilitas ini ditugaskan ke properti atau kamar. Nonaktifkan fasilitas, bukan menghapusnya.",
    );
  }
  const facilities = loadMockFacilities();
  const index = facilities.findIndex((facility) => facility.id === id);
  if (index === -1) throw new Error("Fasilitas tidak ditemukan.");
  const [deleted] = facilities.splice(index, 1);
  persistFacilities(facilities);
  return deleted;
}

export function setMockFacilityActive(id, isActive) {
  return updateMockFacility(id, { isActive });
}

export function getFacilityUsageCount(facilityId) {
  return loadMockFacilityAssignments().filter(
    (assignment) => assignment.facilityId === facilityId,
  ).length;
}

export function getAssignmentsForTarget(targetType, propertyId, roomId = null) {
  return loadMockFacilityAssignments()
    .filter(
      (assignment) =>
        assignment.targetType === targetType &&
        assignment.propertyId === propertyId &&
        (targetType !== "room" || assignment.roomId === roomId),
    )
    .map((assignment) => assignment.facilityId);
}

export function saveTargetFacilityAssignments({
  targetType,
  propertyId,
  roomId = null,
  facilityIds,
}) {
  if (!["property", "room"].includes(targetType)) {
    throw new Error("Tujuan penugasan fasilitas harus berupa properti atau kamar.");
  }
  if (!loadMockProperties().some((property) => property.id === propertyId)) {
    throw new Error("Properti yang dipilih sudah tidak tersedia.");
  }

  const normalizedFacilityIds = [...new Set(facilityIds)];
  const rooms = targetType === "room" ? loadMockRooms() : [];
  if (
    targetType === "room" &&
    !rooms.some((room) => room.id === roomId && room.propertyId === propertyId)
  ) {
    throw new Error("Kamar yang dipilih bukan bagian dari properti ini.");
  }

  const facilitiesById = new Map(
    loadMockFacilities().map((facility) => [facility.id, facility]),
  );
  const assignments = loadMockFacilityAssignments();
  const existingTargetFacilityIds = new Set(
    assignments
      .filter(
        (assignment) =>
          assignment.targetType === targetType &&
          assignment.propertyId === propertyId &&
          (targetType !== "room" || assignment.roomId === roomId),
      )
      .map((assignment) => assignment.facilityId),
  );
  for (const facilityId of normalizedFacilityIds) {
    const facility = facilitiesById.get(facilityId);
    if (
      !facility ||
      (facility.isActive === false && !existingTargetFacilityIds.has(facilityId))
    ) {
      throw new Error("Hanya fasilitas aktif yang tersedia yang dapat ditugaskan.");
    }
    if (
      facility.scope !== "Both" &&
      facility.scope !== (targetType === "property" ? "Property" : "Room")
    ) {
      throw new Error("Fasilitas ini tidak dapat ditugaskan ke jenis tujuan tersebut.");
    }
  }

  const keptAssignments = assignments.filter(
    (assignment) =>
      !(
        assignment.targetType === targetType &&
        assignment.propertyId === propertyId &&
        (targetType !== "room" || assignment.roomId === roomId)
      ),
  );
  const updatedAssignments = [
    ...keptAssignments,
    ...normalizedFacilityIds.map((facilityId) => ({
      id: `${targetType}:${propertyId}:${roomId || ""}:${facilityId}`,
      targetType,
      propertyId,
      ...(targetType === "room" ? { roomId } : {}),
      facilityId,
    })),
  ];

  persistAssignments(updatedAssignments);
}

export function deleteMockFacilityAssignmentsForTarget(
  targetType,
  propertyId,
  roomId = null,
) {
  const assignments = loadMockFacilityAssignments();
  const updated = assignments.filter(
    (assignment) =>
      !(
        assignment.targetType === targetType &&
        assignment.propertyId === propertyId &&
        (targetType !== "room" || assignment.roomId === roomId)
      ),
  );
  if (updated.length !== assignments.length) persistAssignments(updated);
}

export function propertyHasFacilityAssignments(propertyId) {
  return targetHasFacilityAssignments("property", propertyId);
}

export function roomHasFacilityAssignments(propertyId, roomId) {
  return targetHasFacilityAssignments("room", propertyId, roomId);
}

export function getAssignmentCountForFacilityList(facilityId, assignments) {
  return assignments.filter(
    (assignment) => assignment.facilityId === facilityId,
  ).length;
}

function ensureUniqueFacilityName(facilities, name) {
  const normalized = name?.trim().toLocaleLowerCase();
  if (!normalized) throw new Error("Nama fasilitas wajib diisi.");
  if (
    facilities.some(
      (facility) => facility.name.trim().toLocaleLowerCase() === normalized,
    )
  ) {
    throw new Error("Fasilitas dengan nama ini sudah ada.");
  }
}

function validateFacility(facility) {
  if (!facility.name?.trim()) throw new Error("Nama fasilitas wajib diisi.");
  if (!FACILITY_CATEGORIES.includes(facility.category)) {
    throw new Error("Pilih kategori fasilitas yang valid.");
  }
  if (!["Property", "Room", "Both"].includes(facility.scope)) {
    throw new Error("Pilih tingkat penugasan fasilitas yang valid.");
  }
}

function parseArray(rawValue, label) {
  if (!rawValue) return [];
  const value = JSON.parse(rawValue);
  if (!Array.isArray(value)) {
    throw new Error(`${label} tidak valid. Perbaiki data browser sebelum melanjutkan.`);
  }
  return value;
}

function subscribeToStorage(storageKey, eventName, onChange) {
  function handleStorageChange(event) {
    if (event.key === null || event.key === storageKey) onChange();
  }

  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(eventName, onChange);
  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(eventName, onChange);
  };
}

function persistFacilities(facilities) {
  window.localStorage.setItem(FACILITIES_KEY, JSON.stringify(facilities));
  window.dispatchEvent(new Event(FACILITY_EVENT));
}

function persistAssignments(assignments) {
  window.localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(assignments));
  window.dispatchEvent(new Event(ASSIGNMENT_EVENT));
}

function errorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}
