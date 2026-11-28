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
  const filterRef = useRef(null);

  function navigateToSearch(location) {
    const parameters = new URLSearchParams({
      radiusKm: String(distanceKm),
      maxPrice: String(maxCost),
      ...location,
    });
    router.push(`/search?${parameters.toString()}`);
  }

  function handleAddressSearch(event) {
    event.preventDefault();
    const address = locationQuery.trim();
    if (address.length < 5) {
      setSearchError("Masukkan alamat atau nama tempat minimal 5 karakter.");
      return;
    }

    setSearchError("");
    navigateToSearch({ address });
  }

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
          onChange={(event) => setLocationQuery(event.target.value)}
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
