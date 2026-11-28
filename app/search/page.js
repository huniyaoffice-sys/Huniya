import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { geocodePropertySearchAddress } from "../../lib/geocoding/public-property-search";
import { listPublishedPropertiesNearby } from "../../lib/repositories/public-property-search";

const DEFAULT_RADIUS_KM = 5;
const DEFAULT_MAX_PRICE = 3_000_000;
const MAX_RADIUS_KM = 20;
const MAX_PRICE = 10_000_000;

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

function getSingleParameter(value) {
  return typeof value === "string" ? value : "";
}

function parseBoundedNumber(value, { min, max, fallback, integer = false }) {
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value)) {
    return fallback;
  }

  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    parsed < min ||
    parsed > max ||
    (integer && !Number.isInteger(parsed))
  ) {
    return fallback;
  }
  return parsed;
}

function formatPrice(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function buildSelectedLocationUrl(suggestion, radiusKm, maxPrice) {
  const parameters = new URLSearchParams({
    latitude: String(suggestion.latitude),
    longitude: String(suggestion.longitude),
    locationLabel: suggestion.formatted,
    radiusKm: String(radiusKm),
    maxPrice: String(maxPrice),
  });
  return `/search?${parameters.toString()}`;
}

function SearchLoading() {
  return (
    <div
      aria-label="Memuat hasil pencarian"
      className="mt-8 animate-pulse space-y-4"
      role="status"
    >
      <div className="h-8 w-2/3 rounded bg-stone-200" />
      <div className="h-36 rounded-2xl bg-stone-200" />
      <div className="h-36 rounded-2xl bg-stone-200" />
    </div>
  );
}

async function SearchResults({ searchParams }) {
  await connection();

  const parameters = await searchParams;
  const latitudeValue = getSingleParameter(parameters?.latitude);
  const longitudeValue = getSingleParameter(parameters?.longitude);
  const address = getSingleParameter(parameters?.address).trim().slice(0, 300);
  const radiusKm = parseBoundedNumber(parameters?.radiusKm, {
    min: 1,
    max: MAX_RADIUS_KM,
    fallback: DEFAULT_RADIUS_KM,
    integer: true,
  });
  const maxPrice = parseBoundedNumber(parameters?.maxPrice, {
    min: 0,
    max: MAX_PRICE,
    fallback: DEFAULT_MAX_PRICE,
    integer: true,
  });
  const locationLabel = getSingleParameter(parameters?.locationLabel)
    .trim()
    .slice(0, 200);

  let location;
  let suggestions = [];
  let properties = [];
  let message = "";
  let errorCode;

  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  const hasCoordinates =
    latitudeValue !== "" &&
    longitudeValue !== "" &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;

  try {
    if (hasCoordinates) {
      location = {
        latitude,
        longitude,
        label: locationLabel || "Lokasi pilihan",
      };
      properties = await listPublishedPropertiesNearby({
        latitude,
        longitude,
        radiusKm,
        maxPrice,
      });
    } else if (address.length >= 5) {
      const result = await geocodePropertySearchAddress(address);
      if (result.status === "invalid") {
        message = "Masukkan alamat minimal 5 karakter.";
      } else if (result.status === "unavailable") {
        message =
          "Pencarian alamat sedang mengalami kendala. Silakan coba lagi.";
      } else {
        suggestions = result.suggestions;
        if (suggestions.length === 0) {
          message =
            "Lokasi tidak ditemukan. Coba masukkan alamat atau nama tempat yang lebih lengkap.";
        }
      }
    } else if (latitudeValue || longitudeValue) {
      message = "Koordinat lokasi tidak valid. Silakan cari berdasarkan alamat.";
    } else {
      message = "Masukkan alamat atau gunakan lokasi saat ini untuk mencari kos.";
    }
  } catch (error) {
    unstable_rethrow(error);
    errorCode = getSafeErrorCode(error);
    console.error("Public property search failed.", errorCode);
  }

  if (errorCode) {
    message = "Hasil pencarian tidak dapat dimuat. Silakan coba lagi.";
  }

  return (
    <section className="mt-8">
      {message && (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="status"
        >
          {message}
        </p>
      )}

      {suggestions.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold">Pilih lokasi yang dimaksud</h2>
          <p className="mt-1 text-sm text-stone-600">
            Kami menemukan beberapa lokasi yang cocok dengan pencarianmu.
          </p>
          <ul className="mt-4 space-y-3">
            {suggestions.map((suggestion) => (
              <li key={`${suggestion.latitude},${suggestion.longitude}`}>
                <Link
                  className="block rounded-xl border border-stone-200 bg-white p-4 text-sm transition hover:border-stone-500"
                  href={buildSelectedLocationUrl(
                    suggestion,
                    radiusKm,
                    maxPrice,
                  )}
                >
                  {suggestion.formatted}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {location && (
        <div>
          <div className="mb-5">
            <h2 className="text-xl font-semibold">
              Kos di sekitar {location.label}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Radius {radiusKm} km · Maksimal {formatPrice(maxPrice)} per bulan
            </p>
          </div>

          {properties.length === 0 ? (
            <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-700">
              Belum ada kos Published dengan lokasi dan harga yang sesuai di
              radius ini.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-stone-600">
                Ditemukan {properties.length} kos terdekat.
              </p>
              <ul className="space-y-4">
                {properties.map((property) => {
                  const addressParts = [
                    property.fullAddress,
                    property.subdistrict,
                    property.district,
                    property.city,
                  ].filter(Boolean);

                  return (
                    <li
                      className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm sm:flex"
                      key={property.id}
                    >
                      {property.coverUrl ? (
                        <div className="relative h-48 w-full bg-stone-100 sm:h-auto sm:w-52 sm:shrink-0">
                          <Image
                            alt={`Foto ${property.name}`}
                            className="object-cover"
                            fill
                            sizes="(max-width: 640px) 100vw, 208px"
                            src={property.coverUrl}
                            unoptimized
                          />
                        </div>
                      ) : (
                        <div
                          aria-label="Foto belum tersedia"
                          className="flex h-36 w-full items-center justify-center bg-stone-100 text-sm text-stone-500 sm:h-auto sm:w-52 sm:shrink-0"
                          role="img"
                        >
                          Foto belum tersedia
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 items-start justify-between gap-4 p-4">
                        <div>
                          {property.propertyType && (
                            <p className="text-xs text-stone-500">
                              {property.propertyType}
                            </p>
                          )}
                          <h3 className="mt-1 text-lg font-semibold">
                            {property.name}
                          </h3>
                          {addressParts.length > 0 && (
                            <p className="mt-1 text-sm text-stone-600">
                              {addressParts.join(", ")}
                            </p>
                          )}
                          <p className="mt-3 font-semibold">
                            {formatPrice(property.startingPrice)}
                            <span className="font-normal text-stone-600">
                              {" "}
                              / bulan
                            </span>
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-700">
                          {property.distanceKm.toFixed(1)} km
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default function SearchPage({ searchParams }) {
  return (
    <main className="min-h-screen bg-[#f7f6f2] px-4 py-8 text-stone-900 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between gap-4">
          <Link
            className="text-xl font-semibold tracking-wide"
            href="/home"
          >
            HUNIYA
          </Link>
          <Link className="text-sm underline underline-offset-4" href="/home">
            Ubah pencarian
          </Link>
        </header>
        <Suspense fallback={<SearchLoading />}>
          <SearchResults searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
