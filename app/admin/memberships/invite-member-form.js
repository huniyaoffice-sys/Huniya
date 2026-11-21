"use client";

import { useActionState, useEffect, useRef } from "react";
import AdminIcon from "../components/admin-icon";
import { createMemberAccountAction } from "./actions";

const INITIAL_STATE = { status: "idle", message: "" };
const INPUT_CLASS =
  "mt-1.5 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition placeholder:text-[#b0ada4] focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10 disabled:bg-[#f7f6f2]";
const LABEL_CLASS = "block text-xs font-medium text-[#56554e]";

export default function InviteMemberForm({ onClose, onSuccess }) {
  const [state, formAction, isPending] = useActionState(
    createMemberAccountAction,
    INITIAL_STATE,
  );
  const handledSuccess = useRef(false);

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
        className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-[0_24px_70px_-35px_rgba(0,0,0,0.65)] sm:p-6"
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
              Akun dibuat tanpa mengirim email atau mengaktifkan membership.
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
              {isPending ? "Membuat akun…" : "Buat akun"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
