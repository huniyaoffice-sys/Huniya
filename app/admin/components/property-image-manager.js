"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  confirmPropertyImageUploadAction,
  createPropertyImageUploadAction,
  deletePropertyImageAction,
  listPropertyImagesAction,
  reorderPropertyImagesAction,
  setPropertyImageCoverAction,
  updatePropertyImageDetailsAction,
} from "../properties/images/actions";
import { createClient } from "../../../lib/supabase/client";

const PROPERTY_IMAGE_BUCKET = "property-images";
const MAX_PROPERTY_IMAGES = 10;
const MAX_PROPERTY_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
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
const CATEGORIES = Object.keys(CATEGORY_LABELS);
const INPUT_CLASS =
  "mt-1.5 min-h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53] disabled:bg-[#f7f6f2] disabled:opacity-70";

function getActionError(result, fallback) {
  if (result?.status === "success") return null;
  return result?.message || fallback;
}

function getImageLabel(image) {
  return image.caption || image.fileName || "foto";
}

function mergeImagesPreservingLocal(currentImages, loadedImages) {
  const imagesById = new Map(loadedImages.map((image) => [image.id, image]));
  for (const image of currentImages) {
    if (!imagesById.has(image.id)) imagesById.set(image.id, image);
  }
  return [...imagesById.values()].sort(
    (left, right) =>
      left.position - right.position || left.id.localeCompare(right.id),
  );
}

function SortablePhotoCard({
  id,
  label,
  index,
  count,
  disabled,
  onMove,
  children,
}) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id, disabled });

  return (
    <article
      className={`overflow-hidden rounded-xl border border-[#e9e7e0] bg-white ${
        isDragging ? "z-10 opacity-70 shadow-lg" : ""
      }`}
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <div className="flex items-center justify-between border-b border-[#eeece6] px-3 py-2">
        <button
          aria-label={`Geser ${label}`}
          className="min-h-9 min-w-9 rounded-lg border border-[#dedbd2] text-lg leading-none text-[#716246] disabled:opacity-50"
          disabled={disabled}
          type="button"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
        <span className="text-[10px] text-[#89877f]">
          Urutan {index + 1} dari {count}
        </span>
        <div className="flex gap-1">
          <button
            aria-label={`Pindahkan ${label} ke urutan sebelumnya`}
            className="min-h-9 min-w-9 rounded-lg border border-[#dedbd2] text-sm disabled:opacity-40"
            disabled={disabled || index === 0}
            onClick={() => onMove(-1)}
            type="button"
          >
            ↑
          </button>
          <button
            aria-label={`Pindahkan ${label} ke urutan berikutnya`}
            className="min-h-9 min-w-9 rounded-lg border border-[#dedbd2] text-sm disabled:opacity-40"
            disabled={disabled || index === count - 1}
            onClick={() => onMove(1)}
            type="button"
          >
            ↓
          </button>
        </div>
      </div>
      {children}
    </article>
  );
}

