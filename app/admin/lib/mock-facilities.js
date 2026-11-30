import { loadMockProperties } from "./mock-properties";
import { loadMockRooms } from "./mock-rooms";
import {
  loadFacilityAssignments,
  targetHasFacilityAssignments,
} from "./mock-facility-assignment-store";

const ASSIGNMENTS_KEY = "huniya-admin-facility-assignments";
const ASSIGNMENT_EVENT = "huniya-admin-facility-assignments-changed";
const LEGACY_FACILITIES_KEY = "huniya-admin-facilities";
const SERVER_ASSIGNMENTS_SNAPSHOT = {
  assignments: [],
  error: null,
  isLoading: true,
};

let lastAssignmentsRawValue;
let cachedAssignmentsSnapshot = SERVER_ASSIGNMENTS_SNAPSHOT;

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

export function loadMockFacilityAssignments() {
  return loadFacilityAssignments();
}

export function loadLegacyFacilities() {
  return parseArray(
    window.localStorage.getItem(LEGACY_FACILITIES_KEY),
    "Data fasilitas lama",
  ).map((facility) => ({
    id: facility.id,
    name: facility.name,
    icon: facility.icon,
    description: facility.description,
    isActive: facility.isActive,
    createdAt: facility.createdAt,
  }));
}

export function clearLegacyFacilities() {
  window.localStorage.removeItem(LEGACY_FACILITIES_KEY);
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

  if (!Array.isArray(facilityIds)) {
    throw new Error("Daftar fasilitas yang dipilih tidak valid.");
  }
  const normalizedFacilityIds = [...new Set(facilityIds)];
  const rooms = targetType === "room" ? loadMockRooms() : [];
  if (
    targetType === "room" &&
    !rooms.some((room) => room.id === roomId && room.propertyId === propertyId)
  ) {
    throw new Error("Kamar yang dipilih bukan bagian dari properti ini.");
  }

  const assignments = loadMockFacilityAssignments();
  for (const facilityId of normalizedFacilityIds) {
    if (typeof facilityId !== "string" || facilityId.length === 0) {
      throw new Error("ID fasilitas yang dipilih tidak valid.");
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

function persistAssignments(assignments) {
  window.localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(assignments));
  window.dispatchEvent(new Event(ASSIGNMENT_EVENT));
}

function errorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}
