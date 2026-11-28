import { Suspense } from "react";
import { connection } from "next/server";
import { redirect, unstable_rethrow } from "next/navigation";
import AdminShell from "../components/admin-shell";
import {
  getCurrentAdminRole,
  requireAdmin,
} from "../../../lib/auth/server";
import { listProperties } from "../../../lib/repositories/properties";
import PropertiesList from "./properties-list";

const PAGE_SIZE = 10;

function parsePage(value) {
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) return 1;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function parseQuery(value) {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}

function getSafeErrorCode(error) {
  const isSafeCode = (value) =>
    typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);

  return isSafeCode(error?.code)
    ? error.code
    : isSafeCode(error?.name)
      ? error.name
      : "UNKNOWN";
}

function getPageUrl(query, page) {
  const parameters = new URLSearchParams();
  if (query) parameters.set("q", query);
  if (page > 1) parameters.set("page", String(page));
  const search = parameters.toString();
  return search ? `/admin/properties?${search}` : "/admin/properties";
}

function PropertiesLoading() {
  return (
    <div aria-label="Memuat properti" className="animate-pulse" role="status">
      <div className="mb-6 h-24 rounded-2xl bg-white" />
      <div className="mb-5 h-16 rounded-2xl bg-white" />
      <div className="h-80 rounded-2xl bg-white" />
    </div>
  );
}

async function PropertiesData({ searchParams }) {
  await connection();

  const parameters = await searchParams;
  const query = parseQuery(parameters?.q);
  const page = parsePage(parameters?.page);

  let role;
  let result;
  let errorCode;

  try {
    await requireAdmin();
    role = await getCurrentAdminRole();
    result = await listProperties({
      query,
      page,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    unstable_rethrow(error);
    errorCode = getSafeErrorCode(error);
    console.error("Admin property list failed.", errorCode);
  }

  if (errorCode) {
    return (
      <PropertiesList
        canDelete={false}
        error="Daftar properti tidak dapat dimuat. Silakan coba lagi."
        items={[]}
        page={1}
        pageSize={PAGE_SIZE}
        query={query}
        total={0}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  if (page > totalPages) {
    redirect(getPageUrl(query, totalPages));
  }

  return (
    <PropertiesList
      canDelete={role === "SUPER_ADMIN"}
      items={result.items}
      page={page}
      pageSize={PAGE_SIZE}
      query={query}
      total={result.total}
    />
  );
}

export default function PropertiesPage({ searchParams }) {
  return (
    <AdminShell title="Properti">
      <Suspense fallback={<PropertiesLoading />}>
        <PropertiesData searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}
