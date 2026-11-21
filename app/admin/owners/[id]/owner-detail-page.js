"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import AdminIcon from "../../components/admin-icon";
import AdminShell from "../../components/admin-shell";
import {
  assignOwnerToProperty,
  buildOwnerWhatsAppUrl,
  getAssignedOwnerId,
  getMockOwner,
  getMockOwnersSnapshot,
  getOwnerPropertyIds,
  getServerMockOwnersSnapshot,
  subscribeToMockOwners,
  unassignOwnerFromProperty,
} from "../../lib/mock-owners";
import {
  getMockPropertiesSnapshot,
  getServerMockPropertiesSnapshot,
  subscribeToMockProperties,
} from "../../lib/mock-properties";

const OWNER_TYPE_LABELS = {
  INDIVIDUAL: "Perorangan",
  PROPERTY_MANAGER: "Pengelola properti",
  AGENCY: "Agen",
};

function AssignmentDialog({ mode, property, previousOwner, onCancel, onConfirm }) {
  const isTransfer = mode === "transfer";
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <section
        aria-labelledby="owner-assignment-confirmation"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f3efe8] text-[#9b7e53]">
          <AdminIcon className="h-5 w-5" name="owner" />
        </span>
        <h2 className="mt-4 text-base font-medium" id="owner-assignment-confirmation">
          {isTransfer ? "Ganti pemilik yang ditugaskan?" : "Hapus penugasan properti?"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">
          {isTransfer ? (
            <>
              <strong className="font-medium text-[#373630]">
                {property.name}
              </strong>{" "}
              saat ini ditugaskan kepada {previousOwner?.name || "pemilik lain"}.
              Alihkan penugasan kepada pemilik ini?
            </>
          ) : (
            <>
              Hapus{" "}
              <strong className="font-medium text-[#373630]">
                {property.name}
              </strong>{" "}
              dari pemilik ini? Properti tidak akan dihapus.
            </>
          )}
        </p>
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
            onClick={onCancel}
            type="button"
          >
            Batal
          </button>
          <button
            className="min-h-10 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c]"
            onClick={onConfirm}
            type="button"
          >
            {isTransfer ? "Ganti pemilik" : "Hapus penugasan"}
          </button>
        </div>
      </section>
    </div>
  );
}

