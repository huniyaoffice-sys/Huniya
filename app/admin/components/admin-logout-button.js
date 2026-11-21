"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminLogoutButton() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogout() {
    if (isLoading) return;

    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Logout gagal. Silakan coba lagi.");
      }

      router.replace("/login");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Logout gagal. Silakan coba lagi.",
      );
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="min-h-10 rounded-full border border-[#e9e7e0] px-4 text-xs font-medium text-[#68675f] transition-colors hover:bg-[#f7f6f2] disabled:cursor-wait disabled:opacity-60"
        disabled={isLoading}
        onClick={handleLogout}
        type="button"
      >
        {isLoading ? "Keluar…" : "Keluar"}
      </button>
      {errorMessage && (
        <p className="max-w-56 text-right text-[11px] text-[#94594e]" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
