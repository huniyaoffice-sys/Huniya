"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AdminIcon from "../components/admin-icon";
import InviteMemberForm from "./invite-member-form";
import {
  calculateMembershipPeriod,
  getMembershipPlanLabel,
  MEMBERSHIP_PLANS,
} from "../../../lib/memberships/plans";
import {
  activateMembershipAction,
  getMemberDetailsAction,
} from "./actions";

const INITIAL_ACTIVATION_STATE = { status: "idle", message: "" };
const INPUT_CLASS =
  "mt-1.5 min-h-11 w-full rounded-xl border border-[#e4e1d9] bg-white px-3.5 text-sm text-[#292923] outline-none transition focus:border-[#9b7e53] focus:ring-2 focus:ring-[#9b7e53]/10 disabled:bg-[#f7f6f2]";

function formatDate(value, includeTime = false) {
  if (!value) return "Tidak ada";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tidak diketahui";

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

function MembershipStatus({ status }) {
  const className =
    status === "ACTIVE"
      ? "bg-[#e7f0e9] text-[#42684c]"
      : status === "EXPIRED"
        ? "bg-[#f7e9e6] text-[#94594e]"
        : status === "SUSPENDED"
          ? "bg-[#eeece6] text-[#77756d]"
          : "bg-[#f7f6f2] text-[#89877f]";
  const label = status ?? "No membership";

  return (
    <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-[10px] ${className}`}>
      {label}
    </span>
  );
}

function PaymentStatus({ status }) {
  const verified = status === "VERIFIED";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] ${
        verified
          ? "bg-[#e7f0e9] text-[#42684c]"
          : status === "REJECTED"
            ? "bg-[#f7e9e6] text-[#94594e]"
            : "bg-[#f7f6f2] text-[#89877f]"
      }`}
    >
      {status || "Tidak diketahui"}
    </span>
  );
}

function SummaryCard({ label, value, icon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#e9e7e0] bg-white px-4 py-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f7f6f2] text-[#9b7e53]">
        <AdminIcon className="h-4 w-4" name={icon} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] uppercase tracking-widest text-[#89877f]">
          {label}
        </p>
        <p className="mt-1 text-xl font-medium tracking-tight">
          {value === null || value === undefined
            ? "—"
            : Number(value).toLocaleString("id-ID")}
        </p>
      </div>
    </div>
  );
}

function getProposedPeriod(member, plan) {
  const latest = member.latestMembership;
  const serverNow = new Date(member.serverNow);
  const isRenewal =
    latest?.status === "ACTIVE" &&
    new Date(latest.expires_at).getTime() > serverNow.getTime();
  const startedAt = isRenewal ? new Date(latest.expires_at) : serverNow;
  return {
    isRenewal,
    ...calculateMembershipPeriod(startedAt, plan),
  };
}