const PropertyImageManager = forwardRef(function PropertyImageManager(
  { propertyId = null, onBusyChange, onUploadsSettled },
  ref,
) {
  const [images, setImages] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [loadedPropertyId, setLoadedPropertyId] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [managerError, setManagerError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [categoryDrafts, setCategoryDrafts] = useState({});
  const [captionDrafts, setCaptionDrafts] = useState({});
  const imagesRef = useRef([]);
  const pendingFilesRef = useRef([]);
  const activePropertyIdRef = useRef(propertyId);
  const loadSequenceRef = useRef(0);
  const processingPromiseRef = useRef(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const replaceImages = useCallback((nextImages) => {
    imagesRef.current = nextImages;
    setImages(nextImages);
  }, []);

  const replacePendingFiles = useCallback((nextFiles) => {
    pendingFilesRef.current = nextFiles;
    setPendingFiles(nextFiles);
  }, []);

  const setBusy = useCallback(
    (busy) => {
      setIsBusy(busy);
      onBusyChange?.(busy);
    },
    [onBusyChange],
  );

  const refreshImages = useCallback(
    async (targetPropertyId) => {
      if (!targetPropertyId) return false;
      const requestId = ++loadSequenceRef.current;

      try {
        const result = await listPropertyImagesAction(targetPropertyId);
        if (requestId !== loadSequenceRef.current) return false;
        const error = getActionError(
          result,
          "Foto properti tidak dapat dimuat. Silakan coba lagi.",
        );
        if (error) {
          setLoadError({ propertyId: targetPropertyId, message: error });
          return false;
        }

        replaceImages(result.images || []);
        setCategoryDrafts({});
        setCaptionDrafts({});
        setLoadError(null);
        return true;
      } catch {
        if (requestId === loadSequenceRef.current) {
          setLoadError({
            propertyId: targetPropertyId,
            message: "Foto properti tidak dapat dimuat. Silakan coba lagi.",
          });
        }
        return false;
      } finally {
        if (requestId === loadSequenceRef.current) {
          setLoadedPropertyId(targetPropertyId);
        }
      }
    },
    [replaceImages],
  );

  useEffect(() => {
    if (!propertyId) return undefined;

    activePropertyIdRef.current = propertyId;
    const requestId = ++loadSequenceRef.current;
    void listPropertyImagesAction(propertyId)
      .then((result) => {
        if (requestId !== loadSequenceRef.current) return;
        const error = getActionError(
          result,
          "Foto properti tidak dapat dimuat. Silakan coba lagi.",
        );
        if (error) {
          setLoadError({ propertyId, message: error });
          return;
        }

        replaceImages(
          mergeImagesPreservingLocal(imagesRef.current, result.images || []),
        );
        setCategoryDrafts({});
        setCaptionDrafts({});
        setLoadError(null);
      })
      .catch(() => {
        if (requestId === loadSequenceRef.current) {
          setLoadError({
            propertyId,
            message: "Foto properti tidak dapat dimuat. Silakan coba lagi.",
          });
        }
      })
      .finally(() => {
        if (requestId === loadSequenceRef.current) {
          setLoadedPropertyId(propertyId);
        }
      });
    return () => {
      loadSequenceRef.current += 1;
    };
  }, [propertyId, replaceImages]);

  useEffect(
    () => () => {
      pendingFilesRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    },
    [],
  );

  const processQueue = useCallback(
    async (targetPropertyId) => {
      if (!targetPropertyId) {
        return { success: false, failedCount: pendingFilesRef.current.length };
      }
      if (processingPromiseRef.current) {
        return processingPromiseRef.current;
      }

      activePropertyIdRef.current = targetPropertyId;
      const task = (async () => {
        setBusy(true);
        setManagerError("");
        setFeedback("");
        let uploadedCount = 0;

        try {
          while (true) {
            const item = pendingFilesRef.current.find(
              (candidate) => candidate.status === "queued",
            );
            if (!item) break;

            const updatePending = (updates) => {
              replacePendingFiles(
                pendingFilesRef.current.map((candidate) =>
                  candidate.id === item.id
                    ? { ...candidate, ...updates }
                    : candidate,
                ),
              );
            };

            try {
              updatePending({ status: "requesting", error: "" });
              const signedResult = await createPropertyImageUploadAction(
                targetPropertyId,
                { mimeType: item.file.type, size: item.file.size },
              );
              const signedError = getActionError(
                signedResult,
                "Tautan unggah tidak dapat dibuat.",
              );
              if (signedError) throw new Error(signedError);

              updatePending({ status: "uploading" });
              const supabase = createClient();
              const uploadStartedAt = performance.now();
              let uploadError;
              try {
                ({ error: uploadError } = await supabase.storage
                  .from(PROPERTY_IMAGE_BUCKET)
                  .uploadToSignedUrl(
                    signedResult.upload.storageKey,
                    signedResult.upload.token,
                    item.file,
                    { contentType: item.file.type },
                  ));
              } finally {
                if (signedResult.perfTimingEnabled === true) {
                  const durationMs =
                    Math.round((performance.now() - uploadStartedAt) * 10) / 10;
                  console.info(
                    `[PERF] stage=storage.browser_upload duration_ms=${durationMs}`,
                  );
                }
              }
              if (uploadError) {
                throw new Error(
                  "Unggahan gagal. Periksa koneksi lalu coba lagi.",
                );
              }

              updatePending({ status: "confirming" });
              const confirmation = await confirmPropertyImageUploadAction(
                targetPropertyId,
                {
                  storageKey: signedResult.upload.storageKey,
                  category: item.category,
                  caption: item.caption,
                  fileName: item.file.name,
                  mimeType: item.file.type,
                  size: item.file.size,
                },
              );
              const confirmationError = getActionError(
                confirmation,
                "Foto tidak dapat disimpan.",
              );
              if (confirmationError) throw new Error(confirmationError);

              loadSequenceRef.current += 1;
              setLoadedPropertyId(targetPropertyId);
              setLoadError(null);
              const nextImages = [
                ...imagesRef.current.filter(
                  (image) => image.id !== confirmation.image.id,
                ),
                confirmation.image,
              ].sort(
                (left, right) =>
                  left.position - right.position ||
                  left.id.localeCompare(right.id),
              );
              replaceImages(nextImages);
              uploadedCount += 1;
              if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
              replacePendingFiles(
                pendingFilesRef.current.filter(
                  (candidate) => candidate.id !== item.id,
                ),
              );
            } catch (error) {
              updatePending({
                status: "error",
                error:
                  error instanceof Error
                    ? error.message
                    : "Foto tidak dapat diunggah.",
              });
            }
          }
        } finally {
          setBusy(false);
        }

        const failedCount = pendingFilesRef.current.filter(
          (item) => item.status === "error",
        ).length;
        const result = {
          success: pendingFilesRef.current.length === 0,
          failedCount,
          pendingCount: pendingFilesRef.current.length,
        };
        if (failedCount > 0) {
          setFeedback(
            `${uploadedCount} foto berhasil diunggah; ${failedCount} foto gagal. Periksa pesan pada setiap foto.`,
          );
        } else if (uploadedCount > 0) {
          setFeedback(`${uploadedCount} foto berhasil diunggah.`);
        }
        onUploadsSettled?.(result);
        return result;
      })();

      processingPromiseRef.current = task;
      try {
        return await task;
      } finally {
        processingPromiseRef.current = null;
      }
    },
    [onUploadsSettled, replaceImages, replacePendingFiles, setBusy],
  );

  useImperativeHandle(
    ref,
    () => ({
      uploadPending: (targetPropertyId) => processQueue(targetPropertyId),
    }),
    [processQueue],
  );

  function addFiles(fileList) {
    if (isBusy || isLoading) return;
    const files = Array.from(fileList || []);
    let remainingSlots =
      MAX_PROPERTY_IMAGES -
      imagesRef.current.length -
      pendingFilesRef.current.filter((item) => item.occupiesSlot).length;
    const newItems = files.map((file) => {
      let error = "";
      let failureType = "";
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        error = "Format harus JPG, PNG, atau WebP.";
        failureType = "validation";
      } else if (file.size <= 0 || file.size > MAX_PROPERTY_IMAGE_SIZE) {
        error = "Ukuran file maksimal 5 MB.";
        failureType = "validation";
      } else if (remainingSlots <= 0) {
        error = "Maksimal 10 foto untuk setiap properti.";
        failureType = "capacity";
      }

      const occupiesSlot = !error;
      if (occupiesSlot) remainingSlots -= 1;
      return {
        id: window.crypto.randomUUID(),
        file,
        previewUrl: ALLOWED_MIME_TYPES.has(file.type)
          ? URL.createObjectURL(file)
          : null,
        category: "OTHER",
        caption: "",
        status: error ? "error" : "queued",
        error,
        failureType,
        occupiesSlot,
      };
    });

    replacePendingFiles([...pendingFilesRef.current, ...newItems]);
    setManagerError("");
    setFeedback("");
  }

  function movePendingFile(id, direction) {
    const current = pendingFilesRef.current;
    const index = current.findIndex((item) => item.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length || isBusy) {
      return;
    }
    replacePendingFiles(arrayMove(current, index, nextIndex));
  }

  function handlePendingDragEnd(event) {
    const { active, over } = event;
    if (!over || active.id === over.id || isBusy) return;
    const current = pendingFilesRef.current;
    const from = current.findIndex((item) => item.id === active.id);
    const to = current.findIndex((item) => item.id === over.id);
    if (from >= 0 && to >= 0) replacePendingFiles(arrayMove(current, from, to));
  }

  function removePendingFile(id) {
    if (isBusy) return;
    const item = pendingFilesRef.current.find((candidate) => candidate.id === id);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    replacePendingFiles(
      pendingFilesRef.current.filter((candidate) => candidate.id !== id),
    );
  }

  function retryPendingFile(id) {
    if (isBusy) return;
    const item = pendingFilesRef.current.find((candidate) => candidate.id === id);
    if (!item || !item.occupiesSlot) return;
    replacePendingFiles(
      pendingFilesRef.current.map((candidate) =>
        candidate.id === id
          ? { ...candidate, status: "queued", error: "" }
          : candidate,
      ),
    );
    const targetPropertyId = activePropertyIdRef.current;
    if (targetPropertyId) void processQueue(targetPropertyId);
  }

  function moveSavedImage(id, direction) {
    const current = imagesRef.current;
    const index = current.findIndex((image) => image.id === id);
    const nextIndex = index + direction;
    if (
      index < 0 ||
      nextIndex < 0 ||
      nextIndex >= current.length ||
      isBusy ||
      !activePropertyIdRef.current
    ) {
      return;
    }
    void saveImageOrder(arrayMove(current, index, nextIndex));
  }

  async function saveImageOrder(nextImages) {
    const propertyIdForAction = activePropertyIdRef.current;
    if (!propertyIdForAction || isBusy) return;
    const previousImages = imagesRef.current;
    replaceImages(nextImages);
    setBusy(true);
    setManagerError("");
    setFeedback("");
    try {
      const result = await reorderPropertyImagesAction(
        propertyIdForAction,
        nextImages.map((image) => image.id),
      );
      const error = getActionError(result, "Urutan foto tidak dapat disimpan.");
      if (error) throw new Error(error);
      setFeedback("Urutan foto berhasil diperbarui.");
      await refreshImages(propertyIdForAction);
    } catch (error) {
      replaceImages(previousImages);
      setManagerError(
        error instanceof Error
          ? error.message
          : "Urutan foto tidak dapat disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleSavedDragEnd(event) {
    const { active, over } = event;
    if (!over || active.id === over.id || isBusy) return;
    const current = imagesRef.current;
    const from = current.findIndex((image) => image.id === active.id);
    const to = current.findIndex((image) => image.id === over.id);
    if (from >= 0 && to >= 0) void saveImageOrder(arrayMove(current, from, to));
  }

  async function saveImageDetails(image) {
    const propertyIdForAction = activePropertyIdRef.current;
    if (!propertyIdForAction || isBusy) return;
    setBusy(true);
    setManagerError("");
    setFeedback("");
    try {
      const result = await updatePropertyImageDetailsAction(
        propertyIdForAction,
        image.id,
        {
          category: categoryDrafts[image.id] ?? image.category,
          caption: captionDrafts[image.id] ?? image.caption,
        },
      );
      const error = getActionError(result, "Detail foto tidak dapat disimpan.");
      if (error) throw new Error(error);
      setFeedback("Detail foto berhasil disimpan.");
      await refreshImages(propertyIdForAction);
    } catch (error) {
      setManagerError(
        error instanceof Error
          ? error.message
          : "Detail foto tidak dapat disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function setCover(image) {
    const propertyIdForAction = activePropertyIdRef.current;
    if (!propertyIdForAction || isBusy) return;
    setBusy(true);
    setManagerError("");
    setFeedback("");
    try {
      const result = await setPropertyImageCoverAction(
        propertyIdForAction,
        image.id,
      );
      const error = getActionError(result, "Sampul foto tidak dapat diperbarui.");
      if (error) throw new Error(error);
      setFeedback("Sampul properti berhasil diperbarui.");
      await refreshImages(propertyIdForAction);
    } catch (error) {
      setManagerError(
        error instanceof Error
          ? error.message
          : "Sampul foto tidak dapat diperbarui.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteImage(image) {
    const propertyIdForAction = activePropertyIdRef.current;
    if (!propertyIdForAction || isBusy) return;
    if (!window.confirm(`Hapus foto "${getImageLabel(image)}" secara permanen?`)) {
      return;
    }

    setBusy(true);
    setManagerError("");
    setFeedback("");
    try {
      const result = await deletePropertyImageAction(
        propertyIdForAction,
        image.id,
      );
      const error = getActionError(result, "Foto tidak dapat dihapus.");
      if (error) throw new Error(error);
      setFeedback("Foto properti berhasil dihapus.");
      await refreshImages(propertyIdForAction);
    } catch (error) {
      setManagerError(
        error instanceof Error ? error.message : "Foto tidak dapat dihapus.",
      );
    } finally {
      setBusy(false);
    }
  }

  const remainingSlots = Math.max(
    0,
    MAX_PROPERTY_IMAGES -
      images.length -
      pendingFiles.filter((item) => item.occupiesSlot).length,
  );
  const uploadableCount = pendingFiles.filter(
    (item) => item.status === "queued",
  ).length;
  const isLoading = Boolean(propertyId) && loadedPropertyId !== propertyId;
  const visibleLoadError =
    loadError?.propertyId === propertyId ? loadError.message : "";

  return (
    <section className="rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">Foto properti</h3>
          <p className="mt-1 text-[11px] leading-5 text-[#89877f]">
            JPG, PNG, atau WebP · maksimal 5 MB per file · maksimal 10 foto.
          </p>
        </div>
        <span className="rounded-full bg-[#f5f0e7] px-3 py-1.5 text-[10px] font-medium text-[#716246]">
          {images.length + pendingFiles.filter((item) => item.occupiesSlot).length}
          /{MAX_PROPERTY_IMAGES} foto
        </span>
      </div>

      {visibleLoadError && (
        <div
          className="mb-4 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-3.5 py-3 text-xs text-[#94594e]"
          role="alert"
        >
          {visibleLoadError}
          {propertyId && (
            <button
              className="ml-2 font-medium underline underline-offset-2"
              onClick={() => void refreshImages(propertyId)}
              type="button"
            >
              Coba muat ulang
            </button>
          )}
        </div>
      )}
      {managerError && (
        <p
          className="mb-4 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-3.5 py-3 text-xs text-[#94594e]"
          role="alert"
        >
          {managerError}
        </p>
      )}
      {feedback && (
        <p
          className="mb-4 rounded-xl border border-[#d7e5d9] bg-[#f0f6f1] px-3.5 py-3 text-xs text-[#42684c]"
          role="status"
        >
          {feedback}
        </p>
      )}

      <div
        className={`rounded-2xl border border-dashed p-5 text-center transition-colors sm:p-8 ${
          isDraggingFiles
            ? "border-[#9b7e53] bg-[#f5f0e7]"
            : "border-[#d9d6cd] bg-[#fcfbf8]"
        } ${isBusy || isLoading || remainingSlots === 0 ? "opacity-60" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!isBusy && !isLoading && remainingSlots > 0) {
            setIsDraggingFiles(true);
          }
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setIsDraggingFiles(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDraggingFiles(false);
          addFiles(event.dataTransfer.files);
        }}
      >
        <p className="text-sm font-medium">Letakkan foto di sini</p>
        <p className="mt-1 text-xs text-[#89877f]">
          {remainingSlots > 0
            ? `${remainingSlots} slot tersisa`
            : "Batas foto tercapai"}
        </p>
        <label
          className={`mt-4 inline-flex min-h-10 items-center justify-center rounded-full border border-[#dedbd2] px-4 text-xs font-medium ${
            isBusy || isLoading || remainingSlots === 0
              ? "cursor-not-allowed opacity-50"
              : "cursor-pointer hover:bg-white"
          }`}
        >
          Pilih banyak foto
          <input
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="sr-only"
            disabled={isBusy || isLoading || remainingSlots === 0}
            multiple
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
            type="file"
          />
        </label>
      </div>

      {!propertyId && (
        <p className="mt-3 text-[11px] leading-5 text-[#77756d]">
          Properti dan lokasinya disimpan terlebih dahulu. Foto baru akan
          diunggah setelah properti berhasil dibuat.
        </p>
      )}

      {pendingFiles.length > 0 && (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-medium">Foto yang akan diunggah</h4>
            {propertyId && uploadableCount > 0 && (
              <button
                className="min-h-10 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c] disabled:opacity-50"
                disabled={isBusy || isLoading}
                onClick={() => void processQueue(propertyId)}
                type="button"
              >
                Unggah {uploadableCount} foto
              </button>
            )}
          </div>
          <DndContext
            collisionDetection={closestCenter}
            onDragEnd={handlePendingDragEnd}
            sensors={sensors}
          >
            <SortableContext
              items={pendingFiles.map((item) => item.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pendingFiles.map((item, index) => (
                  <SortablePhotoCard
                    count={pendingFiles.length}
                    disabled={isBusy}
                    id={item.id}
                    index={index}
                    key={item.id}
                    label={item.file.name}
                    onMove={(direction) =>
                      movePendingFile(item.id, direction)
                    }
                  >
                    <div className="relative aspect-[4/3] bg-[#eeece6]">
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt={`Pratinjau ${item.file.name}`}
                          className="h-full w-full object-cover"
                          src={item.previewUrl}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center px-4 text-xs text-[#89877f]">
                          Pratinjau tidak tersedia
                        </div>
                      )}
                    </div>
                    <div className="space-y-3 p-3">
                      <p className="truncate text-[10px] text-[#77756d]">
                        {item.file.name}
                      </p>
                      <p
                        className={`text-[10px] font-medium ${
                          item.status === "error"
                            ? "text-[#94594e]"
                            : "text-[#716246]"
                        }`}
                        role={item.status === "error" ? "alert" : "status"}
                      >
                        {item.status === "queued" && "Menunggu unggahan"}
                        {item.status === "requesting" && "Meminta tautan unggah…"}
                        {item.status === "uploading" && "Mengunggah…"}
                        {item.status === "confirming" && "Menyimpan metadata…"}
                        {item.status === "error" && `Gagal: ${item.error}`}
                      </p>
                      {["requesting", "uploading", "confirming"].includes(
                        item.status,
                      ) && (
                        <div
                          aria-label={`Progres ${item.file.name}`}
                          className="h-1.5 overflow-hidden rounded-full bg-[#eeece6]"
                          role="progressbar"
                        >
                          <div className="h-full w-2/3 animate-pulse rounded-full bg-[#9b7e53]" />
                        </div>
                      )}
                      <label className="block text-[10px] font-medium text-[#77756d]">
                        Kategori
                        <select
                          className={INPUT_CLASS}
                          disabled={isBusy}
                          onChange={(event) =>
                            replacePendingFiles(
                              pendingFilesRef.current.map((candidate) =>
                                candidate.id === item.id
                                  ? { ...candidate, category: event.target.value }
                                  : candidate,
                              ),
                            )
                          }
                          value={item.category}
                        >
                          {CATEGORIES.map((category) => (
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
                          disabled={isBusy}
                          maxLength={200}
                          onChange={(event) =>
                            replacePendingFiles(
                              pendingFilesRef.current.map((candidate) =>
                                candidate.id === item.id
                                  ? { ...candidate, caption: event.target.value }
                                  : candidate,
                              ),
                            )
                          }
                          value={item.caption}
                        />
                      </label>
                      <div className="flex justify-end gap-2">
                        {item.status === "error" && item.occupiesSlot && propertyId && (
                          <button
                            className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-[10px] font-medium"
                            disabled={isBusy}
                            onClick={() => retryPendingFile(item.id)}
                            type="button"
                          >
                            Coba lagi
                          </button>
                        )}
                        <button
                          className="min-h-9 rounded-full px-3 text-[10px] font-medium text-[#94594e] hover:bg-[#f4e8e5]"
                          disabled={isBusy}
                          onClick={() => removePendingFile(item.id)}
                          type="button"
                        >
                          Hapus pilihan
                        </button>
                      </div>
                    </div>
                  </SortablePhotoCard>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      {isLoading ? (
        <p className="mt-6 text-center text-xs text-[#89877f]" role="status">
          Memuat foto tersimpan…
        </p>
      ) : (
        <div className="mt-6 border-t border-[#eeece6] pt-5">
          <div className="mb-3">
            <h4 className="text-xs font-medium">Galeri tersimpan</h4>
            <p className="mt-1 text-[10px] text-[#89877f]">
              {images.length} foto · perubahan urutan dan sampul disimpan ke database.
            </p>
          </div>
          {images.length === 0 ? (
            <p className="rounded-xl bg-[#fcfbf8] px-4 py-8 text-center text-xs text-[#89877f]">
              Belum ada foto tersimpan.
            </p>
          ) : (
            <DndContext
              collisionDetection={closestCenter}
              onDragEnd={handleSavedDragEnd}
              sensors={sensors}
            >
              <SortableContext
                items={images.map((image) => image.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {images.map((image, index) => (
                    <SortablePhotoCard
                      count={images.length}
                      disabled={isBusy}
                      id={image.id}
                      index={index}
                      key={image.id}
                      label={getImageLabel(image)}
                      onMove={(direction) =>
                        moveSavedImage(image.id, direction)
                      }
                    >
                      <div className="relative aspect-[4/3] bg-[#eeece6]">
                        {image.isCover && (
                          <span className="absolute left-2 top-2 z-10 rounded-full bg-white/95 px-2.5 py-1 text-[9px] font-medium text-[#716246]">
                            Foto sampul
                          </span>
                        )}
                        <span className="absolute right-2 top-2 z-10 rounded-full bg-white/95 px-2.5 py-1 text-[9px] font-medium text-[#42684c]">
                          Tersimpan
                        </span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={image.caption || image.fileName}
                          className="h-full w-full object-cover"
                          src={image.url}
                        />
                      </div>
                      <div className="space-y-3 p-3">
                        <p className="truncate text-[10px] text-[#77756d]">
                          {image.fileName}
                        </p>
                        <label className="block text-[10px] font-medium text-[#77756d]">
                          Kategori
                          <select
                            className={INPUT_CLASS}
                            disabled={isBusy}
                            onChange={(event) =>
                              setCategoryDrafts((current) => ({
                                ...current,
                                [image.id]: event.target.value,
                              }))
                            }
                            value={categoryDrafts[image.id] ?? image.category}
                          >
                            {CATEGORIES.map((category) => (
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
                            disabled={isBusy}
                            maxLength={200}
                            onChange={(event) =>
                              setCaptionDrafts((current) => ({
                                ...current,
                                [image.id]: event.target.value,
                              }))
                            }
                            value={captionDrafts[image.id] ?? image.caption}
                          />
                        </label>
                        <div className="flex flex-wrap justify-between gap-2">
                          <button
                            className="min-h-9 rounded-full border border-[#dedbd2] px-3 text-[10px] font-medium disabled:opacity-50"
                            disabled={isBusy}
                            onClick={() => void saveImageDetails(image)}
                            type="button"
                          >
                            Simpan detail
                          </button>
                          {!image.isCover && (
                            <button
                              className="min-h-9 rounded-full bg-[#f3efe8] px-3 text-[10px] font-medium text-[#716246] disabled:opacity-50"
                              disabled={isBusy}
                              onClick={() => void setCover(image)}
                              type="button"
                            >
                              Jadikan sampul
                            </button>
                          )}
                          <button
                            className="min-h-9 rounded-full px-3 text-[10px] font-medium text-[#94594e] hover:bg-[#f4e8e5] disabled:opacity-50"
                            disabled={isBusy}
                            onClick={() => void deleteImage(image)}
                            type="button"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </SortablePhotoCard>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      )}
    </section>
  );
});

export default PropertyImageManager;
