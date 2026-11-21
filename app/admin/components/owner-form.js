"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AdminIcon from "./admin-icon";
import { saveMockOwner } from "../lib/mock-owners";

const INPUT_CLASS =
  "mt-1.5 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition placeholder:text-[#b0ada4] focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10";
const LABEL_CLASS = "block text-xs font-medium text-[#56554e]";
const INITIAL_OWNER_VALUES = {
  name: "",
  whatsappNumber: "",
  email: "",
  ownerType: "INDIVIDUAL",
  contactStatus: "ACTIVE",
  internalNotes: "",
};

function OwnerForm({ owner = null }) {
  const router = useRouter();
  const [values, setValues] = useState({
    ...INITIAL_OWNER_VALUES,
    ...owner,
  });
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  function updateField(event) {
    setValues((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setError("");
    setFeedback("");
  }

  function submitForm(event) {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    try {
      const saved = saveMockOwner(values, owner?.id);
      if (!owner) setValues(INITIAL_OWNER_VALUES);
      setFeedback("Data pemilik disimpan untuk sesi aplikasi ini.");
      window.setTimeout(() => router.push(`/admin/owners/${saved.id}`), 650);
    } catch (saveError) {
      setIsSaving(false);
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Data pemilik tidak dapat disimpan.",
      );
    }
  }

  return (
    <div className="mx-auto max-w-[920px]">
      <div className="mb-6 flex items-start gap-3">
        <Link
          aria-label="Kembali ke daftar pemilik"
          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e1d9] bg-white text-[#77756d] transition-colors hover:bg-[#f1f0eb]"
          href="/admin/owners"
        >
          <AdminIcon className="h-4 w-4 rotate-180" name="arrow" />
        </Link>
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Ruang kerja pemilik
          </p>
          <h2 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">
            {owner ? "Edit pemilik" : "Tambah pemilik"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#77756d]">
            Kelola kontak pemilik secara terpisah dari data properti.
          </p>
        </div>
      </div>

      <div className="mb-5 rounded-xl border border-[#e9e7e0] bg-[#f0eee8] px-4 py-3 text-xs leading-5 text-[#77756d]">
        Data ini hanya berlaku sementara selama sesi. Perubahan akan dihapus
        saat aplikasi dimulai ulang atau halaman dimuat ulang.
      </div>

      <form
        className="rounded-2xl border border-[#e9e7e0] bg-white p-5 sm:p-7"
        onSubmit={submitForm}
      >
        <section>
          <h3 className="text-sm font-medium">Informasi pemilik</h3>
          <p className="mt-1 text-xs leading-5 text-[#89877f]">
            Nomor WhatsApp akan diseragamkan ke format angka internasional tanpa
            tanda plus atau pemisah.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className={LABEL_CLASS} htmlFor="owner-name">
              Nama lengkap <span className="text-[#a56a58]">*</span>
              <input
                autoComplete="name"
                className={INPUT_CLASS}
                id="owner-name"
                maxLength={120}
                name="name"
                onChange={updateField}
                required
                value={values.name}
              />
            </label>
            <label className={LABEL_CLASS} htmlFor="owner-whatsapp">
              Nomor WhatsApp <span className="text-[#a56a58]">*</span>
              <input
                autoComplete="tel"
                className={INPUT_CLASS}
                id="owner-whatsapp"
                maxLength={24}
                name="whatsappNumber"
                onChange={updateField}
                placeholder="0812 3456 7890 atau +1 555 123 4567"
                required
                type="tel"
                value={values.whatsappNumber}
              />
            </label>
            <label className={LABEL_CLASS} htmlFor="owner-email">
              Email <span className="font-normal text-[#89877f]">(opsional)</span>
              <input
                autoComplete="email"
                className={INPUT_CLASS}
                id="owner-email"
                maxLength={254}
                name="email"
                onChange={updateField}
                type="email"
                value={values.email}
              />
            </label>
          </div>
        </section>

        {error && (
          <p
            className="mt-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
            role="alert"
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            className="mt-5 rounded-xl border border-[#d6e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
            role="status"
          >
            {feedback}
          </p>
        )}

        <div className="mt-7 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedbd2] px-5 text-xs font-medium hover:bg-[#f7f6f2]"
            href={owner ? `/admin/owners/${owner.id}` : "/admin/owners"}
          >
            Batal
          </Link>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60"
            disabled={isSaving}
            type="submit"
          >
            <AdminIcon className="h-4 w-4" name="check" />
            {isSaving ? "Menyimpan…" : owner ? "Simpan perubahan" : "Buat data pemilik"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default OwnerForm;
