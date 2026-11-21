const ASSIGNMENTS_KEY = "huniya-admin-house-rule-assignments";

export function loadHouseRuleAssignments() {
  const rawValue = window.localStorage.getItem(ASSIGNMENTS_KEY);
  if (!rawValue) return [];
  const assignments = JSON.parse(rawValue);
  if (!Array.isArray(assignments)) {
    throw new Error(
      "Data penugasan peraturan hunian tidak valid. Perbaiki data browser sebelum melanjutkan.",
    );
  }
  return assignments;
}

export function propertyHasHouseRuleAssignments(propertyId) {
  return loadHouseRuleAssignments().some(
    (assignment) => assignment.propertyId === propertyId,
  );
}

export function houseRuleHasAssignments(ruleId) {
  return loadHouseRuleAssignments().some(
    (assignment) => assignment.houseRuleId === ruleId,
  );
}
