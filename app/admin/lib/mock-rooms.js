import { loadMockProperties } from "./mock-properties";
import { targetHasFacilityAssignments } from "./mock-facility-assignment-store";

const STORAGE_KEY = "huniya-admin-rooms";
const SERVER_SNAPSHOT = { rooms: [], error: null, isLoading: true };

let lastRawValue;
let cachedSnapshot = SERVER_SNAPSHOT;

export function getServerMockRoomsSnapshot() {
  return SERVER_SNAPSHOT;
}

export function getMockRoomsSnapshot() {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    if (rawValue === lastRawValue) return cachedSnapshot;
    lastRawValue = rawValue;

    if (!rawValue) {
      cachedSnapshot = { rooms: [], error: null, isLoading: false };
      return cachedSnapshot;
    }

    const rooms = JSON.parse(rawValue);
    if (!Array.isArray(rooms)) {
      throw new Error("Data demo kamar tidak valid. Hapus data browser lalu coba lagi.");
    }
    cachedSnapshot = { rooms, error: null, isLoading: false };
  } catch (error) {
    cachedSnapshot = {
      rooms: [],
      error:
        error instanceof Error
          ? error.message
          : "Data demo kamar tidak dapat dimuat.",
      isLoading: false,
    };
  }

  return cachedSnapshot;
}

export function subscribeToMockRooms(onChange) {
  function handleStorageChange(event) {
    if (event.key === null || event.key === STORAGE_KEY) onChange();
  }

  window.addEventListener("storage", handleStorageChange);
  window.addEventListener("huniya-admin-rooms-changed", onChange);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener("huniya-admin-rooms-changed", onChange);
  };
}

export function loadMockRooms() {
  const rawValue = window.localStorage.getItem(STORAGE_KEY);
  if (!rawValue) return [];

  const rooms = JSON.parse(rawValue);
  if (!Array.isArray(rooms)) {
    throw new Error("Data demo kamar tidak valid. Hapus data browser lalu coba lagi.");
  }
  return rooms;
}

export function getRoomsForProperty(propertyId) {
  return loadMockRooms().filter((room) => room.propertyId === propertyId);
}

export function saveMockRoom(propertyId, room) {
  ensurePropertyExists(propertyId);
  const rooms = loadMockRooms();
  const newRoom = { ...room, propertyId };
  const updatedRooms = [newRoom, ...rooms];
  persistRooms(updatedRooms);
  return newRoom;
}

export function updateMockRoom(propertyId, roomId, updates) {
  ensurePropertyExists(propertyId);
  const rooms = loadMockRooms();
  const roomIndex = rooms.findIndex(
    (room) => room.id === roomId && room.propertyId === propertyId,
  );
  if (roomIndex === -1) {
    throw new Error("Tipe kamar tidak ditemukan untuk properti ini.");
  }

  const updatedRooms = [...rooms];
  updatedRooms[roomIndex] = { ...rooms[roomIndex], ...updates, id: roomId, propertyId };
  persistRooms(updatedRooms);
  return updatedRooms[roomIndex];
}

export function deleteMockRoom(propertyId, roomId) {
  const rawCosts = window.localStorage.getItem("huniya-admin-additional-costs");
  if (rawCosts) {
    const costs = JSON.parse(rawCosts);
    if (!Array.isArray(costs)) {
      throw new Error(
        "Data biaya tambahan tidak valid. Perbaiki data biaya sebelum menghapus tipe kamar ini.",
      );
    }
    if (
      costs.some(
        (cost) => cost.propertyId === propertyId && cost.roomId === roomId,
      )
    ) {
      throw new Error(
        "Hapus biaya tambahan tipe kamar ini sebelum menghapusnya.",
      );
    }
  }
  if (targetHasFacilityAssignments("room", propertyId, roomId)) {
    throw new Error(
      "Hapus penugasan fasilitas kamar ini sebelum menghapus tipe kamarnya.",
    );
  }

  const rooms = loadMockRooms();
  const roomIndex = rooms.findIndex(
    (room) => room.id === roomId && room.propertyId === propertyId,
  );
  if (roomIndex === -1) {
    throw new Error("Tipe kamar tidak ditemukan untuk properti ini.");
  }

  const [deletedRoom] = rooms.splice(roomIndex, 1);
  persistRooms(rooms);
  return deletedRoom;
}

export function propertyHasRooms(propertyId) {
  return loadMockRooms().some((room) => room.propertyId === propertyId);
}

function ensurePropertyExists(propertyId) {
  const propertyExists = loadMockProperties().some(
    (property) => property.id === propertyId,
  );
  if (!propertyExists) {
    throw new Error("Properti yang dipilih sudah tidak tersedia.");
  }
}

function persistRooms(rooms) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
  window.dispatchEvent(new Event("huniya-admin-rooms-changed"));
}
