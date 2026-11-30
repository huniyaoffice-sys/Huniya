import { Suspense } from "react";
import { connection } from "next/server";
import AdminShell from "../../components/admin-shell";
import PropertyForm from "../../components/property-form";
import { requireAdmin } from "../../../../lib/auth/server";
import { listFacilities } from "../../../../lib/repositories/facilities";

function AddPropertyLoading() {
  return (
    <div
      aria-label="Memuat formulir properti"
      className="mx-auto max-w-[980px] animate-pulse rounded-2xl bg-white p-8 text-sm text-[#89877f]"
      role="status"
    >
      Memuat formulir properti…
    </div>
  );
}

async function AddPropertyForm() {
  await connection();
  await requireAdmin();
  const facilities = await listFacilities();
  return <PropertyForm facilities={facilities} />;
}

function AddPropertyPage() {
  return (
    <AdminShell title="Tambah Properti">
      <Suspense fallback={<AddPropertyLoading />}>
        <AddPropertyForm />
      </Suspense>
    </AdminShell>
  );
}

export default AddPropertyPage;
