"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import AdminIcon from "../components/admin-icon";
import AdminShell from "../components/admin-shell";
import {
  getMockOwnersSnapshot,
  getOwnerPropertyIds,
  getServerMockOwnersSnapshot,
  subscribeToMockOwners,
  OWNER_CONTACT_STATUSES,
  OWNER_TYPES,
} from "../lib/mock-owners";
import {
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../lib/mock-properties";

const PAGE_SIZE = 10;
const OWNER_TYPE_LABELS = {
  INDIVIDUAL: "Perorangan",
  PROPERTY_MANAGER: "Pengelola properti",
  AGENCY: "Agen",
};

function OwnerStatusBadge({ status }) {
  const className =
    status === "ACTIVE"
      ? "bg-[#e7f0e9] text-[#42684c]"
      : "bg-[#eeece6] text-[#77756d]";
  return (
    <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-[10px] ${className}`}>
      {status === "ACTIVE" ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function formatCreatedDate(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "Tidak disebutkan";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function OwnerListPage() {
  const ownersSnapshot = useSyncExternalStore(
    subscribeToMockOwners,
    getMockOwnersSnapshot,
    getServerMockOwnersSnapshot,
  );
  const propertiesSnapshot = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
  const [query, setQuery] = useState("");
  const [ownerType, setOwnerType] = useState("");
  const [contactStatus, setContactStatus] = useState("");
  const [page, setPage] = useState(1);

  const filteredOwners = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return ownersSnapshot.owners.filter((owner) => {
      const matchesQuery =
        !search ||
        owner.name.toLocaleLowerCase().includes(search) ||
        owner.whatsappNumber.includes(search.replace(/\D/g, ""));
      return (
        matchesQuery &&
        (!ownerType || owner.ownerType === ownerType) &&
        (!contactStatus || owner.contactStatus === contactStatus)
      );
    });
  }, [contactStatus, ownerType, ownersSnapshot.owners, query]);
  const totalPages = Math.max(1, Math.ceil(filteredOwners.length / PAGE_SIZE));
  const visiblePage = Math.min(page, totalPages);
  const visibleOwners = filteredOwners.slice(
    (visiblePage - 1) * PAGE_SIZE,
    visiblePage * PAGE_SIZE,
  );

  function resetPage(setter, value) {
    setter(value);
    setPage(1);
  }

  const isLoading = propertiesSnapshot.isLoading;
  const loadError = propertiesSnapshot.error || ownersSnapshot.error;

  return (
    <AdminShell title="Pemilik">
      <div className="mb-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Manajemen kontak
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
            Pemilik properti
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#77756d]">
            Kelola kontak pemilik dan penugasan propertinya.
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] sm:self-auto"
          href="/admin/owners/new"
        >
          <AdminIcon className="h-4 w-4" name="plus" />
          Tambah pemilik
        </Link>
      </div>

      <div className="mb-5 rounded-xl border border-[#e9e7e0] bg-[#f0eee8] px-4 py-3 text-xs leading-5 text-[#77756d]">
        Data pemilik dan penugasan properti hanya disimpan sementara selama
        sesi ini. Memuat ulang atau memulai ulang aplikasi akan menghapusnya.
      </div>

      {loadError && (
        <div
          className="mb-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Data pemilik tidak dapat dimuat: {loadError}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="grid gap-3 border-b border-[#eeece6] p-4 sm:grid-cols-3 sm:p-5">
          <label className="text-[10px] font-medium text-[#77756d]" htmlFor="owner-search">
            Cari pemilik
            <input
              className="mt-1.5 h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none placeholder:text-[#b0ada4] focus:border-[#9b7e53]"
              id="owner-search"
              onChange={(event) => resetPage(setQuery, event.target.value)}
              placeholder="Nama atau nomor WhatsApp"
              type="search"
              value={query}
            />
          </label>
          <label className="text-[10px] font-medium text-[#77756d]" htmlFor="owner-type-filter">
            Jenis pemilik
            <select
              className="mt-1.5 h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]"
              id="owner-type-filter"
              onChange={(event) => resetPage(setOwnerType, event.target.value)}
              value={ownerType}
            >
              <option value="">Semua jenis</option>
              {OWNER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {OWNER_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[10px] font-medium text-[#77756d]" htmlFor="owner-status-filter">
            Status kontak
            <select
              className="mt-1.5 h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]"
              id="owner-status-filter"
              onChange={(event) => resetPage(setContactStatus, event.target.value)}
              value={contactStatus}
            >
              <option value="">Semua status</option>
              {OWNER_CONTACT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                </option>
              ))}
            </select>
          </label>
        </div>

        {isLoading ? (
          <div className="px-6 py-12 text-center text-sm text-[#89877f]">
            Memuat data pemilik…
          </div>
        ) : filteredOwners.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="owner" />
            </span>
            <p className="mt-4 text-sm font-medium">
              {ownersSnapshot.owners.length
                ? "Tidak ada pemilik yang sesuai dengan filter"
                : "Belum ada pemilik"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              {ownersSnapshot.owners.length
                ? "Coba ubah pencarian atau filter."
                : "Tambahkan pemilik untuk mengelola kontak dan menghubungkan properti."}
            </p>
            {!ownersSnapshot.owners.length && (
              <Link
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
                href="/admin/owners/new"
              >
                Tambahkan pemilik pertama
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="bg-[#faf9f6] text-[9px] uppercase tracking-[0.1em] text-[#89877f]">
                  <th className="px-5 py-3 font-medium">Nama pemilik</th>
                  <th className="px-4 py-3 font-medium">WhatsApp</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Jenis pemilik</th>
                  <th className="px-4 py-3 font-medium">Properti</th>
                  <th className="px-4 py-3 font-medium">Status kontak</th>
                  <th className="px-4 py-3 font-medium">Tanggal dibuat</th>
                  <th className="px-4 py-3 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {visibleOwners.map((owner) => (
                  <tr className="text-xs" key={owner.id}>
                    <td className="px-5 py-4 font-medium">{owner.name}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#77756d]">
                      +{owner.whatsappNumber}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {owner.email || "Tidak disebutkan"}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {OWNER_TYPE_LABELS[owner.ownerType]}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {getOwnerPropertyIds(owner.id).length}
                    </td>
                    <td className="px-4 py-4">
                      <OwnerStatusBadge status={owner.contactStatus} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#77756d]">
                      {formatCreatedDate(owner.createdAt)}
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        className="inline-flex items-center gap-1.5 font-medium text-[#716246] hover:text-[#292923]"
                        href={`/admin/owners/${encodeURIComponent(owner.id)}`}
                      >
                        Lihat <AdminIcon className="h-3.5 w-3.5" name="arrow" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && filteredOwners.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#eeece6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-[11px] text-[#89877f]">
              Menampilkan {(visiblePage - 1) * PAGE_SIZE + 1}–
              {Math.min(visiblePage * PAGE_SIZE, filteredOwners.length)} dari{" "}
              {filteredOwners.length}
            </p>
            <div className="flex items-center gap-2">
              <button
                className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                disabled={visiblePage <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                type="button"
              >
                Sebelumnya
              </button>
              <span className="px-2 text-[11px] text-[#77756d]">
                {visiblePage} / {totalPages}
              </span>
              <button
                className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                disabled={visiblePage >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                type="button"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </section>
    </AdminShell>
  );
}

export default OwnerListPage;
