"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import AdminIcon from "../admin/components/admin-icon";
import ImageViewer, { ImageViewerButton } from "../component/ImageViewer";
import { getPropertyTypeLabel } from "../../lib/property-types";
import { buildWhatsAppUrl, openWhatsApp } from "../../lib/whatsapp";

const CONTACTED_KEY_PREFIX = "huniya-search-contacted:";
const SEARCH_SCROLL_KEY = "huniya-home-search-scroll";
const PEEK_KEY = "huniya-search-swipe-peek-shown";
const CONTACTED_EVENT = "huniya-search-contacted-change";
const PEEK_EVENT = "huniya-search-swipe-peek-change";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const SWIPE_THRESHOLD = 0.35;
const MAX_SWIPE_DISTANCE = 0.4;

function subscribeToContacted(onChange) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CONTACTED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CONTACTED_EVENT, onChange);
  };
}

function getContactedSnapshot(propertyId) {
  try {
    return (
      window.localStorage.getItem(`${CONTACTED_KEY_PREFIX}${propertyId}`) ===
      "1"
    );
  } catch {
    return false;
  }
}

function subscribeToPeek(onChange) {
  window.addEventListener("storage", onChange);
  window.addEventListener(PEEK_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PEEK_EVENT, onChange);
  };
}

function getPeekSnapshot() {
  try {
    return window.localStorage.getItem(PEEK_KEY) === "1";
  } catch {
    return true;
  }
}

