import "server-only";

import { connection } from "next/server";
import AdminShell from "../components/admin-shell";
import { requireAdmin } from "../../../lib/auth/server";
import { createAccountAdminClient } from "../../../lib/supabase/admin";
import DeleteAccountButton from "./delete-account-button";

const PAGE_SIZE = 30;

export const instant = false;

function parsePage(value) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export default async function AccountManagementPage({ searchParams }) {
  await connection();
  const [{ page: requestedPage } = {}, actor] = await Promise.all([
    searchParams,
    requireAdmin(),
  ]);
  const page = parsePage(requestedPage);
  const supabase = await createAccountAdminClient();
  const start = (page - 1) * PAGE_SIZE;
  const { data: profiles, count, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(start, start + PAGE_SIZE - 1);

  if (error) {
    console.error("Admin account list could not be loaded.", error);
  }

  const accounts = await Promise.all(
    (profiles || []).map(async (profile) => {
      const { data, error: userError } = await supabase.auth.admin.getUserById(
        profile.id,
      );
      if (userError) {
        console.error("Auth account details could not be loaded.", userError);
        throw new Error("Data akun tidak dapat dimuat dengan lengkap.", {
          cause: userError,
        });
      }
      return {
        id: profile.id,
        role: profile.role,
        fullName: profile.full_name,
        email: data.user?.email || "Tidak tersedia",
        createdAt: profile.created_at,
      };
    }),
  );

  const totalPages = Math.max(1, Math.ceil((count || 0) / PAGE_SIZE));

  return (
    <AdminShell title="Manajemen akun">
      <div className="mb-6">
        <p className="text-[10px] uppercase tracking-[0.18em] text-[#a28a69]">
          Administrasi
        </p>
        <h2 className="mt-2 font-display text-3xl tracking-tight">Akun pengguna</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77756d]">
          ADMIN dan SUPER_ADMIN memiliki kewenangan yang sama untuk menghapus
          akun. Akun yang sedang digunakan dan admin terakhir tidak dapat
          dihapus. Riwayat transaksi tetap dipertahankan.
        </p>
      </div>

      {error ? (
        <div
          className="rounded-2xl border border-[#e7c7c1] bg-[#fbf2f0] p-5 text-sm text-[#94594e]"
          role="alert"
        >
          Daftar akun tidak dapat dimuat. Pastikan migrasi manajemen akun telah
          diterapkan.
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-2xl border border-[#e9e7e0] bg-white p-8 text-center text-sm text-[#77756d]">
          Belum ada akun pada halaman ini.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-190 border-collapse text-left">
              <thead>
                <tr className="bg-[#faf9f6] text-[10px] uppercase tracking-[0.12em] text-[#89877f]">
                  <th className="px-5 py-3 font-medium">Nama / Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Dibuat</th>
                  <th className="px-5 py-3 text-right font-medium">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {accounts.map((account) => (
                  <tr className="text-xs" key={account.id}>
                    <td className="px-5 py-4">
                      <p className="font-medium">{account.fullName || "Tidak disebutkan"}</p>
                      <p className="mt-1 break-all text-[#89877f]">{account.email}</p>
                    </td>
                    <td className="px-4 py-4">
                      <span className="rounded-full bg-[#f1f0eb] px-2.5 py-1 text-[10px]">
                        {account.role}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {new Intl.DateTimeFormat("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }).format(new Date(account.createdAt))}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <DeleteAccountButton
                        account={account}
                        isCurrentUser={account.id === actor.id}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <nav
              aria-label="Halaman daftar akun"
              className="flex items-center justify-between border-t border-[#eeece6] px-5 py-4 text-xs"
            >
              <p className="text-[#77756d]">
                Halaman {page} dari {totalPages}
              </p>
              <div className="flex gap-2">
                {page > 1 && (
                  <a
                    className="rounded-full border border-[#e4e1d9] px-3 py-2"
                    href={`/admin/accounts?page=${page - 1}`}
                  >
                    Sebelumnya
                  </a>
                )}
                {page < totalPages && (
                  <a
                    className="rounded-full border border-[#e4e1d9] px-3 py-2"
                    href={`/admin/accounts?page=${page + 1}`}
                  >
                    Berikutnya
                  </a>
                )}
              </div>
            </nav>
          )}
        </div>
      )}
    </AdminShell>
  );
}
