import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import AdminIcon from "./components/admin-icon";
import AdminShell from "./components/admin-shell";
import { requireAdmin } from "../../lib/auth/server";
import { prisma } from "../../lib/prisma";
import {
  getPropertyTypeLabel,
  PROPERTY_TYPES,
} from "../../lib/property-types";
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

async function countActiveMembers() {
  try {
    return await prisma.profile.count({
      where: {
        role: "USER",
        memberships: {
          some: {
            status: "ACTIVE",
            expiresAt: { gt: new Date() },
          },
        },
      },
    });
  } catch (error) {
    console.error(
      "Admin dashboard active member count failed.",
      getSafeErrorCode(error),
    );
    return null;
  }
}

async function groupPropertiesByType() {
  try {
    const groups = await prisma.property.groupBy({
      by: ["propertyType"],
      _count: { _all: true },
    });

    return groups.map(({ propertyType, _count }) => ({
      propertyType,
      count: _count._all,
    }));
  } catch (error) {
    console.error(
      "Admin dashboard property type summary failed.",
      getSafeErrorCode(error),
    );
    return null;
  }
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
      <div className="mb-8 grid gap-3 md:grid-cols-3">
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
  activeMembers = null,
  propertyTypeCounts = null,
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
      label: "Member Aktif",
      value: activeMembers === null ? "—" : activeMembers,
      icon: "owner",
      description:
        activeMembers === null
          ? "Data member tidak dapat dimuat."
          : "Member dengan keanggotaan aktif.",
    },
  ];
  const groupedTypeCounts = new Map(
    (propertyTypeCounts ?? []).map(({ propertyType, count }) => [
      propertyType,
      count,
    ]),
  );
  const propertyTypeValues = new Set(PROPERTY_TYPES);
  for (const { propertyType } of propertyTypeCounts ?? []) {
    if (propertyType !== null) propertyTypeValues.add(propertyType);
  }
  const getPercentage = (count) =>
    totalProperties === 0
      ? 0
      : Math.min(100, (count / totalProperties) * 100);
  const propertyCategoryRows = [...propertyTypeValues].map((value) => {
    const count = groupedTypeCounts.get(value) ?? 0;
    return {
      key: value,
      label: getPropertyTypeLabel(value, "Tidak disebutkan"),
      count: propertyTypeCounts === null ? null : count,
      percentage: getPercentage(count),
    };
  });
  const untypedCount = groupedTypeCounts.get(null) ?? 0;
  if (propertyTypeCounts !== null && untypedCount > 0) {
    propertyCategoryRows.push({
      key: "untyped",
      label: "Tanpa kategori",
      count: untypedCount,
      percentage: getPercentage(untypedCount),
    });
  }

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
        className="grid gap-3 md:grid-cols-3"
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

      <section
        aria-labelledby="property-category-title"
        className="mt-5 rounded-2xl border border-[#e9e7e0] bg-white p-5 sm:p-6"
      >
        <div className="mb-5">
          <h3 className="text-sm font-medium" id="property-category-title">
            Properti per Kategori
          </h3>
          <p className="mt-1 text-xs text-[#89877f]">
            Jumlah properti berdasarkan tipe kos.
          </p>
        </div>
        {propertyTypeCounts === null && (
          <p className="mb-4 text-xs text-[#94594e]" role="status">
            Data kategori tidak dapat dimuat.
          </p>
        )}
        <ul className="divide-y divide-[#eeece6]">
          {propertyCategoryRows.map(({ key, label, count, percentage }) => (
            <li
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto_minmax(12rem,2fr)]"
              key={key}
            >
              <span className="text-xs font-medium text-[#373630]">
                {label}
              </span>
              <span className="min-w-8 text-right text-sm font-medium tabular-nums">
                {count === null ? "—" : count}
              </span>
              <div
                aria-label={`${label}: ${percentage.toFixed(1)}% dari total properti`}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={percentage}
                className="col-span-2 h-2 overflow-hidden rounded-full bg-[#f1f0eb] sm:col-span-1"
                role="progressbar"
              >
                <div
                  className="h-full rounded-full bg-[#9b7e53] transition-[width]"
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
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
                      {getPropertyTypeLabel(
                        property.propertyType,
                        "Tidak disebutkan",
                      )}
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
  let activeMembers;
  let propertyTypeCounts;
  let errorCode;

  try {
    await requireAdmin();
    [
      propertyResult,
      publishedProperties,
      activeMembers,
      propertyTypeCounts,
    ] = await Promise.all([
      listProperties({ page: 1, pageSize: 8 }),
      prisma.property.count({ where: { listingStatus: "Published" } }),
      countActiveMembers(),
      groupPropertiesByType(),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    errorCode = getSafeErrorCode(error);
    console.error("Admin dashboard property data failed.", {
      code: error?.code,
      message: error?.message,
    });
  }

  if (errorCode) return <DashboardContent error="unavailable" />;

  return (
    <DashboardContent
      properties={propertyResult.items}
      totalProperties={propertyResult.total}
      publishedProperties={publishedProperties}
      activeMembers={activeMembers}
      propertyTypeCounts={propertyTypeCounts}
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
