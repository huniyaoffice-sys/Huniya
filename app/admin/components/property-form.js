"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AdminIcon from "./admin-icon";
import PropertyImageManager from "./property-image-manager";
import { useFacilities } from "../hooks/use-facilities";
import {
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPES,
} from "../../../lib/property-types";
import {
  createPropertyAction,
  updatePropertyAction,
} from "../properties/actions";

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
  startingPrice: "",
  ownerWhatsapp: "",
  listingStatus: "Draft",
};

const INPUT_CLASS =
  "mt-2 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition placeholder:text-[#b0ada4] focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10";

const LABEL_CLASS = "block text-xs font-medium text-[#56554e]";
const MIN_MONTHLY_PRICE = 100_000;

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
  inputMode,
  readOnly = false,
  hint,
}) {
  return (
    <label className={LABEL_CLASS} htmlFor={name}>
      {label}
      {required && <span className="ml-1 text-[#a56a58]">*</span>}
      <input
        className={`${INPUT_CLASS} ${readOnly ? "bg-[#f7f6f2] text-[#77756d]" : ""}`}
        id={name}
        inputMode={inputMode}
        maxLength={maxLength}
        name={name}
        onChange={onChange}
        placeholder={placeholder}
        readOnly={readOnly}
        required={required}
        type={type}
        value={value}
      />
      {hint && (
        <span className="mt-1.5 block text-[11px] font-normal leading-5 text-[#89877f]">
          {hint}
        </span>
      )}
    </label>
  );
}

function SelectField({
  label,
  name,
  value,
  onChange,
  required = false,
  options,
  optionLabels = {},
}) {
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

function getAddressRegionFallback(address) {
  // "Kota Bandung 40123" -> city Bandung, postalCode 40123.
  // "Kota Bandung, Jawa Barat 40123" -> city Bandung, postalCode 40123.
  // "Kab. Sleman, DI Yogyakarta 55281" -> city Sleman, postalCode 55281.
  // "Jl. Kota Baru No.5, Kecamatan X, Kota Bandung 40123" -> city Bandung.
  const text = typeof address === "string" ? address : "";
  const cityMatches = [
    ...text.matchAll(/(?:^|,)\s*(?:Kota|Kabupaten|Kab\.?)\s+([^,]+)/gi),
  ];
  const postalCodes = text.match(/\b\d{5}\b/g) || [];
  const city = cityMatches.at(-1)?.[1] || "";

  return {
    city: city.replace(/\s+\d{5}\s*$/, "").trim(),
    postalCode: postalCodes.at(-1) || "",
  };
}

function parseManualCoordinates(value) {
  const text = value.trim();
  if (!text) return { empty: true };

  const parts = text.includes(",")
    ? text.split(",").map((part) => part.trim())
    : text.split(/\s+/);
  const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

  if (parts.length !== 2 || !parts.every((part) => numberPattern.test(part))) {
    return {
      error: "Masukkan koordinat dengan format latitude, longitude.",
    };
  }

  const latitude = Number(parts[0]);
  const longitude = Number(parts[1]);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      error: "Latitude harus -90 sampai 90 dan longitude -180 sampai 180.",
    };
  }

  return { latitude, longitude };
}

function getMatchLevelLabel(matchLevel) {
  if (matchLevel === "building") return "Titik bangunan";
  if (matchLevel === "street") return "Titik di jalan (perkiraan)";
  return "Area kasar, cek manual";
}

function isRoughMatch(matchLevel) {
  return matchLevel !== "building" && matchLevel !== "street";
}

function getInitialValues(property) {
  if (!property) return INITIAL_VALUES;

  return {
    ...INITIAL_VALUES,
    ...Object.fromEntries(
      Object.keys(INITIAL_VALUES).map((key) => [
        key,
        key === "startingPrice"
          ? property.startingPrice == null
            ? ""
            : String(property.startingPrice)
          : property[key] ?? INITIAL_VALUES[key],
      ]),
    ),
  };
}

function getInitialLocation(property) {
  if (
    typeof property?.latitude !== "number" ||
    typeof property?.longitude !== "number"
  ) {
    return null;
  }
  return {
    latitude: property.latitude,
    longitude: property.longitude,
    source: "saved",
  };
}

