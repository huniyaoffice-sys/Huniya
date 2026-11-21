"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import AdminIcon from "../components/admin-icon";
import AdminShell from "../components/admin-shell";
import {
  deleteMockFacility,
  FACILITY_CATEGORIES,
  getAssignmentsSnapshot,
  getFacilitiesSnapshot,
  getServerAssignmentsSnapshot,
  getServerFacilitiesSnapshot,
  getAssignmentCountForFacilityList,
  saveMockFacility,
  setMockFacilityActive,
  subscribeToAssignments,
  subscribeToFacilities,
  updateMockFacility,
} from "../lib/mock-facilities";

const EMPTY_FACILITY = {
  name: "",
  category: "",
  icon: "properties",
  description: "",
  scope: "Both",
};

const ICON_OPTIONS = [
  ["properties", "Properti"],
  ["bed", "Kamar tidur"],
  ["window", "Jendela"],
  ["wifi", "Wi-Fi"],
  ["kitchen", "Dapur"],
  ["parking", "Parkir"],
  ["security", "Keamanan"],
  ["laundry", "Laundry"],
  ["service", "Layanan"],
];
const CATEGORY_LABELS = {
  Bedroom: "Kamar tidur",
  Bathroom: "Kamar mandi",
  Internet: "Internet",
  Kitchen: "Dapur",
  Parking: "Parkir",
  Security: "Keamanan",
  Laundry: "Laundry",
  "Common Area": "Area bersama",
  Services: "Layanan",
};

const INPUT_CLASS =
  "mt-2 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10";