function subscribeToReducedMotion(onChange) {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function markPeekShown() {
  try {
    window.localStorage.setItem(PEEK_KEY, "1");
  } catch {}
  window.dispatchEvent(new Event(PEEK_EVENT));
}

function getCompactAddress(property) {
  const normalize = (value) => value.trim().toLocaleLowerCase("id-ID");
  const knownLocations = new Set(
    [property.name, property.subdistrict, property.district, property.city]
      .filter(Boolean)
      .map(normalize),
  );
  const road = (property.fullAddress || "")
    .split(",")
    .map((part) => part.trim())
    .find((part) => {
      const normalized = normalize(part);
      return (
        normalized &&
        !knownLocations.has(normalized) &&
        !/^(kecamatan|kelurahan|desa|kota|kabupaten|provinsi|indonesia)\b/i.test(
          part,
        ) &&
        !/\b\d{5}\b/.test(part)
      );
    });

  const parts = [road, property.district, property.city].filter(Boolean);
  return parts.filter(
    (part, index) =>
      parts.findIndex(
        (candidate) => normalize(candidate) === normalize(part),
      ) === index,
  );
}

function SearchResultCard({
  property,
  formattedPrice,
  initialPeek = false,
  returnTo = "/home",
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isSwipeReady, setIsSwipeReady] = useState(false);
  const [isContactedInMemory, setIsContactedInMemory] = useState(false);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const isContactedInStorage = useSyncExternalStore(
    useCallback(
      (onChange) => subscribeToContacted(onChange),
      [],
    ),
    useCallback(() => getContactedSnapshot(property.id), [property.id]),
    () => false,
  );
  const hasShownPeek = useSyncExternalStore(
    subscribeToPeek,
    getPeekSnapshot,
    () => true,
  );
  const prefersReducedMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotionSnapshot,
    () => true,
  );
  const isContacted = isContactedInStorage || isContactedInMemory;
  const offsetRef = useRef(0);
  const gestureRef = useRef(null);
  const imageViewerTriggerRef = useRef(null);
  const suppressClickRef = useRef(false);
  const toastTimerRef = useRef(null);
  const clickResetTimerRef = useRef(null);

  const updateOffset = useCallback((nextOffset) => {
    offsetRef.current = nextOffset;
    setOffsetX(nextOffset);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(clickResetTimerRef.current);
    },
    [],
  );

  function markContacted(targetProperty) {
    try {
      window.localStorage.setItem(
        `${CONTACTED_KEY_PREFIX}${targetProperty.id}`,
        "1",
      );
    } catch {}

    setIsContactedInMemory(true);
    window.dispatchEvent(new Event(CONTACTED_EVENT));
  }

  function handleContactViaWhatsApp(
    targetProperty,
    { fromGesture = false } = {},
  ) {
    const url = buildWhatsAppUrl(targetProperty);
    if (!url) {
      showToast("Nomor WhatsApp pemilik belum tersedia");
      return false;
    }

    if (fromGesture) markContacted(targetProperty);

    const result = openWhatsApp(targetProperty, { fromGesture });
    if (!result.ok) {
      showToast("Nomor WhatsApp pemilik belum tersedia");
      return false;
    }

    if (!fromGesture) markContacted(targetProperty);
    return true;
  }

  function showToast(message) {
    setToastMessage(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(
      () => setToastMessage(""),
      2600,
    );
  }

  function handlePointerDown(event) {
    if (
      !event.isPrimary ||
      (event.pointerType === "mouse" && event.button !== 0)
    ) {
      return;
    }

    if (initialPeek && !hasShownPeek && !prefersReducedMotion) {
      markPeekShown();
    }
    gestureRef.current = {
      axis: null,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: event.currentTarget.getBoundingClientRect().width,
    };
    setIsSwipeReady(false);
    if (offsetRef.current !== 0) updateOffset(0);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;
    if (gesture.axis === null) {
      if (Math.hypot(deltaX, deltaY) <= 8) return;
      gesture.axis =
        Math.abs(deltaX) > Math.abs(deltaY) ? "horizontal" : "vertical";
      if (gesture.axis === "horizontal") setIsDragging(true);
    }

    if (gesture.axis !== "horizontal") return;
    suppressClickRef.current = true;
    const maxDistance = gesture.width * MAX_SWIPE_DISTANCE;
    const resistedDistance =
      deltaX > maxDistance
        ? maxDistance + (deltaX - maxDistance) * 0.16
        : deltaX;
    const nextOffset = Math.max(0, Math.min(maxDistance, resistedDistance));
    updateOffset(nextOffset);
    setIsSwipeReady(nextOffset >= gesture.width * SWIPE_THRESHOLD);
  }

  function suppressNextClick() {
    if (!suppressClickRef.current) return;
    window.clearTimeout(clickResetTimerRef.current);
    clickResetTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 500);
  }

  function handlePointerUp(event) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    setIsDragging(false);

    const shouldContact =
      gesture.axis === "horizontal" &&
      offsetRef.current >= gesture.width * SWIPE_THRESHOLD;
    setIsSwipeReady(false);

    if (shouldContact) {
      if (handleContactViaWhatsApp(property, { fromGesture: true })) {
        suppressNextClick();
        return;
      }
    }

    if (gesture.axis === "horizontal") suppressNextClick();
    updateOffset(0);
  }

  function handlePointerCancel(event) {
    if (gestureRef.current?.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    setIsDragging(false);
    setIsSwipeReady(false);
    updateOffset(0);
    suppressNextClick();
  }

  function handleClickCapture(event) {
    if (
      event.target instanceof Element &&
      event.target.closest("[data-image-viewer-trigger], [data-image-viewer]")
    ) {
      return;
    }

    if (!suppressClickRef.current) {
      try {
        window.sessionStorage.setItem(SEARCH_SCROLL_KEY, String(window.scrollY));
      } catch {}
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    suppressClickRef.current = false;
    window.clearTimeout(clickResetTimerRef.current);
  }

  function handlePeekAnimationEnd(event) {
    if (event.target === event.currentTarget) markPeekShown();
  }

  function handleWhatsAppButton(event) {
    event.preventDefault();
    event.stopPropagation();
    handleContactViaWhatsApp(property);
  }

  const addressParts = getCompactAddress(property);
  const photos =
    Array.isArray(property.images) && property.images.length > 0
      ? property.images
      : property.coverUrl
        ? [{ id: `cover-${property.id}`, url: property.coverUrl }]
        : [];
  const visibleFacilities = property.facilities.slice(0, 3);
  const remainingFacilities =
    property.facilities.length - visibleFacilities.length;
  const revealProgress = Math.min(offsetX / 120, 1);
  const transition = prefersReducedMotion
    ? "transform 80ms ease-out"
    : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)";
  const shouldPeek =
    initialPeek && !hasShownPeek && !prefersReducedMotion;
  const detailsHref = `/properties/${encodeURIComponent(property.id)}?returnTo=${encodeURIComponent(returnTo)}`;
  const closeImageViewer = useCallback(
    () => setIsImageViewerOpen(false),
    [],
  );

  return (
    <li
      className="relative touch-pan-y overflow-hidden rounded-2xl bg-[#25D366]"
      data-search-card
      draggable={false}
      style={{ WebkitTouchCallout: "none" }}
    >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center px-5 text-white"
        >
          <span
            className="inline-flex items-center gap-2 font-medium"
            style={{
              opacity: revealProgress,
              transform: `scale(${isSwipeReady ? 1.12 : 0.92 + revealProgress * 0.08})`,
            }}
          >
            <AdminIcon className="h-5 w-5" name="whatsapp" />
            WhatsApp
          </span>
        </div>

        <div
          className={`relative z-10 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm ${
            shouldPeek ? "search-card-peek" : ""
          } ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
          onAnimationEnd={handlePeekAnimationEnd}
          onClickCapture={handleClickCapture}
          onPointerCancel={handlePointerCancel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            transform: `translate3d(${offsetX}px, 0, 0)`,
            transition: isDragging ? "none" : transition,
            touchAction: "pan-y",
            WebkitTouchCallout: "none",
          }}
        >
          <div className="relative aspect-[4/3] w-full bg-stone-100">
            <Link
              aria-label={`Lihat detail ${property.name}`}
              className="absolute inset-0 block touch-pan-y"
              draggable={false}
              href={detailsHref}
            >
              {photos[0]?.url ? (
                <Image
                  alt={`Foto ${property.name}`}
                  className="object-cover"
                  draggable={false}
                  fill
                  loading={initialPeek ? "eager" : "lazy"}
                  priority={initialPeek}
                  sizes="(max-width: 512px) calc(100vw - 32px), 480px"
                  src={photos[0].url}
                  unoptimized
                />
              ) : (
                <div
                  aria-label="Foto belum tersedia"
                  className="flex h-full items-center justify-center text-sm text-stone-500"
                  role="img"
                >
                  Foto belum tersedia
                </div>
              )}
              {property.propertyType && (
                <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-stone-800 shadow-sm">
                  {getPropertyTypeLabel(property.propertyType)}
                </span>
              )}
              <span className="absolute right-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-stone-800 shadow-sm">
                {property.distanceKm.toFixed(1)} km
              </span>
            </Link>
            {photos.length > 0 && (
              <ImageViewerButton
                buttonRef={imageViewerTriggerRef}
                className="absolute bottom-3 right-3 z-20"
                count={photos.length}
                onClick={() => setIsImageViewerOpen(true)}
                title={property.name}
              />
            )}
          </div>
          <Link
            className="block p-4 pb-16"
            draggable={false}
            href={detailsHref}
          >
            <h3 className="text-lg font-semibold">{property.name}</h3>
            {isContacted && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#e7f0e9] px-2 py-1 text-[10px] font-medium text-[#42684c]">
                <AdminIcon className="h-3 w-3" name="check" />
                Dihubungi
              </span>
            )}
            {addressParts.length > 0 && (
              <p className="mt-1 truncate text-xs leading-5 text-stone-500">
                {addressParts.join(", ")}
              </p>
            )}
            <p className="mt-2 font-semibold">
              {formattedPrice}
              <span className="font-normal text-stone-600"> / bulan</span>
            </p>
            {property.facilities.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {visibleFacilities.map((facility) => (
                  <span
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[11px] leading-none text-stone-600"
                    key={facility.id}
                  >
                    {facility.icon && (
                      <AdminIcon
                        className="h-3 w-3 shrink-0"
                        name={facility.icon}
                      />
                    )}
                    <span className="truncate">{facility.name}</span>
                  </span>
                ))}
                {remainingFacilities > 0 && (
                  <span className="inline-flex items-center rounded-full border border-stone-200 px-2 py-1 text-[11px] leading-none text-stone-500">
                    +{remainingFacilities} lagi
                  </span>
                )}
              </div>
            )}
          </Link>
          {isImageViewerOpen && (
            <ImageViewer
              images={photos}
              onClose={closeImageViewer}
              returnFocusRef={imageViewerTriggerRef}
              title={property.name}
            />
          )}
        </div>

        <button
          aria-label={`WhatsApp ${property.name}`}
          className="absolute bottom-3 right-3 z-20 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-3 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#20bc5b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#128c43]"
          onClick={handleWhatsAppButton}
          type="button"
        >
          <AdminIcon className="h-4 w-4" name="whatsapp" />
          Chat via WhatsApp
        </button>

        {toastMessage && (
          <div
            aria-live="polite"
            className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-stone-900 px-4 py-2.5 text-sm text-white shadow-lg"
            role="status"
          >
            {toastMessage}
          </div>
        )}
    </li>
  );
}

export default SearchResultCard;
