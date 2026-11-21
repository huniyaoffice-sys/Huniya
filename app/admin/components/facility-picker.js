"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import AdminIcon from "./admin-icon";
import {
  getFacilitiesSnapshot,
  getServerFacilitiesSnapshot,
  subscribeToFacilities,
} from "../lib/mock-facilities";

function FacilityPicker({ scope, selectedIds, onChange }) {
  const { facilities, error, isLoading } = useSyncExternalStore(
    subscribeToFacilities,
    getFacilitiesSnapshot,
    getServerFacilitiesSnapshot,
  );
  const scopeLabel = scope === "property" ? "Amenitas properti" : "Amenitas kamar";
  const availableFacilities = facilities.filter(
    (facility) =>
      facility.scope === "Both" ||
      facility.scope === (scope === "property" ? "Property" : "Room"),
  );

  function toggleFacility(facility) {
    const isSelected = selectedIds.includes(facility.id);
    onChange(
      isSelected
        ? selectedIds.filter((id) => id !== facility.id)
        : [...selectedIds, facility.id],
    );
  }

  return (
    <div>
      <div className="mb-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#77756d]">
          {scopeLabel}
        </p>
        <p className="mt-1 text-[11px] leading-5 text-[#89877f]">
          {scope === "property"
            ? "Hanya ditugaskan ke properti dan tidak otomatis berlaku untuk kamarnya."
            : "Hanya ditugaskan ke tipe kamar ini; amenitas properti dikelola terpisah."}
        </p>
      </div>

      {isLoading ? (
        <p className="py-4 text-xs text-[#89877f]">Memuat fasilitas…</p>
      ) : error ? (
        <p className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]" role="alert">
          Fasilitas tidak dapat dimuat: {error}
        </p>
      ) : availableFacilities.length === 0 ? (
        <div className="rounded-xl bg-[#f7f6f2] px-4 py-4">
          <p className="text-xs text-[#77756d]">
            Belum ada fasilitas untuk tingkat ini.
          </p>
          <Link
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#716246] hover:text-[#292923]"
            href="/admin/facilities"
          >
            Kelola fasilitas <span aria-hidden="true">↗</span>
          </Link>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {availableFacilities.map((facility) => {
            const isSelected = selectedIds.includes(facility.id);
            const isInactive = facility.isActive === false;
            return (
              <label
                className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs ${
                  isSelected ? "bg-[#f3efe8]" : "bg-[#f7f6f2]"
                } ${isInactive ? "opacity-60" : ""}`}
                key={facility.id}
              >
                <input
                  checked={isSelected}
                  className="h-4 w-4 accent-[#292923]"
                  disabled={isInactive && !isSelected}
                  onChange={() => toggleFacility(facility)}
                  type="checkbox"
                />
                <AdminIcon className="h-4 w-4 shrink-0 text-[#89877f]" name={facility.icon || "properties"} />
                <span className="min-w-0 flex-1 truncate">{facility.name}</span>
                {isInactive && (
                  <span className="text-[9px] text-[#89877f]">Nonaktif</span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default FacilityPicker;
