"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import AdminIcon from "../../../components/admin-icon";
import AdminShell from "../../../components/admin-shell";
import {
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../../../lib/mock-properties";
import {
  deletePropertyPhoto,
  loadPropertyPhotos,
  MAX_PHOTO_SIZE_BYTES,
  PROPERTY_PHOTO_CATEGORIES,
  reorderPropertyPhotos,
  savePropertyPhoto,
  subscribeToPropertyPhotos,
  updatePropertyPhoto,
  validateImage,
} from "../../../lib/mock-property-photos";

const CATEGORY_LABELS = {
  EXTERIOR: "Eksterior",
  BEDROOM: "Kamar tidur",
  BATHROOM: "Kamar mandi",
  KITCHEN: "Dapur",
  PARKING: "Parkir",
  COMMON_AREA: "Area bersama",
  FACILITIES: "Fasilitas",
  OTHER: "Lainnya",
};
const INPUT_CLASS =
  "mt-1.5 min-h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]";

function PhotoDeleteDialog({ photo, onCancel, onConfirm, isDeleting }) {
  if (!photo) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isDeleting ? undefined : onCancel}
    >
      <section
        aria-labelledby="delete-photo-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4e8e5] text-[#94594e]">
          <AdminIcon className="h-5 w-5" name="trash" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="delete-photo-title">
          Hapus foto ini?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">
          Hapus secara permanen{" "}
          <strong className="font-medium text-[#373630]">
            {photo.caption || photo.fileName}
          </strong>
          ? Data gambar yang tersimpan secara lokal juga akan dihapus.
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
            className="min-h-10 rounded-full bg-[#94594e] px-4 text-xs font-medium text-white hover:bg-[#80483e] disabled:opacity-60"
            disabled={isDeleting}
            onClick={onConfirm}
            type="button"
          >
            {isDeleting ? "Menghapus…" : "Hapus foto"}
          </button>
        </div>
      </section>
    </div>
  );
}

