"use client";

import { useState } from "react";
import Link from "next/link";
import AdminIcon from "./admin-icon";
import { saveTargetFacilityAssignments } from "../lib/mock-facilities";

const FACILITY_CATEGORY_LABELS = {
  Bedroom: "Kamar tidur",
  Bathroom: "Kamar mandi",
  Internet: "Internet",
  Kitchen: "Dapur",
  Parking: "Parkir",
  Security: "Keamanan",
  Laundry: "Laundry",
  "Common Area": "Area bersama",
  Services: "Layanan",
};

function PropertyAmenitiesDialog({
  property,
  facilities,
  initialFacilityIds,
  isLoading,
  loadError,
  onClose,
  onSaved,
}) {
  const [selectedIds, setSelectedIds] = useState(initialFacilityIds);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const availableFacilities = facilities.filter(
    (facility) =>
      facility.scope === "Both" || facility.scope === "Property",
  );

  function toggleFacility(facility) {
    setSelectedIds((current) =>
      current.includes(facility.id)
        ? current.filter((id) => id !== facility.id)
        : [...current, facility.id],
    );
    setError("");
  }

  function save() {
    setIsSaving(true);
    setError("");
    try {
      saveTargetFacilityAssignments({
        targetType: "property",
        propertyId: property.id,
        facilityIds: selectedIds,
      });
      onSaved();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Amenitas properti tidak dapat diperbarui.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isSaving ? undefined : onClose}
    >
      <section
        aria-labelledby="property-amenities-title"
        aria-modal="true"
        className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)] sm:p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Amenitas tingkat properti
            </p>
            <h2 className="mt-1 truncate text-base font-medium" id="property-amenities-title">
              {property.name}
            </h2>
            <p className="mt-1 text-[11px] leading-5 text-[#89877f]">
              Penugasan ini hanya berlaku untuk properti, bukan otomatis untuk kamarnya.
            </p>
          </div>
          <button
            aria-label="Tutup amenitas"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-[#77756d] hover:bg-[#f1f0eb]"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <div className="mt-5 max-h-[50dvh] space-y-2 overflow-y-auto">
          {isLoading ? (
            <p className="py-6 text-center text-xs text-[#89877f]">
              Memuat fasilitas…
            </p>
          ) : loadError ? (
            <p className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]" role="alert">
              Fasilitas tidak dapat dimuat: {loadError}
            </p>
          ) : availableFacilities.length === 0 ? (
            <div className="rounded-xl bg-[#f7f6f2] px-4 py-5 text-center">
              <p className="text-xs text-[#77756d]">
                Tidak ada fasilitas yang tersedia untuk tingkat properti.
              </p>
              <Link
                className="mt-2 inline-flex text-xs font-medium text-[#716246] hover:text-[#292923]"
                href="/admin/facilities"
              >
                Buat fasilitas ↗
              </Link>
            </div>
          ) : (
            availableFacilities.map((facility) => {
              const isSelected = selectedIds.includes(facility.id);
              const isInactive = facility.isActive === false;
              return (
                <label
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-xs ${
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
                  <AdminIcon
                    className="h-4 w-4 shrink-0 text-[#89877f]"
                    name={facility.icon || "properties"}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-[#373630]">
                      {facility.name}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-[#89877f]">
                      {FACILITY_CATEGORY_LABELS[facility.category] || facility.category}
                    </span>
                  </span>
                  {isInactive && (
                    <span className="text-[9px] text-[#89877f]">Nonaktif</span>
                  )}
                </label>
              );
            })
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            Batal
          </button>
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c] disabled:opacity-60"
            disabled={isSaving || isLoading || Boolean(loadError)}
            onClick={save}
            type="button"
          >
            {isSaving ? "Menyimpan…" : "Simpan amenitas"}
            {!isSaving && <AdminIcon className="h-4 w-4" name="check" />}
          </button>
        </div>
      </section>
    </div>
  );
}

export default PropertyAmenitiesDialog;
