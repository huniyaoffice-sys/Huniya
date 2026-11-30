"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import gsap from "gsap";

const MIN_DISTANCE_KM = 1;
const MAX_DISTANCE_KM = 20;
const MIN_COST = 500_000;
const MAX_COST = 10_000_000;
const COST_STEP = 100_000;

function formatCost(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function RangeFilter({ id, label, min, max, step = 1, value, onChange, format }) {
  const progress = ((value - min) / (max - min)) * 100;

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <label className="text-sm font-medium" htmlFor={id}>
          {label}
        </label>
        <output className="text-sm font-semibold tabular-nums" htmlFor={id}>
          {format(value)}
        </output>
      </div>
      <input
        className="kosly-range w-full cursor-pointer"
        id={id}
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
        step={step}
        style={{
          background: `linear-gradient(to right, #fff ${progress}%, #ffffff66 ${progress}%)`,
        }}
        type="range"
        value={value}
      />
      <div className="flex justify-between text-[11px] text-white">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  );
}

function Filter() {
  const router = useRouter();
  const [locationQuery, setLocationQuery] = useState("");
  const [distanceKm, setDistanceKm] = useState(5);
  const [maxCost, setMaxCost] = useState(3_000_000);
  const [isOpen, setIsOpen] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [geocoding, setGeocoding] = useState({
    query: "",
    status: "idle",
    suggestions: [],
  });
  const filterRef = useRef(null);

  function navigateToSearch(location) {
    const parameters = new URLSearchParams({
      radiusKm: String(distanceKm),
      maxPrice: String(maxCost),
      ...location,
    });
    router.push(`/search?${parameters.toString()}`);
  }

  function selectSuggestion(suggestion) {
    navigateToSearch({
      latitude: String(suggestion.latitude),
      longitude: String(suggestion.longitude),
      locationLabel: suggestion.formatted,
    });
  }

  function handleAddressSearch(event) {
    event.preventDefault();
    const address = locationQuery.trim().replace(/\s+/g, " ");
    if (address.length < 5) {
      setSearchError("Masukkan alamat atau nama tempat minimal 5 karakter.");
      return;
    }

    const hasCurrentSuggestions =
      geocoding.query === address && geocoding.suggestions.length > 0;
    if (hasCurrentSuggestions && geocoding.suggestions.length === 1) {
      selectSuggestion(geocoding.suggestions[0]);
      return;
    }

    setSearchError(
      hasCurrentSuggestions
        ? "Pilih lokasi yang sesuai dari daftar saran."
        : "Tunggu saran lokasi muncul, lalu pilih lokasi yang sesuai.",
    );
  }

  useEffect(() => {
    const query = locationQuery.trim().replace(/\s+/g, " ");
    if (query.length < 5) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setGeocoding({ query, status: "loading", suggestions: [] });
      setSearchError("");

      try {
        const response = await fetch("/api/public/geocode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: query }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;

        if (!response.ok) {
          setGeocoding({ query, status: "error", suggestions: [] });
          setSearchError(
            result?.error ||
              "Pencarian lokasi tidak dapat dilakukan. Silakan coba lagi.",
          );
          return;
        }

        const suggestions = Array.isArray(result?.suggestions)
          ? result.suggestions
          : [];
        setGeocoding({ query, status: "success", suggestions });
        if (suggestions.length === 0) {
          setSearchError("Lokasi tidak ditemukan. Coba alamat yang lebih lengkap.");
        }
      } catch (error) {
        if (controller.signal.aborted || error?.name === "AbortError") return;
        setGeocoding({ query, status: "error", suggestions: [] });
        setSearchError(
          "Pencarian lokasi tidak dapat dilakukan. Silakan coba lagi.",
        );
      }
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [locationQuery]);

  function handleNearbySearch() {
    if (!navigator.geolocation) {
      setSearchError("Browser ini tidak mendukung pencarian lokasi saat ini.");
      return;
    }

    setIsLocating(true);
    setSearchError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false);
        navigateToSearch({
          latitude: String(coords.latitude),
          longitude: String(coords.longitude),
          locationLabel: "Lokasi saya",
        });
      },
      () => {
        setIsLocating(false);
        setSearchError(
          "Lokasi tidak dapat diakses. Izinkan akses lokasi atau cari berdasarkan alamat.",
        );
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
    );
  }

  useEffect(() => {
    const filter = filterRef.current;
    if (!filter) return;

    if (isOpen) {
      gsap.set(filter, { display: "grid" });
      const animation = gsap.fromTo(
        filter,
        { height: 0, opacity: 0, y: -12, overflow: "hidden" },
        {
          height: "auto",
          opacity: 1,
          y: 0,
          duration: 0.45,
          ease: "power2.out",
          clearProps: "height,overflow",
        },
      );
      return () => animation.kill();
    }

    const animation = gsap.to(filter, {
      height: 0,
      opacity: 0,
      y: -12,
      duration: 0.3,
      ease: "power2.in",
      overflow: "hidden",
      onComplete: () => gsap.set(filter, { display: "none" }),
    });
    return () => animation.kill();
  }, [isOpen]);

  return (
    <section className="mt-8 w-full px-5 font-display ">
      <form
        className="mx-auto grid w-full max-w-sm gap-3"
        onSubmit={handleAddressSearch}
      >
        <label className="sr-only" htmlFor="property-search-location">
          Alamat atau lokasi tujuan
        </label>
        <input
          autoComplete="street-address"
          className="h-13 w-full rounded-lg border-2 border-white/20 bg-white/20 p-5 text-lg text-white placeholder:text-white"
          id="property-search-location"
          maxLength={300}
          onChange={(event) => {
            setLocationQuery(event.target.value);
            setGeocoding({ query: "", status: "idle", suggestions: [] });
            setSearchError("");
          }}
          placeholder="Alamat, kampus, atau tempat tujuan"
          value={locationQuery}
        />
        <button
          className="block h-12 w-full cursor-pointer rounded-xl bg-white text-lg text-gray-900"
          type="submit"
        >
          Cari kos
        </button>
      </form>
      {geocoding.query === locationQuery.trim().replace(/\s+/g, " ") &&
        geocoding.status === "loading" && (
          <p
            className="mx-auto mt-3 max-w-sm text-center text-sm text-white"
            role="status"
          >
            Mencari lokasi…
          </p>
        )}
      {geocoding.query === locationQuery.trim().replace(/\s+/g, " ") &&
        geocoding.suggestions.length > 0 && (
          <ul
            aria-label="Saran lokasi"
            className="mx-auto mt-3 grid w-full max-w-sm gap-2"
          >
            {geocoding.suggestions.map((suggestion) => (
              <li key={`${suggestion.latitude},${suggestion.longitude}`}>
                <button
                  className="w-full rounded-lg bg-white/95 p-3 text-left text-sm text-gray-900 shadow-sm hover:bg-white"
                  onClick={() => selectSuggestion(suggestion)}
                  type="button"
                >
                  {suggestion.formatted}
                </button>
              </li>
            ))}
          </ul>
        )}
      <button
        className="mx-auto mt-3 block rounded-lg border border-white/60 px-4 py-2 text-sm text-white disabled:opacity-60"
        disabled={isLocating}
        onClick={handleNearbySearch}
        type="button"
      >
        {isLocating ? "Mencari lokasi..." : "Gunakan lokasi saya"}
      </button>
      {searchError && (
        <p
          className="mx-auto mt-2 max-w-sm text-center text-sm text-white"
          role="alert"
        >
          {searchError}
        </p>
      )}
      <button
        aria-controls="filter-panel"
        aria-expanded={isOpen}
        className="pl-3 pt-5 flex cursor-pointer gap-2 text-2xl text-white"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        Filter
        <Image
          alt=""
          aria-hidden="true"
          height={24}
          src={isOpen ? "/up.svg" : "/down.svg"}
          width={24}
        />
      </button>

      <div
        className="mx-auto mt-5 grid w-full max-w-sm gap-5 rounded-2xl border border-white/60 bg-white/30 p-5 text-white shadow-lg backdrop-blur-[20px]"
        id="filter-panel"
        ref={filterRef}
        style={{ display: "none", height: 0, opacity: 0, overflow: "hidden" }}
      >
        <div aria-label="Property type" className="flex justify-center gap-5">
          <button
            aria-label="Male-only property"
            className="h-14 w-14 cursor-pointer rounded-xl p-1 hover:border-2 hover:border-white"
            type="button"
          >
            <Image
              alt=""
              className="h-full w-full object-contain brightness-0 invert"
              height={56}
              src="/man 1.svg"
              width={56}
            />
          </button>
          <button
            aria-label="Female-only property"
            className="h-14 w-14 cursor-pointer rounded-xl p-1 hover:border-2 hover:border-white"
            type="button"
          >
            <Image
              alt=""
              className="h-full w-full object-contain brightness-0 invert"
              height={56}
              src="/woman 1.svg"
              width={56}
            />
          </button>
          <button
            aria-label="Mixed property"
            className="h-14 w-14 cursor-pointer rounded-xl p-1 hover:border-2 hover:border-white"
            type="button"
          >
            <Image
              alt=""
              className="h-full w-full object-contain brightness-0 invert"
              height={56}
              src="/man and female.svg"
              width={56}
            />
          </button>
          <button
            aria-label="Texas property"
            className="h-14 w-14 cursor-pointer rounded-xl p-1 text-xs font-medium hover:border-2 hover:border-white"
            type="button"
          >
            Texas
          </button>
        </div>

        <RangeFilter
          format={(value) => `${value} km`}
          id="distance-filter"
          label="Maximum distance"
          max={MAX_DISTANCE_KM}
          min={MIN_DISTANCE_KM}
          onChange={setDistanceKm}
          value={distanceKm}
        />

        <RangeFilter
          format={formatCost}
          id="cost-filter"
          label="Maximum cost / month"
          max={MAX_COST}
          min={MIN_COST}
          onChange={setMaxCost}
          step={COST_STEP}
          value={maxCost}
        />
      </div>

    </section>
  );
}

export default Filter;
