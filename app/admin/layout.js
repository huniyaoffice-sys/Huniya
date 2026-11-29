import { Suspense } from "react";
import { connection } from "next/server";
import {
  isVerifiedSuperAdminUser,
  requireAdmin,
} from "../../lib/auth/server";
import { AdminRoleProvider } from "./components/admin-shell";

async function AdminAuthorizationBoundary({ children }) {
  await connection();
  const actor = await requireAdmin();
  return (
    <AdminRoleProvider isSuperAdmin={isVerifiedSuperAdminUser(actor)}>
      {children}
    </AdminRoleProvider>
  );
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
