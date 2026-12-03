"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import gsap from "gsap";
import { createClient } from "../../../lib/supabase/client";

const NAVIGATION_RECOVERY_DELAY_MS = 10_000;

function LoginPage() {
  const panelRef = useRef(null);
  const isMountedRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const navigationRecoveryTimeoutRef = useRef(null);
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const releaseSubmissionLock = useCallback(() => {
    if (navigationRecoveryTimeoutRef.current !== null) {
      window.clearTimeout(navigationRecoveryTimeoutRef.current);
      navigationRecoveryTimeoutRef.current = null;
    }

    isSubmittingRef.current = false;
    if (isMountedRef.current) setIsLoading(false);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    const panel = panelRef.current;
    const animation = panel
      ? gsap.fromTo(
          panel,
          { y: window.innerHeight, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        )
      : null;

    const handlePageShow = (event) => {
      if (event.persisted) releaseSubmissionLock();
    };
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener("pageshow", handlePageShow);
      if (navigationRecoveryTimeoutRef.current !== null) {
        window.clearTimeout(navigationRecoveryTimeoutRef.current);
        navigationRecoveryTimeoutRef.current = null;
      }
      animation?.revert();
    };
  }, [releaseSubmissionLock]);

  useEffect(() => {
    if (pathname === "/login" || !isSubmittingRef.current) return;
    releaseSubmissionLock();
  }, [pathname, releaseSubmissionLock]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    setIsLoading(true);
    setErrorMessage("");

    let supabase;
    let hasAuthenticatedSession = false;
    let isNavigating = false;

    try {
      supabase = createClient();
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (signInError || !data.user) {
        if (isMountedRef.current) {
          setErrorMessage(
            signInError?.message ||
              "Login gagal. Periksa email dan password Anda.",
          );
        }
        return;
      }
      hasAuthenticatedSession = true;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (
        profileError ||
        !profile ||
        !["ADMIN", "SUPER_ADMIN", "USER"].includes(profile.role)
      ) {
        const { error: signOutError } = await supabase.auth.signOut();
        hasAuthenticatedSession = Boolean(signOutError);
        const baseMessage = profileError
          ? "Tidak dapat memverifikasi role akun Anda. Silakan coba lagi."
          : "Profil atau role akun tidak tersedia. Hubungi administrator.";
        if (isMountedRef.current) {
          setErrorMessage(
            signOutError
              ? `${baseMessage} Sesi tidak dapat ditutup; muat ulang halaman dan coba lagi.`
              : baseMessage,
          );
        }
        return;
      }

      const destination =
        profile.role === "ADMIN" || profile.role === "SUPER_ADMIN"
          ? "/admin"
          : "/home";
      navigationRecoveryTimeoutRef.current = window.setTimeout(
        releaseSubmissionLock,
        NAVIGATION_RECOVERY_DELAY_MS,
      );
      router.replace(destination);
      isNavigating = true;
    } catch (error) {
      let cleanupFailed = false;
      if (hasAuthenticatedSession && supabase) {
        try {
          const { error: signOutError } = await supabase.auth.signOut();
          cleanupFailed = Boolean(signOutError);
        } catch {
          cleanupFailed = true;
        }
      }
      const message =
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat login. Silakan coba lagi.";
      if (isMountedRef.current) {
        setErrorMessage(
          cleanupFailed
            ? `${message} Sesi tidak dapat ditutup; muat ulang halaman dan coba lagi.`
            : message,
        );
      }
    } finally {
      if (!isNavigating) releaseSubmissionLock();
    }
  }

  return (
    <div className="relative h-screen w-full overflow-hidden">
      <Image
        alt="Background"
        className="absolute inset-0 z-0 object-cover"
        fill
        priority
        src="/bglogin.png"
      />

      <div ref={panelRef} className="absolute z-10 flex justify-center bg-black/20 backdrop-blur-[5px] w-full h-screen top-30 rounded-t-[50px] border border-white/20">
      
        <div className="flex flex-col gap-10 w-full max-w-sm pt-15">
          <h1 className="text-6xl font-display text-center">
          HUNIYA
        </h1>
          <form className="flex flex-col gap-10" onSubmit={handleSubmit}>
            <input
              aria-label="Username"
              autoComplete="email"
              className="h-13 text-xl w-full rounded-[50px] border-2 border-white/20 p-5 text-white placeholder:text-white bg-white/20"
              disabled={isLoading}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Username"
              required
              type="email"
              value={email}
            />
            <input
              aria-label="Password"
              autoComplete="current-password"
              className="h-13 text-xl w-full rounded-[50px] border-2 border-white/20 p-5 text-white placeholder:text-white bg-white/20"
              disabled={isLoading}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              required
              type="password"
              value={password}
            />
            {errorMessage && (
              <p className="-mt-6 text-center text-sm text-white" role="alert">
                {errorMessage}
              </p>
            )}
            <button
              className="bg-white text-black w-full h-15 text-2xl font-crimson-text rounded-[50px] disabled:cursor-wait disabled:opacity-70"
              disabled={isLoading}
              type="submit"
            >
              {isLoading ? "Signing in…" : "Login"}
            </button>
            <p className="-mt-6 text-center text-sm text-white">
              Membership sudah aktif?{" "}
              <Link className="font-medium underline underline-offset-4" href="/register">
                Buat password
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}

export default LoginPage;
