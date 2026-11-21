import { loadMockProperties } from "./mock-properties";

export const OWNER_TYPES = ["INDIVIDUAL", "PROPERTY_MANAGER", "AGENCY"];
export const OWNER_CONTACT_STATUSES = ["ACTIVE", "INACTIVE"];

const owners = new Map();
const propertyOwnerIds = new Map();
const listeners = new Set();
const EMPTY_SNAPSHOT = { owners: [], isLoading: false, error: null };
let version = 0;
let cachedVersion = -1;
let cachedSnapshot = EMPTY_SNAPSHOT;

export function getServerMockOwnersSnapshot() {
  return EMPTY_SNAPSHOT;
}

export function getMockOwnersSnapshot() {
  if (cachedVersion === version) return cachedSnapshot;
  cachedSnapshot = {
    owners: [...owners.values()].map(cloneOwner),
    isLoading: false,
    error: null,
  };
  cachedVersion = version;
  return cachedSnapshot;
}

export function subscribeToMockOwners(onChange) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function getMockOwner(id) {
  const owner = owners.get(id);
  return owner ? cloneOwner(owner) : null;
}

export function saveMockOwner(input, ownerId = "") {
  const name = cleanText(input.name);
  if (!name) throw new Error("Nama pemilik wajib diisi.");
  if (name.length > 120) throw new Error("Nama pemilik maksimal 120 karakter.");
  if (!OWNER_TYPES.includes(input.ownerType)) {
    throw new Error("Pilih jenis pemilik yang valid.");
  }
  if (!OWNER_CONTACT_STATUSES.includes(input.contactStatus)) {
    throw new Error("Pilih status kontak yang valid.");
  }

  const whatsappNumber = normalizeWhatsAppNumber(input.whatsappNumber);
  const email = cleanText(input.email).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Masukkan alamat email yang valid.");
  }

  for (const owner of owners.values()) {
    if (
      owner.id !== ownerId &&
      owner.whatsappNumber === whatsappNumber
    ) {
      throw new Error("Nomor WhatsApp ini sudah digunakan oleh pemilik lain.");
    }
  }

  const existing = ownerId ? owners.get(ownerId) : null;
  if (ownerId && !existing) {
    throw new Error("Pemilik tidak ditemukan. Mungkin data ini sudah dihapus.");
  }
  const owner = {
    id: existing?.id || createId(),
    name,
    whatsappNumber,
    email,
    ownerType: input.ownerType,
    contactStatus: input.contactStatus,
    internalNotes: cleanText(input.internalNotes),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  owners.set(owner.id, owner);
  notifySubscribers();
  return cloneOwner(owner);
}

export function normalizeWhatsAppNumber(value) {
  let number = String(value || "").trim();
  if (!number) throw new Error("Nomor WhatsApp wajib diisi.");
  if (!/^[+\d\s().-]+$/.test(number)) {
    throw new Error("Masukkan nomor telepon Indonesia atau internasional yang valid.");
  }
  const hasInternationalPrefix =
    number.startsWith("+") || number.startsWith("00") || number.startsWith("62");
  number = number.replace(/[\s().-]/g, "");
  if (number.startsWith("00")) number = number.slice(2);
  else if (number.startsWith("+")) number = number.slice(1);
  else if (number.startsWith("0")) number = `62${number.slice(1)}`;

  if (
    !hasInternationalPrefix &&
    !String(value).trim().startsWith("0")
  ) {
    throw new Error(
      "Gunakan awalan 0 untuk nomor Indonesia atau + / 00 untuk nomor internasional.",
    );
  }
  if (!/^\d{8,15}$/.test(number) || number.startsWith("0")) {
    throw new Error("Masukkan nomor telepon yang valid dengan 8 sampai 15 digit.");
  }
  return number;
}

export function getOwnerPropertyIds(ownerId) {
  return [...propertyOwnerIds]
    .filter(([, assignedOwnerId]) => assignedOwnerId === ownerId)
    .map(([propertyId]) => propertyId);
}

export function getAssignedOwnerId(propertyId) {
  return propertyOwnerIds.get(propertyId) || "";
}

export function getAssignedOwner(propertyId) {
  const ownerId = getAssignedOwnerId(propertyId);
  return ownerId ? getMockOwner(ownerId) : null;
}

export function assignOwnerToProperty(ownerId, propertyId) {
  if (!owners.has(ownerId)) throw new Error("Pilih pemilik yang tersedia.");
  if (!propertyId) throw new Error("Pilih properti.");
  const propertyExists = loadMockProperties().some(
    (property) => property.id === propertyId,
  );
  if (!propertyExists) throw new Error("Properti tidak ditemukan.");
  const previousOwnerId = getAssignedOwnerId(propertyId);
  if (previousOwnerId === ownerId) return { previousOwnerId, changed: false };
  propertyOwnerIds.set(propertyId, ownerId);
  notifySubscribers();
  return { previousOwnerId, changed: true };
}

export function unassignOwnerFromProperty(ownerId, propertyId) {
  if (getAssignedOwnerId(propertyId) !== ownerId) {
    throw new Error("Properti ini tidak lagi ditugaskan kepada pemilik ini.");
  }
  propertyOwnerIds.delete(propertyId);
  notifySubscribers();
}

export function removePropertyOwnerAssignment(propertyId) {
  if (propertyOwnerIds.delete(propertyId)) notifySubscribers();
}

export function getOwnerPropertyAssignments() {
  return [...propertyOwnerIds].map(([propertyId, ownerId]) => ({
    propertyId,
    ownerId,
  }));
}

export function getPublicOwnerForListing(listing) {
  const properties = loadMockProperties();
  let matches = [];
  if (listing.id) {
    matches = properties.filter((property) => property.id === listing.id);
  }
  if (!matches.length && listing.code) {
    matches = properties.filter(
      (property) =>
        property.code &&
        normalizeMatch(property.code) === normalizeMatch(listing.code),
    );
  }
  if (!matches.length && listing.name && listing.address) {
    matches = properties.filter(
      (property) =>
        normalizeMatch(property.name) === normalizeMatch(listing.name) &&
        normalizeMatch(property.fullAddress || property.address) ===
          normalizeMatch(listing.address),
    );
  }
  if (matches.length !== 1) return null;

  const owner = getAssignedOwner(matches[0].id);
  if (!owner) return null;
  return {
    name: owner.contactStatus === "ACTIVE" ? owner.name : "",
    whatsappNumber:
      owner.contactStatus === "ACTIVE" ? owner.whatsappNumber : "",
    contactStatus: owner.contactStatus,
  };
}

export function buildOwnerWhatsAppUrl(owner, propertyName) {
  const phone = normalizeWhatsAppNumber(owner?.whatsappNumber);
  const name = cleanText(propertyName) || "property";
  const message = `Halo, saya menghubungi melalui HUNIYA mengenai ${name}. Apakah kamar masih tersedia? Mohon informasi tambahan mengenai kamar dan biaya.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function cloneOwner(owner) {
  return { ...owner };
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeMatch(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `owner-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function notifySubscribers() {
  version += 1;
  cachedVersion = -1;
  listeners.forEach((listener) => listener());
}
