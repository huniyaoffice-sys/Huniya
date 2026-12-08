"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import gsap from "gsap";
import { createClient } from "../../../lib/supabase/client";

function LoginPage() {
  const pathname = usePathname();
  const previousPathnameRef = useRef(pathname);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (pathname === "/login" && previousPathnameRef.current !== "/login") {
      setNonce((current) => current + 1);
    }
    previousPathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const handlePageShow = () => setNonce((current) => current + 1);
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return <LoginForm key={nonce} />;
}

function LoginForm() {
  const panelRef = useRef(null);
  const isMountedRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    isMountedRef.current = true;
    const panel = panelRef.current;
    const context = gsap.context(() => {
      if (panel) {
        gsap.fromTo(
          panel,
          { y: window.innerHeight, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
      }
    }, panelRef);

    return () => {
      isMountedRef.current = false;
      context.revert();
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    setIsLoading(true);
    setErrorMessage("");

    let supabase;
    let hasAuthenticatedSession = false;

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
      router.replace(destination);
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
      isSubmittingRef.current = false;
      if (isMountedRef.current) setIsLoading(false);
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
