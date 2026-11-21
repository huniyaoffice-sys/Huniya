"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteAccountAction } from "./actions";

const INITIAL_STATE = { status: "idle", message: "" };

function DeleteAccountButton({ account, isCurrentUser }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    deleteAccountAction,
    INITIAL_STATE,
  );

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [router, state.status]);

  if (isCurrentUser) {
    return (
      <span className="text-xs text-[#aaa89f]" title="Akun yang sedang digunakan tidak dapat dihapus">
        Akun Anda
      </span>
    );
  }

  return (
    <>
      <button
        className="inline-flex min-h-9 items-center rounded-full border border-[#e7c7c1] px-3 text-xs font-medium text-[#94594e] transition hover:bg-[#fbf2f0]"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        Hapus
      </button>
      {isOpen && state.status !== "success" && (
        <div
          aria-labelledby={`delete-account-title-${account.id}`}
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#292923]/40 p-4"
          role="dialog"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#a28a69]">
              Tindakan permanen
            </p>
            <h2
              className="mt-2 text-xl font-medium tracking-tight"
              id={`delete-account-title-${account.id}`}
            >
              Hapus akun ini?
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#77756d]">
              Akun dan sesi login akan dihapus. Riwayat membership serta
              pembayaran tetap disimpan tanpa tautan ke profil aktif.
            </p>
            <dl className="mt-5 space-y-3 rounded-xl bg-[#f7f6f2] p-4 text-sm">
              <div>
                <dt className="text-xs text-[#89877f]">Nama</dt>
                <dd className="mt-1 font-medium">{account.fullName || "Tidak disebutkan"}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#89877f]">Email</dt>
                <dd className="mt-1 break-all font-medium">{account.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#89877f]">Role</dt>
                <dd className="mt-1 font-medium">{account.role}</dd>
              </div>
            </dl>
            {state.status === "error" && (
              <p className="mt-4 text-sm text-[#94594e]" role="alert">
                {state.message}
              </p>
            )}
            <form action={formAction} className="mt-6 flex justify-end gap-2">
              <input name="targetUserId" type="hidden" value={account.id} />
              <button
                className="min-h-10 rounded-full border border-[#e4e1d9] px-4 text-xs font-medium text-[#68675f] disabled:opacity-50"
                disabled={isPending}
                onClick={() => setIsOpen(false)}
                type="button"
              >
                Batal
              </button>
              <button
                className="min-h-10 rounded-full bg-[#94594e] px-4 text-xs font-medium text-white transition hover:bg-[#7f493f] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isPending}
                type="submit"
              >
                {isPending ? "Menghapus…" : "Hapus permanen"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default DeleteAccountButton;
