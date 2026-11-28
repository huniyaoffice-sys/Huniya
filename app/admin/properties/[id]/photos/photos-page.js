"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import AdminIcon from "../../../components/admin-icon";
import AdminShell from "../../../components/admin-shell";
import PropertyImageManager from "../../../components/property-image-manager";

function PropertyPhotosPage() {
  const params = useParams();
  const propertyId = typeof params.id === "string" ? params.id : "";

  return (
    <AdminShell title="Foto Properti">
      <div className="mb-6">
        <Link
          className="mb-3 inline-flex items-center gap-2 text-xs text-[#77756d] hover:text-[#292923]"
          href="/admin/properties"
        >
          <AdminIcon className="h-3.5 w-3.5 rotate-180" name="arrow" />
          Properti
        </Link>
        <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
          Pengelolaan properti
        </p>
        <h2 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">
          Foto properti
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77756d]">
          Unggah gambar, atur urutannya, pilih sampul, dan kelola keterangan foto.
        </p>
      </div>
      <PropertyImageManager key={propertyId} propertyId={propertyId} />
    </AdminShell>
  );
}

export default PropertyPhotosPage;
