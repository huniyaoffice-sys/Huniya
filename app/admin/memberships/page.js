import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import AdminShell from "../components/admin-shell";
import { requireSuperAdmin } from "../../../lib/auth/server";
import {
  getMembershipSummary,
  listMembershipMembers,
  MEMBERSHIP_PAGE_SIZE,
} from "../../../lib/repositories/memberships";
import MembershipManagement from "./membership-management";

function parsePage(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function MembershipsLoading() {
  return (
    <div aria-label="Memuat keanggotaan" className="animate-pulse" role="status">
      <div className="mb-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="space-y-3">
          <div className="h-3 w-24 rounded bg-[#e9e7e0]" />
          <div className="h-9 w-64 rounded bg-[#e9e7e0]" />
          <div className="h-4 w-80 max-w-full rounded bg-[#e9e7e0]" />
        </div>
        <div className="h-11 w-40 rounded-full bg-[#e9e7e0]" />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="h-[72px] rounded-2xl bg-white" key={index} />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-white" />
    </div>
  );
}

async function MembershipsData({ searchParams }) {
  await connection();

  const params = await searchParams;
  const page = parsePage(params?.page);
  const admin = await requireSuperAdmin();
  const [listResult, summaryResult] = await Promise.all([
    listMembershipMembers(page),
    getMembershipSummary(admin.id),
  ]);
  const members = listResult.members ?? [];
  const totalMembers = listResult.totalMembers ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalMembers / MEMBERSHIP_PAGE_SIZE));

  if (!listResult.error && totalMembers > 0 && page > totalPages) {
    redirect(
      totalPages === 1
        ? "/admin/memberships"
        : `/admin/memberships?page=${totalPages}`,
    );
  }

  const firstItem =
    totalMembers === 0 ? 0 : (page - 1) * MEMBERSHIP_PAGE_SIZE + 1;
  const lastItem = Math.min(page * MEMBERSHIP_PAGE_SIZE, totalMembers);

  return (
    <MembershipManagement
      error={listResult.error}
      firstItem={firstItem}
      initialMembers={members}
      initialSummary={summaryResult.summary}
      summaryError={
        summaryResult.error ||
        (!summaryResult.summary ? "Ringkasan membership tidak tersedia." : "")
      }
      lastItem={lastItem}
      page={page}
      totalMembers={totalMembers}
      totalPages={totalPages}
    />
  );
}

export default function MembershipsPage({ searchParams }) {
  return (
    <AdminShell title="Keanggotaan">
      <Suspense fallback={<MembershipsLoading />}>
        <MembershipsData searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}
