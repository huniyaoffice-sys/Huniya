"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { getPropertyPricing } from "../admin/lib/mock-pricing";
import { getPropertyHouseRules } from "../admin/lib/mock-house-rules";
import { getPropertyTypeLabel } from "../../lib/property-types";

const AMENITIES = [
  { label: "Wi-Fi", icon: "wifi" },
  { label: "Air Conditioning", icon: "air" },
  { label: "Private Bathroom", icon: "bath" },
  { label: "Shared Bathroom", icon: "bath" },
  { label: "Bed", icon: "bed" },
  { label: "Wardrobe", icon: "wardrobe" },
  { label: "Study Desk", icon: "desk" },
  { label: "Kitchen", icon: "kitchen" },
  { label: "Laundry", icon: "laundry" },
  { label: "CCTV", icon: "camera" },
  { label: "Cleaning Service", icon: "cleaning" },
  { label: "Water Heater", icon: "heater" },
  { label: "Living Room", icon: "living" },
];
const ROOM_DETAILS = [
  ["Room type", null],
  ["Room size", null],
  ["Bed type", null],
  ["Bathroom type", null],
  ["Air conditioning", null],
  ["Furnishing status", null],
  ["Window", null],
  ["Floor number", null],
  ["Available room quantity", null],
];

const PARKING_DETAILS = [
  ["Motorcycle parking", null, "Unknown"],
  ["Car parking", null, "Unknown"],
  ["Parking fee", null, "Unknown"],
  ["Parking capacity", null, "Unknown"],
  ["24-hour access", null, "Unknown"],
];

const ICON_SHAPES = {
  wifi: (
    <>
      <path d="M3 9a15 15 0 0 1 18 0" />
      <path d="M6 12a10 10 0 0 1 12 0" />
      <path d="M9 15a5 5 0 0 1 6 0" />
      <path d="M12 19h.01" />
    </>
  ),
  air: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      <path d="m9 5 3-2 3 2M9 19l3 2 3-2M4 11l.2-3.6L7 5.8M17 18.2l2.8-1.6L20 13M4 13l.2 3.6L7 18.2M17 5.8l2.8 1.6L20 11" />
    </>
  ),
  bath: (
    <>
      <path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3Z" />
      <path d="M6 12V6a2 2 0 0 1 4 0v1M7 19v2m10-2v2" />
    </>
  ),
  bed: (
    <>
      <path d="M3 18V7m0 8h18v3M3 11h18v4M7 11V8h5a3 3 0 0 1 3 3" />
    </>
  ),
  wardrobe: (
    <>
      <path d="M5 3h14v18H5zM12 3v18M9 11v2m6-2v2" />
    </>
  ),
  desk: (
    <>
      <path d="M3 10h18v4H3zM6 14v7m12-7v7M8 10V5h8v5" />
    </>
  ),
  kitchen: (
    <>
      <path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18m0-18a4 4 0 0 0-4 4v5h4" />
    </>
  ),
  laundry: (
    <>
      <path d="M5 3h14v18H5zM5 7h14" />
      <circle cx="12" cy="14" r="4" />
      <path d="M8 5h.01m3 0h.01" />
    </>
  ),
  camera: (
    <>
      <path d="M3 8h4l2-3h6l2 3h4v11H3z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
  cleaning: (
    <>
      <path d="m7 21 5-12m-3 7 6 2m-5-5 5 2M14 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" />
    </>
  ),
  heater: (
    <>
      <path d="M5 4h14v16H5zM9 8v8m3-8v8m3-8v8" />
    </>
  ),
  living: (
    <>
      <path d="M4 12V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 11v8h18v-8M6 19v2m12-2v2M7 11h10v5H7z" />
    </>
  ),
};

function displayValue(value, fallback = "Not specified") {
  if (value === null || value === undefined || value === "") return fallback;
  return value;
}

