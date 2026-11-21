import { loadMockProperties } from "./mock-properties";

const DATABASE_NAME = "huniya-property-photos";
const DATABASE_VERSION = 1;
const STORE_NAME = "photos";
const PHOTO_INDEX_KEY = "huniya-admin-property-photo-index";
const PHOTO_EVENT = "huniya-admin-property-photos-changed";

export const PROPERTY_PHOTO_CATEGORIES = [
  "EXTERIOR",
  "BEDROOM",
  "BATHROOM",
  "KITCHEN",
  "PARKING",
  "COMMON_AREA",
  "FACILITIES",
  "OTHER",
];

export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

let databasePromise;

export async function loadPropertyPhotos(propertyId) {
  const database = await openDatabase();
  const records = await requestResult(
    database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll(),
  );
  return records
    .filter((photo) => photo.propertyId === propertyId)
    .sort((left, right) => left.displayOrder - right.displayOrder);
}

export async function loadPublicPropertyPhotos(listing) {
  const properties = loadMockProperties();
  const property = matchProperty(properties, listing);
  if (!property) return [];
  return loadPropertyPhotos(property.id);
}

export async function savePropertyPhoto(propertyId, file, details) {
  validateImage(file);
  if (!PROPERTY_PHOTO_CATEGORIES.includes(details.category)) {
    throw new Error("Pilih kategori foto yang valid.");
  }
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  const getAllRequest = store.getAll();
  const id = window.crypto.randomUUID();

  await new Promise((resolve, reject) => {
    getAllRequest.onsuccess = () => {
      const propertyPhotos = getAllRequest.result.filter(
        (photo) => photo.propertyId === propertyId,
      );
      store.add({
        id,
        propertyId,
        blob: file,
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
        category: details.category,
        caption: cleanText(details.caption),
        isCover: propertyPhotos.length === 0,
        displayOrder:
          propertyPhotos.reduce(
            (highest, photo) => Math.max(highest, photo.displayOrder),
            -1,
          ) + 1,
        createdAt: new Date().toISOString(),
      });
    };
    getAllRequest.onerror = () => reject(getAllRequest.error);
    transaction.oncomplete = resolve;
    transaction.onerror = () =>
      reject(transaction.error || new Error("Foto tidak dapat disimpan."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Penyimpanan foto dibatalkan."));
  });

  try {
    updatePhotoIndex((photos) => [
      ...photos.filter((photo) => photo.id !== id),
      { id, propertyId },
    ]);
  } catch (error) {
    await deletePhotoRecord(id);
    throw error;
  }
  dispatchPhotoChange();
  return id;
}

export async function updatePropertyPhoto(id, propertyId, updates) {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  const getAllRequest = store.getAll();

  await new Promise((resolve, reject) => {
    getAllRequest.onsuccess = () => {
      const photos = getAllRequest.result;
      const currentPhoto = photos.find(
        (photo) => photo.id === id && photo.propertyId === propertyId,
      );
      if (!currentPhoto) {
        transaction.abort();
        reject(new Error("Foto properti tidak ditemukan."));
        return;
      }

      if (updates.isCover === true) {
        photos
          .filter((photo) => photo.propertyId === propertyId)
          .forEach((photo) => {
            store.put({ ...photo, isCover: photo.id === id });
          });
      } else {
        store.put({
          ...currentPhoto,
          ...(updates.category !== undefined
            ? { category: validateCategory(updates.category) }
            : {}),
          ...(updates.caption !== undefined
            ? { caption: cleanText(updates.caption) }
            : {}),
        });
      }
    };
    getAllRequest.onerror = () => reject(getAllRequest.error);
    transaction.oncomplete = resolve;
    transaction.onerror = () =>
      reject(transaction.error || new Error("Detail foto tidak dapat diperbarui."));
    transaction.onabort = () => {
      if (transaction.error) {
        reject(transaction.error);
      } else {
        reject(new Error("Detail foto tidak dapat diperbarui."));
      }
    };
  });
  dispatchPhotoChange();
}

export async function reorderPropertyPhotos(propertyId, photoIds) {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  const getAllRequest = store.getAll();

  await new Promise((resolve, reject) => {
    getAllRequest.onsuccess = () => {
      const photos = getAllRequest.result.filter(
        (photo) => photo.propertyId === propertyId,
      );
      const requestedIds = new Set(photoIds);
      if (
        requestedIds.size !== photos.length ||
        photos.some((photo) => !requestedIds.has(photo.id))
      ) {
        transaction.abort();
        reject(new Error("Urutan foto berubah. Muat ulang halaman lalu coba lagi."));
        return;
      }
      const byId = new Map(photos.map((photo) => [photo.id, photo]));
      photoIds.forEach((id, displayOrder) => {
        store.put({ ...byId.get(id), displayOrder });
      });
    };
    getAllRequest.onerror = () => reject(getAllRequest.error);
    transaction.oncomplete = resolve;
    transaction.onerror = () =>
      reject(transaction.error || new Error("Urutan foto tidak dapat disimpan."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Urutan foto tidak dapat disimpan."));
  });
  dispatchPhotoChange();
}

export async function deletePropertyPhoto(id, propertyId) {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  const getAllRequest = store.getAll();
  let shouldPromoteCover = false;

  await new Promise((resolve, reject) => {
    getAllRequest.onsuccess = () => {
      const photos = getAllRequest.result.filter(
        (photo) => photo.propertyId === propertyId,
      );
      const target = photos.find((photo) => photo.id === id);
      if (!target) {
        transaction.abort();
        reject(new Error("Foto properti tidak ditemukan."));
        return;
      }
      store.delete(id);
      shouldPromoteCover = Boolean(target.isCover);
      if (shouldPromoteCover && photos.length > 1) {
        const nextCover = photos
          .filter((photo) => photo.id !== id)
          .sort((left, right) => left.displayOrder - right.displayOrder)[0];
        store.put({ ...nextCover, isCover: true });
      }
    };
    getAllRequest.onerror = () => reject(getAllRequest.error);
    transaction.oncomplete = resolve;
    transaction.onerror = () =>
      reject(transaction.error || new Error("Foto tidak dapat dihapus."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Penghapusan foto dibatalkan."));
  });

  updatePhotoIndex((photos) => photos.filter((photo) => photo.id !== id));
  dispatchPhotoChange();
}

export async function deletePropertyPhotos(propertyId) {
  const rawIndex = window.localStorage.getItem(PHOTO_INDEX_KEY);
  const photoIndex = rawIndex ? JSON.parse(rawIndex) : [];
  if (!Array.isArray(photoIndex)) {
    throw new Error("Indeks foto properti tidak valid.");
  }

  const indexedPhotoIds = new Set(
    photoIndex
      .filter((photo) => photo.propertyId === propertyId)
      .map((photo) => photo.id),
  );
  if (!window.indexedDB && indexedPhotoIds.size > 0) {
    throw new Error("Penyimpanan foto lokal tidak tersedia untuk menghapus foto properti.");
  }

  if (window.indexedDB) {
    const database = await openDatabase();
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const getAllRequest = store.getAll();

    await new Promise((resolve, reject) => {
      getAllRequest.onsuccess = () => {
        const photos = getAllRequest.result.filter(
          (photo) => photo.propertyId === propertyId,
        );
        photos.forEach((photo) => {
          indexedPhotoIds.add(photo.id);
          store.delete(photo.id);
        });
      };
      getAllRequest.onerror = () => reject(getAllRequest.error);
      transaction.oncomplete = resolve;
      transaction.onerror = () =>
        reject(transaction.error || new Error("Foto properti tidak dapat dihapus."));
      transaction.onabort = () =>
        reject(transaction.error || new Error("Penghapusan foto properti dibatalkan."));
    });
  }

  window.localStorage.setItem(
    PHOTO_INDEX_KEY,
    JSON.stringify(photoIndex.filter((photo) => photo.propertyId !== propertyId)),
  );
  if (indexedPhotoIds.size > 0) dispatchPhotoChange();
}

export function propertyHasPhotos(propertyId) {
  const rawValue = window.localStorage.getItem(PHOTO_INDEX_KEY);
  if (!rawValue) return false;
  const index = JSON.parse(rawValue);
  if (!Array.isArray(index)) {
    throw new Error(
      "Indeks foto properti tidak valid. Perbaiki data foto sebelum menghapus properti ini.",
    );
  }
  return index.some((photo) => photo.propertyId === propertyId);
}

export function subscribeToPropertyPhotos(onChange) {
  window.addEventListener(PHOTO_EVENT, onChange);
  return () => window.removeEventListener(PHOTO_EVENT, onChange);
}

export function validateImage(file) {
  if (!file || !ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error("Pilih gambar berformat JPG, JPEG, PNG, atau WEBP.");
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_SIZE_BYTES) {
    throw new Error("Ukuran setiap gambar harus kurang dari 5 MB.");
  }
}

function validateCategory(category) {
  if (!PROPERTY_PHOTO_CATEGORIES.includes(category)) {
    throw new Error("Pilih kategori foto yang valid.");
  }
  return category;
}

function matchProperty(properties, listing) {
  if (listing.id) {
    const match = properties.find((property) => property.id === listing.id);
    if (match) return match;
  }
  if (listing.code) {
    const matches = properties.filter(
      (property) =>
        property.code &&
        normalize(property.code) === normalize(listing.code),
    );
    if (matches.length === 1) return matches[0];
  }
  const name = normalize(listing.name);
  const address = normalize(listing.address);
  if (!name || !address) return null;
  const matches = properties.filter(
    (property) =>
      normalize(property.name) === name &&
      normalize(property.address) === address,
  );
  return matches.length === 1 ? matches[0] : null;
}

function normalize(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function updatePhotoIndex(update) {
  const rawValue = window.localStorage.getItem(PHOTO_INDEX_KEY);
  const current = rawValue ? JSON.parse(rawValue) : [];
  if (!Array.isArray(current)) {
    throw new Error("Indeks foto properti tidak valid.");
  }
  window.localStorage.setItem(PHOTO_INDEX_KEY, JSON.stringify(update(current)));
}

function dispatchPhotoChange() {
  window.dispatchEvent(new Event(PHOTO_EVENT));
}

function deletePhotoRecord(id) {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, "readwrite");
        transaction.objectStore(STORE_NAME).delete(id);
        transaction.oncomplete = resolve;
        transaction.onerror = () =>
          reject(transaction.error || new Error("Pembersihan data foto gagal."));
      }),
  );
}

function openDatabase() {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(
      new Error("Browser ini tidak mendukung penyimpanan foto lokal."),
    );
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error || new Error("Penyimpanan foto lokal tidak dapat dibuka."));
      };
      request.onblocked = () => {
        databasePromise = undefined;
        reject(new Error("Penyimpanan foto lokal terhalang oleh tab browser lain."));
      };
    });
  }
  return databasePromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("Data foto tidak dapat dimuat."));
  });
}
