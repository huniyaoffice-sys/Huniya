import { loadMockProperties } from "./mock-properties";
import {
  houseRuleHasAssignments,
  loadHouseRuleAssignments,
} from "./mock-house-rule-assignment-store";

const RULES_KEY = "huniya-admin-house-rules";
const ASSIGNMENTS_KEY = "huniya-admin-house-rule-assignments";
const RULES_EVENT = "huniya-admin-house-rules-changed";
const ASSIGNMENTS_EVENT = "huniya-admin-house-rule-assignments-changed";
export const HOUSE_RULE_CATEGORIES = [
  "Guests",
  "Pets",
  "Lifestyle",
  "Access",
];

export const DEFAULT_HOUSE_RULES = [
  ["couples-allowed", "Couples Allowed", "Guests", "Requirements for couples staying at the property."],
  ["pets-allowed", "Pets Allowed", "Pets", "Whether residents may keep pets."],
  ["guests-allowed", "Guests Allowed", "Guests", "Rules for daytime visitors."],
  ["overnight-guests-allowed", "Overnight Guests Allowed", "Guests", "Rules for guests staying overnight."],
  ["smoking-allowed", "Smoking Allowed", "Lifestyle", "Whether smoking is permitted."],
  ["cooking-allowed", "Cooking Allowed", "Lifestyle", "Whether residents may cook at the property."],
  ["children-allowed", "Children Allowed", "Guests", "Whether children are allowed at the property."],
  ["alcohol-allowed", "Alcohol Allowed", "Lifestyle", "Whether alcohol is permitted."],
  ["24-hour-access", "24-Hour Access", "Access", "Whether residents can enter and leave at any time."],
  ["curfew", "Curfew", "Access", "Curfew and entry time requirements."],
].map(([id, name, category, description]) => ({
  id,
  name,
  category,
  description,
  specialType:
    id === "curfew"
      ? "curfew"
      : id === "pets-allowed"
        ? "pets"
        : id === "guests-allowed" || id === "overnight-guests-allowed"
          ? "guests"
          : id === "couples-allowed"
            ? "couples"
            : null,
  isActive: true,
  createdAt: null,
}));

const SERVER_RULES_SNAPSHOT = {
  rules: DEFAULT_HOUSE_RULES,
  error: null,
  isLoading: true,
};
const SERVER_ASSIGNMENTS_SNAPSHOT = {
  assignments: [],
  error: null,
  isLoading: true,
};
let lastRulesRawValue;
let cachedRulesSnapshot = SERVER_RULES_SNAPSHOT;
let lastAssignmentsRawValue;
let cachedAssignmentsSnapshot = SERVER_ASSIGNMENTS_SNAPSHOT;

export function getServerHouseRulesSnapshot() {
  return SERVER_RULES_SNAPSHOT;
}

export function getHouseRulesSnapshot() {
  if (typeof window === "undefined") return SERVER_RULES_SNAPSHOT;
  try {
    const rawValue = window.localStorage.getItem(RULES_KEY);
    if (rawValue === lastRulesRawValue) return cachedRulesSnapshot;
    lastRulesRawValue = rawValue;
    cachedRulesSnapshot = {
      rules: rawValue ? parseArray(rawValue, "Data peraturan hunian") : DEFAULT_HOUSE_RULES,
      error: null,
      isLoading: false,
    };
  } catch (error) {
    cachedRulesSnapshot = {
      rules: [],
      error: getErrorMessage(error, "Peraturan hunian tidak dapat dimuat."),
      isLoading: false,
    };
  }
  return cachedRulesSnapshot;
}

export function subscribeToHouseRules(onChange) {
  return subscribeToStorage(RULES_KEY, RULES_EVENT, onChange);
}

export function getServerHouseRuleAssignmentsSnapshot() {
  return SERVER_ASSIGNMENTS_SNAPSHOT;
}

