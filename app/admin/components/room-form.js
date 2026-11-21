"use client";

import { useState } from "react";
import AdminIcon from "./admin-icon";
import FacilityPicker from "./facility-picker";
import { saveTargetFacilityAssignments } from "../lib/mock-facilities";
import {
  deleteMockRoom,
  saveMockRoom,
  updateMockRoom,
} from "../lib/mock-rooms";

const EMPTY_ROOM = {
  name: "",
  code: "",
  category: "",
  customCategory: "",
  description: "",
  length: "",
  width: "",
  floorNumber: "",
  bedType: "",
  bathroomType: "",
  furnishing: "",
  ac: "",
  window: "",
  totalUnits: "1",
  availableUnits: "1",
  occupiedUnits: "0",
  monthlyPrice: "",
  weeklyPrice: "",
  dailyPrice: "",
  deposit: "",
  depositRefundable: "UNKNOWN",
};

const INPUT_CLASS =
  "mt-2 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition placeholder:text-[#b0ada4] focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10";
const LABEL_CLASS = "block text-xs font-medium text-[#56554e]";

const ROOM_CATEGORIES = ["Standard", "Deluxe", "Premium", "Custom"];
const OPTION_LABELS = {
  Standard: "Standar",
  Deluxe: "Deluks",
  Premium: "Premium",
  Custom: "Kustom",
  Single: "Tempat tidur single",
  Double: "Tempat tidur double",
  Queen: "Tempat tidur queen",
  King: "Tempat tidur king",
  Private: "Pribadi",
  Shared: "Bersama",
  "Fully Furnished": "Berperabot lengkap",
  "Semi Furnished": "Berperabot sebagian",
  Unfurnished: "Tanpa perabot",
  Yes: "Ya",
  No: "Tidak",
  YES: "Ya",
  NO: "Tidak",
  UNKNOWN: "Tidak diketahui",
};

function displayAvailability(availableUnits, totalUnits) {
  if (totalUnits === 0) return "Unavailable";
  if (availableUnits === 0) return "Fully Occupied";
  return "Available";
}

function RoomFormField({
  label,
  name,
  value,
  onChange,
  type = "text",
  required = false,
  min,
  step,
  placeholder,
}) {
  return (
    <label className={LABEL_CLASS} htmlFor={name}>
      {label}
      {required && <span className="ml-1 text-[#a56a58]">*</span>}
      <input
        className={INPUT_CLASS}
        id={name}
        min={min}
        name={name}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        step={step}
        type={type}
        value={value}
      />
    </label>
  );
}

function RoomFormSelect({ label, name, value, options, onChange, required }) {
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
            {OPTION_LABELS[option] || option}
          </option>
        ))}
      </select>
    </label>
  );
}

