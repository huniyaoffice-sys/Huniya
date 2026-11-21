import { loadMockProperties } from "./mock-properties";
import { loadMockRooms } from "./mock-rooms";

const COSTS_KEY = "huniya-admin-additional-costs";
const COSTS_EVENT = "huniya-admin-additional-costs-changed";
const SERVER_COSTS_SNAPSHOT = { costs: [], error: null, isLoading: true };
let lastCostsRawValue;
let cachedCostsSnapshot = SERVER_COSTS_SNAPSHOT;

export const ADDITIONAL_COST_CATEGORIES = [
  "Electricity",
  "Water",
  "Internet",
  "Parking",
  "Laundry",
  "Cleaning",
  "Maintenance",
  "Other",
];

export const COST_FREQUENCIES = [
  "ONE_TIME",
  "MONTHLY",
  "WEEKLY",
  "DAILY",
  "PER_USE",
  "USAGE_BASED",
];

export const COST_INCLUSION_STATUSES = [
  "INCLUDED",
  "SEPARATE",
  "FREE",
  "UNKNOWN",
];

export const DEPOSIT_REFUNDABLE_STATUSES = ["YES", "NO", "UNKNOWN"];

export function getServerAdditionalCostsSnapshot() {
  return SERVER_COSTS_SNAPSHOT;
}

export function getAdditionalCostsSnapshot() {
  if (typeof window === "undefined") return SERVER_COSTS_SNAPSHOT;
  try {
    const rawValue = window.localStorage.getItem(COSTS_KEY);
    if (rawValue === lastCostsRawValue) return cachedCostsSnapshot;
    lastCostsRawValue = rawValue;
    cachedCostsSnapshot = {
      costs: rawValue ? parseArray(rawValue, "Data biaya tambahan") : [],
      error: null,
      isLoading: false,
    };
  } catch (error) {
    cachedCostsSnapshot = {
      costs: [],
      error: errorMessage(error, "Biaya tambahan tidak dapat dimuat."),
      isLoading: false,
    };
  }
  return cachedCostsSnapshot;
}

export function subscribeToAdditionalCosts(onChange) {
  function handleStorageChange(event) {
    if (event.key === null || event.key === COSTS_KEY) onChange();
  }
  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(COSTS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(COSTS_EVENT, onChange);
  };
}

export function loadMockAdditionalCosts() {
  const rawValue = window.localStorage.getItem(COSTS_KEY);
  return rawValue ? parseArray(rawValue, "Data biaya tambahan") : [];
}

