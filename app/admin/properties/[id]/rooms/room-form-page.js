"use client";

import { useParams, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import AdminShell from "../../../components/admin-shell";
import RoomForm from "../../../components/room-form";
import {
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../../../lib/mock-properties";
import {
  getMockRoomsSnapshot,
  getServerMockRoomsSnapshot,
  subscribeToMockRooms,
} from "../../../lib/mock-rooms";
import {
  getAssignmentsSnapshot,
  getServerAssignmentsSnapshot,
  subscribeToAssignments,
} from "../../../lib/mock-facilities";

function RoomFormPage({ editing = false }) {
  const params = useParams();
  const router = useRouter();
  const propertyId = typeof params.id === "string" ? params.id : "";
  const roomId = typeof params.roomId === "string" ? params.roomId : "";
  const propertiesSnapshot = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
  const roomsSnapshot = useSyncExternalStore(
    subscribeToMockRooms,
    getMockRoomsSnapshot,
    getServerMockRoomsSnapshot,
  );
  const assignmentsSnapshot = useSyncExternalStore(
    subscribeToAssignments,
    getAssignmentsSnapshot,
    getServerAssignmentsSnapshot,
  );
  const property = propertiesSnapshot.properties.find(
    (item) => item.id === propertyId,
  );
  const room = roomsSnapshot.rooms.find(
    (item) => item.id === roomId && item.propertyId === propertyId,
  );

  const isLoading =
    propertiesSnapshot.isLoading ||
    roomsSnapshot.isLoading ||
    assignmentsSnapshot.isLoading;
  const loadError =
    propertiesSnapshot.error ||
    roomsSnapshot.error ||
    assignmentsSnapshot.error;
  const assignedFacilityIds = assignmentsSnapshot.assignments
    .filter(
      (assignment) =>
        assignment.targetType === "room" &&
        assignment.propertyId === propertyId &&
        assignment.roomId === roomId,
    )
    .map((assignment) => assignment.facilityId);
  const backToRooms = () =>
    router.push(`/admin/properties/${encodeURIComponent(propertyId)}/rooms`);
  const title = editing ? "Edit Tipe Kamar" : "Tambah Tipe Kamar";

  return (
    <AdminShell title={title}>
      {isLoading ? (
        <div className="mx-auto max-w-[980px] rounded-2xl border border-[#e9e7e0] bg-white px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat informasi kamar…
        </div>
      ) : loadError ? (
        <div
          className="mx-auto max-w-[980px] rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Informasi kamar tidak dapat dimuat: {loadError}
        </div>
      ) : !property ? (
        <div className="mx-auto max-w-[980px] rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Properti tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Tipe kamar hanya dapat dikelola untuk properti yang tersedia.
          </p>
        </div>
      ) : editing && !room ? (
        <div className="mx-auto max-w-[980px] rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
          <h2 className="text-sm font-medium">Tipe kamar tidak ditemukan</h2>
          <p className="mt-2 text-xs text-[#89877f]">
            Tipe kamar ini mungkin telah dihapus atau bukan bagian dari properti ini.
          </p>
        </div>
      ) : (
        <RoomForm
          key={room?.id || "new"}
          onCancel={backToRooms}
          onSaved={backToRooms}
          property={property}
          room={room}
          initialFacilityIds={assignedFacilityIds}
        />
      )}
    </AdminShell>
  );
}

export default RoomFormPage;
