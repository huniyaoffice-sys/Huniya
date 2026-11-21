"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import AdminIcon from "../components/admin-icon";
import AdminShell from "../components/admin-shell";
import {
  deleteMockHouseRule,
  getHouseRuleAssignmentsSnapshot,
  getHouseRulesSnapshot,
  getServerHouseRuleAssignmentsSnapshot,
  getServerHouseRulesSnapshot,
  getHouseRuleUsageCount,
  HOUSE_RULE_CATEGORIES,
  saveMockHouseRule,
  setMockHouseRuleActive,
  subscribeToHouseRuleAssignments,
  subscribeToHouseRules,
  updateMockHouseRule,
} from "../lib/mock-house-rules";

const EMPTY_RULE = { name: "", description: "", category: "Guests" };
const INPUT_CLASS =
  "mt-1.5 min-h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]";
const CATEGORY_LABELS = {
  Guests: "Tamu",
  Pets: "Hewan peliharaan",
  Lifestyle: "Gaya hidup",
  Access: "Akses",
};
const DEFAULT_RULE_LABELS = {
  "couples-allowed": ["Pasangan diizinkan", "Persyaratan bagi pasangan yang menginap di properti."],
  "pets-allowed": ["Hewan peliharaan diizinkan", "Ketentuan mengenai hewan peliharaan penghuni."],
  "guests-allowed": ["Tamu diizinkan", "Aturan untuk tamu yang berkunjung pada siang hari."],
  "overnight-guests-allowed": ["Tamu menginap diizinkan", "Aturan untuk tamu yang menginap."],
  "smoking-allowed": ["Merokok diizinkan", "Ketentuan mengenai merokok."],
  "cooking-allowed": ["Memasak diizinkan", "Ketentuan mengenai kegiatan memasak di properti."],
  "children-allowed": ["Anak-anak diizinkan", "Ketentuan mengenai anak-anak di properti."],
  "alcohol-allowed": ["Minuman beralkohol diizinkan", "Ketentuan mengenai minuman beralkohol."],
  "24-hour-access": ["Akses 24 jam", "Ketentuan mengenai akses keluar-masuk penghuni setiap saat."],
  curfew: ["Jam malam", "Ketentuan jam malam dan waktu akses masuk."],
};

function getRuleName(rule) {
  return DEFAULT_RULE_LABELS[rule.id]?.[0] || rule.name;
}

function getRuleDescription(rule) {
  return DEFAULT_RULE_LABELS[rule.id]?.[1] || rule.description;
}

