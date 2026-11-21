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
  getMockRoomsSnapshot,
  getServerMockRoomsSnapshot,
  subscribeToMockRooms,
} from "../../../lib/mock-rooms";
import {
  ADDITIONAL_COST_CATEGORIES,
  calculateRoomCostSummary,
  COST_FREQUENCIES,
  COST_INCLUSION_STATUSES,
  deleteMockAdditionalCost,
  formatIdr,
  getAdditionalCostsSnapshot,
  getServerAdditionalCostsSnapshot,
  saveMockAdditionalCost,
  subscribeToAdditionalCosts,
  updateMockAdditionalCost,
} from "../../../lib/mock-pricing";

const INPUT_CLASS =
  "mt-1.5 min-h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]";
const FREQUENCY_LABELS = {
  ONE_TIME: "Sekali bayar",
  MONTHLY: "Bulanan",
  WEEKLY: "Mingguan",
  DAILY: "Harian",
  PER_USE: "Per penggunaan",
  USAGE_BASED: "Berdasarkan pemakaian",
};
const STATUS_LABELS = {
  INCLUDED: "Termasuk",
  SEPARATE: "Bayar terpisah",
  FREE: "Gratis",
  UNKNOWN: "Tidak diketahui",
};
const REFUNDABILITY_LABELS = {
  YES: "Ya",
  NO: "Tidak",
  UNKNOWN: "Tidak diketahui",
};
const CATEGORY_LABELS = {
  Electricity: "Listrik",
  Water: "Air",
  Internet: "Internet",
  Parking: "Parkir",
  Laundry: "Laundry",
  Cleaning: "Kebersihan",
  Maintenance: "Pemeliharaan",
  Other: "Lainnya",
};

function Money({ value }) {
  return <>{formatIdr(value)}</>;
}

