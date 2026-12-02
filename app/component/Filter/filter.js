"use client";

import Image from "next/image";
import AdminIcon from "../../admin/components/admin-icon";

const MIN_DISTANCE_KM = 1;
const MAX_DISTANCE_KM = 20;
const MIN_COST = 500_000;
const MAX_COST = 10_000_000;
const COST_STEP = 100_000;

const PROPERTY_TYPE_OPTIONS = [
  { value: "Male", label: "Khusus pria", src: "/man 1.svg" },
  { value: "Female", label: "Khusus wanita", src: "/woman 1.svg" },
  { value: "Mixed", label: "Campuran", src: "/man and female.svg" },
  { value: "Texas", label: "Texas", icon: "properties" },
];

function formatCost(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function RangeFilter({
  id,
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
  format,
}) {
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

export default function Filter({
  distanceKm,
  maxCost,
  propertyType,
  onDistanceChange,
  onMaxCostChange,
  onPropertyTypeChange,
}) {
  return (
    <div className="grid gap-5">
      <div
        aria-label="Tipe properti"
        className="grid min-w-0 grid-cols-4 gap-1.5 sm:gap-2"
        role="group"
      >
        {PROPERTY_TYPE_OPTIONS.map((option) => (
          <button
            aria-label={option.label}
            aria-pressed={propertyType === option.value}
            className={`flex h-24 min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border px-0.5 text-center transition-colors sm:px-1 ${
              propertyType === option.value
                ? "border-white bg-white/20 ring-2 ring-white/70"
                : "border-white/30 bg-white/5 hover:border-white/70 hover:bg-white/10"
            }`}
            key={option.value}
            onClick={() =>
              onPropertyTypeChange(
                propertyType === option.value ? null : option.value,
              )
            }
            type="button"
          >
            {option.src ? (
              <Image
                alt=""
                className="h-7 w-7 object-contain brightness-0 invert"
                height={28}
                src={option.src}
                width={28}
              />
            ) : option.icon ? (
              <AdminIcon className="h-7 w-7" name={option.icon} />
            ) : null}
            <span className="text-[11px] leading-tight">{option.label}</span>
          </button>
        ))}
      </div>

      <RangeFilter
        format={(value) => `${value} km`}
        id="distance-filter"
        label="Jarak maksimum"
        max={MAX_DISTANCE_KM}
        min={MIN_DISTANCE_KM}
        onChange={onDistanceChange}
        value={distanceKm}
      />

      <RangeFilter
        format={formatCost}
        id="cost-filter"
        label="Harga maksimum / bulan"
        max={MAX_COST}
        min={Math.min(MIN_COST, maxCost)}
        onChange={onMaxCostChange}
        step={COST_STEP}
        value={maxCost}
      />
    </div>
  );
}