function ActivationForm({ member, onActivated }) {
  const [state, formAction, isPending] = useActionState(
    activateMembershipAction,
    INITIAL_ACTIVATION_STATE,
  );
  const [plan, setPlan] = useState("MONTHLY");
  const formRef = useRef(null);
  const handledSuccess = useRef(false);
  const period = getProposedPeriod(member, plan);

  useEffect(() => {
    if (state.status !== "success" || handledSuccess.current) return;
    handledSuccess.current = true;
    formRef.current?.reset();
    setPlan("MONTHLY");
    onActivated();
  }, [onActivated, state.status]);

  useEffect(() => {
    if (state.status !== "success") handledSuccess.current = false;
  }, [state.status]);

  return (
    <section className="rounded-2xl border border-[#e9e7e0] bg-[#faf9f6] p-4 sm:p-5">
      <div>
        <p className="font-sans text-[9px] uppercase tracking-[0.18em] text-[#a28a69]">
          {period.isRenewal ? "Perpanjangan" : "Aktivasi"}
        </p>
        <h3 className="mt-1 text-sm font-medium">
          {period.isRenewal ? "Perpanjang membership" : "Aktifkan membership"}
        </h3>
        <p className="mt-1 text-xs leading-5 text-[#77756d]">
          Pastikan pembayaran Lynk.id telah diterima sebelum memverifikasi.
        </p>
      </div>

      <fieldset className="mt-4">
        <legend className="text-xs font-medium text-[#56554e]">
          Durasi membership
        </legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {MEMBERSHIP_PLANS.map((option) => (
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-xs ${
                plan === option
                  ? "border-[#9b7e53] bg-white"
                  : "border-[#e4e1d9] bg-white"
              }`}
              key={option}
            >
              <input
                checked={plan === option}
                className="h-4 w-4 accent-[#292923]"
                disabled={isPending}
                name="plan"
                onChange={() => setPlan(option)}
                required
                type="radio"
                value={option}
              />
              <span className="font-medium">
                {getMembershipPlanLabel(option)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-3 grid gap-3 rounded-xl bg-white p-3 text-xs sm:grid-cols-2">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[#89877f]">Mulai</p>
          <p className="mt-1 font-medium">
            {formatDate(period.startedAt.toISOString())}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[#89877f]">Berakhir</p>
          <p className="mt-1 font-medium">
            {formatDate(period.expiresAt.toISOString())}
          </p>
        </div>
      </div>

      <form action={formAction} className="mt-4 space-y-3" ref={formRef}>
        <input name="memberId" readOnly type="hidden" value={member.id} />
        <input
          name="expectedMembershipId"
          readOnly
          type="hidden"
          value={member.latestMembership?.id ?? ""}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#56554e]" htmlFor="payment-reference">
            Referensi eksternal <span className="font-normal text-[#89877f]">(opsional)</span>
            <input
              className={INPUT_CLASS}
              disabled={isPending}
              id="payment-reference"
              maxLength={255}
              name="externalReference"
            />
          </label>
          <label className="block text-xs font-medium text-[#56554e]" htmlFor="payment-receipt">
            URL bukti pembayaran <span className="font-normal text-[#89877f]">(opsional)</span>
            <input
              className={INPUT_CLASS}
              disabled={isPending}
              id="payment-receipt"
              maxLength={2048}
              name="receiptUrl"
              placeholder="https://"
              type="url"
            />
          </label>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#e9e7e0] bg-white p-3 text-xs leading-5 text-[#56554e]">
          <input
            className="mt-0.5 h-4 w-4 accent-[#292923]"
            disabled={isPending}
            name="paymentConfirmed"
            required
            type="checkbox"
          />
          Saya telah memeriksa dan mengonfirmasi pembayaran anggota.
        </label>

        {state.status === "error" && (
          <p
            className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-xs text-[#94594e]"
            role="alert"
          >
            {state.message}
          </p>
        )}
        {state.status === "success" && (
          <p
            className="rounded-xl border border-[#d6e5d9] bg-[#f0f6f1] px-4 py-3 text-xs text-[#42684c]"
            role="status"
          >
            {state.message}
          </p>
        )}

        <button
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-[#292923] px-4 text-xs font-medium text-white transition-colors hover:bg-[#45443c] disabled:cursor-wait disabled:opacity-60 sm:w-auto"
          disabled={isPending}
          type="submit"
        >
          <AdminIcon className="h-4 w-4" name="check" />
          {isPending
            ? "Memverifikasi…"
            : period.isRenewal
              ? "Konfirmasi perpanjangan"
              : "Konfirmasi aktivasi"}
        </button>
      </form>
    </section>
  );
}

function MembershipDetail({ member }) {
  const latest = member.latestMembership;
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Membership saat ini</h3>
        <MembershipStatus status={latest?.displayStatus ?? null} />
      </div>
      {latest ? (
        <dl className="mt-3 grid gap-3 rounded-xl bg-[#faf9f6] p-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#89877f]">Paket</dt>
            <dd className="mt-1 font-medium">
              {getMembershipPlanLabel(latest.plan)}
            </dd>
          </div>
          <div>
            <dt className="text-[#89877f]">Mulai</dt>
            <dd className="mt-1 font-medium">{formatDate(latest.started_at)}</dd>
          </div>
          <div>
            <dt className="text-[#89877f]">Berakhir</dt>
            <dd className="mt-1 font-medium">{formatDate(latest.expires_at)}</dd>
          </div>
          <div>
            <dt className="text-[#89877f]">Dibuat</dt>
            <dd className="mt-1 font-medium">{formatDate(latest.created_at, true)}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-3 rounded-xl bg-[#faf9f6] p-4 text-xs leading-5 text-[#77756d]">
          Anggota ini belum pernah memiliki membership.
        </p>
      )}
    </section>
  );
}

function MembershipHistory({ memberships }) {
  return (
    <section>
      <h3 className="text-sm font-medium">Riwayat membership</h3>
      {memberships.length === 0 ? (
        <p className="mt-3 rounded-xl bg-[#faf9f6] p-4 text-xs text-[#77756d]">
          Belum ada riwayat membership.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-[#eeece6] rounded-xl border border-[#eeece6]">
          {memberships.map((membership) => (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3" key={membership.id}>
              <div>
                <p className="text-xs font-medium">
                  {getMembershipPlanLabel(membership.plan)}
                </p>
                <p className="mt-1 text-[10px] text-[#89877f]">
                  {formatDate(membership.started_at)} — {formatDate(membership.expires_at)}
                </p>
              </div>
              <MembershipStatus status={membership.displayStatus ?? membership.status} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PaymentHistory({ payments, memberships }) {
  const membershipById = new Map(
    memberships.map((membership) => [membership.id, membership]),
  );

  return (
    <section>
      <h3 className="text-sm font-medium">Riwayat pembayaran</h3>
      {payments.length === 0 ? (
        <p className="mt-3 rounded-xl bg-[#faf9f6] p-4 text-xs text-[#77756d]">
          Belum ada riwayat pembayaran.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-[#eeece6] rounded-xl border border-[#eeece6]">
          {payments.map((payment) => {
            const membership = membershipById.get(payment.membership_id);
            return (
              <div className="space-y-2 p-3" key={payment.id}>
                <PaymentStatus status={payment.payment_status} />
                <p className="text-[10px] leading-5 text-[#89877f]">
                  {payment.payment_method} · {formatDate(payment.paid_at ?? payment.created_at, true)}
                  {membership
                    ? ` · ${getMembershipPlanLabel(membership.plan)} (${formatDate(membership.started_at)})`
                    : ""}
                </p>
                {payment.external_reference && (
                  <p className="break-all text-[10px] text-[#77756d]">
                    Referensi: {payment.external_reference}
                  </p>
                )}
                {payment.receipt_url && (
                  <a
                    className="inline-block text-[10px] font-medium text-[#8a6d43] underline underline-offset-2"
                    href={payment.receipt_url}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Buka bukti pembayaran
                  </a>
                )}
                {payment.verified_at && (
                  <p className="text-[10px] text-[#89877f]">
                    Diverifikasi {formatDate(payment.verified_at, true)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function MemberDrawer({ detail, loading, error, onClose, onActivated }) {
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        aria-label="Detail anggota"
        aria-modal="true"
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#eeece6] px-5 py-4 sm:px-7">
          <div>
            <p className="font-sans text-[9px] uppercase tracking-[0.2em] text-[#a28a69]">
              Detail anggota
            </p>
            <h2 className="mt-1 font-display text-2xl tracking-tight">
              {detail?.fullName || "Memuat anggota"}
            </h2>
            {detail?.email && (
              <p className="mt-1 break-all text-xs text-[#77756d]">{detail.email}</p>
            )}
          </div>
          <button
            aria-label="Tutup detail anggota"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-[#77756d] hover:bg-[#f1f0eb]"
            onClick={onClose}
            type="button"
          >
            <AdminIcon className="h-4 w-4" name="close" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          {loading && (
            <p className="rounded-xl bg-[#faf9f6] px-4 py-5 text-sm text-[#77756d]" role="status">
              Memuat detail anggota…
            </p>
          )}
          {!loading && error && (
            <p className="rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]" role="alert">
              {error}
            </p>
          )}
          {!loading && !error && detail && (
            <div className="space-y-6">
              <section>
                <h3 className="text-sm font-medium">Informasi akun</h3>
                <dl className="mt-3 grid gap-3 rounded-xl bg-[#faf9f6] p-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#89877f]">Nama lengkap</dt>
                    <dd className="mt-1 font-medium">{detail.fullName || "Nama belum diisi"}</dd>
                  </div>
                  <div>
                    <dt className="text-[#89877f]">Email</dt>
                    <dd className="mt-1 break-all font-medium">{detail.email || "Akun Auth tidak tersedia"}</dd>
                  </div>
                  <div>
                    <dt className="text-[#89877f]">Akun dibuat</dt>
                    <dd className="mt-1 font-medium">{formatDate(detail.createdAt, true)}</dd>
                  </div>
                </dl>
              </section>
              <MembershipDetail member={detail} />
              <ActivationForm member={detail} onActivated={onActivated} />
              <MembershipHistory memberships={detail.memberships} />
              <PaymentHistory
                memberships={detail.memberships}
                payments={detail.payments}
              />
            </div>
          )}
          {!loading && !error && !detail && (
            <p className="text-sm text-[#77756d]">Detail anggota tidak tersedia.</p>
          )}
        </div>
      </aside>
    </div>
  );
}

export default function MembershipManagement({
  initialMembers,
  initialSummary,
  page,
  totalMembers,
  totalPages,
  firstItem,
  lastItem,
  error: initialError,
  summaryError: initialSummaryError,
}) {
  const router = useRouter();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  async function loadMember(memberId) {
    setDetailLoading(true);
    setDetailError("");
    setDetail(null);
    try {
      const result = await getMemberDetailsAction(memberId);
      if (result.error) {
        setDetailError(result.error);
      } else {
        setDetail(result.member);
      }
    } catch {
      setDetailError("Detail anggota tidak dapat dimuat. Silakan coba lagi.");
    } finally {
      setDetailLoading(false);
    }
  }

  function openMember(memberId) {
    setSelectedMemberId(memberId);
    loadMember(memberId);
  }

  function refreshAfterActivation() {
    router.refresh();
    if (selectedMemberId) loadMember(selectedMemberId);
  }

  async function handleInviteSuccess() {
    setInviteOpen(false);
    setInviteSuccess(true);
    router.refresh();
  }

  const noMembers = !initialError && initialMembers.length === 0 && totalMembers === 0;
  const displayError = initialError || initialSummaryError;

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[#a28a69]">
            Membership
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
            Anggota HUNIYA
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#77756d]">
            Kelola akun, verifikasi pembayaran, dan membership anggota dalam satu halaman.
          </p>
        </div>
        <button
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#292923] px-5 text-xs font-medium text-white transition-colors hover:bg-[#45443c]"
          onClick={() => setInviteOpen(true)}
          type="button"
        >
          <AdminIcon className="h-4 w-4" name="plus" />
          Tambah Anggota
        </button>
      </div>

      {displayError && (
        <div
          className="mb-5 rounded-xl border border-[#e7c7c1] bg-[#fbf2f0] px-4 py-3 text-sm text-[#94594e]"
          role="alert"
        >
          {displayError}
        </div>
      )}
      {inviteSuccess && (
        <p
          className="mb-5 rounded-xl border border-[#d6e5d9] bg-[#f0f6f1] px-4 py-3 text-sm text-[#42684c]"
          role="status"
        >
          Akun anggota dan membership berhasil dibuat.
        </p>
      )}

      <section aria-label="Ringkasan anggota" className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard icon="owner" label="Total anggota" value={initialSummary?.total_members ?? totalMembers} />
        <SummaryCard icon="check" label="Membership aktif" value={initialSummary?.active_members} />
        <SummaryCard icon="clock" label="Membership kedaluwarsa" value={initialSummary?.expired_members} />
        <SummaryCard icon="service" label="Membership ditangguhkan" value={initialSummary?.suspended_members} />
        <SummaryCard icon="plus" label="Belum berlangganan" value={initialSummary?.no_membership} />
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#e9e7e0] bg-white">
        {initialError ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium">Daftar anggota belum dapat dimuat</p>
            <button
              className="mt-4 rounded-full border border-[#dedbd2] px-4 py-2 text-xs hover:bg-[#f7f6f2]"
              onClick={() => router.refresh()}
              type="button"
            >
              Coba lagi
            </button>
          </div>
        ) : noMembers ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f7f6f2] text-[#89877f]">
              <AdminIcon className="h-5 w-5" name="owner" />
            </span>
            <p className="mt-4 text-sm font-medium">Belum ada anggota</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#89877f]">
              Akun ber-role USER akan tampil di sini setelah dibuat.
            </p>
          </div>
        ) : initialMembers.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium">Tidak ada anggota di halaman ini</p>
            <p className="mt-1 text-xs text-[#89877f]">Pilih halaman lain untuk melanjutkan.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-205 border-collapse text-left">
              <thead>
                <tr className="bg-[#faf9f6] text-[9px] uppercase tracking-widest text-[#89877f]">
                  <th className="px-5 py-3 font-medium">Nama anggota</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Membership terbaru</th>
                  <th className="px-4 py-3 font-medium">Berakhir</th>
                  <th className="px-4 py-3 font-medium">Tanggal bergabung</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {initialMembers.map((member) => (
                  <tr
                    aria-label={`Buka detail ${member.fullName || "anggota"}`}
                    className="cursor-pointer text-xs transition-colors hover:bg-[#faf9f6] focus-within:bg-[#faf9f6]"
                    key={member.id}
                    onClick={() => openMember(member.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openMember(member.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <td className="px-5 py-4 font-medium">
                      {member.fullName || "Nama belum diisi"}
                    </td>
                    <td className="px-4 py-4 text-[#77756d]">
                      {member.email || "Akun Auth tidak tersedia"}
                    </td>
                    <td className="px-4 py-4">
                      <MembershipStatus status={member.membershipStatus} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#77756d]">
                      {formatDate(member.membershipExpiresAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#77756d]">
                      {formatDate(member.createdAt)}
                    </td>
                    <td className="px-3 py-4 text-[#89877f]">
                      <AdminIcon className="h-4 w-4" name="arrow" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!initialError && totalMembers > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#eeece6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-[11px] text-[#89877f]">
              Menampilkan {firstItem}–{lastItem} dari {totalMembers.toLocaleString("id-ID")} anggota
            </p>
            <nav aria-label="Halaman daftar anggota" className="flex items-center gap-2">
              {page <= 1 ? (
                <span aria-disabled="true" className="inline-flex min-h-9 cursor-not-allowed items-center rounded-full border border-[#dedbd2] px-3 text-xs text-[#aaa89f]">
                  Sebelumnya
                </span>
              ) : (
                <Link
                  className="inline-flex min-h-9 items-center rounded-full border border-[#dedbd2] px-3 text-xs transition-colors hover:bg-[#f7f6f2]"
                  href={page === 2 ? "/admin/memberships" : `/admin/memberships?page=${page - 1}`}
                  rel="prev"
                >
                  Sebelumnya
                </Link>
              )}
              <span aria-current="page" className="px-2 text-[11px] text-[#77756d]">
                {page} / {totalPages}
              </span>
              {page >= totalPages ? (
                <span aria-disabled="true" className="inline-flex min-h-9 cursor-not-allowed items-center rounded-full border border-[#dedbd2] px-3 text-xs text-[#aaa89f]">
                  Berikutnya
                </span>
              ) : (
                <Link
                  className="inline-flex min-h-9 items-center rounded-full border border-[#dedbd2] px-3 text-xs transition-colors hover:bg-[#f7f6f2]"
                  href={`/admin/memberships?page=${page + 1}`}
                  rel="next"
                >
                  Berikutnya
                </Link>
              )}
            </nav>
          </div>
        )}
      </section>

      {inviteOpen && (
        <InviteMemberForm
          onClose={() => setInviteOpen(false)}
          onSuccess={handleInviteSuccess}
        />
      )}
      {selectedMemberId && (
        <MemberDrawer
          detail={detail}
          error={detailError}
          loading={detailLoading}
          onActivated={refreshAfterActivation}
          onClose={() => {
            setSelectedMemberId(null);
            setDetail(null);
            setDetailError("");
          }}
        />
      )}
    </>
  );
}