export function getHouseRuleAssignmentsSnapshot() {
  if (typeof window === "undefined") return SERVER_ASSIGNMENTS_SNAPSHOT;
  try {
    const rawValue = window.localStorage.getItem(ASSIGNMENTS_KEY);
    if (rawValue === lastAssignmentsRawValue) return cachedAssignmentsSnapshot;
    lastAssignmentsRawValue = rawValue;
    cachedAssignmentsSnapshot = {
      assignments: rawValue
        ? parseArray(rawValue, "Data penugasan peraturan hunian")
        : [],
      error: null,
      isLoading: false,
    };
  } catch (error) {
    cachedAssignmentsSnapshot = {
      assignments: [],
      error: getErrorMessage(error, "Penugasan peraturan hunian tidak dapat dimuat."),
      isLoading: false,
    };
  }
  return cachedAssignmentsSnapshot;
}

export function subscribeToHouseRuleAssignments(onChange) {
  return subscribeToStorage(ASSIGNMENTS_KEY, ASSIGNMENTS_EVENT, onChange);
}

export function loadMockHouseRules() {
  const rawValue = window.localStorage.getItem(RULES_KEY);
  return rawValue ? parseArray(rawValue, "Data peraturan hunian") : DEFAULT_HOUSE_RULES;
}

