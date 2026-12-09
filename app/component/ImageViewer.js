"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import gsap from "gsap";

export function ImageViewerButton({
  title,
  count,
  currentIndex = 0,
  buttonRef,
  className = "",
  onClick,
}) {
  const position = count > 1 ? `${currentIndex + 1}/${count}` : "";

  return (
    <button
      aria-label={
        count > 1
          ? `Lihat foto ${currentIndex + 1} dari ${count} untuk ${title}`
          : `Lihat foto ${title}`
      }
      className={`image-viewer-glass inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center gap-2 rounded-full border px-3 text-white shadow-lg transition-transform active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${className}`}
      data-image-viewer-trigger
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(event);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      ref={buttonRef}
      type="button"
    >
      <svg
        aria-hidden="true"
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 20 20"
      >
        <path
          d="M7.5 3.75H4.25a.5.5 0 0 0-.5.5V7.5m8.75-3.75h3.25a.5.5 0 0 1 .5.5V7.5m0 5v3.25a.5.5 0 0 1-.5.5H12.5m-5 0H4.25a.5.5 0 0 1-.5-.5V12.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.6"
        />
      </svg>
      <span className="text-xs font-medium">Lihat foto</span>
      {position && (
        <span aria-hidden="true" className="text-[10px] tabular-nums opacity-90">
          {position}
        </span>
      )}
    </button>
  );
}

function getPhotoUrl(photo) {
  return typeof photo === "string" ? photo : photo?.url;
}

