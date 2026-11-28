import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import AdminIcon from "./components/admin-icon";
import AdminShell from "./components/admin-shell";
import { requireAdmin } from "../../lib/auth/server";
import { prisma } from "../../lib/prisma";
import { listProperties } from "../../lib/repositories/properties";

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

function formatCreatedDate(date) {
  if (typeof date !== "string") return "Tidak disebutkan";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Tidak disebutkan";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
}

function DashboardLoading() {
  return (
    <div aria-label="Memuat dasbor" className="animate-pulse" role="status">
      <div className="mb-7 h-32 rounded-2xl bg-white" />
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div className="h-28 rounded-2xl bg-white" key={index} />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-white" />
    </div>
  );
}

function DashboardContent({
  properties = [],
  totalProperties = 0,
  publishedProperties = 0,
  error = "",
}) {
  const statCards = [
    {
      label: "Jumlah Properti",
      value: error ? "—" : totalProperties,
      icon: "properties",
      description: "Properti yang tersimpan di database.",
    },
    {
      label: "Properti Dipublikasikan",
      value: error ? "—" : publishedProperties,
      icon: "properties",
      description: "Properti dengan status publikasi aktif.",
    },
    {
      label: "Jumlah Kamar Tersedia",
      value: "—",
      icon: "rooms",
      description: "Data kamar belum tersedia di database.",
    },
  ];

  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Ringkasan
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
            Selamat datang di ruang kerja Anda.
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-[#77756d]">
            Pastikan informasi properti Anda jelas, terkini, dan siap dilihat
            calon penghuni.
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c] sm:self-auto"
          href="/admin/properties/new"
        >
          <AdminIcon className="h-4 w-4" name="plus" />
          Tambah Properti
        </Link>
      </div>

      {error && (
        <div
          className="mb-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          Data properti tidak dapat dimuat. Silakan coba lagi.
        </div>
      )}

      <section
        aria-label="Ringkasan properti"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {statCards.map((card, index) => (
          <article
            className="rounded-2xl border border-[#e9e7e0] bg-white p-4 sm:p-5"
            key={card.label}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs leading-5 text-[#77756d]">{card.label}</p>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  index === 0
                    ? "bg-[#f3efe8] text-[#9b7e53]"
                    : "bg-[#f7f6f2] text-[#77756d]"
                }`}
              >
                <AdminIcon className="h-[18px] w-[18px]" name={card.icon} />
              </span>
            </div>
            <p className="mt-4 text-3xl font-medium tracking-tight">
              {card.value}
            </p>
            <p className="mt-1 text-[10px] leading-4 text-[#89877f]">
              {card.description}
            </p>
          </article>
        ))}
      </section>

      <section className="mt-8 overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-[#eeece6] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h3 className="text-sm font-medium">Properti Terbaru</h3>
            <p className="mt-1 text-xs text-[#89877f]">
              Daftar properti terbaru yang ditambahkan ke ruang kerja Anda.
            </p>
          </div>
          <Link
            className="inline-flex items-center gap-2 self-start text-xs font-medium text-[#716246] hover:text-[#292923]"
            href="/admin/properties"
          >
            Lihat semua properti <AdminIcon className="h-4 w-4" name="arrow" />
          </Link>
        </div>

        {error ? (
          <div className="px-6 py-12 text-center text-sm text-[#89877f]">
            Daftar properti tidak dapat ditampilkan.
          </div>
        ) : properties.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="properties" />
            </span>
            <p className="mt-4 text-sm font-medium">Belum ada properti</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              Tambahkan properti pertama Anda agar tampil di ruang kerja ini.
            </p>
            <Link
              className="mt-5 rounded-full border border-[#d9d6cd] px-4 py-2 text-xs font-medium transition-colors hover:bg-[#f7f6f2]"
              href="/admin/properties/new"
            >
              Tambahkan properti pertama
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="bg-[#faf9f6] text-[10px] uppercase tracking-[0.12em] text-[#89877f]">
                  <th className="px-6 py-3 font-medium">Nama Properti</th>
                  <th className="px-4 py-3 font-medium">Kode Properti</th>
                  <th className="px-4 py-3 font-medium">Kota</th>
                  <th className="px-4 py-3 font-medium">Jenis Properti</th>
                  <th className="px-4 py-3 font-medium">Tanggal Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {properties.map((property) => (
                  <tr className="text-xs" key={property.id}>
                    <td className="px-6 py-4 font-medium">
                      {property.name || "Tidak disebutkan"}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {property.code || "Tidak disebutkan"}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {property.city || "Tidak disebutkan"}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {property.propertyType === "Male"
                        ? "Khusus pria"
                        : property.propertyType === "Female"
                          ? "Khusus wanita"
                          : property.propertyType === "Mixed"
                            ? "Campuran"
                            : property.propertyType || "Tidak disebutkan"}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {formatCreatedDate(property.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

async function DashboardData() {
  await connection();

  let propertyResult;
  let publishedProperties;
  let errorCode;

  try {
    await requireAdmin();
    [propertyResult, publishedProperties] = await Promise.all([
      listProperties({ page: 1, pageSize: 8 }),
      prisma.property.count({ where: { listingStatus: "Published" } }),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    errorCode = getSafeErrorCode(error);
    console.error("Admin dashboard property data failed.", errorCode);
  }

  if (errorCode) return <DashboardContent error="unavailable" />;

  return (
    <DashboardContent
      properties={propertyResult.items}
      totalProperties={propertyResult.total}
      publishedProperties={publishedProperties}
    />
  );
}

export default function DashboardPage() {
  return (
    <AdminShell title="Dasbor">
      <Suspense fallback={<DashboardLoading />}>
        <DashboardData />
      </Suspense>
    </AdminShell>
  );
}