function RoomFormSection({ title, description, children }) {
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

function RoomForm({
  property,
  room = null,
  initialFacilityIds = [],
  onCancel,
  onSaved,
}) {
  const isEditing = Boolean(room);
  const [values, setValues] = useState(() => {
    if (!room) return EMPTY_ROOM;
    return {
      ...EMPTY_ROOM,
      ...room,
      categoryType: room.categoryType || room.category || "",
      customCategory:
        room.categoryType === "Custom" ? room.category || "" : room.customCategory || "",
      length: room.size?.length ?? "",
      width: room.size?.width ?? "",
      totalUnits: String(room.totalUnits ?? 0),
      availableUnits: String(room.availableUnits ?? 0),
      occupiedUnits: String(room.occupiedUnits ?? 0),
      monthlyPrice: String(room.monthlyPrice ?? ""),
      weeklyPrice: room.weeklyPrice == null ? "" : String(room.weeklyPrice),
      dailyPrice: room.dailyPrice == null ? "" : String(room.dailyPrice),
      deposit: room.deposit == null ? "" : String(room.deposit),
      depositRefundable: room.depositRefundable || "UNKNOWN",
    };
  });
  const [feedback, setFeedback] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedFacilityIds, setSelectedFacilityIds] = useState(initialFacilityIds);

  const numericTotal = Number(values.totalUnits || 0);
  const numericAvailable = Number(values.availableUnits || 0);
  const numericOccupied = Number(values.occupiedUnits || 0);
  const availabilityStatus = displayAvailability(numericAvailable, numericTotal);
  const unitsInvalid =
    numericTotal < 0 ||
    numericAvailable < 0 ||
    numericOccupied < 0 ||
    !Number.isInteger(numericTotal) ||
    !Number.isInteger(numericAvailable) ||
    !Number.isInteger(numericOccupied) ||
    numericAvailable + numericOccupied > numericTotal;
  const hasIncompleteSize = (values.length === "") !== (values.width === "");
  const hasInvalidSize =
    hasIncompleteSize ||
    (values.length !== "" && Number(values.length) <= 0) ||
    (values.width !== "" && Number(values.width) <= 0);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) =>
      name === "category"
        ? { ...current, category: value, categoryType: value }
        : { ...current, [name]: value },
    );
    setFeedback(null);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    if (unitsInvalid) {
      setFeedback({
        type: "error",
        text: "Jumlah unit harus berupa bilangan bulat nonnegatif, dan jumlah unit tersedia serta terisi tidak boleh melebihi total unit.",
      });
      return;
    }

    if (hasInvalidSize) {
      setFeedback({
        type: "error",
        text: "Masukkan panjang dan lebar kamar dengan nilai positif, atau kosongkan keduanya.",
      });
      return;
    }

    const roomName = values.name.trim();
    if (!roomName) {
      setFeedback({ type: "error", text: "Nama kamar wajib diisi." });
      return;
    }

    if (
      values.categoryType === "Custom" &&
      !values.customCategory.trim()
    ) {
      setFeedback({
        type: "error",
        text: "Masukkan nama untuk kategori kamar kustom.",
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const roomData = {
        name: roomName,
        code: values.code.trim(),
        category:
          values.categoryType === "Custom"
            ? values.customCategory.trim()
            : values.category,
        categoryType: values.categoryType,
        description: values.description.trim(),
        size: {
          length: values.length === "" ? null : Number(values.length),
          width: values.width === "" ? null : Number(values.width),
        },
        floorNumber: values.floorNumber === "" ? null : Number(values.floorNumber),
        bedType: values.bedType,
        bathroomType: values.bathroomType,
        furnishing: values.furnishing,
        ac: values.ac,
        window: values.window,
        totalUnits: numericTotal,
        availableUnits: numericAvailable,
        occupiedUnits: numericOccupied,
        availabilityStatus,
        monthlyPrice: Number(values.monthlyPrice),
        weeklyPrice: values.weeklyPrice === "" ? null : Number(values.weeklyPrice),
        dailyPrice: values.dailyPrice === "" ? null : Number(values.dailyPrice),
        deposit: values.deposit === "" ? null : Number(values.deposit),
        depositRefundable: values.depositRefundable,
        updatedAt: new Date().toISOString(),
      };

      let savedRoomId = null;
      try {
        const targetRoomId = isEditing
          ? room.id
          : window.crypto.randomUUID();

        if (isEditing) {
          updateMockRoom(property.id, room.id, roomData);
        } else {
          saveMockRoom(property.id, {
            ...roomData,
            id: targetRoomId,
            createdAt: new Date().toISOString(),
          });
        }
        savedRoomId = targetRoomId;

        saveTargetFacilityAssignments({
          targetType: "room",
          propertyId: property.id,
          roomId: targetRoomId,
          facilityIds: selectedFacilityIds,
        });
      } catch (saveError) {
        if (savedRoomId) {
          try {
            if (isEditing) {
              updateMockRoom(property.id, room.id, room);
            } else {
              deleteMockRoom(property.id, savedRoomId);
            }
          } catch (rollbackError) {
            const rollbackMessage =
              rollbackError instanceof Error
                ? rollbackError.message
                : "Kesalahan pemulihan tidak diketahui.";
            throw new Error(
              `${saveError instanceof Error ? saveError.message : "Data kamar gagal disimpan."} Perubahan kamar mungkin tetap tersimpan karena pemulihan juga gagal: ${rollbackMessage}`,
            );
          }
        }
        throw saveError;
      }

      setFeedback({
        type: "success",
        text: isEditing ? "Tipe kamar berhasil diperbarui." : "Tipe kamar berhasil ditambahkan.",
      });
      window.setTimeout(onSaved, 500);
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error
            ? `Tipe kamar tidak dapat disimpan: ${error.message}`
            : "Tipe kamar tidak dapat disimpan. Silakan coba lagi.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  const sizeValue = (length, width) => {
    if (!length || !width) return "Tidak disebutkan";
    return `${(Number(length) * Number(width)).toFixed(2)} m²`;
  };

  return (
    <div className="mx-auto max-w-245">
      <div className="mb-6 flex items-start gap-3">
        <button
          aria-label="Kembali ke tipe kamar"
          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e1d9] bg-white text-[#77756d] transition-colors hover:bg-[#f1f0eb]"
          onClick={onCancel}
          type="button"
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
        </button>
        <div className="min-w-0">
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            {property.name}
          </p>
          <h2 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">
            {isEditing ? "Edit tipe kamar" : "Tambah tipe kamar"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#77756d]">
            {isEditing
              ? "Perbarui detail kamar dan ketersediaannya."
              : "Jelaskan tipe kamar yang ditawarkan properti ini."}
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
      >
        <RoomFormSection
          description="Nama dan dimensi tipe kamar ini."
          title="Informasi Dasar"
        >
          <RoomFormField
            label="Nama Kamar"
            name="name"
            onChange={handleChange}
            placeholder="mis. Kamar Sudut Deluks"
            required
            value={values.name}
          />
          <RoomFormField
            label="Kode Kamar"
            name="code"
            onChange={handleChange}
            placeholder="Opsional"
            value={values.code}
          />
          <RoomFormSelect
            label="Kategori Kamar"
            name="category"
            onChange={handleChange}
            options={ROOM_CATEGORIES}
            value={values.categoryType}
          />
          {values.categoryType === "Custom" && (
            <RoomFormField
              label="Nama Kategori Kustom"
              name="customCategory"
              onChange={handleChange}
              required
              value={values.customCategory}
            />
          )}
          <label className={`${LABEL_CLASS} sm:col-span-2`} htmlFor="description">
            Deskripsi
            <textarea
              className={`${INPUT_CLASS} min-h-20 resize-y py-3`}
              id="description"
              name="description"
              onChange={handleChange}
              value={values.description}
            />
          </label>
          <RoomFormField
            label="Panjang (meter)"
            min="0.01"
            name="length"
            onChange={handleChange}
            step="0.01"
            type="number"
            value={values.length}
          />
          <RoomFormField
            label="Lebar (meter)"
            min="0.01"
            name="width"
            onChange={handleChange}
            step="0.01"
            type="number"
            value={values.width}
          />
          <p className="self-end pb-2 text-[11px] text-[#89877f] sm:col-span-2">
            Perkiraan luas kamar: {sizeValue(values.length, values.width)}
          </p>
          <RoomFormField
            label="Nomor Lantai"
            name="floorNumber"
            onChange={handleChange}
            step="1"
            type="number"
            value={values.floorNumber}
          />
        </RoomFormSection>

        <RoomFormSection
          description="Konfigurasi yang tersedia untuk tipe kamar ini."
          title="Konfigurasi Kamar"
        >
          <RoomFormSelect
            label="Jenis Tempat Tidur"
            name="bedType"
            onChange={handleChange}
            options={["Single", "Double", "Queen", "King"]}
            value={values.bedType}
          />
          <RoomFormSelect
            label="Jenis Kamar Mandi"
            name="bathroomType"
            onChange={handleChange}
            options={["Private", "Shared"]}
            value={values.bathroomType}
          />
          <RoomFormSelect
            label="Perabot"
            name="furnishing"
            onChange={handleChange}
            options={["Fully Furnished", "Semi Furnished", "Unfurnished"]}
            value={values.furnishing}
          />
          <RoomFormSelect
            label="AC"
            name="ac"
            onChange={handleChange}
            options={["Yes", "No"]}
            value={values.ac}
          />
          <RoomFormSelect
            label="Jendela"
            name="window"
            onChange={handleChange}
            options={["Yes", "No"]}
            value={values.window}
          />
        </RoomFormSection>

        <RoomFormSection
          description="Penugasan hanya berlaku untuk kamar; amenitas properti dikelola terpisah."
          title="Fasilitas Kamar"
        >
          <div className="sm:col-span-2">
            <FacilityPicker
              onChange={setSelectedFacilityIds}
              scope="room"
              selectedIds={selectedFacilityIds}
            />
          </div>
        </RoomFormSection>

        <RoomFormSection
          description="Jumlah unit akan divalidasi dan ketersediaan dihitung otomatis."
          title="Kapasitas & Ketersediaan"
        >
          <RoomFormField
            label="Total Unit"
            min="0"
            name="totalUnits"
            onChange={handleChange}
            required
            step="1"
            type="number"
            value={values.totalUnits}
          />
          <RoomFormField
            label="Unit Tersedia"
            min="0"
            name="availableUnits"
            onChange={handleChange}
            required
            step="1"
            type="number"
            value={values.availableUnits}
          />
          <RoomFormField
            label="Unit Terisi"
            min="0"
            name="occupiedUnits"
            onChange={handleChange}
            required
            step="1"
            type="number"
            value={values.occupiedUnits}
          />
          <div className="flex flex-col justify-end">
            <span className={LABEL_CLASS}>Status Ketersediaan</span>
            <span className="mt-2 inline-flex min-h-11 w-fit items-center rounded-full bg-[#eeece6] px-4 text-xs text-[#77756d]">
              {availabilityStatus === "Fully Occupied"
                ? "Terisi penuh"
                : availabilityStatus === "Unavailable"
                  ? "Tidak tersedia"
                  : "Tersedia"}
            </span>
          </div>
          {(unitsInvalid || hasInvalidSize) && (
            <p className="text-xs text-[#94594e] sm:col-span-2" role="alert">
              {hasInvalidSize
                ? "Masukkan panjang dan lebar kamar dengan nilai positif, atau kosongkan keduanya."
                : "Unit tersedia dan terisi harus berupa bilangan bulat nonnegatif dan jumlahnya tidak boleh melebihi total unit."}
            </p>
          )}
        </RoomFormSection>

        <RoomFormSection
          description="Atur tarif bulanan dan harga opsional lainnya."
          title="Harga"
        >
          <RoomFormField
            label="Harga Bulanan (IDR)"
            min="0"
            name="monthlyPrice"
            onChange={handleChange}
            required
            step="1"
            type="number"
            value={values.monthlyPrice}
          />
          <RoomFormField
            label="Harga Mingguan (IDR)"
            min="0"
            name="weeklyPrice"
            onChange={handleChange}
            step="1"
            type="number"
            value={values.weeklyPrice}
          />
          <RoomFormField
            label="Harga Harian (IDR)"
            min="0"
            name="dailyPrice"
            onChange={handleChange}
            step="1"
            type="number"
            value={values.dailyPrice}
          />
          <RoomFormField
            label="Deposit (IDR)"
            min="0"
            name="deposit"
            onChange={handleChange}
            step="1"
            type="number"
            value={values.deposit}
          />
          <RoomFormSelect
            label="Deposit Dapat Dikembalikan"
            name="depositRefundable"
            onChange={handleChange}
            options={["YES", "NO", "UNKNOWN"]}
            value={values.depositRefundable}
          />
        </RoomFormSection>

        <div className="flex flex-col-reverse justify-end gap-2 pt-6 sm:flex-row">
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedbd2] px-5 text-xs font-medium hover:bg-[#f7f6f2]"
            onClick={onCancel}
            type="button"
          >
            Batal
          </button>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60"
            disabled={isSaving || unitsInvalid || hasInvalidSize}
            type="submit"
          >
            {isSaving ? "Menyimpan…" : isEditing ? "Simpan Perubahan" : "Tambah Tipe Kamar"}
            {!isSaving && <AdminIcon className="h-4 w-4" name="check" />}
          </button>
        </div>
      </form>
    </div>
  );
}

export default RoomForm;
