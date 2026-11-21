"use client";

import { useState } from "react";
import AdminIcon from "./admin-icon";
import { savePropertyHouseRules } from "../lib/mock-house-rules";

const INPUT_CLASS =
  "mt-1.5 min-h-10 w-full rounded-xl border border-[#e4e1d9] bg-white px-3 text-xs text-[#373630] outline-none focus:border-[#9b7e53]";
const STATUS_OPTIONS = [
  ["ALLOWED", "Diizinkan"],
  ["NOT_ALLOWED", "Tidak diizinkan"],
  ["UNKNOWN", "Tidak diketahui"],
];
const CATEGORY_LABELS = {
  Guests: "Tamu",
  Pets: "Hewan peliharaan",
  Lifestyle: "Gaya hidup",
  Access: "Akses",
};
const DEFAULT_RULE_NAMES = {
  "couples-allowed": "Pasangan diizinkan",
  "pets-allowed": "Hewan peliharaan diizinkan",
  "guests-allowed": "Tamu diizinkan",
  "overnight-guests-allowed": "Tamu menginap diizinkan",
  "smoking-allowed": "Merokok diizinkan",
  "cooking-allowed": "Memasak diizinkan",
  "children-allowed": "Anak-anak diizinkan",
  "alcohol-allowed": "Minuman beralkohol diizinkan",
  "24-hour-access": "Akses 24 jam",
  curfew: "Jam malam",
};
const DEFAULT_RULE_DESCRIPTIONS = {
  "couples-allowed": "Persyaratan bagi pasangan yang menginap di properti.",
  "pets-allowed": "Ketentuan mengenai hewan peliharaan penghuni.",
  "guests-allowed": "Aturan untuk tamu yang berkunjung pada siang hari.",
  "overnight-guests-allowed": "Aturan untuk tamu yang menginap.",
  "smoking-allowed": "Ketentuan mengenai merokok.",
  "cooking-allowed": "Ketentuan mengenai kegiatan memasak di properti.",
  "children-allowed": "Ketentuan mengenai anak-anak di properti.",
  "alcohol-allowed": "Ketentuan mengenai minuman beralkohol.",
  "24-hour-access": "Ketentuan mengenai akses keluar-masuk penghuni setiap saat.",
  curfew: "Ketentuan jam malam dan waktu akses masuk.",
};

function emptyAssignment(ruleId) {
  return {
    houseRuleId: ruleId,
    status: "UNKNOWN",
    conditions: "",
    notes: "",
    specialDetails: {},
  };
}

function RuleInput({ label, value, onChange, type = "text", options, optionLabels = {} }) {
  return (
    <label className="block text-[10px] font-medium text-[#77756d]">
      {label}
      {options ? (
        <select
          className={INPUT_CLASS}
          onChange={(event) => onChange(event.target.value)}
          value={value || ""}
        >
          <option value="">Tidak disebutkan</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {optionLabels[option] || option}
            </option>
          ))}
        </select>
      ) : (
        <input
          className={INPUT_CLASS}
          onChange={(event) => onChange(event.target.value)}
          type={type}
          value={value || ""}
        />
      )}
    </label>
  );
}

function SpecialFields({ rule, assignment, update }) {
  const details = assignment.specialDetails || {};
  const updateDetail = (field, value) =>
    update({ specialDetails: { ...details, [field]: value } });

  if (rule.specialType === "curfew") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <RuleInput
          label="Jam malam"
          onChange={(value) =>
            update({
              specialDetails: {
                ...details,
                curfewType: value,
                ...(value === "With Curfew" ? {} : { curfewTime: "" }),
              },
            })
          }
          options={["No Curfew", "With Curfew"]}
          optionLabels={{ "No Curfew": "Tanpa jam malam", "With Curfew": "Dengan jam malam" }}
          value={details.curfewType}
        />
        {details.curfewType === "With Curfew" && (
          <RuleInput
            label="Waktu jam malam"
            onChange={(value) => updateDetail("curfewTime", value)}
            type="time"
            value={details.curfewTime}
          />
        )}
      </div>
    );
  }
  if (rule.specialType === "pets") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <RuleInput
          label="Jenis hewan peliharaan yang diizinkan"
          onChange={(value) => updateDetail("allowedPetTypes", value)}
          value={details.allowedPetTypes}
        />
        <RuleInput
          label="Batasan hewan peliharaan"
          onChange={(value) => updateDetail("petRestrictions", value)}
          value={details.petRestrictions}
        />
      </div>
    );
  }
  if (rule.specialType === "guests") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <RuleInput
          label="Tamu diizinkan hingga"
          onChange={(value) => updateDetail("guestAllowedUntil", value)}
          type="time"
          value={details.guestAllowedUntil}
        />
        <RuleInput
          label="Wajib mendaftarkan tamu"
          onChange={(value) => updateDetail("guestRegistrationRequired", value)}
          options={["Yes", "No"]}
          optionLabels={{ Yes: "Ya", No: "Tidak" }}
          value={details.guestRegistrationRequired}
        />
      </div>
    );
  }
  if (rule.specialType === "couples") {
    return (
      <RuleInput
        label="Persyaratan tambahan"
        onChange={(value) => updateDetail("coupleRequirements", value)}
        value={details.coupleRequirements}
      />
    );
  }
  return null;
}

