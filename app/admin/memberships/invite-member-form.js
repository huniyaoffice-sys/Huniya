"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import AdminIcon from "../components/admin-icon";
import {
  calculateMembershipPeriod,
  getMembershipPlanLabel,
  MEMBERSHIP_PLANS,
} from "../../../lib/memberships/plans";
import { createMemberAccountAction } from "./actions";

const INITIAL_STATE = { status: "idle", message: "" };
const INPUT_CLASS =
  "mt-1.5 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition placeholder:text-[#b0ada4] focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10 disabled:bg-[#f7f6f2]";
const LABEL_CLASS = "block text-xs font-medium text-[#56554e]";

function formatDate(value) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(value);
}

export default function InviteMemberForm({ onClose, onSuccess }) {
  const [state, formAction, isPending] = useActionState(
    createMemberAccountAction,
    INITIAL_STATE,
  );
  const [plan, setPlan] = useState("MONTHLY");
  const [previewStart] = useState(() => new Date());
  const handledSuccess = useRef(false);
  const period = calculateMembershipPeriod(previewStart, plan);

  useEffect(() => {
    if (state.status !== "success" || handledSuccess.current) return;
    handledSuccess.current = true;
    onSuccess();
  }, [onSuccess, state.status]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={isPending ? undefined : onClose}
    >
      <section
        aria-labelledby="invite-member-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)] sm:p-6"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Keanggotaan
            </p>
            <h2 className="mt-1 text-base font-medium" id="invite-member-title">
              Buat akun anggota
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#77756d]">
              Akun dibuat tanpa mengirim email. Membership langsung aktif setelah
              pembayaran dikonfirmasi.
            </p>
          </div>
          <button
            aria-label="Tutup dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-[#77756d] hover:bg-[#f1f0eb]"
            disabled={isPending}
            onClick={onClose}
            type="button"
          >
            <AdminIcon className="h-4 w-4" name="close" />
          </button>
        </div>

        <form action={formAction} className="mt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={LABEL_CLASS} htmlFor="member-full-name">
              Nama lengkap <span className="text-[#a56a58]">*</span>
              <input
                autoComplete="name"
                autoFocus
                className={INPUT_CLASS}
                disabled={isPending}
                id="member-full-name"
                maxLength={120}
                name="fullName"
                required
              />
            </label>
            <label className={LABEL_CLASS} htmlFor="member-email">
              Email <span className="text-[#a56a58]">*</span>
              <input
                autoComplete="email"
                className={INPUT_CLASS}
                disabled={isPending}
                id="member-email"
                maxLength={254}
                name="email"
                required
                type="email"
              />
            </label>
          </div>

          <fieldset className="mt-5">
            <legend className={LABEL_CLASS}>Durasi membership</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {MEMBERSHIP_PLANS.map((option) => (
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-xs ${
                    plan === option
                      ? "border-[#9b7e53] bg-[#f7f6f2]"
                      : "border-[#e4e1d9] bg-white"
                  }`}
                  key={option}
                >
                  <input
                    checked={plan === option}
                    className="h-4 w-4 accent-[#292923]"
                    disabled={isPending}
                    name="plan"
                    onChange={() => setPlan(option)}
                    required
                    type="radio"
                    value={option}
                  />
                  <span className="font-medium">
                    {getMembershipPlanLabel(option)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-3 grid gap-3 rounded-xl bg-[#faf9f6] p-3 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-[#89877f]">
                Mulai
              </p>
              <p className="mt-1 font-medium">{formatDate(period.startedAt)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-[#89877f]">
                Berakhir
              </p>
              <p className="mt-1 font-medium">{formatDate(period.expiresAt)}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={LABEL_CLASS} htmlFor="new-member-payment-reference">
              Referensi eksternal{" "}
              <span className="font-normal text-[#89877f]">(opsional)</span>
              <input
                className={INPUT_CLASS}
                disabled={isPending}
                id="new-member-payment-reference"
                maxLength={255}
                name="externalReference"
              />
            </label>
            <label className={LABEL_CLASS} htmlFor="new-member-payment-receipt">
              URL bukti pembayaran{" "}
              <span className="font-normal text-[#89877f]">(opsional)</span>
              <input
                className={INPUT_CLASS}
                disabled={isPending}
                id="new-member-payment-receipt"
                maxLength={2048}
                name="receiptUrl"
                placeholder="https://"
                type="url"
              />
            </label>
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#e9e7e0] bg-white p-3 text-xs leading-5 text-[#56554e]">
            <input
              className="mt-0.5 h-4 w-4 accent-[#292923]"
              disabled={isPending}
              name="paymentConfirmed"
              required
              type="checkbox"
            />
            Saya telah memeriksa dan mengonfirmasi pembayaran anggota.
          </label>

          {state.status === "error" && (
            <p
              className="mt-4 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
              role="alert"
            >
              {state.message}
            </p>
          )}

          <div className="mt-7 flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <button
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#dedbd2] px-5 text-xs font-medium hover:bg-[#f7f6f2] disabled:opacity-60"
              disabled={isPending}
              onClick={onClose}
              type="button"
            >
              Batal
            </button>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60"
              disabled={isPending}
              type="submit"
            >
              <AdminIcon className="h-4 w-4" name="plus" />
              {isPending ? "Membuat akun…" : "Buat akun & aktifkan membership"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