function RuleDialog({ rule, onClose, onSave, error, isSaving }) {
  const [values, setValues] = useState(() => ({
    ...EMPTY_RULE,
    ...(rule || {}),
  }));
  const [editedFields, setEditedFields] = useState({ name: false, description: false });
  const isEditing = Boolean(rule);

  function submit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    onSave({
      name:
        rule && !editedFields.name
          ? rule.name
          : String(formData.get("name") || "").trim(),
      description:
        rule && !editedFields.description
          ? rule.description
          : String(formData.get("description") || "").trim(),
      category: String(formData.get("category") || ""),
      specialType: rule?.specialType || null,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isSaving ? undefined : onClose}
    >
      <section
        aria-labelledby="house-rule-form-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)] sm:p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Katalog peraturan hunian
            </p>
            <h2 className="mt-1 text-base font-medium" id="house-rule-form-title">
              {isEditing ? "Edit peraturan hunian" : "Tambah peraturan hunian"}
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
          <label className="block text-xs font-medium text-[#56554e]" htmlFor="rule-name">
            Nama peraturan <span className="text-[#a56a58]">*</span>
            <input
              autoFocus
              className={INPUT_CLASS}
              id="rule-name"
              maxLength={100}
              name="name"
              onChange={(event) => {
                setEditedFields((current) => ({ ...current, name: true }));
                setValues((current) => ({ ...current, name: event.target.value }));
              }}
              required
              value={!editedFields.name && rule ? getRuleName(rule) : values.name}
            />
          </label>
          <label className="block text-xs font-medium text-[#56554e]" htmlFor="rule-category">
            Kategori <span className="text-[#a56a58]">*</span>
            <select
              className={INPUT_CLASS}
              id="rule-category"
              name="category"
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  category: event.target.value,
                }))
              }
              required
              value={values.category}
            >
              {HOUSE_RULE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category] || category}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[#56554e]" htmlFor="rule-description">
            Deskripsi
            <textarea
              className={`${INPUT_CLASS} min-h-24 resize-y py-3`}
              id="rule-description"
              maxLength={500}
              name="description"
              onChange={(event) => {
                setEditedFields((current) => ({ ...current, description: true }));
                setValues((current) => ({
                  ...current,
                  description: event.target.value,
                }));
              }}
              value={
                !editedFields.description && rule
                  ? getRuleDescription(rule)
                  : values.description
              }
            />
          </label>
          {error && (
            <p
              className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]"
              role="alert"
            >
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
              {isSaving ? "Menyimpan…" : isEditing ? "Simpan Perubahan" : "Tambah Peraturan"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function HouseRulesPage() {
  const rulesSnapshot = useSyncExternalStore(
    subscribeToHouseRules,
    getHouseRulesSnapshot,
    getServerHouseRulesSnapshot,
  );
  const assignmentsSnapshot = useSyncExternalStore(
    subscribeToHouseRuleAssignments,
    getHouseRuleAssignmentsSnapshot,
    getServerHouseRuleAssignmentsSnapshot,
  );
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [formError, setFormError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const rules = rulesSnapshot.rules;
  const assignments = assignmentsSnapshot.assignments;
  const filteredRules = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return rules
      .filter(
        (rule) =>
          (!query || rule.name?.toLocaleLowerCase().includes(query)) &&
          (!categoryFilter || rule.category === categoryFilter) &&
          (statusFilter === "" ||
            (statusFilter === "Active"
              ? rule.isActive !== false
              : rule.isActive === false)),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [rules, search, categoryFilter, statusFilter]);
  const isLoading = rulesSnapshot.isLoading || assignmentsSnapshot.isLoading;
  const loadError = rulesSnapshot.error || assignmentsSnapshot.error;
  const hasFilters = Boolean(search || categoryFilter || statusFilter);

  function openCreateForm() {
    setEditingRule(null);
    setFormError("");
    setFeedback("");
    setShowForm(true);
  }

  function openEditForm(rule) {
    setEditingRule(rule);
    setFormError("");
    setFeedback("");
    setShowForm(true);
  }

  function saveRule(values) {
    setIsSaving(true);
    setFormError("");
    try {
      if (editingRule) {
        updateMockHouseRule(editingRule.id, values);
        setFeedback(`${values.name} berhasil diperbarui.`);
      } else {
        saveMockHouseRule(values);
        setFeedback(`${values.name} berhasil ditambahkan.`);
      }
      setShowForm(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Peraturan tidak dapat disimpan.");
    } finally {
      setIsSaving(false);
    }
  }

  function toggleStatus(rule) {
    try {
      setMockHouseRuleActive(rule.id, rule.isActive === false);
      setFeedback(`${rule.name} berhasil ${rule.isActive === false ? "diaktifkan" : "dinonaktifkan"}.`);
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "Status peraturan tidak dapat diperbarui.",
      );
    }
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    setDeleteError("");
    try {
      deleteMockHouseRule(pendingDelete.id);
      setFeedback(`${pendingDelete.name} berhasil dihapus.`);
      setPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Peraturan tidak dapat dihapus.",
      );
    }
  }

  function deactivateFromDialog() {
    if (!pendingDelete) return;
    try {
      setMockHouseRuleActive(pendingDelete.id, false);
      setFeedback(`${pendingDelete.name} berhasil dinonaktifkan.`);
      setPendingDelete(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Peraturan tidak dapat dinonaktifkan.",
      );
    }
  }

  return (
    <AdminShell title="Peraturan Hunian">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Ruang kerja admin
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
            Peraturan hunian
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#77756d]">
            Kelola peraturan yang dapat digunakan kembali, lalu atur status dan
            ketentuannya secara terpisah untuk setiap properti.
          </p>
        </div>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] sm:self-auto"
          onClick={openCreateForm}
          type="button"
        >
          <AdminIcon className="h-4 w-4" name="plus" />
          Tambah Peraturan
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
          Peraturan hunian tidak dapat dimuat: {loadError}
        </div>
      )}
      {deleteError && (
        <div
          className="mb-4 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          {deleteError}
        </div>
      )}

      <section className="mb-5 rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_160px]">
          <label className="text-[10px] font-medium text-[#77756d]">
            Cari peraturan
            <span className="relative mt-1.5 block">
              <AdminIcon
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#96938a]"
                name="search"
              />
              <input
                className="h-10 w-full rounded-xl border border-[#e4e1d9] pl-9 pr-3 text-xs outline-none focus:border-[#9b7e53]"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari berdasarkan nama peraturan"
                type="search"
                value={search}
              />
            </span>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Kategori
            <select
              className={INPUT_CLASS}
              onChange={(event) => setCategoryFilter(event.target.value)}
              value={categoryFilter}
            >
              <option value="">Semua kategori</option>
              {HOUSE_RULE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category] || category}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]">
            Status
            <select
              className={INPUT_CLASS}
              onChange={(event) => setStatusFilter(event.target.value)}
              value={statusFilter}
            >
              <option value="">Semua status</option>
              <option value="Active">Aktif</option>
              <option value="Inactive">Nonaktif</option>
            </select>
          </label>
        </div>
        {hasFilters && (
          <button
            className="mt-3 text-xs font-medium text-[#716246] hover:text-[#292923]"
            onClick={() => {
              setSearch("");
              setCategoryFilter("");
              setStatusFilter("");
            }}
            type="button"
          >
            Hapus filter
          </button>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="border-b border-[#eeece6] px-5 py-4 sm:px-6">
          <h3 className="text-sm font-medium">Katalog peraturan hunian</h3>
          {!isLoading && !loadError && (
            <p className="mt-1 text-[11px] text-[#89877f]">
              {filteredRules.length} peraturan
            </p>
          )}
        </div>
        {isLoading ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Memuat peraturan hunian…
          </div>
        ) : loadError ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Daftar peraturan hunian tidak dapat ditampilkan.
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="rules" />
            </span>
            <p className="mt-4 text-sm font-medium">
              {rules.length === 0 ? "Belum ada peraturan hunian" : "Peraturan tidak ditemukan"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              {rules.length === 0
                ? "Tambahkan peraturan untuk mulai mengelola kebijakan setiap properti."
                : "Coba pencarian atau filter lain."}
            </p>
            {rules.length === 0 ? (
              <button
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
                onClick={openCreateForm}
                type="button"
              >
                Tambahkan peraturan pertama
              </button>
            ) : hasFilters ? (
              <button
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium hover:bg-[#f7f6f2]"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("");
                  setStatusFilter("");
                }}
                type="button"
              >
                Hapus filter
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="bg-[#faf9f6] text-[9px] uppercase tracking-[0.1em] text-[#89877f]">
                  <th className="px-5 py-3 font-medium">Nama Peraturan</th>
                  <th className="px-5 py-3 font-medium">Deskripsi</th>
                  <th className="px-5 py-3 font-medium">Kategori</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {filteredRules.map((rule) => {
                  const usageCount = getHouseRuleUsageCount(
                    rule.id,
                    assignments,
                  );
                  return (
                    <tr className="text-xs" key={rule.id}>
                      <td className="px-5 py-4 font-medium">{getRuleName(rule)}</td>
                      <td className="max-w-sm px-5 py-4 text-[#77756d]">
                        {getRuleDescription(rule) || "Tidak disebutkan"}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-[#eeece6] px-2.5 py-1 text-[10px] text-[#77756d]">
                          {CATEGORY_LABELS[rule.category] || rule.category}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] ${
                            rule.isActive === false
                              ? "bg-[#eeece6] text-[#77756d]"
                              : "bg-[#e7f0e9] text-[#42684c]"
                          }`}
                        >
                          {rule.isActive === false ? "Nonaktif" : "Aktif"}
                        </span>
                        {usageCount > 0 && (
                          <span className="ml-2 whitespace-nowrap text-[10px] text-[#89877f]">
                            {usageCount} penugasan
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            aria-label={`Edit ${getRuleName(rule)}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] hover:bg-[#f1f0eb]"
                            onClick={() => openEditForm(rule)}
                            title="Edit peraturan"
                            type="button"
                          >
                            <AdminIcon className="h-4 w-4" name="edit" />
                          </button>
                          <button
                            className="min-h-9 rounded-lg px-2 text-[10px] font-medium text-[#716246] hover:bg-[#f7f6f2]"
                            onClick={() => toggleStatus(rule)}
                            type="button"
                          >
                            {rule.isActive === false ? "Aktifkan" : "Nonaktifkan"}
                          </button>
                          <button
                            aria-label={`Hapus ${getRuleName(rule)}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#94594e] hover:bg-[#f4e8e5]"
                            onClick={() => {
                              setDeleteError("");
                              setPendingDelete(rule);
                            }}
                            title="Hapus peraturan"
                            type="button"
                          >
                            <AdminIcon className="h-4 w-4" name="trash" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <RuleDialog
          error={formError}
          isSaving={isSaving}
          onClose={() => setShowForm(false)}
          onSave={saveRule}
          rule={editingRule}
        />
      )}
      {pendingDelete && (
        <DeleteDialog
          error={deleteError}
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDelete}
          onDeactivate={deactivateFromDialog}
          rule={pendingDelete}
          usageCount={getHouseRuleUsageCount(pendingDelete.id, assignments)}
        />
      )}
    </AdminShell>
  );
}

function DeleteDialog({ rule, usageCount, onCancel, onConfirm, onDeactivate, error }) {
  const inUse = usageCount > 0;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <section
        aria-labelledby="delete-house-rule-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4e8e5] text-[#94594e]">
          <AdminIcon className="h-5 w-5" name="trash" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="delete-house-rule-title">
          {inUse ? "Peraturan sedang ditugaskan" : "Hapus peraturan ini?"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">
          {inUse ? (
            <>
              <strong className="font-medium text-[#373630]">{getRuleName(rule)}</strong>{" "}
              ditugaskan ke {usageCount} properti. Hapus penugasannya terlebih
              dahulu atau nonaktifkan peraturan ini.
            </>
          ) : (
            <>
              Hapus secara permanen{" "}
              <strong className="font-medium text-[#373630]">{getRuleName(rule)}</strong>?
              Tindakan ini tidak dapat dibatalkan.
            </>
          )}
        </p>
        {error && (
          <p
            className="mt-3 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
            onClick={onCancel}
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
              Hapus peraturan
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default HouseRulesPage;