function PropertyPhotosPage() {
  const params = useParams();
  const propertyId = typeof params.id === "string" ? params.id : "";
  const propertiesSnapshot = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
  const property = propertiesSnapshot.properties.find(
    (item) => item.id === propertyId,
  );
  const [photos, setPhotos] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [captionDrafts, setCaptionDrafts] = useState({});
  const [categoryDrafts, setCategoryDrafts] = useState({});
  const photosRef = useRef([]);
  const selectedRef = useRef([]);
  const loadSequenceRef = useRef(0);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    selectedRef.current = selectedFiles;
  }, [selectedFiles]);

  useEffect(() => {
    let active = true;
    async function refresh() {
      const requestId = ++loadSequenceRef.current;
      try {
        const records = await loadPropertyPhotos(propertyId);
        if (!active || requestId !== loadSequenceRef.current) return;
        photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
        const nextPhotos = records.map((photo) => ({
          ...photo,
          url: URL.createObjectURL(photo.blob),
        }));
        photosRef.current = nextPhotos;
        setPhotos(nextPhotos);
        setLoadError("");
      } catch (loadFailure) {
        if (!active || requestId !== loadSequenceRef.current) return;
        setLoadError(
          loadFailure instanceof Error
            ? loadFailure.message
            : "Foto properti tidak dapat dimuat.",
        );
      } finally {
        if (active && requestId === loadSequenceRef.current) setIsLoading(false);
      }
    }

    refresh();
    const unsubscribe = subscribeToPropertyPhotos(refresh);
    return () => {
      active = false;
      loadSequenceRef.current += 1;
      unsubscribe();
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
    };
  }, [propertyId]);

  useEffect(
    () => () => selectedRef.current.forEach((file) => URL.revokeObjectURL(file.url)),
    [],
  );

  function addFiles(fileList) {
    const files = Array.from(fileList || []);
    const accepted = [];
    const failures = [];
    for (const file of files) {
      try {
        validateImage(file);
        accepted.push({
          id: window.crypto.randomUUID(),
          file,
          url: URL.createObjectURL(file),
          category: "OTHER",
          caption: "",
        });
      } catch (validationError) {
        failures.push(
          `${file.name}: ${
            validationError instanceof Error
              ? validationError.message
              : "Gambar tidak valid."
          }`,
        );
      }
    }
    if (accepted.length) {
      setSelectedFiles((current) => [...current, ...accepted]);
      setFeedback("");
    }
    setError(failures.join(" "));
  }

  function updateSelected(id, updates) {
    setSelectedFiles((current) =>
      current.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    );
  }

  function removeSelected(id) {
    setSelectedFiles((current) => {
      const selected = current.find((item) => item.id === id);
      if (selected) URL.revokeObjectURL(selected.url);
      return current.filter((item) => item.id !== id);
    });
  }

  async function uploadSelected() {
    if (!selectedFiles.length || isBusy) return;
    setIsBusy(true);
    setError("");
    setFeedback("");
    const uploadedIds = new Set();
    setUploadProgress({ completed: 0, total: selectedFiles.length });
    for (let index = 0; index < selectedFiles.length; index += 1) {
      const item = selectedFiles[index];
      try {
        await savePropertyPhoto(propertyId, item.file, {
          category: item.category,
          caption: item.caption,
        });
        uploadedIds.add(item.id);
        setUploadProgress({
          completed: index + 1,
          total: selectedFiles.length,
        });
      } catch (uploadError) {
        setError(
          `${item.file.name}: ${
            uploadError instanceof Error
              ? uploadError.message
              : "Foto tidak dapat disimpan."
          }`,
        );
        break;
      }
    }
    setSelectedFiles((current) => {
      current.forEach((item) => {
        if (uploadedIds.has(item.id)) URL.revokeObjectURL(item.url);
      });
      return current.filter((item) => !uploadedIds.has(item.id));
    });
    if (uploadedIds.size) {
      setFeedback(
        `${uploadedIds.size} foto berhasil disimpan di browser ini.`,
      );
    }
    setUploadProgress(null);
    setIsBusy(false);
  }

  async function savePhotoDetails(photo) {
    setIsBusy(true);
    setError("");
    setFeedback("");
    try {
      await updatePropertyPhoto(photo.id, propertyId, {
        category: categoryDrafts[photo.id] ?? photo.category,
        caption: captionDrafts[photo.id] ?? photo.caption,
      });
      setFeedback("Detail foto berhasil disimpan.");
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Detail foto tidak dapat disimpan.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function setCover(photo) {
    setIsBusy(true);
    setError("");
    try {
      await updatePropertyPhoto(photo.id, propertyId, { isCover: true });
      setFeedback("Foto sampul berhasil diperbarui.");
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Foto sampul tidak dapat diperbarui.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function movePhoto(photo, direction) {
    const currentIndex = photos.findIndex((item) => item.id === photo.id);
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= photos.length || isBusy) return;
    const next = [...photos];
    [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
    setIsBusy(true);
    setError("");
    try {
      await reorderPropertyPhotos(
        propertyId,
        next.map((item) => item.id),
      );
      setFeedback("Urutan foto berhasil diperbarui.");
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Urutan foto tidak dapat disimpan.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || isBusy) return;
    setIsBusy(true);
    setError("");
    try {
      await deletePropertyPhoto(pendingDelete.id, propertyId);
      setFeedback("Foto dan data gambarnya yang tersimpan secara lokal berhasil dihapus.");
      setPendingDelete(null);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Foto tidak dapat dihapus.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  const totalSelectedSize = selectedFiles.reduce(
    (total, item) => total + item.file.size,
    0,
  );
  const isPropertyLoading = propertiesSnapshot.isLoading;

  return (
    <AdminShell title="Foto Properti">
      {isPropertyLoading || isLoading ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat foto properti…
        </div>
      ) : propertiesSnapshot.error || loadError ? (
        <div
          className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Foto properti tidak dapat dimuat: {propertiesSnapshot.error || loadError}
        </div>
      ) : !property ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Properti tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Foto hanya dapat dikelola untuk properti yang tersedia.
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
          <div className="mb-6">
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
              Foto properti
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77756d]">
              Unggah gambar dan pilih foto sampul untuk daftar publik. Demo ini
              hanya menyimpan berkas gambar di browser ini, bukan penyimpanan
              media untuk penggunaan produksi.
            </p>
          </div>

          <div className="mb-5 rounded-xl border border-[#e5dccb] bg-[#f5f0e7] px-4 py-3 text-xs leading-5 text-[#716246]">
            Penyimpanan demo lokal di browser. Untuk penggunaan produksi,
            hubungkan layanan penyimpanan objek seperti Supabase Storage atau S3,
            lalu simpan URL yang dihasilkan ke basis data.
          </div>

          {feedback && (
            <div
              className="mb-4 rounded-xl border border-[#d7e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
              role="status"
            >
              {feedback}
            </div>
          )}
          {error && (
            <div
              className="mb-4 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
              role="alert"
            >
              {error}
            </div>
          )}

          <section className="mb-6 rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-6">
            <div
              className={`rounded-2xl border border-dashed p-6 text-center transition-colors sm:p-10 ${
                isDragging
                  ? "border-[#9b7e53] bg-[#f5f0e7]"
                  : "border-[#d9d6cd] bg-[#fcfbf8]"
              }`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  setIsDragging(false);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                addFiles(event.dataTransfer.files);
              }}
            >
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#716246]">
                <AdminIcon className="h-5 w-5" name="photos" />
              </span>
              <p className="mt-4 text-sm font-medium">Letakkan foto di sini</p>
              <p className="mt-1 text-xs text-[#89877f]">
                JPG, JPEG, PNG, atau WEBP · maksimum 5 MB per gambar
              </p>
              <label className="mt-4 inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-white">
                Pilih foto
                <input
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="sr-only"
                  multiple
                  onChange={(event) => {
                    addFiles(event.target.files);
                    event.target.value = "";
                  }}
                  type="file"
                />
              </label>
            </div>
            {selectedFiles.length > 0 && (
              <div className="mt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium">
                    {selectedFiles.length} foto dipilih ·{" "}
                    {(totalSelectedSize / (1024 * 1024)).toFixed(2)} MB
                  </p>
                  <button
                    className="min-h-10 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c] disabled:opacity-60"
                    disabled={isBusy || totalSelectedSize > MAX_PHOTO_SIZE_BYTES * 10}
                    onClick={uploadSelected}
                    type="button"
                  >
                    {uploadProgress
                      ? `Menyimpan ${uploadProgress.completed}/${uploadProgress.total}…`
                      : "Simpan foto di browser ini"}
                  </button>
                </div>
                {uploadProgress && (
                  <div
                    aria-label="Progres unggahan"
                    aria-valuemax={uploadProgress.total}
                    aria-valuemin={0}
                    aria-valuenow={uploadProgress.completed}
                    className="mb-4 h-2 overflow-hidden rounded-full bg-[#eeece6]"
                    role="progressbar"
                  >
                    <div
                      className="h-full rounded-full bg-[#9b7e53] transition-[width]"
                      style={{
                        width: `${
                          (uploadProgress.completed / uploadProgress.total) * 100
                        }%`,
                      }}
                    />
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {selectedFiles.map((item) => (
                    <article
                      className="overflow-hidden rounded-xl border border-[#e9e7e0] bg-[#fcfbf8]"
                      key={item.id}
                    >
                      <div className="relative aspect-[4/3] bg-[#eeece6]">
                        <Image
                          alt={`Pratinjau ${item.file.name}`}
                          className="object-cover"
                          fill
                          sizes="(max-width: 640px) 100vw, 33vw"
                          src={item.url}
                          unoptimized
                        />
                        <button
                          aria-label={`Hapus ${item.file.name} dari pilihan`}
                          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-lg text-[#94594e]"
                          disabled={isBusy}
                          onClick={() => removeSelected(item.id)}
                          type="button"
                        >
                          ×
                        </button>
                      </div>
                      <div className="space-y-3 p-3">
                        <p className="truncate text-[10px] text-[#89877f]">
                          {item.file.name}
                        </p>
                        <label className="block text-[10px] font-medium text-[#77756d]">
                          Kategori
                          <select
                            className={INPUT_CLASS}
                            onChange={(event) =>
                              updateSelected(item.id, {
                                category: event.target.value,
                              })
                            }
                            value={item.category}
                          >
                            {PROPERTY_PHOTO_CATEGORIES.map((category) => (
                              <option key={category} value={category}>
                                {CATEGORY_LABELS[category]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-[10px] font-medium text-[#77756d]">
                          Keterangan (opsional)
                          <input
                            className={INPUT_CLASS}
                            maxLength={200}
                            onChange={(event) =>
                              updateSelected(item.id, {
                                caption: event.target.value,
                              })
                            }
                            value={item.caption}
                          />
                        </label>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
            <div className="border-b border-[#eeece6] px-5 py-4 sm:px-6">
              <h3 className="text-sm font-medium">Galeri foto</h3>
              <p className="mt-1 text-[11px] text-[#89877f]">
                {photos.length} foto · gunakan panah untuk mengubah urutan tampilan
              </p>
            </div>
            {photos.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium">Belum ada foto</p>
                <p className="mt-1 text-xs text-[#89877f]">
                  Pilih atau letakkan gambar di atas untuk menambahkan foto ke properti ini.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5">
                {photos.map((photo, index) => (
                  <article
                    className="overflow-hidden rounded-xl border border-[#e9e7e0]"
                    key={photo.id}
                  >
                    <div className="relative aspect-[4/3] bg-[#eeece6]">
                      <Image
                        alt={photo.caption || photo.fileName}
                        className="object-cover"
                        fill
                        sizes="(max-width: 640px) 100vw, 33vw"
                        src={photo.url}
                        unoptimized
                      />
                      {photo.isCover && (
                        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[9px] font-medium text-[#716246]">
                          Foto sampul
                        </span>
                      )}
                      <div className="absolute right-2 top-2 flex gap-1">
                        <button
                          aria-label={`Pindahkan ${photo.caption || photo.fileName} ke urutan sebelumnya`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-sm disabled:opacity-40"
                          disabled={index === 0 || isBusy}
                          onClick={() => movePhoto(photo, -1)}
                          type="button"
                        >
                          ↑
                        </button>
                        <button
                          aria-label={`Pindahkan ${photo.caption || photo.fileName} ke urutan berikutnya`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-sm disabled:opacity-40"
                          disabled={index === photos.length - 1 || isBusy}
                          onClick={() => movePhoto(photo, 1)}
                          type="button"
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                    <div className="space-y-3 p-3">
                      <p className="truncate text-[10px] text-[#89877f]">
                        {photo.fileName}
                      </p>
                      <label className="block text-[10px] font-medium text-[#77756d]">
                        Kategori
                        <select
                          className={INPUT_CLASS}
                          onChange={(event) =>
                            setCategoryDrafts((current) => ({
                              ...current,
                              [photo.id]: event.target.value,
                            }))
                          }
                          value={categoryDrafts[photo.id] ?? photo.category}
                        >
                          {PROPERTY_PHOTO_CATEGORIES.map((category) => (
                            <option key={category} value={category}>
                              {CATEGORY_LABELS[category]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-[10px] font-medium text-[#77756d]">
                        Keterangan
                        <input
                          className={INPUT_CLASS}
                          maxLength={200}
                          onChange={(event) =>
                            setCaptionDrafts((current) => ({
                              ...current,
                              [photo.id]: event.target.value,
                            }))
                          }
                          value={captionDrafts[photo.id] ?? photo.caption}
                        />
                      </label>
                      <div className="flex flex-wrap justify-between gap-2">
                        <button
                          className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-[10px] font-medium hover:bg-[#f7f6f2] disabled:opacity-50"
                          disabled={isBusy}
                          onClick={() => savePhotoDetails(photo)}
                          type="button"
                        >
                          Simpan detail
                        </button>
                        {!photo.isCover && (
                          <button
                            className="min-h-9 rounded-full bg-[#f3efe8] px-3 text-[10px] font-medium text-[#716246] hover:bg-[#eee7da] disabled:opacity-50"
                            disabled={isBusy}
                            onClick={() => setCover(photo)}
                            type="button"
                          >
                            Jadikan foto sampul
                          </button>
                        )}
                        <button
                          aria-label={`Hapus ${photo.caption || photo.fileName}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#94594e] hover:bg-[#f4e8e5]"
                          disabled={isBusy}
                          onClick={() => setPendingDelete(photo)}
                          title="Hapus foto"
                          type="button"
                        >
                          <AdminIcon className="h-4 w-4" name="trash" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <PhotoDeleteDialog
        isDeleting={isBusy}
        onCancel={() => {
          if (!isBusy) setPendingDelete(null);
        }}
        onConfirm={confirmDelete}
        photo={pendingDelete}
      />
    </AdminShell>
  );
}

export default PropertyPhotosPage;
