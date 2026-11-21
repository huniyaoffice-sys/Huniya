"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import AdminIcon from "../components/admin-icon";
import AdminShell from "../components/admin-shell";
import PropertyAmenitiesDialog from "../components/property-amenities-dialog";
import PropertyHouseRulesDialog from "../components/property-house-rules-dialog";
import {
  deleteMockProperty,
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../lib/mock-properties";
import {
  getAssignmentsSnapshot,
  getFacilitiesSnapshot,
  getServerAssignmentsSnapshot,
  getServerFacilitiesSnapshot,
  subscribeToAssignments,
  subscribeToFacilities,
} from "../lib/mock-facilities";
import {
  getHouseRuleAssignmentsSnapshot,
  getHouseRulesSnapshot,
  getServerHouseRuleAssignmentsSnapshot,
  getServerHouseRulesSnapshot,
  subscribeToHouseRuleAssignments,
  subscribeToHouseRules,
} from "../lib/mock-house-rules";
const PAGE_SIZE = 10;

const STATUS_STYLES = {
  Draft: "bg-[#eeece6] text-[#77756d]",
  Published: "bg-[#e7f0e9] text-[#42684c]",
};
const STATUS_LABELS = { Draft: "Draf", Published: "Dipublikasikan" };
const PROPERTY_TYPE_LABELS = {
  Male: "Khusus pria",
  Female: "Khusus wanita",
  Mixed: "Campuran",
};

function formatCreatedDate(date) {
  if (!date) return "Tidak disebutkan";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Tidak disebutkan";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
}

function StatusBadge({ status }) {
  const normalizedStatus = status || "Draft";
  return (
    <span
      className={`inline-flex w-fit whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] ${
        STATUS_STYLES[normalizedStatus] || STATUS_STYLES.Draft
      }`}
    >
      {STATUS_LABELS[normalizedStatus] || normalizedStatus}
    </span>
  );
}

function FilterSelect({ label, value, options, onChange, optionLabels = {} }) {
  return (
    <label className="flex min-w-[145px] flex-1 flex-col gap-1.5 text-[10px] font-medium text-[#77756d]">
      {label}
      <select
        className="h-10 rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        <option value="">Semua</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabels[option] || option}
          </option>
        ))}
      </select>
    </label>
  );
}

function PropertyImage({ property }) {
  if (!property.imageUrl) {
    return (
      <span className="flex h-11 w-14 items-center justify-center rounded-lg bg-[#f1f0eb] text-[#a19e94]">
        <AdminIcon className="h-4 w-4" name="properties" />
      </span>
    );
  }

  return (
    <span
      aria-label={`Gambar ${property.name}`}
      className="block h-11 w-14 rounded-lg bg-cover bg-center bg-no-repeat"
      role="img"
      style={{ backgroundImage: `url("${property.imageUrl}")` }}
    />
  );
}

function DeleteDialog({ property, onCancel, onConfirm, isDeleting }) {
  if (!property) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isDeleting ? undefined : onCancel}
    >
      <section
        aria-labelledby="delete-property-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4e8e5] text-[#94594e]">
          <AdminIcon className="h-5 w-5" name="trash" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="delete-property-title">
          Hapus properti ini?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">
          Anda akan menghapus{" "}
          <strong className="font-medium text-[#373630]">{property.name}</strong>{" "}
          dari demo browser ini secara permanen. Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2] disabled:opacity-60"
            disabled={isDeleting}
            onClick={onCancel}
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
            {isDeleting ? "Menghapus…" : "Hapus properti"}
          </button>
        </div>
      </section>
    </div>
  );
}

