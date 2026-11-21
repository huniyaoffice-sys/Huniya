"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AdminIcon from "./admin-icon";
import { saveMockProperty, updateMockProperty } from "../lib/mock-properties";

const INITIAL_VALUES = {
  name: "",
  description: "",
  propertyType: "",
  propertyCategory: "",
  province: "",
  city: "",
  district: "",
  subdistrict: "",
  postalCode: "",
  fullAddress: "",
  latitude: null,
  longitude: null,
};

const INPUT_CLASS =
  "mt-2 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition placeholder:text-[#b0ada4] focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10";

const LABEL_CLASS = "block text-xs font-medium text-[#56554e]";

function FormSection({ title, description, children }) {
  return (
    <section className="border-b border-[#eeece6] py-6 first:pt-0 last:border-b-0 last:pb-0 sm:py-7">
      <div className="grid gap-5 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          <p className="mt-1.5 text-xs leading-5 text-[#89877f]">{description}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      </div>
    </section>
  );
}

function TextField({
  label,
  name,
  value,
  onChange,
  required = false,
  placeholder,
  type = "text",
  maxLength,
}) {
  return (
    <label className={LABEL_CLASS} htmlFor={name}>
      {label}
      {required && <span className="ml-1 text-[#a56a58]">*</span>}
      <input
        className={INPUT_CLASS}
        id={name}
        maxLength={maxLength}
        name={name}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        type={type}
        value={value}
      />
    </label>
  );
}

function SelectField({ label, name, value, onChange, required, options, optionLabels = {} }) {
  return (
    <label className={LABEL_CLASS} htmlFor={name}>
      {label}
      {required && <span className="ml-1 text-[#a56a58]">*</span>}
      <select
        className={`${INPUT_CLASS} ${value ? "" : "text-[#89877f]"}`}
        id={name}
        name={name}
        onChange={onChange}
        required={required}
        value={value}
      >
        <option value="">Pilih opsi</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabels[option] || option}
          </option>
        ))}
      </select>
    </label>
  );
}

