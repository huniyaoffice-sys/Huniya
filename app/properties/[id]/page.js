import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import AdminIcon from "../../admin/components/admin-icon";
import { getPropertyTypeLabel } from "../../../lib/property-types";
import { getPublishedPropertyDetailsById } from "../../../lib/repositories/public-property-search";
import { buildWhatsAppUrl } from "../../../lib/whatsapp";

function formatPrice(value) {
  if (value == null) return "Harga belum tersedia";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function getReturnHref(value) {
  if (typeof value !== "string") return "/home";

  try {
    const url = new URL(value, "https://huniya.invalid");
    if (url.origin !== "https://huniya.invalid" || url.pathname !== "/home") {
      return "/home";
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return "/home";
  }
}

async function PropertyDetails({ params, searchParams }) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const property = await getPublishedPropertyDetailsById(id);
  if (!property) notFound();
  const returnHref = getReturnHref(query?.returnTo);

  const address =
    property.fullAddress ||
    [property.subdistrict, property.district, property.city]
      .filter(Boolean)
      .join(", ");
  const whatsAppUrl = buildWhatsAppUrl(property);

  return (
    <main
      className={`min-h-screen bg-[#f7f6f2] px-4 py-8 text-stone-900 sm:px-8 ${
        whatsAppUrl ? "pb-28 sm:pb-8" : ""
      }`}
    >
      <div className="mx-auto max-w-3xl">
        <Link
          className="text-sm text-stone-600 underline underline-offset-4"
          href={returnHref}
        >
          Kembali ke pencarian
        </Link>

        <article className="mt-5 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          {property.coverUrl ? (
            <div className="relative aspect-[16/9] bg-stone-100">
              <Image
                alt={`Foto ${property.name}`}
                className="object-cover"
                fill
                priority
                sizes="(max-width: 768px) 100vw, 736px"
                src={property.coverUrl}
                unoptimized
              />
            </div>
          ) : (
            <div
              aria-label="Foto belum tersedia"
              className="flex aspect-[16/9] items-center justify-center bg-stone-100 text-sm text-stone-500"
              role="img"
            >
              Foto belum tersedia
            </div>
          )}

          <div className="p-5 sm:p-8">
            {property.propertyType && (
              <p className="text-xs text-stone-500">
                {getPropertyTypeLabel(property.propertyType)}
              </p>
            )}
            <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">
              {property.name}
            </h1>
            {address && (
              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-stone-600">
                {address}
              </p>
            )}
            <p className="mt-5 text-lg font-semibold">
              {formatPrice(property.startingPrice)}
              {property.startingPrice != null && (
                <span className="text-sm font-normal text-stone-600">
                  {" "}
                  / bulan
                </span>
              )}
            </p>

            {property.description && (
              <p className="mt-5 whitespace-pre-line text-sm leading-6 text-stone-700">
                {property.description}
              </p>
            )}

            {property.facilities.length > 0 && (
              <section className="mt-7" aria-labelledby="property-facilities-title">
                <h2
                  className="text-base font-semibold"
                  id="property-facilities-title"
                >
                  Fasilitas
                </h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {property.facilities.map((facility) => (
                    <li
                      className="inline-flex items-center gap-2 rounded-full border border-stone-200 px-3 py-2 text-sm text-stone-700"
                      key={facility.id}
                    >
                      {facility.icon && (
                        <AdminIcon className="h-4 w-4" name={facility.icon} />
                      )}
                      {facility.name}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </article>
        {whatsAppUrl && (
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
            <a
              className="mx-auto inline-flex min-h-12 w-full max-w-3xl items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#20bc5b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#128c43] sm:mx-0 sm:w-fit"
              href={whatsAppUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <AdminIcon className="h-5 w-5" name="whatsapp" />
              Hubungi via WhatsApp
            </a>
          </div>
        )}
      </div>
    </main>
  );
}

export default function PropertyDetailPage({ params, searchParams }) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f7f6f2] px-4 py-8 text-stone-900 sm:px-8">
          <div
            aria-label="Memuat detail properti"
            className="mx-auto max-w-3xl animate-pulse rounded-2xl bg-white p-8 text-sm text-stone-500"
            role="status"
          >
            Memuat detail properti…
          </div>
        </main>
      }
    >
      <PropertyDetails params={params} searchParams={searchParams} />
    </Suspense>
  );
}
