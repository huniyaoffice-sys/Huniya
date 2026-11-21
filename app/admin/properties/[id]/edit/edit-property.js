"use client";

import { useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import AdminShell from "../../../components/admin-shell";
import PropertyForm from "../../../components/property-form";
import {
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../../../lib/mock-properties";

function EditProperty() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const { properties, error, isLoading } = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
  const property = properties.find((item) => item.id === id);

  return (
    <AdminShell title="Edit Properti">
      {isLoading ? (
        <div className="mx-auto max-w-[980px] rounded-2xl border border-[#e9e7e0] bg-white px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat properti…
        </div>
      ) : error ? (
        <div
          className="mx-auto max-w-[980px] rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Properti tidak dapat dimuat: {error}
        </div>
      ) : property ? (
        <PropertyForm key={property.id} property={property} />
      ) : (
        <div className="mx-auto max-w-[980px] rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Properti tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Properti ini mungkin telah dihapus dari browser ini.
          </p>
        </div>
      )}
    </AdminShell>
  );
}

export default EditProperty;
