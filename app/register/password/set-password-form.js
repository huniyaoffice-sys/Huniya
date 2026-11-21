"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { setCustomerPasswordAction } from "../actions";

const INITIAL_STATE = { status: "idle", message: "" };

export default function SetCustomerPasswordForm() {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(
    setCustomerPasswordAction,
    INITIAL_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timeout = window.setTimeout(() => router.replace("/login"), 1200);
    return () => window.clearTimeout(timeout);
  }, [router, state.status]);

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <Image
        alt="Background"
        className="absolute inset-0 z-0 object-cover"
        fill
        priority
        src="/bglogin.png"
      />
      <main className="relative z-10 flex min-h-screen items-center justify-center bg-black/20 px-5 py-10 backdrop-blur-[5px]">
        <section className="w-full max-w-sm rounded-4xl border border-white/20 bg-black/10 p-6 text-white sm:p-8">
          <h1 className="text-center font-display text-5xl">HUNIYA</h1>
          <h2 className="mt-7 text-center text-xl font-medium">
            Buat password
          </h2>
          <p className="mt-2 text-center text-sm leading-6 text-white/80">
            Buat password untuk akun membership HUNIYA Anda.
          </p>

          <form action={formAction} className="mt-7 flex flex-col gap-4">
            <label className="sr-only" htmlFor="registration-password">
              Password baru
            </label>
            <input
              autoComplete="new-password"
              className="h-13 w-full rounded-full border-2 border-white/20 bg-white/20 p-5 text-white placeholder:text-white/80"
              disabled={isPending}
              id="registration-password"
              maxLength={128}
              minLength={12}
              name="password"
              placeholder="Password baru (min. 12 karakter)"
              required
              type="password"
            />
            <label className="sr-only" htmlFor="registration-password-confirm">
              Konfirmasi password
            </label>
            <input
              autoComplete="new-password"
              className="h-13 w-full rounded-full border-2 border-white/20 bg-white/20 p-5 text-white placeholder:text-white/80"
              disabled={isPending}
              id="registration-password-confirm"
              maxLength={128}
              minLength={12}
              name="confirmation"
              placeholder="Konfirmasi password"
              required
              type="password"
            />
            {state.status === "error" && (
              <p className="text-center text-sm leading-5 text-white" role="alert">
                {state.message}
              </p>
            )}
            {state.status === "success" && (
              <p className="text-center text-sm leading-5 text-white" role="status">
                {state.message}
              </p>
            )}
            <button
              className="h-13 w-full rounded-full bg-white text-lg text-black disabled:cursor-wait disabled:opacity-70"
              disabled={isPending || state.status === "success"}
              type="submit"
            >
              {isPending ? "Menyimpan password…" : "Simpan password"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-white/85">
            <Link className="font-medium underline underline-offset-4" href="/register">
              Kembali
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