function PropertiesPage() {
  const { properties, error, isLoading } = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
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
  const houseRulesSnapshot = useSyncExternalStore(
    subscribeToHouseRules,
    getHouseRulesSnapshot,
    getServerHouseRulesSnapshot,
  );
  const houseRuleAssignmentsSnapshot = useSyncExternalStore(
    subscribeToHouseRuleAssignments,
    getHouseRuleAssignmentsSnapshot,
    getServerHouseRuleAssignmentsSnapshot,
  );
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [listingFilter, setListingFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [amenityProperty, setAmenityProperty] = useState(null);
  const [amenityFeedback, setAmenityFeedback] = useState("");
  const [houseRulesProperty, setHouseRulesProperty] = useState(null);
  const [houseRulesFeedback, setHouseRulesFeedback] = useState("");

  const cities = useMemo(
    () =>
      [...new Set(properties.map((property) => property.city).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right)),
    [properties],
  );

  const filteredProperties = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return properties
      .filter((property) => {
        const matchesSearch =
          !query ||
          property.name?.toLocaleLowerCase().includes(query) ||
          property.code?.toLocaleLowerCase().includes(query);
        return (
          matchesSearch &&
          (!cityFilter || property.city === cityFilter) &&
          (!typeFilter || property.propertyType === typeFilter) &&
          (!listingFilter || property.listingStatus === listingFilter)
        );
      })
      .sort((left, right) => {
        const leftDate = Date.parse(left.createdAt || "") || 0;
        const rightDate = Date.parse(right.createdAt || "") || 0;
        return sortOrder === "newest" ? rightDate - leftDate : leftDate - rightDate;
      });
  }, [
    properties,
    search,
    cityFilter,
    typeFilter,
    listingFilter,
    sortOrder,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProperties.length / PAGE_SIZE));
  const visiblePage = Math.min(currentPage, totalPages);
  const pageProperties = filteredProperties.slice(
    (visiblePage - 1) * PAGE_SIZE,
    visiblePage * PAGE_SIZE,
  );

  function clearFilters() {
    setSearch("");
    setCityFilter("");
    setTypeFilter("");
    setListingFilter("");
    setCurrentPage(1);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setDeleteError("");

    try {
      await deleteMockProperty(pendingDelete.id);
      setPendingDelete(null);
      setCurrentPage(1);
    } catch (deleteFailure) {
      setDeleteError(
        deleteFailure instanceof Error
          ? deleteFailure.message
          : "Properti tidak dapat dihapus. Silakan coba lagi.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const hasFilters =
    Boolean(search) ||
    Boolean(cityFilter) ||
    Boolean(typeFilter) ||
    Boolean(listingFilter);

  return (
    <AdminShell title="Properti">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Ruang kerja properti
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
            Manajemen properti
          </h2>
          <p className="mt-2 text-sm text-[#77756d]">
            Cari, tinjau, dan kelola daftar properti Anda.
          </p>
        </div>
        <div className="flex flex-col gap-2 self-start sm:flex-row sm:self-auto">
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#dedbd2] px-4 text-xs font-medium transition-colors hover:bg-white"
            href="/admin/owners"
          >
            <AdminIcon className="h-4 w-4" name="owner" />
            Kelola Pemilik
          </Link>
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c]"
            href="/admin/properties/new"
          >
            <AdminIcon className="h-4 w-4" name="plus" />
            Tambah Properti
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1 text-[10px] font-medium text-[#77756d]">
              Cari properti
              <span className="relative mt-1.5 block">
                <AdminIcon
                  className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#96938a]"
                  name="search"
                />
                <input
                  className="h-10 w-full rounded-xl border border-[#e4e1d9] bg-white pl-9 pr-3 text-xs text-[#373630] outline-none placeholder:text-[#b0ada4] focus:border-[#9b7e53]"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Cari berdasarkan nama atau kode properti"
                  type="search"
                  value={search}
                />
              </span>
            </label>
            <label className="flex min-w-[160px] flex-col gap-1.5 text-[10px] font-medium text-[#77756d] sm:max-w-[200px]">
              Urutkan berdasarkan tanggal dibuat
              <select
                className="h-10 rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]"
                onChange={(event) => setSortOrder(event.target.value)}
                value={sortOrder}
              >
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2 self-center pr-1 text-[#89877f]">
              <AdminIcon className="h-4 w-4" name="filter" />
              <span className="text-[10px] font-medium">Filter</span>
            </div>
            <FilterSelect
              label="Kota"
              onChange={(value) => {
                setCityFilter(value);
                setCurrentPage(1);
              }}
              options={cities}
              value={cityFilter}
            />
            <FilterSelect
              label="Jenis properti"
              onChange={(value) => {
                setTypeFilter(value);
                setCurrentPage(1);
              }}
              options={["Male", "Female", "Mixed"]}
              optionLabels={PROPERTY_TYPE_LABELS}
              value={typeFilter}
            />
            <FilterSelect
              label="Status publikasi"
              onChange={(value) => {
                setListingFilter(value);
                setCurrentPage(1);
              }}
              options={["Draft", "Published"]}
              optionLabels={STATUS_LABELS}
              value={listingFilter}
            />
            {hasFilters && (
              <button
                className="h-10 px-2 text-xs font-medium text-[#716246] hover:text-[#292923]"
                onClick={clearFilters}
                type="button"
              >
                Hapus filter
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div
          className="mt-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Properti tidak dapat dimuat: {error}
        </div>
      )}
      {deleteError && (
        <div
          className="mt-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          {deleteError}
        </div>
      )}
      {amenityFeedback && (
        <div
          className="mt-5 rounded-xl border border-[#d7e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
          role="status"
        >
          {amenityFeedback}
        </div>
      )}
      {houseRulesFeedback && (
        <div
          className="mt-5 rounded-xl border border-[#d7e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
          role="status"
        >
          {houseRulesFeedback}
        </div>
      )}

      <section className="mt-5 overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="flex items-center justify-between border-b border-[#eeece6] px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-sm font-medium">Semua Properti</h3>
            {!isLoading && !error && (
              <p className="mt-1 text-[11px] text-[#89877f]">
                {filteredProperties.length}{" "}
                {filteredProperties.length === 1 ? "properti ditemukan" : "properti ditemukan"}
              </p>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Memuat properti…
          </div>
        ) : error ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Daftar properti tidak dapat ditampilkan.
          </div>
        ) : pageProperties.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="properties" />
            </span>
            <p className="mt-4 text-sm font-medium">
              {properties.length === 0 ? "Belum ada properti" : "Properti tidak ditemukan"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              {properties.length === 0
                ? "Tambahkan properti untuk mulai menyusun daftar Anda."
                : "Coba ubah pencarian atau filter untuk menemukan properti."}
            </p>
            {properties.length === 0 ? (
              <Link
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
                href="/admin/properties/new"
              >
                Tambah Properti
              </Link>
            ) : hasFilters ? (
              <button
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
                onClick={clearFilters}
                type="button"
              >
                Hapus filter
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] border-collapse text-left">
                <thead>
                  <tr className="bg-[#faf9f6] text-[9px] uppercase tracking-[0.1em] text-[#89877f]">
                    <th className="px-4 py-3 font-medium">Gambar</th>
                    <th className="px-4 py-3 font-medium">Nama Properti</th>
                    <th className="px-4 py-3 font-medium">Kode Properti</th>
                    <th className="px-4 py-3 font-medium">Kota</th>
                    <th className="px-4 py-3 font-medium">Kecamatan</th>
                    <th className="px-4 py-3 font-medium">Jenis Properti</th>
                    <th className="px-4 py-3 font-medium">Status Publikasi</th>
                    <th className="px-4 py-3 font-medium">Tanggal Dibuat</th>
                    <th className="px-4 py-3 font-medium">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeece6]">
                  {pageProperties.map((property) => (
                    <tr className="text-xs" key={property.id}>
                      <td className="px-4 py-3">
                        <PropertyImage property={property} />
                      </td>
                      <td className="max-w-[200px] px-4 py-3 font-medium">
                        <span className="line-clamp-2">
                          {property.name || "Tidak disebutkan"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#77756d]">
                        {property.code || "Tidak disebutkan"}
                      </td>
                      <td className="px-4 py-3 text-[#77756d]">
                        {property.city || "Tidak disebutkan"}
                      </td>
                      <td className="px-4 py-3 text-[#77756d]">
                        {property.district || "Tidak disebutkan"}
                      </td>
                      <td className="px-4 py-3 text-[#77756d]">
                        {PROPERTY_TYPE_LABELS[property.propertyType] ||
                          property.propertyType ||
                          "Tidak disebutkan"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={property.listingStatus || "Draft"} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#77756d]">
                        {formatCreatedDate(property.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            aria-label={`Kelola peraturan hunian untuk ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            onClick={() => {
                              setHouseRulesFeedback("");
                              setHouseRulesProperty(property);
                            }}
                            title="Kelola peraturan hunian"
                            type="button"
                          >
                            <AdminIcon className="h-4 w-4" name="rules" />
                          </button>
                          <button
                            aria-label={`Kelola fasilitas properti ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            onClick={() => {
                              setAmenityFeedback("");
                              setAmenityProperty(property);
                            }}
                            title="Kelola fasilitas properti"
                            type="button"
                          >
                            <AdminIcon className="h-4 w-4" name="service" />
                          </button>
                          <Link
                            aria-label={`Kelola foto ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            href={`/admin/properties/${encodeURIComponent(property.id)}/photos`}
                            title="Kelola foto properti"
                          >
                            <AdminIcon className="h-4 w-4" name="photos" />
                          </Link>
                          <Link
                            aria-label={`Kelola harga ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            href={`/admin/properties/${encodeURIComponent(property.id)}/pricing`}
                            title="Harga dan biaya tambahan"
                          >
                            <AdminIcon className="h-4 w-4" name="pricing" />
                          </Link>
                          <Link
                            aria-label={`Kelola kamar ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            href={`/admin/properties/${encodeURIComponent(property.id)}/rooms`}
                            title="Kelola tipe kamar"
                          >
                            <AdminIcon className="h-4 w-4" name="bed" />
                          </Link>
                          <Link
                            aria-label={`Edit ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            href={`/admin/properties/${encodeURIComponent(property.id)}/edit`}
                            title="Edit properti"
                          >
                            <AdminIcon className="h-4 w-4" name="edit" />
                          </Link>
                          <button
                            aria-label={`Hapus ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#94594e] transition-colors hover:bg-[#f4e8e5]"
                            onClick={() => {
                              setDeleteError("");
                              setPendingDelete(property);
                            }}
                            title="Hapus properti"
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
            <div className="flex flex-col gap-3 border-t border-[#eeece6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-[11px] text-[#89877f]">
                Showing {(visiblePage - 1) * PAGE_SIZE + 1}–
                {Math.min(visiblePage * PAGE_SIZE, filteredProperties.length)} of{" "}
                {filteredProperties.length}
              </p>
              <div className="flex items-center gap-2">
                <button
                  className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={visiblePage <= 1}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  type="button"
                >
                  Sebelumnya
                </button>
                <span className="min-w-16 text-center text-[11px] text-[#77756d]">
                  {visiblePage} / {totalPages}
                </span>
                <button
                  className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={visiblePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((page) => Math.min(totalPages, page + 1))
                  }
                  type="button"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <DeleteDialog
        isDeleting={isDeleting}
        onCancel={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
        onConfirm={confirmDelete}
        property={pendingDelete}
      />
      {amenityProperty && (
        <PropertyAmenitiesDialog
          facilities={facilitiesSnapshot.facilities}
          isLoading={
            facilitiesSnapshot.isLoading || assignmentsSnapshot.isLoading
          }
          initialFacilityIds={assignmentsSnapshot.assignments
            .filter(
              (assignment) =>
                assignment.targetType === "property" &&
                assignment.propertyId === amenityProperty.id,
            )
            .map((assignment) => assignment.facilityId)}
          loadError={
            facilitiesSnapshot.error || assignmentsSnapshot.error
          }
          onClose={() => setAmenityProperty(null)}
          onSaved={() => {
            setAmenityProperty(null);
            setAmenityFeedback(
              `Fasilitas properti ${amenityProperty.name} berhasil disimpan.`,
            );
          }}
          property={amenityProperty}
        />
      )}
      {houseRulesProperty && (
        <PropertyHouseRulesDialog
          initialAssignments={houseRuleAssignmentsSnapshot.assignments.filter(
            (assignment) => assignment.propertyId === houseRulesProperty.id,
          )}
          isLoading={
            houseRulesSnapshot.isLoading ||
            houseRuleAssignmentsSnapshot.isLoading
          }
          loadError={
            houseRulesSnapshot.error || houseRuleAssignmentsSnapshot.error
          }
          onClose={() => setHouseRulesProperty(null)}
          onSaved={() => {
            setHouseRulesProperty(null);
            setHouseRulesFeedback(
              `Peraturan hunian ${houseRulesProperty.name} berhasil disimpan.`,
            );
          }}
          property={houseRulesProperty}
          rules={houseRulesSnapshot.rules}
        />
      )}
    </AdminShell>
  );
}

export default PropertiesPage;
