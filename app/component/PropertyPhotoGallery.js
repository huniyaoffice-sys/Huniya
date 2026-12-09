"use client";

import Image from "next/image";
import { useCallback, useMemo, useRef, useState } from "react";
import ImageViewer, { ImageViewerButton } from "./ImageViewer";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export default function PropertyPhotoGallery({ images, propertyName }) {
  const photos = useMemo(
    () =>
      Array.isArray(images)
        ? images.filter(
            (photo) => typeof photo?.url === "string" && photo.url.length > 0,
          )
        : [],
    [images],
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewerIndex, setViewerIndex] = useState(null);
  const trackRef = useRef(null);
  const viewerTriggerRef = useRef(null);

  const openViewer = useCallback((index, event) => {
    if (event?.currentTarget) viewerTriggerRef.current = event.currentTarget;
    setViewerIndex(index);
  }, []);
  const closeViewer = useCallback(() => setViewerIndex(null), []);

  function handleTrackScroll(event) {
    const track = event.currentTarget;
    if (track.clientWidth === 0) return;
    const nextIndex = Math.round(track.scrollLeft / track.clientWidth);
    setCurrentIndex((current) =>
      current === nextIndex ? current : nextIndex,
    );
  }

  function selectThumbnail(index) {
    const track = trackRef.current;
    if (track) {
      track.scrollTo({
        left: index * track.clientWidth,
        behavior: window.matchMedia(REDUCED_MOTION_QUERY).matches
          ? "auto"
          : "smooth",
      });
    }
    setCurrentIndex(index);
  }

  if (photos.length === 0) {
    return (
      <div
        aria-label="Foto belum tersedia"
        className="flex aspect-[4/3] items-center justify-center bg-stone-100 text-sm text-stone-500"
        role="img"
      >
        Foto belum tersedia
      </div>
    );
  }

  return (
    <section aria-label={`Galeri foto ${propertyName}`}>
      <div className="relative overflow-hidden bg-stone-100">
        <div
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain touch-pan-x"
          onScroll={handleTrackScroll}
          ref={trackRef}
        >
          {photos.map((photo, index) => (
            <button
              aria-label={`Buka foto ${index + 1} dari ${photos.length}`}
              className="relative aspect-[4/3] w-full shrink-0 snap-center touch-manipulation"
              key={`${photo.id ?? photo.url}-${index}`}
              onClick={(event) => openViewer(index, event)}
              type="button"
            >
              <Image
                alt={`Foto ${propertyName}, ${index + 1} dari ${photos.length}`}
                className="object-cover"
                draggable={false}
                fill
                loading={index === 0 ? "eager" : "lazy"}
                priority={index === 0}
                sizes="(max-width: 768px) calc(100vw - 32px), 736px"
                src={photo.url}
                unoptimized
              />
            </button>
          ))}
        </div>

        {photos.length > 1 && (
          <div
            aria-live="polite"
            className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white"
          >
            {currentIndex + 1} / {photos.length}
          </div>
        )}

        <ImageViewerButton
          buttonRef={viewerTriggerRef}
          className="absolute bottom-3 right-3 z-20"
          count={photos.length}
          currentIndex={currentIndex}
          onClick={() => setViewerIndex(currentIndex)}
          title={propertyName}
        />
      </div>

      {photos.length > 1 && (
        <div
          aria-label="Pilih foto"
          className="mt-3 flex gap-2 overflow-x-auto pb-1"
          role="group"
        >
          {photos.map((photo, index) => (
            <button
              aria-label={`Tampilkan foto ${index + 1}`}
              aria-pressed={currentIndex === index}
              className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                currentIndex === index
                  ? "border-stone-900"
                  : "border-transparent"
              }`}
              key={`${photo.id ?? photo.url}-thumbnail`}
              onClick={() => selectThumbnail(index)}
              type="button"
            >
              <Image
                alt=""
                className="object-cover"
                fill
                loading="lazy"
                sizes="80px"
                src={photo.url}
                unoptimized
              />
            </button>
          ))}
        </div>
      )}

      {viewerIndex !== null && (
        <ImageViewer
          images={photos}
          initialIndex={viewerIndex}
          onClose={closeViewer}
          returnFocusRef={viewerTriggerRef}
          title={propertyName}
        />
      )}
    </section>
  );
}
