import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, unstable_rethrow } from "next/navigation";
import AdminShell from "../../../components/admin-shell";
import { requireAdmin } from "../../../../../lib/auth/server";
import { listFacilities } from "../../../../../lib/repositories/facilities";
import { getPropertyById } from "../../../../../lib/repositories/properties";
import EditProperty from "./edit-property";

function EditPropertyLoading() {
  return (
    <div
      aria-label="Memuat properti"
      className="mx-auto max-w-[980px] animate-pulse rounded-2xl bg-white p-8 text-sm text-[#89877f]"
      role="status"
    >
      Memuat properti…
    </div>
  );
}

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

async function EditPropertyData({ params }) {
  await connection();

  let property = null;
  let facilities = [];
  let errorCode = null;

  try {
    await requireAdmin();
    const { id } = await params;
    [property, facilities] = await Promise.all([
      getPropertyById(id),
      listFacilities(),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    errorCode = getSafeErrorCode(error);
    console.error("Admin property edit load failed.", errorCode);
  }

  if (!errorCode && !property) notFound();

  if (errorCode) {
    return (
      <div
        className="mx-auto max-w-[980px] rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
        role="alert"
      >
        Properti tidak dapat dimuat. Silakan coba lagi.
      </div>
    );
  }

  return <EditProperty facilities={facilities} property={property} />;
}

export default function EditPropertyPage({ params }) {
  return (
    <AdminShell title="Edit Properti">
      <Suspense fallback={<EditPropertyLoading />}>
        <EditPropertyData params={params} />
      </Suspense>
    </AdminShell>
  );
}
