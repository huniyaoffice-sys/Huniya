import { Suspense } from "react";
import Image from "next/image";
import HomeSearch from "./home-search";

async function HomeSearchPage({ searchParams }) {
  const initialParams = (await searchParams) ?? {};
  return <HomeSearch initialParams={initialParams} />;
}

function HomeLoading() {
  return (
    <main className="relative h-screen w-full overflow-hidden">
      <Image
        alt=""
        aria-hidden="true"
        className="object-cover"
        fill
        priority
        sizes="100vw"
        src="/bg.png"
      />
      <div className="absolute inset-0 z-10 pt-10 text-center text-white">
        <h1 className="text-5xl font-display">HUNIYA</h1>
        <div className="pt-10">
          <p className="text-2xl">Find Your Home</p>
          <p className="text-2xl">A place that feels like home.</p>
        </div>
        <div
          aria-label="Memuat pencarian"
          className="mx-auto mt-8 h-28 w-full max-w-sm animate-pulse rounded-xl bg-white/20"
          role="status"
        />
      </div>
    </main>
  );
}

export default function HomePage({ searchParams }) {
  return (
    <Suspense fallback={<HomeLoading />}>
      <HomeSearchPage searchParams={searchParams} />
    </Suspense>
  );
}
