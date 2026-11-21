"use client";

import { useParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import AdminShell from "../../../components/admin-shell";
import OwnerForm from "../../../components/owner-form";
import {
  getMockOwnersSnapshot,
  getServerMockOwnersSnapshot,
  subscribeToMockOwners,
} from "../../../lib/mock-owners";

function EditOwnerPage() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const { owners } = useSyncExternalStore(
    subscribeToMockOwners,
    getMockOwnersSnapshot,
    getServerMockOwnersSnapshot,
  );
  const owner = owners.find((item) => item.id === id);

  return (
    <AdminShell title="Edit Pemilik">
      {owner ? (
        <OwnerForm key={owner.id} owner={owner} />
      ) : (
        <div className="mx-auto max-w-[920px] rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Pemilik tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Data pemilik hanya tersedia selama sesi aplikasi ini.
          </p>
        </div>
      )}
    </AdminShell>
  );
}

export default EditOwnerPage;