function formatPublicIdr(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatRefundability(value) {
  return {
    YES: "Yes",
    NO: "No",
    UNKNOWN: "Unknown",
  }[value] || "Unknown";
}

function StatusBadge({ children }) {
  const className =
    children === "Allowed"
      ? "bg-[#e7f0e9] text-[#42684c]"
      : children === "Not allowed"
        ? "bg-[#f4e8e5] text-[#94594e]"
        : "bg-[#eeece6] text-[#77756d]";
  return (
    <span
      className={`inline-flex w-fit shrink-0 rounded-full px-2.5 py-1 font-sans text-[10px] leading-none ${className}`}
    >
      {children}
    </span>
  );
}

function PropertyIcon({ name }) {
  return (
    <svg
      aria-hidden="true"
      className="h-4.5 w-4.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
      viewBox="0 0 24 24"
    >
      {ICON_SHAPES[name] || <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}

function Section({ title, expanded, onToggle, children }) {
  return (
    <section className="border-b border-[#e6e3dc]">
      <h3>
        <button
          aria-expanded={expanded}
          className="flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left"
          onClick={onToggle}
          type="button"
        >
          <span className="font-sans text-[10px] uppercase tracking-[0.18em] text-[#77756d]">
          {title}
          </span>
          <svg
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-[#878477] transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
            viewBox="0 0 24 24"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h3>
      {expanded && <div className="pb-4">{children}</div>}
    </section>
  );
}

function DetailRows({ rows }) {
  return (
    <dl className="divide-y divide-[#eeece6] font-sans">
      {rows.map(([label, value, status]) => (
        <div
          className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
          key={label}
        >
          <dt className="text-xs leading-5 text-[#77756d]">{label}</dt>
          <dd className="flex max-w-[60%] flex-col items-end gap-1 text-right text-xs leading-5 text-[#373630]">
            {value === null || value === undefined || value === "" ? (
              status ? null : <span>{displayValue(value)}</span>
            ) : (
              <span>{value}</span>
            )}
            {status && <StatusBadge>{status}</StatusBadge>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ShowCard({
  isOpen,
  onClose,
  onChat,
  message,
  property,
  photoError,
  photos = [],
}) {
  const [expandedSections, setExpandedSections] = useState({
    overview: true,
  });
  const [selectedPhotoId, setSelectedPhotoId] = useState(null);
  const [houseRules, setHouseRules] = useState([]);
  const [houseRulesError, setHouseRulesError] = useState("");
  const [pricingData, setPricingData] = useState(null);
  const [pricingError, setPricingError] = useState("");

  useEffect(() => {
    if (!isOpen) return undefined;

    function refreshPricing() {
      try {
        setPricingData(getPropertyPricing(property));
        setPricingError("");
      } catch {
        setPricingData(null);
        setPricingError("Pricing information could not be loaded.");
      }
    }

    function handleStorageChange(event) {
      if (
        event.key === null ||
        event.key === "huniya-admin-properties" ||
        event.key === "huniya-admin-rooms" ||
        event.key === "huniya-admin-additional-costs"
      ) {
        refreshPricing();
      }
    }

    refreshPricing();
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("huniya-admin-properties-changed", refreshPricing);
    window.addEventListener("huniya-admin-rooms-changed", refreshPricing);
    window.addEventListener("huniya-admin-additional-costs-changed", refreshPricing);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("huniya-admin-properties-changed", refreshPricing);
      window.removeEventListener("huniya-admin-rooms-changed", refreshPricing);
      window.removeEventListener("huniya-admin-additional-costs-changed", refreshPricing);
    };
  }, [isOpen, property]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function refreshHouseRules() {
      try {
        const result = getPropertyHouseRules(property);
        setHouseRules(result.rules);
        setHouseRulesError(result.error || "");
      } catch {
        setHouseRules([]);
        setHouseRulesError("House rules could not be loaded.");
      }
    }

    function handleStorageChange(event) {
      if (
        event.key === null ||
        event.key === "huniya-admin-properties" ||
        event.key === "huniya-admin-house-rules" ||
        event.key === "huniya-admin-house-rule-assignments"
      ) {
        refreshHouseRules();
      }
    }

    refreshHouseRules();
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("huniya-admin-properties-changed", refreshHouseRules);
    window.addEventListener("huniya-admin-house-rules-changed", refreshHouseRules);
    window.addEventListener(
      "huniya-admin-house-rule-assignments-changed",
      refreshHouseRules,
    );
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("huniya-admin-properties-changed", refreshHouseRules);
      window.removeEventListener("huniya-admin-house-rules-changed", refreshHouseRules);
      window.removeEventListener(
        "huniya-admin-house-rule-assignments-changed",
        refreshHouseRules,
      );
    };
  }, [isOpen, property]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function toggleSection(section) {
    setExpandedSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  }

  const monthlyPrice =
    typeof property.monthlyPrice === "number"
      ? new Intl.NumberFormat("id-ID", {
          style: "currency",
          currency: "IDR",
          maximumFractionDigits: 0,
        }).format(property.monthlyPrice)
      : displayValue(property.monthlyPrice);
  const overviewRows = [
    ["Full address", property.address],
    ["City and district", property.cityDistrict],
    [
      "Property type",
      getPropertyTypeLabel(
        property.propertyType,
        displayValue(property.propertyType, "Unknown"),
      ),
    ],
    ["Monthly rental price", `${monthlyPrice} / month`],
    ["Available rooms", displayValue(property.availableRooms, "Unknown")],
  ];
  const pricingRooms = pricingData?.rooms || [];
  const pricingCosts = pricingData?.costs || [];
  const pricingRows = [
    ...(pricingRooms.length
      ? pricingRooms.flatMap((room) => [
          [
            `Monthly rent · ${room.name}`,
            typeof room.monthlyPrice === "number"
              ? `${formatPublicIdr(room.monthlyPrice)} / month`
              : "Unknown",
            "Rental price",
          ],
          ...(room.weeklyPrice == null
            ? []
            : [[
                `Weekly rent · ${room.name}`,
                `${formatPublicIdr(room.weeklyPrice)} / week`,
                "Optional price",
              ]]),
          ...(room.dailyPrice == null
            ? []
            : [[
                `Daily rent · ${room.name}`,
                `${formatPublicIdr(room.dailyPrice)} / day`,
                "Optional price",
              ]]),
          ...(room.deposit == null
            ? []
            : [[
                `Deposit · ${room.name}`,
                formatPublicIdr(room.deposit),
                `Refundable: ${formatRefundability(room.depositRefundable)}`,
              ]]),
        ])
      : [["Monthly rental price", `${monthlyPrice} / month`, "Rental price"]]),
    ...(pricingCosts.length
      ? pricingCosts.map((cost) => {
          const roomName = pricingRooms.find(
            (room) => room.id === cost.roomId,
          )?.name;
          const value =
            cost.inclusionStatus === "FREE"
              ? "Free"
              : cost.inclusionStatus === "INCLUDED"
                ? "Included"
                : cost.amount == null
                  ? "Unknown"
                  : formatPublicIdr(cost.amount);
          const statusLabel = {
            INCLUDED: "Included",
            SEPARATE: "Paid separately",
            FREE: "Free",
            UNKNOWN: "Unknown",
          }[cost.inclusionStatus] || "Unknown";
          const frequencyLabel = {
            ONE_TIME: "One-time",
            MONTHLY: "Monthly",
            WEEKLY: "Weekly",
            DAILY: "Daily",
            PER_USE: "Per use",
            USAGE_BASED: "Usage-based",
          }[cost.frequency] || "Unknown";
          return [
            `${cost.name}${roomName ? ` · ${roomName}` : ""}`,
            value,
            `${statusLabel} · ${frequencyLabel}`,
          ];
        })
      : [["Additional costs", "Unknown", "Unknown"]]),
  ];
  const locationRows = [
    ["Full address", property.address],
    [
      "Google Maps link",
      property.googleMapsUrl ? (
        <a
          className="underline underline-offset-2 hover:text-black"
          href={property.googleMapsUrl}
          rel="noreferrer"
          target="_blank"
        >
          Open Google Maps
        </a>
      ) : (
        null
      ),
    ],
    ["Owner or manager", property.ownerName],
  ];
  const selectedPhoto =
    photos.find((photo) => photo.id === selectedPhotoId) ||
    photos.find((photo) => photo.isCover) ||
    photos[0];
  const selectedPhotoIndex = selectedPhoto
    ? photos.findIndex((photo) => photo.id === selectedPhoto.id)
    : -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <section
        aria-labelledby="kos-detail-title"
        aria-modal="true"
        className="relative grid h-[min(94dvh,900px)] w-full max-w-5xl grid-rows-[120px_minmax(0,1fr)] overflow-hidden rounded-3xl bg-[#faf9f6] text-[#20201d] shadow-[0_30px_100px_-30px_rgba(0,0,0,0.65)] sm:grid-rows-[150px_minmax(0,1fr)] md:grid-cols-[0.85fr_1.15fr] md:grid-rows-1"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="relative min-h-0 overflow-hidden bg-[#dedbd2]">
          <Image
            alt={
              selectedPhoto?.caption ||
              `Room interior at ${property.name}`
            }
            className="object-cover"
            fill
            sizes="(max-width: 768px) 100vw, 45vw"
            src={selectedPhoto?.url || "/unnamed 1.png"}
            unoptimized={Boolean(selectedPhoto)}
          />
          <div className="absolute inset-0 bg-linear-to-t from-black/50 via-transparent to-black/10" />
          {selectedPhoto && (
            <div className="absolute bottom-3 right-4 flex max-w-[60%] flex-col items-end gap-1 sm:bottom-5 sm:right-5">
              <span className="rounded-full bg-black/25 px-2.5 py-1 font-sans text-[9px] uppercase tracking-[0.14em] text-white backdrop-blur-md">
                {selectedPhoto.category.replaceAll("_", " ")}
              </span>
              {selectedPhoto.caption && (
                <span className="truncate font-sans text-[10px] text-white">
                  {selectedPhoto.caption}
                </span>
              )}
            </div>
          )}
          {photoError && (
            <span
              className="absolute bottom-3 right-4 rounded-full bg-black/35 px-2.5 py-1 font-sans text-[9px] text-white backdrop-blur-md sm:bottom-5 sm:right-5"
              role="status"
            >
              Galeri foto tidak tersedia
            </span>
          )}
          {photos.length > 1 && (
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 sm:bottom-5">
              <button
                aria-label="Foto sebelumnya"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md transition-colors hover:bg-black/50"
                onClick={() =>
                  setSelectedPhotoId(
                    photos[
                      (selectedPhotoIndex - 1 + photos.length) % photos.length
                    ].id,
                  )
                }
                type="button"
              >
                ‹
              </button>
              <span className="font-sans text-[10px] text-white">
                {selectedPhotoIndex + 1} / {photos.length}
              </span>
              <button
                aria-label="Foto berikutnya"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md transition-colors hover:bg-black/50"
                onClick={() =>
                  setSelectedPhotoId(
                    photos[(selectedPhotoIndex + 1) % photos.length].id,
                  )
                }
                type="button"
              >
                ›
              </button>
            </div>
          )}
          <p className="absolute bottom-3 left-4 max-w-[45%] font-sans text-[10px] leading-4 tracking-[0.04em] text-white/90 sm:bottom-5 sm:left-5 sm:text-xs">
            {displayValue(property.address)}
          </p>
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden">
          <header className="shrink-0 border-b border-[#e6e3dc] px-4 py-3 sm:px-6 sm:py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#878477]">
                  Property details
                </p>
                <h2
                  className="mt-1 truncate text-xl leading-tight tracking-[-0.03em] sm:text-2xl"
                  id="kos-detail-title"
                >
                  {displayValue(property.name)}
                </h2>
                <p className="mt-1 font-sans text-xs text-[#77756d]">
                  {monthlyPrice} <span className="text-[#9a978d]">/ month</span>
                </p>
              </div>
              <button
                aria-label="Close property details"
                className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl text-[#77756d] transition-colors hover:bg-black/5 hover:text-black"
                onClick={onClose}
                type="button"
              >
                ×
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 sm:px-6">
            <Section
              expanded={Boolean(expandedSections.overview)}
              onToggle={() => toggleSection("overview")}
              title="Property overview"
            >
              <p className="mb-4 font-sans text-xs leading-5 text-[#77756d]">
                {displayValue(property.description)}
              </p>
              <DetailRows rows={overviewRows} />
            </Section>

            <Section
              expanded={Boolean(expandedSections.amenities)}
              onToggle={() => toggleSection("amenities")}
              title="Facilities & amenities"
            >
              <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                {AMENITIES.map((amenity) => (
                  <li
                    className="flex min-w-0 items-start gap-2 text-[#57564f]"
                    key={amenity.label}
                  >
                    <PropertyIcon name={amenity.icon} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-sans text-[11px] leading-4">
                        {amenity.label}
                      </span>
                      <span className="mt-1 inline-flex rounded-full bg-[#eeece6] px-2 py-0.5 font-sans text-[9px] leading-none text-[#77756d]">
                        Unknown
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              expanded={Boolean(expandedSections.parking)}
              onToggle={() => toggleSection("parking")}
              title="Parking & access"
            >
              <DetailRows rows={PARKING_DETAILS} />
            </Section>

            <Section
              expanded={Boolean(expandedSections.rules)}
              onToggle={() => toggleSection("rules")}
              title="House rules"
            >
              {houseRulesError ? (
                <p className="rounded-lg bg-[#fbf2f0] px-3 py-2 font-sans text-xs text-[#94594e]">
                  House rules could not be loaded: {houseRulesError}
                </p>
              ) : houseRules.length === 0 ? (
                <p className="font-sans text-xs leading-5 text-[#77756d]">
                  No specific house rules are available for this property.
                </p>
              ) : (
                <dl className="divide-y divide-[#eeece6] font-sans">
                  {houseRules.map((rule) => {
                    const assignment = rule.assignment;
                    const status =
                      assignment?.status === "ALLOWED"
                        ? "Allowed"
                        : assignment?.status === "NOT_ALLOWED"
                          ? "Not allowed"
                          : "Not specified";
                    const detailLines = [
                      assignment?.conditions,
                      assignment?.notes,
                      ...Object.entries(assignment?.specialDetails || {})
                        .filter(([, value]) => value)
                        .map(([key, value]) => {
                          const labels = {
                            curfewType: "Curfew",
                            curfewTime: "Curfew time",
                            allowedPetTypes: "Allowed pet types",
                            petRestrictions: "Pet restrictions",
                            guestAllowedUntil: "Guests allowed until",
                            guestRegistrationRequired: "Guest registration required",
                            coupleRequirements: "Additional requirements",
                          };
                          return `${labels[key] || key}: ${value}`;
                        }),
                    ].filter(Boolean);
                    return (
                  <div
                    className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    key={rule.id}
                  >
                    <div>
                      <dt className="text-xs leading-5 text-[#373630]">
                        {rule.name}
                      </dt>
                      {detailLines.map((line, index) => (
                        <dd
                          className="mt-1 text-[10px] leading-4 text-[#878477]"
                          key={`${rule.id}-detail-${index}`}
                        >
                          {line}
                        </dd>
                      ))}
                    </div>
                    <StatusBadge>{status}</StatusBadge>
                  </div>
                    );
                  })}
                </dl>
              )}
            </Section>

            <Section
              expanded={Boolean(expandedSections.room)}
              onToggle={() => toggleSection("room")}
              title="Room details"
            >
              <DetailRows rows={ROOM_DETAILS} />
            </Section>

            <Section
              expanded={Boolean(expandedSections.pricing)}
              onToggle={() => toggleSection("pricing")}
              title="Pricing & additional costs"
            >
              {pricingError && (
                <p className="mb-3 rounded-lg bg-[#fbf2f0] px-3 py-2 font-sans text-xs text-[#94594e]">
                  Pricing information could not be loaded: {pricingError}
                </p>
              )}
              <DetailRows rows={pricingRows} />
            </Section>

            <Section
              expanded={Boolean(expandedSections.location)}
              onToggle={() => toggleSection("location")}
              title="Location & contact"
            >
              <DetailRows rows={locationRows} />
            </Section>

          </div>

          <footer className="shrink-0 border-t border-[#e6e3dc] bg-[#faf9f6] px-4 py-3 sm:px-6">
            {message && (
              <p className="mb-2 font-sans text-xs text-[#77756d]" role="status">
                {message}
              </p>
            )}
            <button
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#24241f] px-6 font-sans text-xs tracking-[0.08em] text-white transition-colors hover:bg-[#45443c]"
              onClick={onChat}
              type="button"
            >
              Ask about availability <span aria-hidden="true">↗</span>
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}

export default ShowCard;