function PropertyForm({ property = null, facilities = [] }) {
  const isEditing = Boolean(property);
  const router = useRouter();
  const {
    facilities: availableFacilities,
    isLoading: isLoadingFacilities,
    error: facilitiesError,
  } = useFacilities(facilities);
  const [values, setValues] = useState(() => getInitialValues(property));
  const [selectedFacilityIds, setSelectedFacilityIds] = useState(
    () => property?.facilityIds ?? [],
  );
  const [baseLocation, setBaseLocation] = useState(() =>
    getInitialLocation(property),
  );
  const [selectedSuggestion, setSelectedSuggestion] = useState(null);
  const [addressChanged, setAddressChanged] = useState(false);
  const [manualCoordinates, setManualCoordinates] = useState("");
  const [manualCoordinateError, setManualCoordinateError] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPhotoBusy, setIsPhotoBusy] = useState(false);
  const [createdPropertyId, setCreatedPropertyId] = useState(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionState, setSuggestionState] = useState("idle");
  const [suggestionError, setSuggestionError] = useState("");
  const [usedFallback, setUsedFallback] = useState(false);
  const formRef = useRef(null);
  const imageManagerRef = useRef(null);
  const createdPropertyIdRef = useRef(null);
  const geocodingControllerRef = useRef(null);
  const geocodingLockRef = useRef(false);
  const submitLockRef = useRef(false);

  function handleImageUploadsSettled(result) {
    if (!createdPropertyIdRef.current) return;
    setFeedback(
      result.failedCount
        ? {
            type: "error",
            text: "Properti tersimpan, tetapi sebagian foto belum terunggah. Periksa pesan per foto dan coba lagi.",
          }
        : {
            type: "success",
            text: "Properti tersimpan dan semua foto berhasil diunggah.",
          },
    );
  }

  const hasCoordinates =
    typeof values.latitude === "number" &&
    typeof values.longitude === "number";
  const mapUrl = hasCoordinates
    ? `https://www.google.com/maps?q=${values.latitude},${values.longitude}`
    : "";
  const detectedRegions = [
    values.province,
    values.city,
    values.district,
    values.subdistrict,
    values.postalCode,
  ]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
  const hasManualCoordinateText = Boolean(manualCoordinates.trim());
  const locationDescription = hasCoordinates
    ? hasManualCoordinateText
      ? "Koordinat manual aktif"
      : selectedSuggestion
        ? "Lokasi dipilih"
        : baseLocation?.source === "saved"
          ? "Lokasi tersimpan"
          : ""
    : "";

  function handleChange(event) {
    const { name, value } = event.target;
    setFeedback(null);

    if (name === "fullAddress") {
      geocodingControllerRef.current?.abort();
      geocodingControllerRef.current = null;
      geocodingLockRef.current = false;
      setIsGeocoding(false);
      setValues((current) => ({
        ...current,
        fullAddress: value,
        province: "",
        city: "",
        district: "",
        subdistrict: "",
        postalCode: "",
        latitude: null,
        longitude: null,
      }));
      setBaseLocation(null);
      setSelectedSuggestion(null);
      setAddressChanged(true);
      setManualCoordinates("");
      setManualCoordinateError("");
      setSuggestions([]);
      setSuggestionState("idle");
      setSuggestionError("");
      setUsedFallback(false);
      return;
    }

    setValues((current) => ({ ...current, [name]: value }));
  }

  async function searchLocation() {
    if (geocodingLockRef.current) return;

    const controller = new AbortController();
    geocodingControllerRef.current = controller;
    geocodingLockRef.current = true;
    setIsGeocoding(true);
    setSuggestions([]);
    setSuggestionState("loading");
    setSuggestionError("");
    setUsedFallback(false);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/geoapify/geocode?q=${encodeURIComponent(values.fullAddress.trim())}`,
        { cache: "no-store", signal: controller.signal },
      );
      let result;
      try {
        result = await response.json();
      } catch (error) {
        if (error?.name === "AbortError" || controller.signal.aborted) return;
        setSuggestionState("error");
        setSuggestionError(
          "Hasil pencarian alamat tidak dapat dibaca. Silakan coba lagi.",
        );
        return;
      }

      if (controller.signal.aborted) return;

      if (!response.ok) {
        setSuggestionState("error");
        setSuggestionError(
          typeof result?.error === "string"
            ? result.error
            : "Pencarian alamat gagal. Silakan coba lagi.",
        );
        return;
      }

      const nextSuggestions = Array.isArray(result?.suggestions)
        ? result.suggestions.slice(0, 3)
        : [];
      setSuggestions(nextSuggestions);
      setUsedFallback(result?.usedFallback === true);
      setSuggestionState(nextSuggestions.length ? "results" : "empty");
    } catch (error) {
      if (error?.name === "AbortError" || controller.signal.aborted) return;
      setSuggestionState("error");
      setSuggestionError(
        "Tidak dapat menghubungi layanan pencarian alamat. Silakan coba lagi.",
      );
    } finally {
      if (geocodingControllerRef.current === controller) {
        geocodingControllerRef.current = null;
        geocodingLockRef.current = false;
        setIsGeocoding(false);
      }
    }
  }

  function selectSuggestion(suggestion) {
    if (
      typeof suggestion.latitude !== "number" ||
      !Number.isFinite(suggestion.latitude) ||
      suggestion.latitude < -90 ||
      suggestion.latitude > 90 ||
      typeof suggestion.longitude !== "number" ||
      !Number.isFinite(suggestion.longitude) ||
      suggestion.longitude < -180 ||
      suggestion.longitude > 180
    ) {
      setFeedback({
        type: "error",
        text: "Koordinat lokasi tidak valid. Pilih kandidat lain atau isi manual.",
      });
      return;
    }

    const fallback = getAddressRegionFallback(values.fullAddress);
    const province =
      typeof suggestion.province === "string" ? suggestion.province : "";
    const city =
      (typeof suggestion.city === "string" && suggestion.city) ||
      fallback.city;
    const district =
      typeof suggestion.district === "string" ? suggestion.district : "";
    const subdistrict =
      typeof suggestion.subdistrict === "string" ? suggestion.subdistrict : "";
    const postalCode =
      (typeof suggestion.postalCode === "string" && suggestion.postalCode) ||
      fallback.postalCode;

    setValues((current) => ({
      ...current,
      province,
      city,
      district,
      subdistrict,
      postalCode,
      latitude: suggestion.latitude,
      longitude: suggestion.longitude,
    }));
    setBaseLocation({
      latitude: suggestion.latitude,
      longitude: suggestion.longitude,
      source: "geocoding",
    });
    setSelectedSuggestion(suggestion);
    setAddressChanged(false);
    setManualCoordinates("");
    setManualCoordinateError("");
    setFeedback(null);
  }

  function handleManualCoordinatesChange(event) {
    const value = event.target.value;
    setManualCoordinates(value);
    setManualCoordinateError("");
    setFeedback(null);

    const parsed = parseManualCoordinates(value);
    if (parsed.empty) {
      setValues((current) => ({
        ...current,
        latitude: baseLocation?.latitude ?? null,
        longitude: baseLocation?.longitude ?? null,
      }));
      return;
    }
    if (parsed.error) {
      setValues((current) => ({
        ...current,
        latitude: null,
        longitude: null,
      }));
      setManualCoordinateError(parsed.error);
      return;
    }

    const fallback = getAddressRegionFallback(values.fullAddress);
    setValues((current) => ({
      ...current,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      ...(!selectedSuggestion
        ? {
            city: current.city || fallback.city,
            postalCode: current.postalCode || fallback.postalCode,
          }
        : {}),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitLockRef.current || isPhotoBusy) return;
    if (createdPropertyIdRef.current && !isEditing) {
      setFeedback({
        type: "error",
        text: "Properti sudah tersimpan. Coba lagi foto yang gagal diunggah.",
      });
      return;
    }
    if (!formRef.current?.reportValidity()) return;

    const name = values.name.trim();
    if (!name || name.length > 150) {
      setFeedback({
        type: "error",
        text: "Nama properti wajib diisi (1 sampai 150 karakter).",
      });
      return;
    }

    if (manualCoordinateError) {
      setFeedback({ type: "error", text: manualCoordinateError });
      return;
    }

    const rawPrice = values.startingPrice.trim();
    const normalizedPrice = rawPrice.replace(/^rp/i, "").replace(/\s/g, "");
    const pricePattern = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/;
    if (
      (rawPrice && !normalizedPrice) ||
      (normalizedPrice && !pricePattern.test(normalizedPrice))
    ) {
      setFeedback({
        type: "error",
        text: "Tulis harga dalam angka penuh, contoh 1.500.000.",
      });
      return;
    }
    const startingPrice = normalizedPrice
      ? Number(normalizedPrice.replace(/\./g, ""))
      : null;
    if (startingPrice !== null && startingPrice < MIN_MONTHLY_PRICE) {
      setFeedback({
        type: "error",
        text: "Harga per bulan di bawah Rp100.000 kemungkinan salah ketik.",
      });
      return;
    }
    if (
      startingPrice !== null &&
      (!Number.isSafeInteger(startingPrice) || startingPrice > 100_000_000)
    ) {
      setFeedback({
        type: "error",
        text: "Harga mulai maksimal Rp100.000.000 per bulan.",
      });
      return;
    }

    if (values.listingStatus === "Published" && !hasCoordinates) {
      setFeedback({
        type: "error",
        text: "Cari lokasi atau isi koordinat manual sebelum menerbitkan.",
      });
      return;
    }
    const hasLatitude = values.latitude !== null;
    const hasLongitude = values.longitude !== null;
    if (hasLatitude !== hasLongitude) {
      setFeedback({
        type: "error",
        text: "Koordinat latitude dan longitude harus diisi berpasangan.",
      });
      return;
    }
    if (
      hasCoordinates &&
      (!Number.isFinite(values.latitude) ||
        !Number.isFinite(values.longitude) ||
        values.latitude < -90 ||
        values.latitude > 90 ||
        values.longitude < -180 ||
        values.longitude > 180)
    ) {
      setFeedback({
        type: "error",
        text: "Latitude harus -90 sampai 90 dan longitude -180 sampai 180.",
      });
      return;
    }

    const input = {
      name,
      description: values.description.trim(),
      propertyType: values.propertyType || null,
      propertyCategory: values.propertyCategory || null,
      facilityIds: selectedFacilityIds,
      province: values.province,
      city: values.city,
      district: values.district,
      subdistrict: values.subdistrict,
      postalCode: values.postalCode,
      fullAddress: values.fullAddress.trim(),
      latitude: hasCoordinates ? values.latitude : null,
      longitude: hasCoordinates ? values.longitude : null,
      startingPrice,
      ownerWhatsapp: values.ownerWhatsapp.trim() || null,
      listingStatus: values.listingStatus,
    };

    submitLockRef.current = true;
    setIsSaving(true);
    setFeedback(null);
    let shouldNavigate = false;

    try {
      const result = isEditing
        ? await updatePropertyAction(property.id, input)
        : await createPropertyAction(input);

      if (result?.status !== "success") {
        setFeedback({
          type: "error",
          text: result?.message || "Properti tidak dapat disimpan. Silakan coba lagi.",
        });
        return;
      }

      if (!isEditing) {
        const newPropertyId = result.property?.id;
        if (typeof newPropertyId !== "string") {
          throw new Error("ID properti tidak tersedia setelah penyimpanan.");
        }
        createdPropertyIdRef.current = newPropertyId;
        setCreatedPropertyId(newPropertyId);
        const uploadResult =
          await imageManagerRef.current?.uploadPending(newPropertyId);
        if (!uploadResult?.success) {
          setFeedback({
            type: "error",
            text: "Properti tersimpan, tetapi sebagian foto belum terunggah. Periksa pesan per foto dan coba lagi.",
          });
          return;
        }
      }

      setFeedback({ type: "success", text: result.message });
      shouldNavigate = true;
      window.setTimeout(() => {
        router.push("/admin/properties");
        router.refresh();
      }, 700);
    } catch {
      setFeedback({
        type: "error",
        text: "Properti tidak dapat disimpan. Silakan coba lagi.",
      });
    } finally {
      if (!shouldNavigate) {
        submitLockRef.current = false;
        setIsSaving(false);
      }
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
        onSubmit={handleSubmit}
        ref={formRef}
      >
        <FormSection
          description="Informasi utama yang membantu calon penghuni mengenal properti Anda."
          title="Informasi Dasar"
        >
          <TextField
            label="Nama properti"
            maxLength={150}
            name="name"
            onChange={handleChange}
            placeholder="mis. Huniya Residence"
            required
            value={values.name}
          />
          {isEditing && (
            <TextField
              label="Kode properti"
              name="code"
              readOnly
              value={property.code}
            />
          )}
          <SelectField
            label="Tipe properti"
            name="propertyType"
            onChange={handleChange}
            options={PROPERTY_TYPES}
            optionLabels={PROPERTY_TYPE_LABELS}
            value={values.propertyType}
          />
          <SelectField
            label="Kategori properti"
            name="propertyCategory"
            onChange={handleChange}
            options={["Exclusive", "Standard"]}
            optionLabels={{ Exclusive: "Eksklusif", Standard: "Standar" }}
            value={values.propertyCategory}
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
        </FormSection>

        <FormSection
          description="Pilih fasilitas dan fitur yang tersedia di properti ini."
          title="Fasilitas & Fitur"
        >
          <div className="sm:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#77756d]">
                {selectedFacilityIds.length} fasilitas dipilih
              </p>
            </div>
            {facilitiesError ? (
              <p className="text-xs text-[#94594e]" role="alert">
                Katalog fasilitas tidak dapat dimuat: {facilitiesError}
              </p>
            ) : isLoadingFacilities ? (
              <p className="text-xs text-[#89877f]" role="status">
                Memuat fasilitas…
              </p>
            ) : availableFacilities.length === 0 ? (
              <p className="text-xs leading-5 text-[#89877f]">
                Belum ada fasilitas.{" "}
                <Link
                  className="font-medium text-[#806440] underline underline-offset-2"
                  href="/admin/facilities"
                >
                  Tambahkan di katalog fasilitas
                </Link>
                .
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableFacilities.map((facility) => {
                  const isSelected = selectedFacilityIds.includes(facility.id);
                  return (
                    <button
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-[#292923] bg-[#292923] text-white"
                          : "border-[#dedbd2] bg-white text-[#56554e] hover:bg-[#f7f6f2]"
                      }`}
                      disabled={isSaving}
                      key={facility.id}
                      onClick={() =>
                        setSelectedFacilityIds((current) =>
                          isSelected
                            ? current.filter((id) => id !== facility.id)
                            : [...current, facility.id],
                        )
                      }
                      type="button"
                    >
                      <AdminIcon
                        className="h-4 w-4"
                        name={facility.icon || "properties"}
                      />
                      {facility.name}
                      {isSelected && (
                        <AdminIcon className="h-3.5 w-3.5" name="check" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </FormSection>

        <FormSection
          description="Tempel alamat lengkap, lalu pilih hasil geocoding atau isi koordinat secara manual."
          title="Lokasi"
        >
          <div className="sm:col-span-2">
            <label className={LABEL_CLASS} htmlFor="fullAddress">
              Alamat lengkap
            </label>
            <textarea
              className={`${INPUT_CLASS} min-h-24 resize-y py-3`}
              id="fullAddress"
              maxLength={500}
              name="fullAddress"
              onChange={handleChange}
              placeholder="Tempel alamat lengkap dari Google Maps"
              value={values.fullAddress}
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#dedbd2] px-4 text-xs font-medium transition-colors hover:bg-[#f7f6f2] disabled:cursor-wait disabled:opacity-60"
                disabled={isGeocoding || values.fullAddress.trim().length < 5}
                onClick={searchLocation}
                type="button"
              >
                {isGeocoding ? "Mencari lokasi…" : "Cari lokasi"}
              </button>
              {addressChanged && (
                <span className="text-xs text-[#94594e]">
                  Alamat berubah, cari lokasi lagi
                </span>
              )}
            </div>

            {suggestionState === "loading" && (
              <p className="mt-3 text-xs text-[#77756d]" role="status">
                Mencari kandidat lokasi…
              </p>
            )}
            {suggestionState === "error" && (
              <p className="mt-3 text-xs text-[#94594e]" role="alert">
                {suggestionError}
              </p>
            )}
            {suggestionState === "empty" && (
              <p className="mt-3 text-xs text-[#77756d]" role="status">
                Lokasi tidak ditemukan
              </p>
            )}
            {usedFallback && (
              <p className="mt-3 rounded-lg bg-[#fbf5e9] px-3 py-2 text-xs text-[#795d32]">
                Nomor/rincian alamat dilewati, posisi hanya perkiraan
              </p>
            )}

            {suggestionState === "results" && (
              <div className="mt-3 space-y-2" role="list">
                {suggestions.map((suggestion, index) => {
                  const isSelected = selectedSuggestion === suggestion;
                  return (
                    <button
                      aria-pressed={isSelected}
                      className={`block w-full rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        isSelected
                          ? "border-[#9b7e53] bg-[#fbf8f2]"
                          : "border-[#e9e7e0] hover:bg-[#f7f6f2]"
                      }`}
                      key={`${suggestion.latitude}-${suggestion.longitude}-${index}`}
                      onClick={() => selectSuggestion(suggestion)}
                      type="button"
                    >
                      <span className="block text-xs leading-5 text-[#373630]">
                        {suggestion.formatted}
                      </span>
                      <span className="mt-1 block text-[11px] text-[#77756d]">
                        {getMatchLevelLabel(suggestion.matchLevel)}
                        {typeof suggestion.confidence === "number" &&
                          ` · Keyakinan ${Math.round(suggestion.confidence * 100)}%`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedSuggestion && isRoughMatch(selectedSuggestion.matchLevel) && (
              <p
                className="mt-3 rounded-xl border border-[#e6c58e] bg-[#fff8e9] px-3.5 py-3 text-xs font-medium leading-5 text-[#795d32]"
                role="alert"
              >
                Lokasi hanya area kasar. Periksa di Google Maps atau isi koordinat
                manual.
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <TextField
              hint="Contoh: -6.2615, 106.8225"
              label="Koordinat manual (tempel dari Google Maps)"
              name="manualCoordinates"
              onChange={handleManualCoordinatesChange}
              placeholder="Latitude, longitude"
              value={manualCoordinates}
            />
            {manualCoordinateError && (
              <p className="mt-2 text-xs text-[#94594e]" role="alert">
                {manualCoordinateError}
              </p>
            )}
            {detectedRegions.length > 0 && (
              <p className="mt-3 text-xs leading-5 text-[#77756d]">
                Terdeteksi: {detectedRegions.join(", ")}
              </p>
            )}
            {hasCoordinates && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {locationDescription && (
                  <span className="text-[#77756d]">{locationDescription}</span>
                )}
                <a
                  className="font-medium text-[#806440] underline underline-offset-2"
                  href={mapUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Buka di Google Maps
                </a>
              </div>
            )}
          </div>
        </FormSection>

        <FormSection
          description="Informasi harga dan kontak yang dapat digunakan calon penghuni."
          title="Harga & Kontak"
        >
          <TextField
            hint="Per bulan, contoh Rp1.500.000"
            inputMode="text"
            label="Harga mulai dari"
            name="startingPrice"
            onChange={handleChange}
            placeholder="mis. 1.500.000"
            value={values.startingPrice}
          />
          <TextField
            hint="Contoh: 0812xxxxxxx atau +62812xxxxxxx"
            label="Nomor WhatsApp pemilik"
            name="ownerWhatsapp"
            onChange={handleChange}
            placeholder="0812xxxxxxx"
            value={values.ownerWhatsapp}
          />
          <SelectField
            label="Status publikasi"
            name="listingStatus"
            onChange={handleChange}
            options={["Draft", "Published"]}
            optionLabels={{ Draft: "Draft", Published: "Published" }}
            required
            value={values.listingStatus}
          />
        </FormSection>

        <FormSection
          description="Unggah maksimal 10 gambar properti, lalu atur sampul dan urutannya."
          title="Foto Properti"
        >
          <div className="sm:col-span-2">
            <PropertyImageManager
              onBusyChange={setIsPhotoBusy}
              onUploadsSettled={handleImageUploadsSettled}
              propertyId={property?.id ?? createdPropertyId}
              ref={imageManagerRef}
            />
          </div>
        </FormSection>

        <div className="flex flex-col-reverse justify-between gap-3 pt-6 sm:flex-row sm:items-center">
          <p className="text-[11px] leading-5 text-[#89877f]">
            <span className="text-[#a56a58]">*</span> Wajib diisi. Data akan
            disimpan ke database.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedbd2] px-5 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
              href="/admin/properties"
            >
              Batal
            </Link>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60"
              disabled={isSaving || isPhotoBusy || Boolean(createdPropertyId)}
              type="submit"
            >
              {isSaving
                ? "Menyimpan…"
                : createdPropertyId
                  ? "Properti tersimpan"
                  : isEditing
                    ? "Simpan Perubahan"
                    : "Simpan Properti"}
              {!isSaving && !createdPropertyId && (
                <AdminIcon className="h-4 w-4" name="check" />
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default PropertyForm;
