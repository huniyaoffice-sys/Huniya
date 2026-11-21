import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "../../lib/auth/server";

async function AdminAuthorizationBoundary({ children }) {
  await connection();
  await requireAdmin();
  return children;
}

export default function AdminLayout({ children }) {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-10 text-center text-sm text-[#77756d]" role="status">
          Memeriksa sesi dan izin admin…
        </p>
      }
    >
      <AdminAuthorizationBoundary>{children}</AdminAuthorizationBoundary>
    </Suspense>
  );
}
