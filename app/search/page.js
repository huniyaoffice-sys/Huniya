import { Suspense } from "react";
import { permanentRedirect } from "next/navigation";

async function SearchRedirect({ searchParams }) {
  const parameters = new URLSearchParams();
  const resolvedSearchParams = (await searchParams) ?? {};

  for (const [key, value] of Object.entries(resolvedSearchParams)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (typeof item === "string") parameters.append(key, item);
    }
  }

  const query = parameters.toString();
  permanentRedirect(`/home${query ? `?${query}` : ""}`);
}

export default function SearchPage({ searchParams }) {
  return (
    <Suspense
      fallback={
        <main
          aria-label="Mengalihkan ke pencarian"
          className="min-h-screen bg-[#f7f6f2]"
          role="status"
        />
      }
    >
      <SearchRedirect searchParams={searchParams} />
    </Suspense>
  );
}