function CostDialog({ propertyId, rooms, cost, onClose, onSaved }) {
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [values, setValues] = useState(() => ({
    name: cost?.name || "",
    category: cost?.category || "Other",
    amount: cost?.amount ?? "",
    frequency: cost?.frequency || "MONTHLY",
    inclusionStatus: cost?.inclusionStatus || "UNKNOWN",
    isMandatory: cost?.isMandatory ?? true,
    description: cost?.description || "",
    roomId: cost?.roomId || "",
  }));
  const isEditing = Boolean(cost);

  function change(event) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]:
        name === "isMandatory"
          ? value === "true"
          : value,
    }));
    setError("");
  }

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    setIsSaving(true);
    setError("");
    try {
      const payload = {
        ...values,
        propertyId,
        roomId: values.roomId || null,
        amount: values.amount === "" ? null : Number(values.amount),
        currency: "IDR",
      };
      if (isEditing) updateMockAdditionalCost(cost.id, payload);
      else saveMockAdditionalCost(payload);
      onSaved();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Biaya tambahan tidak dapat disimpan.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isSaving ? undefined : onClose}
    >
      <section
        aria-labelledby="cost-dialog-title"
        aria-modal="true"
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)] sm:p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Biaya tambahan · IDR
            </p>
            <h2 className="mt-1 text-base font-medium" id="cost-dialog-title">
              {isEditing ? "Edit biaya tambahan" : "Tambah biaya tambahan"}
            </h2>
          </div>
          <button
            aria-label="Tutup dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-[#77756d] hover:bg-[#f1f0eb]"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <label className="text-[10px] font-medium text-[#77756d] sm:col-span-2">
            Nama biaya *
            <input
              autoFocus
              className={INPUT_CLASS}
              maxLength={100}
              name="name"
              onChange={change}
              required
              value={values.name}
            />
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Kategori *
            <select
              className={INPUT_CLASS}
              name="category"
              onChange={change}
              required
              value={values.category}
            >
              {ADDITIONAL_COST_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category] || category}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Berlaku untuk
            <select
              className={INPUT_CLASS}
              name="roomId"
              onChange={change}
              value={values.roomId}
            >
              <option value="">Seluruh properti</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Jumlah (IDR)
            <input
              className={INPUT_CLASS}
              min="0"
              name="amount"
              onChange={change}
              placeholder="Kosongkan jika tidak diketahui"
              step="1"
              type="number"
              value={values.amount}
            />
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Frekuensi pembayaran *
            <select
              className={INPUT_CLASS}
              name="frequency"
              onChange={change}
              required
              value={values.frequency}
            >
              {COST_FREQUENCIES.map((frequency) => (
                <option key={frequency} value={frequency}>
                  {FREQUENCY_LABELS[frequency]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Status biaya *
            <select
              className={INPUT_CLASS}
              name="inclusionStatus"
              onChange={change}
              required
              value={values.inclusionStatus}
            >
              {COST_INCLUSION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Wajib atau opsional *
            <select
              className={INPUT_CLASS}
              name="isMandatory"
              onChange={change}
              value={String(values.isMandatory)}
            >
              <option value="true">Wajib</option>
              <option value="false">Opsional</option>
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d] sm:col-span-2">
            Deskripsi / catatan
            <textarea
              className={`${INPUT_CLASS} min-h-20 resize-y py-2.5`}
              maxLength={1000}
              name="description"
              onChange={change}
              value={values.description}
            />
          </label>
          {error && (
            <p
              className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e] sm:col-span-2"
              role="alert"
            >
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse justify-end gap-2 pt-1 sm:col-span-2 sm:flex-row">
            <button
              className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
              disabled={isSaving}
              onClick={onClose}
              type="button"
            >
              Batal
            </button>
            <button
              className="min-h-10 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c] disabled:opacity-60"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Menyimpan…" : isEditing ? "Simpan Perubahan" : "Tambah Biaya"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function DeleteCostDialog({ cost, onCancel, onConfirm }) {
  if (!cost) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <section
        aria-labelledby="delete-cost-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4e8e5] text-[#94594e]">
          <AdminIcon className="h-5 w-5" name="trash" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="delete-cost-title">
          Hapus biaya ini?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">
          Hapus secara permanen{" "}
          <strong className="font-medium text-[#373630]">{cost.name}</strong>?
          Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
            onClick={onCancel}
            type="button"
          >
            Batal
          </button>
          <button
            className="min-h-10 rounded-full bg-[#94594e] px-4 text-xs font-medium text-white hover:bg-[#80483e]"
            onClick={onConfirm}
            type="button"
          >
            Hapus biaya
          </button>
        </div>
      </section>
    </div>
  );
}

function PricingPage() {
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
  const costsSnapshot = useSyncExternalStore(
    subscribeToAdditionalCosts,
    getAdditionalCostsSnapshot,
    getServerAdditionalCostsSnapshot,
  );
  const property = propertiesSnapshot.properties.find(
    (item) => item.id === propertyId,
  );
  const rooms = roomsSnapshot.rooms.filter(
    (room) => room.propertyId === propertyId,
  );
  const costs = costsSnapshot.costs.filter(
    (cost) => cost.propertyId === propertyId,
  );
  const [editingCost, setEditingCost] = useState(null);
  const [showCostDialog, setShowCostDialog] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isLoading =
    propertiesSnapshot.isLoading ||
    roomsSnapshot.isLoading ||
    costsSnapshot.isLoading;
  const loadError =
    propertiesSnapshot.error || roomsSnapshot.error || costsSnapshot.error;

  function openAddCost() {
    setEditingCost(null);
    setShowCostDialog(true);
  }

  function saveCostDialog() {
    setShowCostDialog(false);
    setEditingCost(null);
    setFeedback({
      type: "success",
      text: "Biaya tambahan berhasil disimpan.",
    });
  }

  function confirmDeleteCost() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      deleteMockAdditionalCost(pendingDelete.id, propertyId);
      setFeedback({
        type: "success",
        text: `${pendingDelete.name} berhasil dihapus.`,
      });
      setPendingDelete(null);
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "Biaya tidak dapat dihapus.",
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <AdminShell title="Harga & Biaya Tambahan">
      {isLoading ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat informasi harga…
        </div>
      ) : loadError ? (
        <div
          className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Informasi harga tidak dapat dimuat: {loadError}
        </div>
      ) : !property ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Properti tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Harga hanya dapat dikelola untuk properti yang tersedia.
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
                Harga & biaya
              </h2>
              <p className="mt-2 text-sm text-[#77756d]">
                Harga sewa kamar menggunakan data tipe kamar yang sudah ada.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-white"
                href={`/admin/properties/${encodeURIComponent(propertyId)}/rooms`}
              >
                <AdminIcon className="h-4 w-4" name="bed" />
                Tipe kamar
              </Link>
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white hover:bg-[#45443c]"
                onClick={openAddCost}
                type="button"
              >
                <AdminIcon className="h-4 w-4" name="plus" />
                Tambah Biaya
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
                feedback.type === "success"
                  ? "border-[#d7e5d9] bg-[#f0f6f1] text-[#42684c]"
                  : "border-[#e7c7c1] bg-[#fbf2f0] text-[#94594e]"
              }`}
              role={feedback.type === "error" ? "alert" : "status"}
            >
              {feedback.text}
            </div>
          )}

          <section className="mb-6 overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
            <div className="border-b border-[#eeece6] px-5 py-4 sm:px-6">
              <h3 className="text-sm font-medium">Harga sewa kamar</h3>
              <p className="mt-1 text-[11px] text-[#89877f]">
                Nilai sewa dan deposit disimpan pada setiap tipe kamar. Status
                pengembalian deposit yang tidak diketahui tidak dianggap dapat dikembalikan.
              </p>
            </div>
            {rooms.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium">Belum ada tipe kamar</p>
                <p className="mt-1 text-xs text-[#89877f]">
                  Tambahkan tipe kamar sebelum mengatur harga sewanya.
                </p>
                <Link
                  className="mt-4 inline-flex rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
                  href={`/admin/properties/${encodeURIComponent(propertyId)}/rooms/new`}
                >
                  Tambah Tipe Kamar
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[#eeece6]">
                {rooms.map((room) => {
                  const summary = calculateRoomCostSummary(room, costs);
                  return (
                    <article key={room.id}>
                      <header className="flex flex-wrap items-center justify-between gap-3 bg-[#faf9f6] px-4 py-3 sm:px-5">
                        <div>
                          <h4 className="text-xs font-medium">{room.name}</h4>
                          <p className="mt-0.5 text-[10px] text-[#89877f]">
                            {room.code || room.category || "Tipe kamar"}
                          </p>
                        </div>
                        <Link
                          className="text-[10px] font-medium text-[#716246] hover:text-[#292923]"
                          href={`/admin/properties/${encodeURIComponent(propertyId)}/rooms/${encodeURIComponent(room.id)}/edit`}
                        >
                          Edit harga kamar ↗
                        </Link>
                      </header>
                      <div className="grid gap-2 border-t border-[#f1f0eb] bg-[#fcfbf8] px-4 py-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-5">
                        <SummaryItem label="Sewa bulanan">
                          <Money value={summary.monthlyRent} />
                        </SummaryItem>
                        <SummaryItem label="Sewa mingguan">
                          {room.weeklyPrice == null
                            ? "Tidak disebutkan"
                            : formatIdr(room.weeklyPrice)}
                        </SummaryItem>
                        <SummaryItem label="Sewa harian">
                          {room.dailyPrice == null
                            ? "Tidak disebutkan"
                            : formatIdr(room.dailyPrice)}
                        </SummaryItem>
                        <SummaryItem label="Deposit dapat dikembalikan">
                          {REFUNDABILITY_LABELS[
                            room.depositRefundable || "UNKNOWN"
                          ] || "Tidak diketahui"}
                        </SummaryItem>
                        <SummaryItem label="Biaya bulanan rutin yang diketahui">
                          {summary.hasUnrecordedRecurringCosts
                            ? "Belum dicatat"
                            : formatIdr(summary.knownMonthlyAdditional)}
                        </SummaryItem>
                        <SummaryItem label="Biaya tambahan sekali bayar yang diketahui">
                          {summary.hasUnrecordedOneTimeCosts
                            ? "Belum dicatat"
                            : formatIdr(summary.knownOneTimeAdditional)}
                        </SummaryItem>
                        <SummaryItem label="Deposit (sekali bayar)">
                          {summary.deposit === null
                            ? "Tidak disebutkan"
                            : formatIdr(summary.deposit)}
                          {summary.deposit !== null && (
                            <span className="mt-1 block text-[9px] text-[#89877f]">
                              Dapat dikembalikan: {REFUNDABILITY_LABELS[room.depositRefundable || "UNKNOWN"]}
                            </span>
                          )}
                        </SummaryItem>
                        <SummaryItem
                          label={
                            summary.hasUnknownRecurring ||
                            summary.hasUnrecordedCosts ||
                            summary.hasUnknownDeposit ||
                            summary.hasUnknownOneTime ||
                            summary.hasUnrecordedRecurringCosts ||
                            summary.hasUnrecordedOneTimeCosts ||
                            summary.variableCosts.length > 0
                              ? "Perkiraan bulan pertama · belum lengkap"
                              : "Perkiraan bulan pertama"
                          }
                        >
                          {summary.estimatedFirstMonth === null
                            ? "Tidak dapat diperkirakan — harga sewa bulanan belum diketahui"
                            : `${formatIdr(summary.estimatedFirstMonth)}${summary.hasUnknownRecurring || summary.hasUnrecordedCosts || summary.hasUnknownDeposit || summary.hasUnknownOneTime || summary.variableCosts.length > 0 ? " +" : ""}`}
                          {(summary.hasUnknownRecurring ||
                            summary.hasUnrecordedCosts ||
                            summary.hasUnrecordedRecurringCosts ||
                            summary.hasUnrecordedOneTimeCosts ||
                            summary.hasUnknownDeposit ||
                            summary.hasUnknownOneTime ||
                            summary.variableCosts.length > 0) && (
                            <span className="mt-1 block text-[9px] text-[#96733b]">
                              Tidak termasuk biaya yang belum dicatat, tidak diketahui,
                              berubah-ubah, maupun deposit yang tidak disebutkan.
                            </span>
                          )}
                        </SummaryItem>
                        <SummaryItem
                          label={
                            summary.hasUnknownRecurring ||
                            summary.hasUnrecordedRecurringCosts ||
                            summary.variableCosts.length > 0
                              ? "Perkiraan biaya rutin bulanan · belum lengkap"
                              : "Perkiraan biaya rutin bulanan"
                          }
                        >
                          {summary.estimatedMonthly === null
                            ? "Tidak dapat diperkirakan — harga sewa bulanan belum diketahui"
                            : `${formatIdr(summary.estimatedMonthly)}${summary.hasUnknownRecurring || summary.hasUnrecordedCosts || summary.variableCosts.length > 0 ? " +" : ""}`}
                          {(summary.hasUnknownRecurring ||
                            summary.hasUnrecordedRecurringCosts ||
                            summary.variableCosts.length > 0) && (
                            <span className="mt-1 block text-[9px] text-[#96733b]">
                              Tidak termasuk biaya yang belum dicatat, tidak diketahui,
                              atau berdasarkan pemakaian.
                            </span>
                          )}
                        </SummaryItem>
                        {summary.variableCosts.length > 0 && (
                          <SummaryItem label="Dasar pembayaran variabel">
                            <span className="text-[10px] leading-5 text-[#77756d]">
                              {summary.variableCosts
                                .map(
                                  (cost) =>
                                    `${cost.name}: ${FREQUENCY_LABELS[cost.frequency]}`,
                                )
                                .join(" · ")}
                            </span>
                          </SummaryItem>
                        )}
                        {summary.optionalCosts.length > 0 && (
                          <SummaryItem label="Biaya opsional · tidak termasuk dalam perkiraan">
                            <span className="text-[10px] leading-5 text-[#77756d]">
                              {summary.optionalCosts
                                .map(
                                  (cost) =>
                                    `${cost.name}: ${cost.amount == null ? "tidak diketahui" : formatIdr(cost.amount)} (${FREQUENCY_LABELS[cost.frequency]})`,
                                )
                                .join(" · ")}
                            </span>
                          </SummaryItem>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
            <div className="border-b border-[#eeece6] px-5 py-4 sm:px-6">
              <h3 className="text-sm font-medium">Biaya tambahan properti</h3>
              <p className="mt-1 text-[11px] text-[#89877f]">
                Biaya dapat berlaku untuk seluruh properti atau satu tipe kamar.
                Perkiraan hanya menggunakan biaya yang tercatat; biaya yang tidak
                diketahui atau belum dicatat tidak dianggap gratis.
              </p>
            </div>
            {costs.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium">Belum ada biaya tambahan</p>
                <p className="mt-1 text-xs text-[#89877f]">
                  Tambahkan biaya setelah jumlah dan ketentuan pembayarannya diketahui.
                </p>
                <button
                  className="mt-4 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
                  onClick={openAddCost}
                  type="button"
                >
                  Tambahkan biaya pertama
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#eeece6]">
                {costs.map((cost) => (
                  <article
                    className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-6"
                    key={cost.id}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xs font-medium">{cost.name}</h4>
                        <span className="rounded-full bg-[#eeece6] px-2 py-1 text-[9px] text-[#77756d]">
                          {CATEGORY_LABELS[cost.category] || cost.category}
                        </span>
                        <span className="rounded-full bg-[#f3efe8] px-2 py-1 text-[9px] text-[#716246]">
                          {STATUS_LABELS[cost.inclusionStatus]}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-[#77756d]">
                        {cost.amount === null
                          ? "Jumlah: Tidak diketahui"
                          : formatIdr(cost.amount)}
                        {" · "}
                        {FREQUENCY_LABELS[cost.frequency]}
                        {" · "}
                        {cost.roomId
                          ? rooms.find((room) => room.id === cost.roomId)?.name ||
                            "Tipe kamar"
                          : "Seluruh properti"}
                        {" · "}
                        {cost.isMandatory ? "Wajib" : "Opsional"}
                      </p>
                      {cost.description && (
                        <p className="mt-1 text-[10px] leading-4 text-[#89877f]">
                          {cost.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        aria-label={`Edit ${cost.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] hover:bg-[#f1f0eb]"
                        onClick={() => {
                          setEditingCost(cost);
                          setShowCostDialog(true);
                        }}
                        title="Edit biaya"
                        type="button"
                      >
                        <AdminIcon className="h-4 w-4" name="edit" />
                      </button>
                      <button
                        aria-label={`Hapus ${cost.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#94594e] hover:bg-[#f4e8e5]"
                        onClick={() => setPendingDelete(cost)}
                        title="Hapus biaya"
                        type="button"
                      >
                        <AdminIcon className="h-4 w-4" name="trash" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {showCostDialog && property && (
        <CostDialog
          cost={editingCost}
          onClose={() => {
            setShowCostDialog(false);
            setEditingCost(null);
          }}
          onSaved={saveCostDialog}
          propertyId={propertyId}
          rooms={rooms}
        />
      )}
      {pendingDelete && (
        <DeleteCostDialog
          cost={pendingDelete}
          onCancel={() => {
            if (!isDeleting) setPendingDelete(null);
          }}
          onConfirm={confirmDeleteCost}
        />
      )}
    </AdminShell>
  );
}

function SummaryItem({ label, children }) {
  return (
    <div className="rounded-xl bg-white px-3 py-3">
      <p className="text-[9px] uppercase tracking-[0.12em] text-[#89877f]">
        {label}
      </p>
      <p className="mt-1 text-xs font-medium text-[#373630]">{children}</p>
    </div>
  );
}

export default PricingPage;
