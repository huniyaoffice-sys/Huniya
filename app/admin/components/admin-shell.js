"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AdminIcon from "./admin-icon";
import AdminLogoutButton from "./admin-logout-button";

const AdminRoleContext = createContext(false);

const NAV_ITEMS = [
  { label: "Dasbor", href: "/admin", icon: "dashboard" },
  { label: "Akun", href: "/admin/accounts", icon: "owner" },
  { label: "Keanggotaan", href: "/admin/memberships", icon: "owner" },
  { label: "Properti", href: "/admin/properties", icon: "properties" },
  { label: "Tambah Properti", href: "/admin/properties/new", icon: "plus" },
  { label: "Fasilitas", href: "/admin/facilities", icon: "bed" },
  { label: "Peraturan Hunian", href: "/admin/house-rules", icon: "rules" },
];

function NavItem({ item, active }) {
  const className = `flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3 py-3 text-sm transition-colors ${
    active
      ? "bg-[#292923] text-white"
      : item.href
        ? "text-[#68675f] hover:bg-[#f1f0eb] hover:text-[#292923]"
        : "cursor-not-allowed text-[#aaa89f]"
  }`;

  const content = (
    <>
      <AdminIcon className="h-[18px] w-[18px] shrink-0" name={item.icon} />
      <span className="flex-1">{item.label}</span>
      {!item.href && (
        <span className="rounded-full bg-[#eeece6] px-2 py-1 text-[9px] uppercase tracking-[0.12em] text-[#89877f]">
          Segera
        </span>
      )}
    </>
  );

  if (!item.href) {
    return (
      <span aria-disabled="true" className={className}>
        {content}
      </span>
    );
  }

  return (
    <Link aria-current={active ? "page" : undefined} className={className} href={item.href}>
      {content}
    </Link>
  );
}

export function AdminRoleProvider({ isSuperAdmin, children }) {
  return (
    <AdminRoleContext.Provider value={isSuperAdmin}>
      {children}
    </AdminRoleContext.Provider>
  );
}

export function useIsSuperAdmin() {
  return useContext(AdminRoleContext);
}

function AdminShell({ title, eyebrow = "HUNIYA ADMIN", children }) {
  const pathname = usePathname();
  const isSuperAdmin = useContext(AdminRoleContext);
  const navItems = NAV_ITEMS.filter(
    (item) => item.href !== "/admin/accounts" || isSuperAdmin,
  );

  return (
    <div className="min-h-screen bg-[#f7f6f2] font-sans text-[#292923]">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-[#e9e7e0] bg-white px-5 py-7 lg:flex">
        <Link aria-label="Dasbor admin Huniya" className="px-3" href="/admin">
          <span className="font-display text-[2rem] leading-none tracking-tight">
            HUNIYA
          </span>
          <span className="mt-2 block font-sans text-[9px] uppercase tracking-[0.24em] text-[#96938a]">
            Manajemen properti
          </span>
        </Link>

        <p className="mb-3 mt-12 px-3 font-sans text-[9px] uppercase tracking-[0.2em] text-[#aaa89f]">
          Ruang Kerja
        </p>
        <nav aria-label="Navigasi admin" className="space-y-1">
          {navItems.map((item) => (
            <NavItem
              active={isActiveItem(item.href, pathname)}
              item={item}
              key={item.label}
            />
          ))}
        </nav>

        <div className="mt-auto rounded-2xl bg-[#f7f6f2] p-4">
          <p className="text-xs font-medium">Ruang kerja demo admin</p>
          <p className="mt-1.5 text-[11px] leading-5 text-[#89877f]">
            Data demo properti disimpan di browser. Data pemilik dan penugasan
            akan dihapus saat aplikasi dimuat ulang.
          </p>
        </div>
      </aside>

      <div className="lg:pl-[248px]">
        <header className="border-b border-[#e9e7e0] bg-white px-4 py-4 sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4">
            <div>
              <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#96938a] lg:hidden">
                HUNIYA ADMIN
              </p>
              <h1 className="mt-1 text-lg font-medium tracking-tight sm:text-xl">
                {title}
              </h1>
            </div>
            <div className="hidden items-center gap-2 rounded-full border border-[#e9e7e0] px-3 py-2 sm:flex">
              <span className="h-2 w-2 rounded-full bg-[#b58b55]" />
              <span className="text-[10px] text-[#77756d]">Ruang kerja demo</span>
            </div>
            <div className="flex items-center gap-2">
              <AdminLogoutButton />
              <Link
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1f0eb] font-display text-sm"
                href="/"
                title="Kembali ke Huniya"
              >
                H
              </Link>
            </div>
          </div>
        </header>

        <div className="border-b border-[#e9e7e0] bg-white px-4 py-2 lg:hidden">
          <nav aria-label="Navigasi admin" className="flex gap-2 overflow-x-auto">
            {navItems.map((item) => (
              <NavItem
                active={isActiveItem(item.href, pathname)}
                item={item}
                key={item.label}
              />
            ))}
          </nav>
        </div>

        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
          <p className="sr-only">{eyebrow}</p>
          {children}
        </main>
      </div>
    </div>
  );
}

function isActiveItem(href, pathname) {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/properties") {
    if (pathname === "/admin/properties/new") return false;
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  if (href === "/admin/house-rules") {
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  if (href === "/admin/owners") {
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  if (href === "/admin/memberships") {
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  if (href === "/admin/accounts") {
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  return pathname === href;
}

export default AdminShell;
