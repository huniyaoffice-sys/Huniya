"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState } from "react";
import { startCustomerRegistrationAction } from "./actions";

const INITIAL_STATE = { status: "idle", message: "" };

export default function CustomerRegistrationForm() {
  const [state, formAction, isPending] = useActionState(
    startCustomerRegistrationAction,
    INITIAL_STATE,
  );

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
            Aktivasi akun anggota
          </h2>
          <p className="mt-2 text-center text-sm leading-6 text-white/80">
            Masukkan email yang terdaftar. Password dapat dibuat setelah
            membership aktif dan telah diverifikasi admin.
          </p>

          <form action={formAction} className="mt-7 flex flex-col gap-4">
            <label className="sr-only" htmlFor="registration-email">
              Email
            </label>
            <input
              autoComplete="email"
              className="h-13 w-full rounded-full border-2 border-white/20 bg-white/20 p-5 text-white placeholder:text-white/80"
              disabled={isPending}
              id="registration-email"
              maxLength={254}
              name="email"
              placeholder="Email"
              required
              type="email"
            />
            {state.status === "error" && (
              <p className="text-center text-sm leading-5 text-white" role="alert">
                {state.message}
              </p>
            )}
            <button
              className="h-13 w-full rounded-full bg-white text-lg text-black disabled:cursor-wait disabled:opacity-70"
              disabled={isPending}
              type="submit"
            >
              {isPending ? "Memeriksa membership…" : "Lanjutkan"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-white/85">
            Sudah punya password?{" "}
            <Link className="font-medium underline underline-offset-4" href="/login">
              Login
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
