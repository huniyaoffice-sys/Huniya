"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  loadPublicPropertyPhotos,
  subscribeToPropertyPhotos,
} from "../admin/lib/mock-property-photos";
import {
  buildOwnerWhatsAppUrl,
  getPublicOwnerForListing,
  subscribeToMockOwners,
} from "../admin/lib/mock-owners";
import ShowCard from "./showcard";

const SWIPE_THRESHOLD = 90;
const OWNER_WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_OWNER_WHATSAPP_NUMBER;
const PROPERTY = {
  name: "Kost Exclusive Mampang 19A",
  address: "Jl. Tegal Parang Selatan I No. 19a",
  cityDistrict: "Mampang, Jakarta Selatan",
  monthlyPrice: 3500000,
};

function Page() {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [propertyPhotos, setPropertyPhotos] = useState([]);
  const [photoError, setPhotoError] = useState("");
  const [assignedOwner, setAssignedOwner] = useState(null);
  const [ownerError, setOwnerError] = useState("");
  const dragStartX = useRef(null);
  const offsetXRef = useRef(0);
  const hasDragged = useRef(false);

  useEffect(() => {
    let active = true;
    let currentUrls = [];

    async function refreshPhotos() {
      try {
        const records = await loadPublicPropertyPhotos(PROPERTY);
        if (!active) return;
        const photos = records.map((photo) => ({
          ...photo,
          url: URL.createObjectURL(photo.blob),
        }));
        currentUrls.forEach((url) => URL.revokeObjectURL(url));
        currentUrls = photos.map((photo) => photo.url);
        setPropertyPhotos(photos);
        setPhotoError("");
      } catch {
        if (active) {
          setPropertyPhotos([]);
          setPhotoError("Galeri foto tidak dapat dimuat.");
        }
      }
    }

    refreshPhotos();
    const unsubscribe = subscribeToPropertyPhotos(refreshPhotos);
    return () => {
      active = false;
      unsubscribe();
      currentUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    function refreshOwner() {
      try {
        setAssignedOwner(getPublicOwnerForListing(PROPERTY));
        setOwnerError("");
      } catch {
        setAssignedOwner(null);
        setOwnerError("Owner contact information could not be loaded.");
      }
    }

    refreshOwner();
    const unsubscribe = subscribeToMockOwners(refreshOwner);
    return () => {
      unsubscribe();
    };
  }, []);

  function startDrag(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragStartX.current = event.clientX;
    hasDragged.current = false;
    setIsDragging(true);
    setMessage("");
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event) {
    if (dragStartX.current === null) return;
    const nextOffset = event.clientX - dragStartX.current;
    if (Math.abs(nextOffset) > 8) hasDragged.current = true;
    offsetXRef.current = nextOffset;
    setOffsetX(nextOffset);
  }

  function finishDrag() {
    if (dragStartX.current === null) return;

    const swipeDistance = offsetXRef.current;
    dragStartX.current = null;
    setIsDragging(false);

    if (swipeDistance <= -SWIPE_THRESHOLD) {
      offsetXRef.current = -window.innerWidth;
      setOffsetX(offsetXRef.current);
      window.setTimeout(() => setIsDismissed(true), 220);
      return;
    }

    if (swipeDistance >= SWIPE_THRESHOLD) {
      openOwnerChat();
      return;
    }

    offsetXRef.current = 0;
    setOffsetX(0);
  }

  function openOwnerChat() {
    if (assignedOwner?.contactStatus === "INACTIVE") {
      setMessage("This owner's contact is currently inactive.");
      return;
    }
    const whatsappNumber = assignedOwner
      ? assignedOwner.whatsappNumber
      : OWNER_WHATSAPP_NUMBER;
    if (!whatsappNumber) {
      setMessage("The owner's WhatsApp number has not been configured.");
      return;
    }

    try {
      window.open(
        buildOwnerWhatsAppUrl({ whatsappNumber }, PROPERTY.name),
        "_blank",
        "noopener,noreferrer",
      );
    } catch {
      setMessage(
        "The owner's WhatsApp number is invalid.",
      );
    }
  }

  function skipCard() {
    offsetXRef.current = -window.innerWidth;
    setOffsetX(offsetXRef.current);
    window.setTimeout(() => setIsDismissed(true), 220);
  }

  function restoreCard() {
    offsetXRef.current = 0;
    setOffsetX(0);
    setIsDismissed(false);
    setMessage("");
  }

  const swipeLabel =
    offsetX > 24 ? "CHAT WITH OWNER ↗" : offsetX < -24 ? "SKIP" : "";
  const rotation = isDragging ? offsetX / 28 : offsetX === 0 ? 0 : -5;
  const coverPhoto =
    propertyPhotos.find((photo) => photo.isCover) || propertyPhotos[0];
  const publicProperty = {
    ...PROPERTY,
    ownerName:
      assignedOwner?.contactStatus === "ACTIVE"
        ? assignedOwner.name
        : "Not specified",
  };

  return (
    <main className="relative min-h-[100dvh] overflow-hidden bg-white px-5 pb-8 pt-8 font-display text-black sm:pt-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-36 -top-32 h-[28rem] w-[28rem] rounded-full border border-gray-100"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-16 h-[24rem] w-[24rem] rounded-full border border-gray-100"
      />

      <header className="relative z-10 mx-auto flex max-w-md items-end justify-between">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.3em] text-gray-500">
            Find your next home
          </p>
          <h1 className="mt-1 text-4xl leading-none tracking-tight">HUNIYA</h1>
        </div>
        <span className="pb-1 font-sans text-xs text-gray-500">01 / 01</span>
      </header>

      <section className="relative z-10 mx-auto mt-7 max-w-md">
        <p className="mb-3 text-center font-sans text-[11px] uppercase tracking-[0.16em] text-gray-500">
          Swipe right to chat · left to skip · tap for details
        </p>

        {!isDismissed ? (
          <>
            <article
              aria-label={`${PROPERTY.name}. Tap to view property details.`}
              className={`relative mx-auto h-[min(60dvh,520px)] min-h-[360px] w-full max-w-[360px] touch-pan-y overflow-hidden rounded-[1.4rem] bg-gray-200 text-white shadow-[0_24px_70px_-38px_rgba(0,0,0,0.65)] ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
              onClick={() => {
                if (hasDragged.current) {
                  hasDragged.current = false;
                  return;
                }
                setIsDetailOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setIsDetailOpen(true);
                }
              }}
              onPointerCancel={finishDrag}
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={finishDrag}
              role="button"
              tabIndex={0}
              style={{
                transform: `translateX(${offsetX}px) rotate(${rotation}deg)`,
                transition: isDragging
                  ? "none"
                  : "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)",
              }}
            >
              <Image
                alt={`Room interior at ${PROPERTY.name}`}
                className="select-none object-cover"
                draggable={false}
                fill
                priority
                sizes="(max-width: 400px) calc(100vw - 40px), 360px"
                src={coverPhoto?.url || "/unnamed 1.png"}
                unoptimized={Boolean(coverPhoto)}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/20" />

              {swipeLabel && (
                <div
                  className={`absolute top-6 rounded-full border px-4 py-2 font-sans text-xs font-semibold tracking-[0.12em] ${
                    offsetX > 0
                      ? "left-5 border-white bg-white text-black"
                      : "right-5 border-white text-white"
                  }`}
                >
                  {swipeLabel}
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 p-6">
                <h2 className="max-w-[17rem] text-2xl leading-tight">
                  {PROPERTY.name}
                </h2>
                <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/30 pt-4 font-sans">
                  <div>
                    <p className="text-xl font-semibold">
                      Rp{PROPERTY.monthlyPrice.toLocaleString("id-ID")}
                    </p>
                    <p className="mt-1 text-xs text-white/75">per month</p>
                  </div>
                  <p className="max-w-[9rem] text-right text-xs leading-relaxed text-white/75">
                    {PROPERTY.address}
                    <br />
                    3 km from your destination
                  </p>
                </div>
              </div>
            </article>

            <div className="mx-auto mt-5 flex max-w-[360px] items-center justify-between border-y border-gray-200 py-3 font-sans">
              <button
                className="py-2 pr-4 text-sm text-gray-600 transition-colors hover:text-black"
                onClick={skipCard}
                type="button"
              >
                <span aria-hidden="true">←</span> Skip
              </button>
              <span className="text-center text-[10px] text-gray-400">
                Swipe the card to choose
              </span>
              <button
                className="py-2 pl-4 text-sm font-medium text-black transition-opacity hover:opacity-60"
                onClick={openOwnerChat}
                type="button"
              >
                Chat with owner <span aria-hidden="true">↗</span>
              </button>
            </div>

            <p className="mt-2 text-center font-sans text-[10px] text-gray-400">
              WhatsApp opens with a draft message. It is not sent automatically.
            </p>
            <ShowCard
              isOpen={isDetailOpen}
              message={ownerError || message}
              onChat={openOwnerChat}
              onClose={() => setIsDetailOpen(false)}
              property={publicProperty}
              photoError={photoError}
              photos={propertyPhotos}
            />
          </>
        ) : (
          <div className="mx-auto flex h-[min(60dvh,520px)] min-h-[360px] max-w-[360px] flex-col items-center justify-center rounded-[1.4rem] border border-gray-200 bg-white px-8 text-center">
            <p className="text-2xl">That is all for now.</p>
            <p className="mt-2 font-sans text-sm text-gray-500">
              There are no more properties in this session.
            </p>
            <button
              className="mt-7 border-b border-black pb-1 font-sans text-sm"
              onClick={restoreCard}
              type="button"
            >
              Show again
            </button>
          </div>
        )}

        {message && (
          <p
            className="mt-3 text-center font-sans text-xs text-gray-600"
            role="status"
          >
            {message}
          </p>
        )}
      </section>
    </main>
  );
}

export default Page;