function PropertyForm({ property = null }) {
  const isEditing = Boolean(property);
  const router = useRouter();
  const [values, setValues] = useState(() => {
    if (!property) return INITIAL_VALUES;
    return Object.fromEntries(
      Object.keys(INITIAL_VALUES).map((key) => [
        key,
        property[key] ?? (key === "latitude" || key === "longitude" ? null : ""),
      ]),
    );
  });
  const listingStatus = property?.listingStatus || "Draft";
  const [feedback, setFeedback] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [addressQuery, setAddressQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionState, setSuggestionState] = useState("idle");
  const [suggestionError, setSuggestionError] = useState("");
  const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
  const formRef = useRef(null);
  const addressFieldRef = useRef(null);
  const autocompleteControllerRef = useRef(null);

  useEffect(() => {
    if (!isSuggestionsOpen || addressQuery.trim().length < 3) return undefined;

    const controller = new AbortController();
    autocompleteControllerRef.current = controller;
    const timeoutId = window.setTimeout(async () => {
      setSuggestionState("loading");
      try {
        const response = await fetch(
          `/api/geoapify/autocomplete?q=${encodeURIComponent(addressQuery.trim())}`,
          { signal: controller.signal },
        );
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Pencarian alamat gagal.");
        }

        setSuggestions(result.suggestions);
        setSuggestionState(result.suggestions.length ? "results" : "empty");
      } catch (error) {
        if (error.name === "AbortError") return;
        setSuggestions([]);
        setSuggestionState("error");
        setSuggestionError(
          error instanceof TypeError
            ? "Tidak dapat menghubungi layanan pencarian alamat. Periksa koneksi Anda."
            : error.message || "Pencarian alamat gagal. Silakan coba lagi.",
        );
      }
    }, 350);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
      if (autocompleteControllerRef.current === controller) {
        autocompleteControllerRef.current = null;
      }
    };
  }, [addressQuery, isSuggestionsOpen]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (!addressFieldRef.current?.contains(event.target)) {
        setIsSuggestionsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    return () => document.removeEventListener("pointerdown", handleOutsideClick);
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]: value,
      ...(name === "fullAddress" ? { latitude: null, longitude: null } : {}),
    }));
    setFeedback(null);
    if (name === "fullAddress") {
      autocompleteControllerRef.current?.abort();
      setAddressQuery(value);
      setIsSuggestionsOpen(true);
      setSuggestions([]);
      setSuggestionState("idle");
      setSuggestionError("");
    }
  }

  function selectAddress(suggestion) {
    autocompleteControllerRef.current?.abort();
    setValues((current) => ({
      ...current,
      fullAddress: suggestion.formatted,
      province: suggestion.province || "",
      city: suggestion.city || "",
      district: suggestion.district || "",
      subdistrict: suggestion.subdistrict || "",
      postalCode: suggestion.postalCode || "",
      latitude: suggestion.latitude,
      longitude: suggestion.longitude,
    }));
    setAddressQuery(suggestion.formatted);
    setSuggestions([]);
    setSuggestionState("idle");
    setSuggestionError("");
    setIsSuggestionsOpen(false);
  }

  function handleSubmit(event, nextListingStatus) {
    event.preventDefault();
    if (!formRef.current?.reportValidity()) return;

    const normalizedName = values.name.trim();
    if (!normalizedName) {
      setFeedback({ type: "error", text: "Nama properti wajib diisi." });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const propertyData = {
        ...values,
        name: normalizedName,
        description: values.description.trim(),
        fullAddress: values.fullAddress.trim(),
        listingStatus: nextListingStatus,
      };

      if (isEditing) {
        updateMockProperty(property.id, propertyData);
        setFeedback({
          type: "success",
          text: "Perubahan tersimpan. Kembali ke daftar properti…",
        });
        window.setTimeout(() => router.push("/admin/properties"), 850);
      } else {
        saveMockProperty({
          ...propertyData,
          createdAt: new Date().toISOString(),
          id: window.crypto.randomUUID(),
        });
        setFeedback({
          type: "success",
          text:
            nextListingStatus === "Published"
              ? "Properti dipublikasikan di demo browser ini."
              : "Draf disimpan di demo browser ini.",
        });
      }
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error
            ? `Properti tidak dapat disimpan: ${error.message}`
            : "Properti tidak dapat disimpan. Silakan coba lagi.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[980px]">
      <div className="mb-6 flex items-start gap-3">
        <Link
          aria-label="Kembali ke daftar properti"
          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e1d9] bg-white text-[#77756d] transition-colors hover:bg-[#f1f0eb]"
          href="/admin/properties"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4 rotate-180"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
            viewBox="0 0 24 24"
          >
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        </Link>
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Ruang kerja properti
          </p>
          <h2 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">
            {isEditing ? "Edit properti" : "Buat daftar properti"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#77756d]">
            {isEditing
              ? "Perbarui informasi penting tentang properti ini."
              : "Tambahkan informasi penting. Anda dapat memperbarui daftar ini nanti."}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-5 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#d7e5d9] bg-[#f0f6f1] text-[#42684c]"
              : "border-[#e7c7c1] bg-[#fbf2f0] text-[#94594e]"
          }`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          {feedback.type === "success" && (
            <AdminIcon className="mt-0.5 h-4 w-4 shrink-0" name="check" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        className="rounded-2xl border border-[#e9e7e0] bg-white p-5 sm:p-8"
        onSubmit={(event) => handleSubmit(event, listingStatus)}
        ref={formRef}
      >
        <FormSection
          description="Informasi utama yang membantu calon penghuni mengenal properti Anda."
          title="Informasi Dasar"
        >
          <TextField
            label="Nama Properti"
            name="name"
            onChange={handleChange}
            placeholder="mis. Huniya Residence"
            required
            value={values.name}
          />
          <label className={`${LABEL_CLASS} sm:col-span-2`} htmlFor="description">
            Deskripsi
            <textarea
              className={`${INPUT_CLASS} min-h-24 resize-y py-3`}
              id="description"
              maxLength={1200}
              name="description"
              onChange={handleChange}
              placeholder="Tuliskan gambaran singkat tentang properti."
              value={values.description}
            />
          </label>
          <SelectField
            label="Jenis Properti"
            name="propertyType"
            onChange={handleChange}
            options={["Male", "Female", "Mixed"]}
            optionLabels={{ Male: "Khusus pria", Female: "Khusus wanita", Mixed: "Campuran" }}
            value={values.propertyType}
          />
          <SelectField
            label="Kategori Properti"
            name="propertyCategory"
            onChange={handleChange}
            options={["Exclusive", "Standard"]}
            optionLabels={{ Exclusive: "Eksklusif", Standard: "Standar" }}
            value={values.propertyCategory}
          />
        </FormSection>

        <FormSection
          description="Lokasi tempat penghuni dapat menemukan properti."
          title="Informasi Lokasi"
        >
          <TextField label="Provinsi" name="province" onChange={handleChange} value={values.province} />
          <TextField label="Kota" name="city" onChange={handleChange} value={values.city} />
          <TextField label="Kecamatan" name="district" onChange={handleChange} value={values.district} />
          <TextField label="Kelurahan / Desa" name="subdistrict" onChange={handleChange} value={values.subdistrict} />
          <TextField
            label="Kode Pos"
            name="postalCode"
            onChange={handleChange}
            value={values.postalCode}
          />
          <div
            className={`${LABEL_CLASS} relative sm:col-span-2`}
            ref={addressFieldRef}
          >
            <label htmlFor="fullAddress">Alamat Lengkap</label>
            <textarea
              aria-autocomplete="list"
              aria-controls="address-suggestions"
              aria-expanded={isSuggestionsOpen}
              aria-haspopup="listbox"
              aria-label="Alamat Lengkap"
              className={`${INPUT_CLASS} min-h-20 resize-y py-3`}
              id="fullAddress"
              name="fullAddress"
              onChange={handleChange}
              onFocus={() => {
                if (values.fullAddress.trim().length >= 3) {
                  setAddressQuery(values.fullAddress);
                  setIsSuggestionsOpen(true);
                  setSuggestions([]);
                  setSuggestionState("idle");
                  setSuggestionError("");
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setIsSuggestionsOpen(false);
                } else if (event.key === "ArrowDown" && suggestions.length) {
                  event.preventDefault();
                  addressFieldRef.current
                    ?.querySelector('[role="option"]')
                    ?.focus();
                }
              }}
              placeholder="Nama jalan, gedung, dan nomor"
              role="combobox"
              value={values.fullAddress}
            />
            {isSuggestionsOpen && addressQuery.trim().length >= 3 && (
              <div
                className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-[#e4e1d9] bg-white py-1 shadow-lg"
                id="address-suggestions"
                role="listbox"
              >
                {suggestionState === "loading" && (
                  <p className="px-3.5 py-3 text-xs text-[#77756d]" role="status">
                    Mencari alamat…
                  </p>
                )}
                {suggestionState === "empty" && (
                  <p className="px-3.5 py-3 text-xs text-[#77756d]" role="status">
                    Tidak ada alamat yang cocok.
                  </p>
                )}
                {suggestionState === "error" && (
                  <p className="px-3.5 py-3 text-xs text-[#94594e]" role="alert">
                    {suggestionError} Anda juga dapat mengisi alamat secara manual.
                  </p>
                )}
                {suggestionState === "results" &&
                  suggestions.map((suggestion, index) => (
                    <button
                      aria-selected="false"
                      className="block w-full px-3.5 py-3 text-left text-xs leading-5 text-[#373630] transition-colors hover:bg-[#f7f6f2] focus:bg-[#f7f6f2] focus:outline-none"
                      key={`${suggestion.formatted}-${index}`}
                      onClick={() => selectAddress(suggestion)}
                      role="option"
                      type="button"
                    >
                      {suggestion.formatted}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </FormSection>

        <div className="flex flex-col-reverse justify-between gap-3 pt-6 sm:flex-row sm:items-center">
          <p className="text-[11px] leading-5 text-[#89877f]">
            * Wajib diisi. Data disimpan di penyimpanan demo browser ini.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedbd2] px-5 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
              href="/admin/properties"
            >
              Batal
            </Link>
            {isEditing ? (
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60"
                disabled={isSaving}
                onClick={(event) => handleSubmit(event, listingStatus)}
                type="button"
              >
                {isSaving ? "Menyimpan…" : "Simpan Perubahan"}
                {!isSaving && <AdminIcon className="h-4 w-4" name="check" />}
              </button>
            ) : (
              <>
                <button
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedbd2] px-5 text-xs font-medium transition-colors hover:bg-[#f7f6f2] disabled:cursor-wait disabled:opacity-60"
                  disabled={isSaving}
                  onClick={(event) => handleSubmit(event, "Draft")}
                  type="button"
                >
                  Simpan sebagai Draf
                </button>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60"
                  disabled={isSaving}
                  onClick={(event) => handleSubmit(event, "Published")}
                  type="button"
                >
                  {isSaving ? "Menyimpan…" : "Publikasikan"}
                  {!isSaving && <AdminIcon className="h-4 w-4" name="arrow" />}
                </button>
              </>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

export default PropertyForm;