function OwnerDetailContent({ ownerId }) {
  const ownersSnapshot = useSyncExternalStore(
    subscribeToMockOwners,
    getMockOwnersSnapshot,
    getServerMockOwnersSnapshot,
  );
  const propertiesSnapshot = useSyncExternalStore(
    subscribeToMockProperties,
    getMockPropertiesSnapshot,
    getServerMockPropertiesSnapshot,
  );
  const owner = ownersSnapshot.owners.find((item) => item.id === ownerId) || null;
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const assignedPropertyIds = getOwnerPropertyIds(ownerId);
  const assignedProperties = propertiesSnapshot.properties.filter((property) =>
    assignedPropertyIds.includes(property.id),
  );

  function requestAssignment(event) {
    event.preventDefault();
    setError("");
    setFeedback("");
    if (!selectedPropertyId) {
      setError("Pilih properti untuk ditugaskan.");
      return;
    }
    const assignedOwnerId = getAssignedOwnerId(selectedPropertyId);
    if (assignedOwnerId === ownerId) {
      setError("Properti ini sudah ditugaskan kepada pemilik ini.");
      return;
    }
    if (assignedOwnerId) {
      setPendingAction({
        type: "transfer",
        propertyId: selectedPropertyId,
        previousOwner: getMockOwner(assignedOwnerId),
      });
    } else {
      runAssignment(selectedPropertyId);
    }
  }

  function runAssignment(propertyId) {
    try {
      assignOwnerToProperty(ownerId, propertyId);
      setSelectedPropertyId("");
      setPendingAction(null);
      setFeedback("Penugasan properti diperbarui untuk sesi ini.");
      setError("");
    } catch (assignmentError) {
      setError(
        assignmentError instanceof Error
          ? assignmentError.message
          : "Penugasan properti tidak dapat diperbarui.",
      );
    }
  }

  function runRemoval(propertyId) {
    try {
      unassignOwnerFromProperty(ownerId, propertyId);
      setPendingAction(null);
      setFeedback("Penugasan properti dihapus. Data properti tetap tersimpan.");
      setError("");
    } catch (removalError) {
      setError(
        removalError instanceof Error
          ? removalError.message
          : "Penugasan properti tidak dapat dihapus.",
      );
    }
  }

  function confirmPendingAction() {
    if (pendingAction?.type === "transfer") {
      runAssignment(pendingAction.propertyId);
    } else if (pendingAction?.type === "remove") {
      runRemoval(pendingAction.propertyId);
    }
  }

  if (propertiesSnapshot.isLoading) {
    return (
      <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center text-sm text-[#89877f]">
        Memuat data pemilik dan properti…
      </div>
    );
  }
  if (propertiesSnapshot.error) {
    return (
      <div
        className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
        role="alert"
      >
        Properti tidak dapat dimuat: {propertiesSnapshot.error}
      </div>
    );
  }
  if (!owner) {
    return (
      <div className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center">
        <h2 className="text-sm font-medium">Pemilik tidak ditemukan</h2>
        <p className="mt-2 text-xs text-[#89877f]">
          Data pemilik hanya berlaku sementara dan akan hilang saat halaman dimuat ulang.
        </p>
        <Link
          className="mt-5 inline-flex min-h-10 items-center justify-center rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
          href="/admin/owners"
        >
          Kembali ke daftar pemilik
        </Link>
      </div>
    );
  }

  const waUrl =
    owner.contactStatus === "ACTIVE" && assignedProperties.length > 0
      ? buildOwnerWhatsAppUrl(owner, assignedProperties[0]?.name)
      : "";

  return (
    <>
      <div className="space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
              Profil pemilik
            </p>
            <h2 className="mt-2 truncate font-display text-3xl tracking-tight sm:text-4xl">
              {owner.name}
            </h2>
            <p className="mt-2 text-sm text-[#77756d]">
              {OWNER_TYPE_LABELS[owner.ownerType]} ·{" "}
              {owner.contactStatus === "ACTIVE" ? "Aktif" : "Nonaktif"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {waUrl && (
              <a
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c]"
                href={waUrl}
                rel="noreferrer"
                target="_blank"
              >
                <AdminIcon className="h-4 w-4" name="whatsapp" />
                Hubungi melalui WhatsApp
              </a>
            )}
            <Link
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-white"
              href={`/admin/owners/${encodeURIComponent(owner.id)}/edit`}
            >
              <AdminIcon className="h-4 w-4" name="edit" />
              Edit pemilik
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-[#e9e7e0] bg-[#f0eee8] px-4 py-3 text-xs leading-5 text-[#77756d]">
          Data pemilik dan penugasannya hanya berlaku sementara selama sesi.
          WhatsApp akan membuka pesan yang telah diisi, tetapi pesan baru dikirim
          setelah Anda menekan Kirim.
        </div>

        <section className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border border-[#e9e7e0] bg-white p-5">
            <p className="text-xs text-[#77756d]">WhatsApp</p>
            <p className="mt-2 break-all text-sm font-medium">+{owner.whatsappNumber}</p>
          </article>
          <article className="rounded-2xl border border-[#e9e7e0] bg-white p-5">
            <p className="text-xs text-[#77756d]">Email</p>
            <p className="mt-2 break-all text-sm font-medium">
              {owner.email || "Tidak disebutkan"}
            </p>
          </article>
          <article className="rounded-2xl border border-[#e9e7e0] bg-white p-5">
            <p className="text-xs text-[#77756d]">Properti yang ditugaskan</p>
            <p className="mt-2 text-2xl font-medium">{assignedProperties.length}</p>
          </article>
        </section>

        {owner.internalNotes && (
          <section className="rounded-2xl border border-[#e9e7e0] bg-white p-5 sm:p-6">
            <h3 className="text-sm font-medium">Catatan internal</h3>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[#77756d]">
              {owner.internalNotes}
            </p>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
          <div className="border-b border-[#eeece6] px-5 py-5 sm:px-6">
            <h3 className="text-sm font-medium">Properti yang ditugaskan</h3>
            <p className="mt-1 text-xs text-[#89877f]">
              Setiap properti hanya memiliki satu pemilik. Penugasan properti
              yang sudah terhubung ke pemilik lain memerlukan konfirmasi.
            </p>
            <form
              className="mt-4 flex flex-col gap-2 sm:flex-row"
              onSubmit={requestAssignment}
            >
              <select
                aria-label="Pilih properti untuk ditugaskan"
                className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs outline-none focus:border-[#9b7e53]"
                onChange={(event) => setSelectedPropertyId(event.target.value)}
                value={selectedPropertyId}
              >
                <option value="">Pilih properti</option>
                {propertiesSnapshot.properties.map((property) => {
                  const assignedId = getAssignedOwnerId(property.id);
                  const assignedOwner = assignedId
                    ? getMockOwner(assignedId)
                    : null;
                  return (
                    <option key={property.id} value={property.id}>
                      {property.name || "Properti tanpa nama"}
                      {assignedOwner
                        ? ` · ditugaskan kepada ${assignedOwner.name}`
                        : " · belum ditugaskan"}
                    </option>
                  );
                })}
              </select>
              <button
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c]"
                type="submit"
              >
                <AdminIcon className="h-4 w-4" name="plus" />
                Tugaskan properti
              </button>
            </form>
          </div>

          {assignedProperties.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-medium">Belum ada properti yang ditugaskan</p>
              <p className="mt-1 text-xs text-[#89877f]">
                Pilih properti yang tersedia di atas untuk membuat penugasan.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#eeece6]">
              {assignedProperties.map((property) => (
                <li
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  key={property.id}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">
                      {property.name || "Properti tanpa nama"}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-[#89877f]">
                      {[property.city, property.district].filter(Boolean).join(", ") ||
                        property.fullAddress ||
                        "Lokasi tidak disebutkan"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {owner.contactStatus === "ACTIVE" && (
                      <a
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#dedbd2] px-3 text-[11px] font-medium hover:bg-[#f7f6f2]"
                        href={buildOwnerWhatsAppUrl(owner, property.name)}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <AdminIcon className="h-3.5 w-3.5" name="whatsapp" />
                        Hubungi
                      </a>
                    )}
                    <button
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#ead8d4] px-3 text-[11px] font-medium text-[#94594e] hover:bg-[#fbf2f0]"
                      onClick={() =>
                        setPendingAction({
                          type: "remove",
                          propertyId: property.id,
                          property,
                        })
                      }
                      type="button"
                    >
                      Hapus penugasan
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {error && (
          <p
            className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
            role="alert"
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            className="rounded-xl border border-[#d6e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
            role="status"
          >
            {feedback}
          </p>
        )}
        <Link
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-white"
          href="/admin/owners"
        >
          <AdminIcon className="h-4 w-4 rotate-180" name="arrow" />
          Back to owners
        </Link>
      </div>

      {pendingAction && (
        <AssignmentDialog
          mode={pendingAction.type}
          onCancel={() => setPendingAction(null)}
          onConfirm={confirmPendingAction}
          previousOwner={pendingAction.previousOwner}
          property={
            pendingAction.property ||
            propertiesSnapshot.properties.find(
              (item) => item.id === pendingAction.propertyId,
            )
          }
        />
      )}
    </>
  );
}

function OwnerDetailPage() {
  const params = useParams();
  const ownerId = typeof params.id === "string" ? params.id : "";

  return (
    <AdminShell title="Detail Pemilik">
      <OwnerDetailContent key={ownerId} ownerId={ownerId} />
    </AdminShell>
  );
}

export default OwnerDetailPage;