function StatusBadge({ active }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] ${
        active
          ? "bg-[#e7f0e9] text-[#42684c]"
          : "bg-[#eeece6] text-[#77756d]"
      }`}
    >
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function FacilityDialog({ facility, onClose, onSave, isSaving, error }) {
  const [values, setValues] = useState(() => ({
    ...EMPTY_FACILITY,
    ...(facility || {}),
  }));
  const isEditing = Boolean(facility);

  function submit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    onSave({
      name: String(formData.get("name") || "").trim(),
      category: String(formData.get("category") || ""),
      icon: String(formData.get("icon") || "properties"),
      description: String(formData.get("description") || "").trim(),
      scope: String(formData.get("scope") || "Both"),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isSaving ? undefined : onClose}
    >
      <section
        aria-labelledby="facility-dialog-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)] sm:p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Katalog fasilitas
            </p>
            <h2 className="mt-1 text-base font-medium" id="facility-dialog-title">
              {isEditing ? "Edit fasilitas" : "Tambah fasilitas"}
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

        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="block text-xs font-medium text-[#56554e]" htmlFor="facility-name">
            Nama fasilitas <span className="text-[#a56a58]">*</span>
            <input
              autoFocus
              className={INPUT_CLASS}
              id="facility-name"
              maxLength={100}
              name="name"
              onChange={(event) =>
                setValues((current) => ({ ...current, name: event.target.value }))
              }
              required
              value={values.name}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#56554e]" htmlFor="facility-category">
              Kategori fasilitas <span className="text-[#a56a58]">*</span>
              <select
                className={INPUT_CLASS}
                id="facility-category"
                name="category"
                onChange={(event) =>
                  setValues((current) => ({ ...current, category: event.target.value }))
                }
                required
                value={values.category}
              >
                <option value="">Pilih kategori</option>
                {FACILITY_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category] || category}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[#56554e]" htmlFor="facility-scope">
              Tersedia untuk
              <select
                className={INPUT_CLASS}
                id="facility-scope"
                name="scope"
                onChange={(event) =>
                  setValues((current) => ({ ...current, scope: event.target.value }))
                }
                value={values.scope}
              >
                <option value="Both">Properti dan kamar</option>
                <option value="Property">Properti saja</option>
                <option value="Room">Kamar saja</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-[#56554e]" htmlFor="facility-icon">
            Ikon
            <select
              className={INPUT_CLASS}
              id="facility-icon"
              name="icon"
              onChange={(event) =>
                setValues((current) => ({ ...current, icon: event.target.value }))
              }
              value={values.icon}
            >
              {ICON_OPTIONS.map(([name, label]) => (
                <option key={name} value={name}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-[#56554e]" htmlFor="facility-description">
            Deskripsi
            <textarea
              className={`${INPUT_CLASS} min-h-20 resize-y py-3`}
              id="facility-description"
              maxLength={500}
              name="description"
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              value={values.description}
            />
          </label>

          {error && (
            <p className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse justify-end gap-2 pt-2 sm:flex-row">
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
              {isSaving ? "Menyimpan…" : isEditing ? "Simpan Perubahan" : "Tambah Fasilitas"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function DeleteFacilityDialog({ facility, usageCount, onClose, onConfirm, onDeactivate, error }) {
  if (!facility) return null;
  const inUse = usageCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <section
        aria-labelledby="delete-facility-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4e8e5] text-[#94594e]">
          <AdminIcon className="h-5 w-5" name="trash" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="delete-facility-title">
          {inUse ? "Fasilitas sedang digunakan" : "Hapus fasilitas ini?"}
        </h2>
        {inUse ? (
          <p className="mt-2 text-sm leading-6 text-[#77756d]">
            <strong className="font-medium text-[#373630]">{facility.name}</strong>{" "}
            ditugaskan ke properti atau kamar sebanyak {usageCount} kali. Hapus
            penugasannya terlebih dahulu atau nonaktifkan fasilitas ini.
          </p>
        ) : (
          <p className="mt-2 text-sm leading-6 text-[#77756d]">
            Hapus secara permanen{" "}
            <strong className="font-medium text-[#373630]">{facility.name}</strong>
            ? Tindakan ini tidak dapat dibatalkan.
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]" role="alert">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
            onClick={onClose}
            type="button"
          >
            Batal
          </button>
          {inUse ? (
            <button
              className="min-h-10 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c]"
              onClick={onDeactivate}
              type="button"
            >
              Nonaktifkan saja
            </button>
          ) : (
            <button
              className="min-h-10 rounded-full bg-[#94594e] px-4 text-xs font-medium text-white hover:bg-[#80483e]"
              onClick={onConfirm}
              type="button"
            >
              Hapus fasilitas
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function FacilitiesPage() {
  const facilitiesSnapshot = useSyncExternalStore(
    subscribeToFacilities,
    getFacilitiesSnapshot,
    getServerFacilitiesSnapshot,
  );
  const assignmentsSnapshot = useSyncExternalStore(
    subscribeToAssignments,
    getAssignmentsSnapshot,
    getServerAssignmentsSnapshot,
  );
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editingFacility, setEditingFacility] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [formError, setFormError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const filteredFacilities = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return facilitiesSnapshot.facilities
      .filter(
        (facility) =>
          (!query || facility.name?.toLocaleLowerCase().includes(query)) &&
          (!categoryFilter || facility.category === categoryFilter) &&
          (statusFilter === "" ||
            (statusFilter === "Active" ? facility.isActive !== false : facility.isActive === false)),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [facilitiesSnapshot.facilities, search, categoryFilter, statusFilter]);

  function openCreateForm() {
    setEditingFacility(null);
    setFormError("");
    setFeedback("");
    setShowForm(true);
  }

  function openEditForm(facility) {
    setEditingFacility(facility);
    setFormError("");
    setFeedback("");
    setShowForm(true);
  }

  function saveFacility(values) {
    setIsSaving(true);
    setFormError("");
    try {
      if (editingFacility) {
        updateMockFacility(editingFacility.id, values);
        setFeedback(`${values.name} berhasil diperbarui.`);
      } else {
        saveMockFacility(values);
        setFeedback(`${values.name} berhasil ditambahkan.`);
      }
      setShowForm(false);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Fasilitas tidak dapat disimpan.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function toggleStatus(facility) {
    try {
      setMockFacilityActive(facility.id, facility.isActive === false);
      setFeedback(
        `${facility.name} berhasil ${facility.isActive === false ? "diaktifkan" : "dinonaktifkan"}.`,
      );
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "Status fasilitas tidak dapat diperbarui.",
      );
    }
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    setDeleteError("");
    try {
      deleteMockFacility(pendingDelete.id);
      setFeedback(`${pendingDelete.name} berhasil dihapus.`);
      setPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Fasilitas tidak dapat dihapus.",
      );
    }
  }

  function deactivateFromDialog() {
    if (!pendingDelete) return;
    try {
      setMockFacilityActive(pendingDelete.id, false);
      setFeedback(`${pendingDelete.name} berhasil dinonaktifkan.`);
      setPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Fasilitas tidak dapat dinonaktifkan.",
      );
    }
  }

  const isLoading =
    facilitiesSnapshot.isLoading || assignmentsSnapshot.isLoading;
  const loadError =
    facilitiesSnapshot.error || assignmentsSnapshot.error;

  return (
    <AdminShell title="Fasilitas & Amenitas">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Ruang kerja admin
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
            Fasilitas & amenitas
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#77756d]">
            Kelola satu katalog fasilitas dan tugaskan setiap item secara
            terpisah ke properti atau tipe kamar.
          </p>
        </div>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] sm:self-auto"
          onClick={openCreateForm}
          type="button"
        >
          <AdminIcon className="h-4 w-4" name="plus" />
          Tambah Fasilitas
        </button>
      </div>

      {feedback && (
        <div
          className="mb-4 rounded-xl border border-[#d7e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
          role="status"
        >
          {feedback}
        </div>
      )}
      {loadError && (
        <div
          className="mb-4 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Fasilitas tidak dapat dimuat: {loadError}
        </div>
      )}

      <section className="mb-5 rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_160px]">
          <label className="text-[10px] font-medium text-[#77756d]">
            Cari fasilitas
            <span className="relative mt-1.5 block">
              <AdminIcon
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#96938a]"
                name="search"
              />
              <input
                className="h-10 w-full rounded-xl border border-[#e4e1d9] pl-9 pr-3 text-xs outline-none focus:border-[#9b7e53]"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari berdasarkan nama fasilitas"
                type="search"
                value={search}
              />
            </span>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Kategori
            <select
              className="mt-1.5 h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs outline-none focus:border-[#9b7e53]"
              onChange={(event) => setCategoryFilter(event.target.value)}
              value={categoryFilter}
            >
              <option value="">Semua kategori</option>
              {FACILITY_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category] || category}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Status
            <select
              className="mt-1.5 h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs outline-none focus:border-[#9b7e53]"
              onChange={(event) => setStatusFilter(event.target.value)}
              value={statusFilter}
            >
              <option value="">Semua status</option>
              <option value="Active">Aktif</option>
              <option value="Inactive">Nonaktif</option>
            </select>
          </label>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="flex items-center justify-between border-b border-[#eeece6] px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-sm font-medium">Katalog fasilitas</h3>
            {!isLoading && !loadError && (
              <p className="mt-1 text-[11px] text-[#89877f]">
                {filteredFacilities.length}{" "}
                fasilitas
              </p>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Memuat fasilitas…
          </div>
        ) : loadError ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Katalog fasilitas tidak dapat ditampilkan.
          </div>
        ) : filteredFacilities.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="bed" />
            </span>
            <p className="mt-4 text-sm font-medium">
              {facilitiesSnapshot.facilities.length
                ? "Fasilitas tidak ditemukan"
                : "Belum ada fasilitas"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              {facilitiesSnapshot.facilities.length
                ? "Coba ubah pencarian atau filter."
                : "Buat fasilitas sebelum menugaskan amenitas ke properti atau kamar."}
            </p>
            {facilitiesSnapshot.facilities.length === 0 && (
              <button
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
                onClick={openCreateForm}
                type="button"
              >
                Tambahkan fasilitas pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="bg-[#faf9f6] text-[9px] uppercase tracking-[0.1em] text-[#89877f]">
                  <th className="px-5 py-3 font-medium">Nama Fasilitas</th>
                  <th className="px-4 py-3 font-medium">Kategori</th>
                  <th className="px-4 py-3 font-medium">Ikon</th>
                  <th className="px-4 py-3 font-medium">Deskripsi</th>
                  <th className="px-4 py-3 font-medium">Tersedia untuk</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Jumlah Penugasan</th>
                  <th className="px-4 py-3 font-medium">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {filteredFacilities.map((facility) => (
                  <tr className="text-xs" key={facility.id}>
                    <td className="px-5 py-4 font-medium">{facility.name}</td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {CATEGORY_LABELS[facility.category] || facility.category}
                    </td>
                    <td className="px-4 py-4">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f7f6f2] text-[#716246]">
                        <AdminIcon className="h-4 w-4" name={facility.icon || "properties"} />
                      </span>
                    </td>
                    <td className="max-w-[240px] px-4 py-4 text-[#77756d]">
                      <span className="line-clamp-2">
                        {facility.description || "Tidak disebutkan"}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {facility.scope === "Property"
                        ? "Properti saja"
                        : facility.scope === "Room"
                          ? "Kamar saja"
                          : "Properti dan kamar"}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge active={facility.isActive !== false} />
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {getAssignmentCountForFacilityList(
                        facility.id,
                        assignmentsSnapshot.assignments,
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1">
                        <button
                          aria-label={`Edit ${facility.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] hover:bg-[#f1f0eb] hover:text-[#292923]"
                          onClick={() => openEditForm(facility)}
                          title="Edit fasilitas"
                          type="button"
                        >
                          <AdminIcon className="h-4 w-4" name="edit" />
                        </button>
                        <button
                          className="min-h-9 rounded-lg px-2 text-[10px] font-medium text-[#716246] hover:bg-[#f3efe8]"
                          onClick={() => toggleStatus(facility)}
                          type="button"
                        >
                          {facility.isActive === false ? "Aktifkan" : "Nonaktifkan"}
                        </button>
                        <button
                          aria-label={`Hapus ${facility.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#94594e] hover:bg-[#f4e8e5]"
                          onClick={() => {
                            setDeleteError("");
                            setPendingDelete(facility);
                          }}
                          title="Hapus fasilitas"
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

      {showForm && (
        <FacilityDialog
          error={formError}
          facility={editingFacility}
          isSaving={isSaving}
          onClose={() => {
            if (!isSaving) setShowForm(false);
          }}
          onSave={saveFacility}
        />
      )}
      <DeleteFacilityDialog
        error={deleteError}
        facility={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        onDeactivate={deactivateFromDialog}
        usageCount={
          pendingDelete
            ? getAssignmentCountForFacilityList(
                pendingDelete.id,
                assignmentsSnapshot.assignments,
              )
            : 0
        }
      />
    </AdminShell>
  );
}

export default FacilitiesPage;