export function saveMockAdditionalCost(cost) {
  validateCost(cost);
  const costs = loadMockAdditionalCosts();
  validateCostTarget(cost);
  const saved = {
    ...normalizeCost(cost),
    id: window.crypto.randomUUID(),
    propertyId: cost.propertyId,
    roomId: cost.roomId || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  persistCosts([saved, ...costs]);
  return saved;
}

export function updateMockAdditionalCost(id, cost) {
  const costs = loadMockAdditionalCosts();
  const index = costs.findIndex(
    (item) => item.id === id && item.propertyId === cost.propertyId,
  );
  if (index === -1) throw new Error("Biaya tambahan tidak ditemukan.");
  validateCost(cost);
  validateCostTarget(cost);
  const updated = {
    ...costs[index],
    ...normalizeCost(cost),
    id,
    propertyId: cost.propertyId,
    roomId: cost.roomId || null,
    updatedAt: new Date().toISOString(),
  };
  const nextCosts = [...costs];
  nextCosts[index] = updated;
  persistCosts(nextCosts);
  return updated;
}

export function deleteMockAdditionalCost(id, propertyId) {
  const costs = loadMockAdditionalCosts();
  const index = costs.findIndex(
    (cost) => cost.id === id && cost.propertyId === propertyId,
  );
  if (index === -1) throw new Error("Biaya tambahan tidak ditemukan.");
  const [deleted] = costs.splice(index, 1);
  persistCosts(costs);
  return deleted;
}

export function propertyHasAdditionalCosts(propertyId) {
  return loadMockAdditionalCosts().some(
    (cost) => cost.propertyId === propertyId,
  );
}

export function getPropertyPricing(property) {
  const properties = loadMockProperties();
  const matchedProperty = findMatchingProperty(properties, property);
  const rooms = matchedProperty
    ? loadMockRooms().filter((room) => room.propertyId === matchedProperty.id)
    : [];
  const costs = matchedProperty
    ? loadMockAdditionalCosts().filter(
        (cost) =>
          cost.propertyId === matchedProperty.id &&
          (!cost.roomId || rooms.some((room) => room.id === cost.roomId)),
      )
    : [];
  return {
    property: matchedProperty,
    rooms,
    costs,
  };
}

export function formatIdr(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Belum diketahui";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function getCostStatusLabel(status) {
  return {
    INCLUDED: "Sudah termasuk",
    SEPARATE: "Dibayar terpisah",
    FREE: "Gratis",
    UNKNOWN: "Belum diketahui",
  }[status] || "Belum diketahui";
}

export function getFrequencyLabel(frequency) {
  return {
    ONE_TIME: "Sekali bayar",
    MONTHLY: "Bulanan",
    WEEKLY: "Mingguan",
    DAILY: "Harian",
    PER_USE: "Per penggunaan",
    USAGE_BASED: "Berdasarkan pemakaian",
  }[frequency] || "Belum diketahui";
}

export function calculateRoomCostSummary(room, costs) {
  const applicableCosts = costs.filter(
    (cost) => !cost.roomId || cost.roomId === room.id,
  );
  const optionalCosts = applicableCosts.filter((cost) => !cost.isMandatory);
  const hasUnrecordedCosts = applicableCosts.length === 0;
  const hasUnrecordedRecurringCosts = !applicableCosts.some(
    (cost) => cost.frequency !== "ONE_TIME",
  );
  const hasUnrecordedOneTimeCosts = !applicableCosts.some(
    (cost) => cost.frequency === "ONE_TIME",
  );
  const monthlyCosts = [];
  const oneTimeCosts = [];
  const variableCosts = [];
  let hasUnknownRecurring = false;
  let hasUnknownOneTime = false;

  for (const cost of applicableCosts.filter((item) => item.isMandatory)) {
    if (cost.inclusionStatus === "INCLUDED" || cost.inclusionStatus === "FREE") {
      continue;
    }
    if (cost.frequency === "ONE_TIME") {
      if (
        cost.inclusionStatus === "SEPARATE" &&
        typeof cost.amount === "number" &&
        Number.isFinite(cost.amount)
      ) {
        oneTimeCosts.push(cost.amount);
      } else {
        hasUnknownOneTime = true;
      }
      continue;
    }
    if (cost.frequency === "PER_USE" || cost.frequency === "USAGE_BASED") {
      variableCosts.push(cost);
      continue;
    }
    if (
      cost.inclusionStatus !== "SEPARATE" ||
      typeof cost.amount !== "number" ||
      !Number.isFinite(cost.amount)
    ) {
      hasUnknownRecurring = true;
      continue;
    }

    const monthlyAmount = monthlyEquivalent(cost.amount, cost.frequency);
    if (monthlyAmount === null) {
      variableCosts.push(cost);
    } else {
      monthlyCosts.push(monthlyAmount);
    }
  }

  const knownMonthlyAdditional = monthlyCosts.reduce(
    (total, amount) => total + amount,
    0,
  );
  const knownOneTimeAdditional = oneTimeCosts.reduce(
    (total, amount) => total + amount,
    0,
  );
  const monthlyRent =
    typeof room.monthlyPrice === "number" &&
    Number.isFinite(room.monthlyPrice)
      ? room.monthlyPrice
      : null;
  const deposit =
    typeof room.deposit === "number" && Number.isFinite(room.deposit)
      ? room.deposit
      : null;
  const estimatedMonthly = monthlyRent === null
    ? null
    : monthlyRent + knownMonthlyAdditional;
  const estimatedFirstMonth =
    estimatedMonthly === null
      ? null
      : estimatedMonthly + (deposit ?? 0) + knownOneTimeAdditional;

  return {
    monthlyRent,
    deposit,
    estimatedMonthly,
    estimatedFirstMonth,
    knownMonthlyAdditional,
    knownOneTimeAdditional,
    hasUnknownRecurring,
    hasUnknownDeposit: deposit === null,
    hasUnknownOneTime,
    hasUnrecordedCosts,
    hasUnrecordedRecurringCosts,
    hasUnrecordedOneTimeCosts,
    variableCosts,
    optionalCosts,
  };
}

function monthlyEquivalent(amount, frequency) {
  if (frequency === "MONTHLY") return amount;
  if (frequency === "WEEKLY") return (amount * 52) / 12;
  if (frequency === "DAILY") return amount * 30;
  return null;
}

function validateCost(cost) {
  if (!cost.name?.trim()) throw new Error("Nama biaya wajib diisi.");
  if (!ADDITIONAL_COST_CATEGORIES.includes(cost.category)) {
    throw new Error("Pilih kategori biaya tambahan yang valid.");
  }
  if (!COST_FREQUENCIES.includes(cost.frequency)) {
    throw new Error("Pilih frekuensi pembayaran yang valid.");
  }
  if (!COST_INCLUSION_STATUSES.includes(cost.inclusionStatus)) {
    throw new Error("Pilih status biaya yang valid.");
  }
  if (cost.amount !== null && cost.amount !== "" && cost.amount !== undefined) {
    const amount = Number(cost.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error("Jumlah biaya harus berupa angka nonnegatif.");
    }
  }
  if (typeof cost.isMandatory !== "boolean") {
    throw new Error("Pilih apakah biaya wajib atau opsional.");
  }
}

function validateCostTarget(cost) {
  if (!loadMockProperties().some((property) => property.id === cost.propertyId)) {
    throw new Error("Properti yang dipilih sudah tidak tersedia.");
  }
  if (
    cost.roomId &&
    !loadMockRooms().some(
      (room) => room.id === cost.roomId && room.propertyId === cost.propertyId,
    )
  ) {
    throw new Error("Tipe kamar yang dipilih bukan bagian dari properti ini.");
  }
}

function normalizeCost(cost) {
  return {
    name: cost.name.trim(),
    category: cost.category,
    amount:
      cost.amount === "" || cost.amount === null || cost.amount === undefined
        ? null
        : Number(cost.amount),
    currency: "IDR",
    frequency: cost.frequency,
    inclusionStatus: cost.inclusionStatus,
    isMandatory: cost.isMandatory,
    description: String(cost.description || "").trim(),
  };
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
  const matches = properties.filter(
    (item) =>
      normalize(item.name) === name && normalize(item.address) === address,
  );
  return matches.length === 1 ? matches[0] : null;
}

function normalize(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function parseArray(rawValue, label) {
  const value = JSON.parse(rawValue);
  if (!Array.isArray(value)) {
    throw new Error(`${label} tidak valid. Perbaiki data browser sebelum melanjutkan.`);
  }
  return value;
}

function persistCosts(costs) {
  window.localStorage.setItem(COSTS_KEY, JSON.stringify(costs));
  lastCostsRawValue = undefined;
  window.dispatchEvent(new Event(COSTS_EVENT));
}

function errorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}
