"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AdminIcon from "../components/admin-icon";
import { useIsSuperAdmin } from "../components/admin-shell";
import { getPropertyTypeLabel } from "../../../lib/property-types";
import { deletePropertyAction } from "./actions";

const STATUS_STYLES = {
  Draft: "bg-[#eeece6] text-[#77756d]",
  Published: "bg-[#e7f0e9] text-[#42684c]",
};
const STATUS_LABELS = { Draft: "Draf", Published: "Dipublikasikan" };
function formatCreatedDate(date) {
  if (typeof date !== "string") return "Tidak disebutkan";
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

function PropertyImage({ src, name }) {
  if (src) {
    return (
      <span className="relative flex h-11 w-14 overflow-hidden rounded-lg bg-[#f1f0eb]">
        <Image
          alt={`Foto ${name}`}
          className="object-cover"
          fill
          sizes="56px"
          src={src}
          unoptimized
        />
      </span>
    );
  }

  return (
    <span className="flex h-11 w-14 items-center justify-center rounded-lg bg-[#f1f0eb] text-[#a19e94]">
      <AdminIcon className="h-4 w-4" name="properties" />
    </span>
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
          dari database. Tindakan ini tidak dapat dibatalkan.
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

function getPageUrl(query, page) {
  const parameters = new URLSearchParams();
  if (query) parameters.set("q", query);
  if (page > 1) parameters.set("page", String(page));
  const search = parameters.toString();
  return search ? `/admin/properties?${search}` : "/admin/properties";
}

export default function PropertiesList({
  items,
  total,
  page,
  pageSize,
  query,
  error = "",
}) {
  const router = useRouter();
  const canDelete = useIsSuperAdmin();
  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);

  async function confirmDelete() {
    if (!pendingDelete || isDeleting) return;
    setIsDeleting(true);
    setDeleteError("");

    try {
      const result = await deletePropertyAction(pendingDelete.id);
      if (result?.status === "success") {
        setPendingDelete(null);
        router.refresh();
        return;
      }
      setDeleteError(
        result?.message || "Properti tidak dapat dihapus. Silakan coba lagi.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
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
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] sm:self-auto"
          href="/admin/properties/new"
        >
          <AdminIcon className="h-4 w-4" name="plus" />
          Tambah Properti
        </Link>
      </div>

      <section className="rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-5">
        <form
          action="/admin/properties"
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          method="get"
        >
          <label className="flex-1 text-[10px] font-medium text-[#77756d]">
            Cari properti
            <span className="relative mt-1.5 block">
              <AdminIcon
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#96938a]"
                name="search"
              />
              <input
                className="h-10 w-full rounded-xl border border-[#e4e1d9] bg-white pl-9 pr-3 text-xs text-[#373630] outline-none placeholder:text-[#b0ada4] focus:border-[#9b7e53]"
                defaultValue={query}
                maxLength={100}
                name="q"
                placeholder="Cari nama, kode, atau kota"
                type="search"
              />
            </span>
          </label>
          <button
            className="min-h-10 rounded-xl bg-[#292923] px-4 text-xs font-medium text-white transition-colors hover:bg-[#45443c]"
            type="submit"
          >
            Cari
          </button>
        </form>
      </section>

      {error && (
        <div
          className="mt-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          {error}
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

      <section className="mt-5 overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="flex items-center justify-between border-b border-[#eeece6] px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-sm font-medium">Semua Properti</h3>
            {!error && (
              <p className="mt-1 text-[11px] text-[#89877f]">
                {total} {total === 1 ? "properti ditemukan" : "properti ditemukan"}
              </p>
            )}
          </div>
        </div>

        {error ? (
          <div className="px-6 py-14 text-center text-sm text-[#89877f]">
            Daftar properti tidak dapat ditampilkan.
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="properties" />
            </span>
            <p className="mt-4 text-sm font-medium">
              {query ? "Properti tidak ditemukan" : "Belum ada properti"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              {query
                ? "Coba ubah kata pencarian."
                : "Tambahkan properti untuk mulai menyusun daftar Anda."}
            </p>
            {!query && (
              <Link
                className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
                href="/admin/properties/new"
              >
                Tambah Properti
              </Link>
            )}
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
                    <th className="px-4 py-3 font-medium">Fasilitas</th>
                    <th className="px-4 py-3 font-medium">Jenis Properti</th>
                    <th className="px-4 py-3 font-medium">Status Publikasi</th>
                    <th className="px-4 py-3 font-medium">Tanggal Dibuat</th>
                    <th className="px-4 py-3 font-medium">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeece6]">
                  {items.map((property) => (
                    <tr className="text-xs" key={property.id}>
                      <td className="px-4 py-3">
                        <PropertyImage name={property.name} src={property.imageUrl} />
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
                      <td className="px-4 py-3">
                        {property.facilityNames?.length ? (
                          <div className="flex max-w-[260px] flex-wrap gap-1">
                            {property.facilityNames.map((name) => (
                              <span
                                className="rounded-full border border-[#e4e1d9] bg-[#faf9f6] px-2 py-1 text-[10px] text-[#77756d]"
                                key={name}
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#a19e94]">
                            Belum ada fasilitas
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#77756d]">
                        {getPropertyTypeLabel(
                          property.propertyType,
                          "Tidak disebutkan",
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={property.listingStatus} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#77756d]">
                        {formatCreatedDate(property.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <Link
                            aria-label={`Edit ${property.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77756d] transition-colors hover:bg-[#f1f0eb] hover:text-[#292923]"
                            href={`/admin/properties/${encodeURIComponent(property.id)}/edit`}
                            title="Edit properti"
                          >
                            <AdminIcon className="h-4 w-4" name="edit" />
                          </Link>
                          {canDelete && (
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
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-[#eeece6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-[11px] text-[#89877f]">
                Menampilkan {firstItem}–{lastItem} dari {total} properti
              </p>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Link
                    className="min-h-9 rounded-full border border-[#dedbd2] px-3 py-2 text-xs"
                    href={getPageUrl(query, page - 1)}
                  >
                    Sebelumnya
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="min-h-9 cursor-not-allowed rounded-full border border-[#dedbd2] px-3 py-2 text-xs opacity-40"
                  >
                    Sebelumnya
                  </span>
                )}
                <span className="min-w-16 text-center text-[11px] text-[#77756d]">
                  {page} / {totalPages}
                </span>
                {page < totalPages ? (
                  <Link
                    className="min-h-9 rounded-full border border-[#dedbd2] px-3 py-2 text-xs"
                    href={getPageUrl(query, page + 1)}
                    prefetch={page < totalPages}
                  >
                    Berikutnya
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="min-h-9 cursor-not-allowed rounded-full border border-[#dedbd2] px-3 py-2 text-xs opacity-40"
                  >
                    Berikutnya
                  </span>
                )}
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
    </>
  );
}