function PropertyHouseRulesDialog({
  property,
  rules,
  initialAssignments,
  isLoading,
  loadError,
  onClose,
  onSaved,
}) {
  const [assignments, setAssignments] = useState(() =>
    Object.fromEntries(
      initialAssignments.map((assignment) => [
        assignment.houseRuleId,
        {
          ...emptyAssignment(assignment.houseRuleId),
          ...assignment,
          specialDetails: assignment.specialDetails || {},
        },
      ]),
    ),
  );
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  function toggleRule(rule) {
    setAssignments((current) => {
      if (current[rule.id]) {
        const next = { ...current };
        delete next[rule.id];
        return next;
      }
      return { ...current, [rule.id]: emptyAssignment(rule.id) };
    });
    setError("");
  }

  function updateRule(ruleId, updates) {
    setAssignments((current) => ({
      ...current,
      [ruleId]: { ...current[ruleId], ...updates },
    }));
    setError("");
  }

  function save() {
    setIsSaving(true);
    setError("");
    try {
      savePropertyHouseRules(property.id, Object.values(assignments));
      onSaved();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Peraturan hunian properti tidak dapat diperbarui.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isSaving ? undefined : onClose}
    >
      <section
        aria-labelledby="property-house-rules-title"
        aria-modal="true"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)]"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#eeece6] p-5 sm:p-6">
          <div className="min-w-0">
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Peraturan hunian khusus properti
            </p>
            <h2
              className="mt-1 truncate text-base font-medium"
              id="property-house-rules-title"
            >
              {property.name}
            </h2>
            <p className="mt-1 text-[11px] leading-5 text-[#89877f]">
              Pilih hanya peraturan yang berlaku. Peraturan yang tidak ditugaskan
              akan ditampilkan sebagai tidak disebutkan.
            </p>
          </div>
          <button
            aria-label="Tutup peraturan hunian"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-[#77756d] hover:bg-[#f1f0eb]"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
          {isLoading ? (
            <p className="py-8 text-center text-xs text-[#89877f]">
              Memuat peraturan hunian…
            </p>
          ) : loadError ? (
            <p
              className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]"
              role="alert"
            >
              Peraturan hunian tidak dapat dimuat: {loadError}
            </p>
          ) : rules.length === 0 ? (
            <p className="rounded-xl bg-[#f7f6f2] px-4 py-6 text-center text-xs text-[#77756d]">
              Tidak ada peraturan aktif. Tambahkan atau aktifkan peraturan melalui
              menu pengelolaan Peraturan Hunian.
            </p>
          ) : (
            rules.map((rule) => {
              const assignment = assignments[rule.id];
              return (
                <section
                  className={`rounded-xl border p-3 sm:p-4 ${
                    assignment ? "border-[#dcd5c8] bg-[#fcfbf8]" : "border-[#eeece6]"
                  }`}
                  key={rule.id}
                >
                  <div className="flex items-start gap-3">
                    <input
                      aria-label={`Tugaskan ${DEFAULT_RULE_NAMES[rule.id] || rule.name}`}
                      checked={Boolean(assignment)}
                      className="mt-1 h-4 w-4 accent-[#292923]"
                      disabled={rule.isActive === false && !assignment}
                      onChange={() => toggleRule(rule)}
                      type="checkbox"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs font-medium text-[#373630]">
                          {DEFAULT_RULE_NAMES[rule.id] || rule.name}
                        </h3>
                        <span className="rounded-full bg-[#eeece6] px-2 py-1 text-[9px] text-[#77756d]">
                          {CATEGORY_LABELS[rule.category] || rule.category}
                        </span>
                        {rule.isActive === false && (
                          <span className="text-[9px] text-[#94594e]">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      {rule.description && (
                        <p className="mt-1 text-[10px] leading-4 text-[#89877f]">
                          {DEFAULT_RULE_DESCRIPTIONS[rule.id] || rule.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {assignment && (
                    <div className="ml-7 mt-4 space-y-3">
                      <label className="block text-[10px] font-medium text-[#77756d]">
                        Status
                        <select
                          className={INPUT_CLASS}
                          onChange={(event) =>
                            updateRule(rule.id, { status: event.target.value })
                          }
                          value={assignment.status}
                        >
                          {STATUS_OPTIONS.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <SpecialFields
                        assignment={assignment}
                        rule={rule}
                        update={(updates) => updateRule(rule.id, updates)}
                      />
                      <label className="block text-[10px] font-medium text-[#77756d]">
                        Ketentuan (opsional)
                        <textarea
                          className={`${INPUT_CLASS} min-h-16 resize-y py-2.5`}
                          maxLength={1000}
                          onChange={(event) =>
                            updateRule(rule.id, { conditions: event.target.value })
                          }
                          value={assignment.conditions}
                        />
                      </label>
                      <label className="block text-[10px] font-medium text-[#77756d]">
                        Catatan (opsional)
                        <textarea
                          className={`${INPUT_CLASS} min-h-16 resize-y py-2.5`}
                          maxLength={1000}
                          onChange={(event) =>
                            updateRule(rule.id, { notes: event.target.value })
                          }
                          value={assignment.notes}
                        />
                      </label>
                    </div>
                  )}
                </section>
              );
            })
          )}
          {error && (
            <p
              className="rounded-lg bg-[#fbf2f0] px-3 py-2 text-xs text-[#94594e]"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>

        <footer className="flex flex-col-reverse justify-end gap-2 border-t border-[#eeece6] p-4 sm:flex-row sm:p-5">
          <button
            className="min-h-10 rounded-full border border-[#dedbd2] px-4 text-xs font-medium hover:bg-[#f7f6f2]"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            Batal
          </button>
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#292923] px-4 text-xs font-medium text-white hover:bg-[#45443c] disabled:opacity-60"
            disabled={isSaving || isLoading || Boolean(loadError)}
            onClick={save}
            type="button"
          >
            {isSaving ? "Menyimpan…" : "Simpan peraturan hunian"}
            {!isSaving && <AdminIcon className="h-4 w-4" name="check" />}
          </button>
        </footer>
      </section>
    </div>
  );
}

export default PropertyHouseRulesDialog;
