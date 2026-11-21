const ASSIGNMENTS_KEY = "huniya-admin-facility-assignments";

export function loadFacilityAssignments() {
  const rawValue = window.localStorage.getItem(ASSIGNMENTS_KEY);
  if (!rawValue) return [];
  const assignments = JSON.parse(rawValue);
  if (!Array.isArray(assignments)) {
    throw new Error(
      "Data penugasan fasilitas tidak valid. Perbaiki data browser sebelum melanjutkan.",
    );
  }
  return assignments;
}

export function targetHasFacilityAssignments(targetType, propertyId, roomId) {
  return loadFacilityAssignments().some(
    (assignment) =>
      assignment.targetType === targetType &&
      assignment.propertyId === propertyId &&
      (targetType !== "room" || assignment.roomId === roomId),
  );
}

export function facilityHasAssignments(facilityId) {
  return loadFacilityAssignments().some(
    (assignment) => assignment.facilityId === facilityId,
  );
}
