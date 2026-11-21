"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import AdminIcon from "../../../components/admin-icon";
import AdminShell from "../../../components/admin-shell";
import {
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../../../lib/mock-properties";
import {
  deleteMockRoom,
  getMockRoomsSnapshot,
  getServerMockRoomsSnapshot,
  subscribeToMockRooms,
} from "../../../lib/mock-rooms";

function formatPrice(price) {
  if (typeof price !== "number" || !Number.isFinite(price)) return "Tidak disebutkan";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(price);
}

function roomArea(room) {
  const { length, width } = room.size || {};
  if (!length || !width) return "Tidak disebutkan";
  return `${(length * width).toFixed(2)} m²`;
}

function RoomStatus({ status }) {
  const styles =
    status === "Available"
      ? "bg-[#e7f0e9] text-[#42684c]"
      : status === "Fully Occupied"
        ? "bg-[#f5eedf] text-[#96733b]"
        : "bg-[#eeece6] text-[#77756d]";
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] ${styles}`}>
      {status === "Available"
        ? "Tersedia"
        : status === "Fully Occupied"
          ? "Terisi penuh"
          : "Tidak tersedia"}
    </span>
  );
}

function DeleteRoomDialog({ room, onClose, onConfirm, isDeleting }) {
  if (!room) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isDeleting ? undefined : onClose}
    >
      <section
        aria-labelledby="delete-room-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4e8e5] text-[#94594e]">
          <AdminIcon className="h-5 w-5" name="trash" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="delete-room-title">
          Hapus tipe kamar ini?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">
          Hapus secara permanen{" "}
          <strong className="font-medium text-[#373630]">{room.name}</strong>{" "}
          dari properti ini? Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2] disabled:opacity-60"
            disabled={isDeleting}
            onClick={onClose}
            type="button"
          >
            Batal
          </button>
          <button
            className="min-h-10 rounded-full bg-[#94594e] px-4 text-xs font-medium text-white hover:bg-[#80483e] disabled:cursor-wait disabled:opacity-60"
            disabled={isDeleting}
            onClick={onConfirm}
            type="button"
          >
            {isDeleting ? "Menghapus…" : "Hapus tipe kamar"}
          </button>
        </div>
      </section>
    </div>
  );
}

function RoomsPage() {
  const params = useParams();
  const propertyId = typeof params.id === "string" ? params.id : "";
  const propertiesSnapshot = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
  const roomsSnapshot = useSyncExternalStore(
    subscribeToMockRooms,
    getMockRoomsSnapshot,
    getServerMockRoomsSnapshot,
  );
  const property = propertiesSnapshot.properties.find(
    (item) => item.id === propertyId,
  );
  const rooms = roomsSnapshot.rooms.filter(
    (room) => room.propertyId === propertyId,
  );
  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  function confirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setFeedback(null);

    try {
      deleteMockRoom(propertyId, pendingDelete.id);
      setPendingDelete(null);
      setFeedback({
        type: "success",
        text: `${pendingDelete.name} berhasil dihapus.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Tipe kamar tidak dapat dihapus. Silakan coba lagi.",
      });
    } finally {
      setIsDeleting(false);
    }
  }

  const isLoading =
    propertiesSnapshot.isLoading || roomsSnapshot.isLoading;
  const loadError = propertiesSnapshot.error || roomsSnapshot.error;

  return (
    <AdminShell title="Tipe Kamar">
      {isLoading ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat tipe kamar…
        </div>
      ) : loadError ? (
        <div
          className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Tipe kamar tidak dapat dimuat: {loadError}
        </div>
      ) : !property ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Properti tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Properti ini mungkin telah dihapus atau tidak tersedia di browser ini.
          </p>
          <Link
            className="mt-5 inline-flex rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
            href="/admin/properties"
          >
            Kembali ke daftar properti
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <Link
                className="mb-3 inline-flex items-center gap-2 text-xs text-[#77756d] hover:text-[#292923]"
                href="/admin/properties"
              >
                <AdminIcon className="h-3.5 w-3.5 rotate-180" name="arrow" />
                Properti
              </Link>
              <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
                {property.name}
              </p>
              <h2 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">
                Tipe kamar
              </h2>
              <p className="mt-2 text-sm text-[#77756d]">
                Kelola tipe kamar dan ketersediaan properti ini.
              </p>
            </div>
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] sm:self-auto"
              href={`/admin/properties/${encodeURIComponent(propertyId)}/rooms/new`}
            >
              <AdminIcon className="h-4 w-4" name="plus" />
              Tambah Tipe Kamar
            </Link>
          </div>

          {feedback && (
            <div
              className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
                feedback.type === "success"
                  ? "border-[#d7e5d9] bg-[#f0f6f1] text-[#42684c]"
                  : "border-[#e7c7c1] bg-[#fbf2f0] text-[#94594e]"
              }`}
              role={feedback.type === "error" ? "alert" : "status"}
            >
              {feedback.text}
            </div>
          )}

          <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
            <div className="flex items-center justify-between border-b border-[#eeece6] px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-sm font-medium">Semua tipe kamar</h3>
                <p className="mt-1 text-[11px] text-[#89877f]">
                  {rooms.length} tipe kamar
                </p>
              </div>
            </div>

            {rooms.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
                  <AdminIcon className="h-5 w-5" name="bed" />
                </span>
                <p className="mt-4 text-sm font-medium">Belum ada tipe kamar</p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
                  Tambahkan tipe kamar untuk menentukan konfigurasi, harga, dan jumlah unit yang tersedia.
                </p>
                <Link
                  className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
                  href={`/admin/properties/${encodeURIComponent(propertyId)}/rooms/new`}
                >
                  Tambahkan tipe kamar pertama
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] border-collapse text-left">
                  <thead>
                    <tr className="bg-[#faf9f6] text-[9px] uppercase tracking-[0.1em] text-[#89877f]">
                      <th className="px-4 py-3 font-medium">Gambar</th>
                      <th className="px-4 py-3 font-medium">Nama Kamar</th>
                      <th className="px-4 py-3 font-medium">Kode Kamar</th>
                      <th className="px-4 py-3 font-medium">Jenis Kamar</th>
                      <th className="px-4 py-3 font-medium">Luas Kamar</th>
                      <th className="px-4 py-3 font-medium">Kamar Mandi</th>
                      <th className="px-4 py-3 font-medium">Harga Bulanan</th>
                      <th className="px-4 py-3 font-medium">Total</th>
                      <th className="px-4 py-3 font-medium">Tersedia</th>
                      <th className="px-4 py-3 font-medium">Terisi</th>
                      <th className="px-4 py-3 font-medium">Ketersediaan</th>
                      <th className="px-4 py-3 font-medium">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeece6]">
                    {rooms.map((room) => (
                      <tr className="text-xs" key={room.id}>
                        <td className="px-4 py-3">
                          {room.imageUrl ? (
                            <span
                              aria-label={`Gambar ${room.name}`}
                              className="block h-11 w-14 rounded-lg bg-cover bg-center"
                              role="img"
                              style={{
                                backgroundImage: `url("${room.imageUrl}")`,
                              }}
                            />
                          ) : (
                            <span className="flex h-11 w-14 items-center justify-center rounded-lg bg-[#f1f0eb] text-[#a19e94]">
                              <AdminIcon className="h-4 w-4" name="bed" />
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {room.name || "Tidak disebutkan"}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {room.code || "Tidak disebutkan"}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {room.category === "Standard"
                            ? "Standar"
                            : room.category === "Deluxe"
                              ? "Deluks"
                              : room.category === "Premium"
                                ? "Premium"
                                : room.category === "Custom"
                                  ? "Kustom"
                                  : room.category || "Tidak disebutkan"}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {roomArea(room)}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {room.bathroomType === "Private"
                            ? "Pribadi"
                            : room.bathroomType === "Shared"
                              ? "Bersama"
                              : room.bathroomType || "Tidak disebutkan"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[#373630]">
                          {formatPrice(room.monthlyPrice)}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {room.totalUnits ?? "Tidak disebutkan"}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {room.availableUnits ?? "Tidak disebutkan"}
                        </td>
                        <td className="px-4 py-3 text-[#77756d]">
                          {room.occupiedUnits ?? "Tidak disebutkan"}
                        </td>
                        <td className="px-4 py-3">
                          <RoomStatus status={room.availabilityStatus} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            <Link
                              aria-label={`Edit ${room.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                              href={`/admin/properties/${encodeURIComponent(propertyId)}/rooms/${encodeURIComponent(room.id)}/edit`}
                              title="Edit kamar"
                            >
                              <AdminIcon className="h-4 w-4" name="edit" />
                            </Link>
                            <button
                              aria-label={`Hapus ${room.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#94594e] transition-colors hover:bg-[#f4e8e5]"
                              onClick={() => setPendingDelete(room)}
                              title="Hapus kamar"
                              type="button"
                            >
                              <AdminIcon className="h-4 w-4" name="trash" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <DeleteRoomDialog
        isDeleting={isDeleting}
        onClose={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
        onConfirm={confirmDelete}
        room={pendingDelete}
      />
    </AdminShell>
  );
}

export default RoomsPage;