export function saveMockHouseRule(values) {
  const rules = loadMockHouseRules();
  validateRule(values);
  ensureUniqueRuleName(rules, values.name);
  const rule = {
    ...values,
    id: window.crypto.randomUUID(),
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  persistRules([rule, ...rules]);
  return rule;
}

export function updateMockHouseRule(id, updates) {
  const rules = loadMockHouseRules();
  const index = rules.findIndex((rule) => rule.id === id);
  if (index === -1) throw new Error("Peraturan hunian tidak ditemukan.");
  const updatedRule = { ...rules[index], ...updates, id };
  validateRule(updatedRule);
  ensureUniqueRuleName(
    rules.filter((rule) => rule.id !== id),
    updatedRule.name,
  );
  const nextRules = [...rules];
  nextRules[index] = updatedRule;
  persistRules(nextRules);
  return updatedRule;
}

export function setMockHouseRuleActive(id, isActive) {
  return updateMockHouseRule(id, { isActive });
}

export function deleteMockHouseRule(id) {
  if (houseRuleHasAssignments(id)) {
    throw new Error(
      "Peraturan ini ditugaskan ke properti. Hapus penugasannya terlebih dahulu atau nonaktifkan peraturan ini.",
    );
  }
  const rules = loadMockHouseRules();
  const index = rules.findIndex((rule) => rule.id === id);
  if (index === -1) throw new Error("Peraturan hunian tidak ditemukan.");
  const [deleted] = rules.splice(index, 1);
  persistRules(rules);
  return deleted;
}

export function savePropertyHouseRules(propertyId, ruleAssignments) {
  if (!loadMockProperties().some((property) => property.id === propertyId)) {
    throw new Error("Properti yang dipilih sudah tidak tersedia.");
  }
  const rulesById = new Map(loadMockHouseRules().map((rule) => [rule.id, rule]));
  const previousAssignments = loadHouseRuleAssignments().filter(
    (assignment) => assignment.propertyId === propertyId,
  );
  const previousRuleIds = new Set(
    previousAssignments.map((assignment) => assignment.houseRuleId),
  );
  const normalizedAssignments = [];
  const seenRuleIds = new Set();
  for (const assignment of ruleAssignments) {
    const ruleId = assignment.houseRuleId;
    const rule = rulesById.get(ruleId);
    if (
      !rule ||
      (rule.isActive === false && !previousRuleIds.has(ruleId)) ||
      seenRuleIds.has(ruleId)
    ) {
      throw new Error("Hanya peraturan aktif yang tersedia yang dapat ditugaskan.");
    }
    if (!["ALLOWED", "NOT_ALLOWED", "UNKNOWN"].includes(assignment.status)) {
      throw new Error(`Pilih status yang valid untuk ${rule.name}.`);
    }
    seenRuleIds.add(ruleId);
    normalizedAssignments.push({
      id: `${propertyId}:${ruleId}`,
      propertyId,
      houseRuleId: ruleId,
      status: assignment.status,
      conditions: cleanText(assignment.conditions),
      notes: cleanText(assignment.notes),
      specialDetails: normalizeSpecialDetails(assignment.specialDetails),
    });
  }

  const allAssignments = loadHouseRuleAssignments().filter(
    (assignment) => assignment.propertyId !== propertyId,
  );
  persistAssignments([...allAssignments, ...normalizedAssignments]);
}

export function getPropertyHouseRules(property) {
  const properties = loadMockProperties();
  const matchedProperty = findMatchingProperty(properties, property);
  const rules = loadMockHouseRules();
  if (!matchedProperty) {
    return {
      rules: rules
        .filter((rule) => rule.isActive !== false)
        .map((rule) => ({ ...rule, assignment: null })),
      error: null,
    };
  }
  const assignments = loadHouseRuleAssignments().filter(
    (assignment) => assignment.propertyId === matchedProperty.id,
  );
  const assignmentsByRule = new Map(
    assignments.map((assignment) => [assignment.houseRuleId, assignment]),
  );
  return {
    rules: rules
      .filter(
        (rule) => rule.isActive !== false || assignmentsByRule.has(rule.id),
      )
      .map((rule) => ({
        ...rule,
        assignment: assignmentsByRule.get(rule.id) || null,
      })),
    error: null,
  };
}

export function getHouseRuleUsageCount(ruleId, assignments) {
  return assignments.filter((assignment) => assignment.houseRuleId === ruleId)
    .length;
}

function findMatchingProperty(properties, property) {
  if (property.id) {
    const byId = properties.find((item) => item.id === property.id);
    if (byId) return byId;
  }
  if (property.code) {
    const byCode = properties.filter(
      (item) => item.code && normalize(item.code) === normalize(property.code),
    );
    if (byCode.length === 1) return byCode[0];
  }
  const name = normalize(property.name);
  const address = normalize(property.address);
  if (!name || !address) return null;
  const byNameAndAddress = properties.filter(
    (item) =>
      normalize(item.name) === name && normalize(item.address) === address,
  );
  return byNameAndAddress.length === 1 ? byNameAndAddress[0] : null;
}

function normalizeSpecialDetails(details = {}) {
  return {
    curfewType: cleanText(details.curfewType),
    curfewTime: cleanText(details.curfewTime),
    allowedPetTypes: cleanText(details.allowedPetTypes),
    petRestrictions: cleanText(details.petRestrictions),
    guestAllowedUntil: cleanText(details.guestAllowedUntil),
    guestRegistrationRequired:
      details.guestRegistrationRequired === "Yes" ||
      details.guestRegistrationRequired === "No"
        ? details.guestRegistrationRequired
        : "",
    coupleRequirements: cleanText(details.coupleRequirements),
  };
}

function validateRule(rule) {
  if (!rule.name?.trim()) throw new Error("Nama peraturan hunian wajib diisi.");
  if (!HOUSE_RULE_CATEGORIES.includes(rule.category)) {
    throw new Error("Pilih kategori peraturan hunian yang valid.");
  }
}

function ensureUniqueRuleName(rules, name) {
  const normalizedName = normalize(name);
  if (
    rules.some((rule) => normalize(rule.name) === normalizedName)
  ) {
    throw new Error("Peraturan hunian dengan nama ini sudah ada.");
  }
}

function parseArray(rawValue, label) {
  const value = JSON.parse(rawValue);
  if (!Array.isArray(value)) {
    throw new Error(
      `${label} tidak valid. Perbaiki data browser sebelum melanjutkan.`,
    );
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

function persistRules(rules) {
  window.localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  lastRulesRawValue = undefined;
  window.dispatchEvent(new Event(RULES_EVENT));
}

function persistAssignments(assignments) {
  window.localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(assignments));
  lastAssignmentsRawValue = undefined;
  window.dispatchEvent(new Event(ASSIGNMENTS_EVENT));
}

function normalize(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}
