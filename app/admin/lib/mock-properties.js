const STORAGE_KEY = "huniya-admin-properties";
const SERVER_SNAPSHOT = {
  properties: [],
  error: null,
  isLoading: true,
};

let lastRawValue;
let cachedSnapshot = SERVER_SNAPSHOT;

export function getServerMockPropertiesSnapshot() {
  return SERVER_SNAPSHOT;
}

export function getMockPropertiesSnapshot() {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    if (rawValue === lastRawValue) return cachedSnapshot;
    lastRawValue = rawValue;

    if (!rawValue) {
      cachedSnapshot = { properties: [], error: null, isLoading: false };
      return cachedSnapshot;
    }

    const properties = JSON.parse(rawValue);
    if (!Array.isArray(properties)) {
      throw new Error("Data demo properti tidak valid. Hapus data browser lalu coba lagi.");
    }

    cachedSnapshot = { properties, error: null, isLoading: false };
  } catch (error) {
    cachedSnapshot = {
      properties: [],
      error:
        error instanceof Error
          ? error.message
          : "Data properti demo tidak dapat dimuat.",
      isLoading: false,
    };
  }

  return cachedSnapshot;
}

export function subscribeToMockProperties(onChange) {
  function handleStorageChange(event) {
    if (event.key === null || event.key === STORAGE_KEY) onChange();
  }

  window.addEventListener("storage", handleStorageChange);
  window.addEventListener("huniya-admin-properties-changed", onChange);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener("huniya-admin-properties-changed", onChange);
  };
}

export function loadMockProperties() {
  const savedProperties = window.localStorage.getItem(STORAGE_KEY);
  if (!savedProperties) return [];

  const properties = JSON.parse(savedProperties);
  if (!Array.isArray(properties)) {
    throw new Error("Data demo properti tidak valid. Hapus data browser lalu coba lagi.");
  }

  return properties;
}

export function saveMockProperty(property) {
  const properties = loadMockProperties();
  const updatedProperties = [
    { ...property, code: property.code || generatePropertyCode(properties) },
    ...properties,
  ];
  persistProperties(updatedProperties);
  return updatedProperties;
}

export function updateMockProperty(id, updates) {
  const properties = loadMockProperties();
  const propertyIndex = properties.findIndex((property) => property.id === id);
  if (propertyIndex === -1) {
    throw new Error("Properti tidak ditemukan. Mungkin properti ini sudah dihapus.");
  }

  const updatedProperties = [...properties];
  const existingProperty = properties[propertyIndex];
  updatedProperties[propertyIndex] = {
    ...existingProperty,
    ...updates,
    code:
      existingProperty.code ||
      updates.code ||
      generatePropertyCode(properties, id),
    id,
  };
  persistProperties(updatedProperties);
  return updatedProperties[propertyIndex];
}

function generatePropertyCode(properties, excludedPropertyId) {
  const existingCodes = new Set(
    properties
      .filter((property) => property.id !== excludedPropertyId)
      .map((property) => property.code?.toLocaleUpperCase())
      .filter(Boolean),
  );

  let code;
  do {
    code = `HUN-${window.crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
  } while (existingCodes.has(code));

  return code;
}

export async function deleteMockProperty(id) {
  const properties = loadMockProperties();
  const propertyIndex = properties.findIndex((property) => property.id === id);
  if (propertyIndex === -1) {
    throw new Error("Properti tidak ditemukan. Mungkin properti ini sudah dihapus.");
  }

  const relatedData = [
    ["huniya-admin-rooms", "Data kamar"],
    ["huniya-admin-additional-costs", "Data biaya tambahan"],
    ["huniya-admin-house-rule-assignments", "Data penugasan peraturan hunian"],
    ["huniya-admin-facility-assignments", "Data penugasan fasilitas"],
  ].map(([key, label]) => {
    const rawValue = window.localStorage.getItem(key);
    if (!rawValue) return { key, label, records: [] };
    const records = JSON.parse(rawValue);
    if (!Array.isArray(records)) {
      throw new Error(`${label} tidak valid. Perbaiki data sebelum menghapus properti.`);
    }
    return { key, label, records };
  });

  const { deletePropertyPhotos } = await import("./mock-property-photos");
  await deletePropertyPhotos(id);

  for (const { key, records } of relatedData) {
    const remainingRecords = records.filter((record) => record.propertyId !== id);
    if (remainingRecords.length !== records.length) {
      window.localStorage.setItem(key, JSON.stringify(remainingRecords));
      window.dispatchEvent(new Event(`${key}-changed`));
    }
  }

  const [deletedProperty] = properties.splice(propertyIndex, 1);
  persistProperties(properties);
  const { removePropertyOwnerAssignment } = await import("./mock-owners");
  removePropertyOwnerAssignment(id);
  return deletedProperty;
}

function persistProperties(properties) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(properties));
  window.dispatchEvent(new Event("huniya-admin-properties-changed"));
}
