import AdminShell from "../components/admin-shell";

export default function MembershipsLoading() {
  return (
    <AdminShell title="Keanggotaan">
      <div
        aria-busy="true"
        className="rounded-2xl border border-[#e9e7e0] bg-white px-6 py-12 text-center text-sm text-[#89877f]"
        role="status"
      >
        Memuat data anggota…
      </div>
    </AdminShell>
  );
}
