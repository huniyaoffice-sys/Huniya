export function normalizeWhatsAppNumber(raw) {
  let number = String(raw ?? "").replace(/\D/g, "");

  if (number.startsWith("0")) {
    number = `62${number.slice(1)}`;
  }

  if (number.length < 9 || number.length > 15) return null;
  return number;
}

export function buildWhatsAppUrl(property) {
  const number = normalizeWhatsAppNumber(property?.ownerWhatsapp);
  if (!number) return null;

  const message = `Halo, saya lihat info ${property.name}. Apakah kamarnya masih tersedia? Boleh minta info lebih lanjut? Terima kasih.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function openWhatsApp(property, { fromGesture = false } = {}) {
  const url = buildWhatsAppUrl(property);
  if (!url) return { ok: false, reason: "no-number" };

  if (fromGesture) {
    window.location.assign(url);
    return { ok: true };
  }

  let openedWindow = null;
  try {
    openedWindow = window.open(url, "_blank", "noopener,noreferrer");
  } catch {
    openedWindow = null;
  }

  if (!openedWindow) window.location.assign(url);
  return { ok: true };
}