export default function ImageViewer({
  images,
  title,
  initialIndex = 0,
  onClose,
  returnFocusRef,
}) {
  const photos = useMemo(
    () =>
      Array.isArray(images)
        ? images
            .map((photo) => ({
              url: getPhotoUrl(photo),
              key: photo?.id ?? getPhotoUrl(photo),
            }))
            .filter(({ url }) => typeof url === "string" && url.length > 0)
        : [],
    [images],
  );
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(initialIndex, 0), Math.max(photos.length - 1, 0)),
  );
  const rootRef = useRef(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const trackRef = useRef(null);
  const swipeRef = useRef(null);
  const initialIndexRef = useRef(currentIndex);
  const currentIndexRef = useRef(currentIndex);

  const goToIndex = useCallback(
    (index) => {
      const nextIndex = Math.max(0, Math.min(photos.length - 1, index));
      currentIndexRef.current = nextIndex;
      const track = trackRef.current;
      if (track) {
        track.scrollTo({
          left: nextIndex * track.clientWidth,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth",
        });
      }
      setCurrentIndex(nextIndex);
    },
    [photos.length],
  );

  useLayoutEffect(() => {
    const root = rootRef.current;
    const dialog = dialogRef.current;
    if (!root || !dialog) return undefined;

    const body = document.body;
    const scrollY = window.scrollY;
    const previousBodyStyles = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    };
    const previousFocus = document.activeElement;
    const focusReturnTarget = returnFocusRef?.current;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";

    const context = gsap.context(() => {
      gsap.fromTo(
        root,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: reducedMotion ? 0 : 0.2, ease: "power1.out" },
      );
      gsap.fromTo(
        dialog,
        { autoAlpha: 0, scale: reducedMotion ? 1 : 0.97 },
        {
          autoAlpha: 1,
          scale: 1,
          duration: reducedMotion ? 0 : 0.24,
          ease: "power2.out",
        },
      );
    }, root);

    const track = trackRef.current;
    if (track) track.scrollLeft = initialIndexRef.current * track.clientWidth;
    closeButtonRef.current?.focus({ preventScroll: true });

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goToIndex(currentIndexRef.current - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goToIndex(currentIndexRef.current + 1);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      context.revert();
      body.style.overflow = previousBodyStyles.overflow;
      body.style.position = previousBodyStyles.position;
      body.style.top = previousBodyStyles.top;
      body.style.left = previousBodyStyles.left;
      body.style.right = previousBodyStyles.right;
      body.style.width = previousBodyStyles.width;
      window.scrollTo(0, scrollY);

      const focusTarget = focusReturnTarget ?? previousFocus;
      if (focusTarget instanceof HTMLElement && focusTarget.isConnected) {
        focusTarget.focus({ preventScroll: true });
      }
    };
  }, [goToIndex, onClose, returnFocusRef]);

  useLayoutEffect(() => {
    if (photos.length === 0) return;

    for (const index of [currentIndex - 1, currentIndex + 1]) {
      const url = photos[index]?.url;
      if (url) {
        const image = new window.Image();
        image.src = url;
      }
    }
  }, [currentIndex, photos]);

  function handleTrackScroll(event) {
    const track = event.currentTarget;
    if (track.clientWidth === 0) return;
    const nextIndex = Math.round(track.scrollLeft / track.clientWidth);
    if (currentIndexRef.current !== nextIndex) {
      currentIndexRef.current = nextIndex;
      setCurrentIndex(nextIndex);
    }
  }

  function handleStagePointerDown(event) {
    if (event.target instanceof Element && event.target.closest("button")) {
      return;
    }
    swipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
  }

  function handleStagePointerUp(event) {
    const gesture = swipeRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    swipeRef.current = null;
    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;
    if (deltaY > 90 && Math.abs(deltaY) > Math.abs(deltaX)) onClose();
  }

  function stopPointerPropagation(event) {
    event.stopPropagation();
  }

  function handleBackdropClick(event) {
    event.stopPropagation();
    if (event.target === event.currentTarget) onClose();
  }

  if (photos.length === 0 || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="image-viewer-backdrop fixed inset-0 z-[100] flex items-center justify-center"
      data-image-viewer
      onClick={handleBackdropClick}
      onPointerCancel={stopPointerPropagation}
      onPointerDown={stopPointerPropagation}
      onPointerMove={stopPointerPropagation}
      onPointerUp={stopPointerPropagation}
      ref={rootRef}
    >
      <section
        aria-label={`Foto ${title}`}
        aria-modal="true"
        className="relative flex h-[100dvh] w-full max-w-6xl flex-col items-center justify-center sm:h-[min(90vh,900px)]"
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <button
          aria-label="Tutup foto"
          className="image-viewer-glass absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-30 inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-full border text-white shadow-lg transition-transform active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-6 sm:top-4"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          ref={closeButtonRef}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 20 20"
          >
            <path
              d="m5 5 10 10M15 5 5 15"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.7"
            />
          </svg>
        </button>

        <div
          className="relative flex min-h-0 w-full flex-1 items-center justify-center touch-pan-x"
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
        >
          <div
            className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
            onScroll={handleTrackScroll}
            ref={trackRef}
          >
            {photos.map((photo, index) => (
              <div
                className="relative flex h-full w-full shrink-0 snap-center items-center justify-center px-3 sm:px-16"
                key={`${photo.key}-${index}`}
              >
                <Image
                  alt={`${title}, foto ${index + 1} dari ${photos.length}`}
                  className="object-contain"
                  draggable={false}
                  fill
                  loading={index === 0 ? "eager" : "lazy"}
                  sizes="100vw"
                  src={photo.url}
                  unoptimized
                />
              </div>
            ))}
          </div>

          {photos.length > 1 && (
            <>
              <button
                aria-label="Foto sebelumnya"
                className="image-viewer-glass absolute left-3 top-1/2 z-20 hidden min-h-11 min-w-11 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border text-white shadow-lg transition-transform active:scale-[0.96] sm:inline-flex sm:left-5"
                disabled={currentIndex === 0}
                onClick={(event) => {
                  event.stopPropagation();
                  goToIndex(currentIndex - 1);
                }}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 20 20"
                >
                  <path
                    d="m12.5 4.5-5 5.5 5 5.5"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
              </button>
              <button
                aria-label="Foto berikutnya"
                className="image-viewer-glass absolute right-3 top-1/2 z-20 hidden min-h-11 min-w-11 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border text-white shadow-lg transition-transform active:scale-[0.96] sm:inline-flex sm:right-5"
                disabled={currentIndex === photos.length - 1}
                onClick={(event) => {
                  event.stopPropagation();
                  goToIndex(currentIndex + 1);
                }}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 20 20"
                >
                  <path
                    d="m7.5 4.5 5 5.5-5 5.5"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
              </button>
            </>
          )}
        </div>

        <div className="image-viewer-glass mb-5 rounded-full border px-3 py-1.5 text-xs font-medium text-white sm:mb-3">
          {currentIndex + 1} / {photos.length}
        </div>
      </section>
    </div>,
    document.body,
  );
}
