import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import {
  geocodePropertySearchAddress,
  normalizePublicGeocodingQuery,
} from "../../../../lib/geocoding/public-property-search";
import {
  cachePublicGeocodingSuggestions,
  consumePublicGeocodingRateLimit,
  getCachedPublicGeocodingSuggestions,
  PUBLIC_GEOCODING_RATE_WINDOW_SECONDS,
} from "../../../../lib/repositories/public-geocoding-state";

const RESPONSE_HEADERS = { "Cache-Control": "private, no-store" };
const MAX_BODY_BYTES = 2048;

function jsonResponse(body, status = 200, additionalHeaders = {}) {
  return Response.json(body, {
    status,
    headers: { ...RESPONSE_HEADERS, ...additionalHeaders },
  });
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

function getClientIp(request) {
  // These headers must be overwritten by the trusted deployment proxy.
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isIP(realIp)) return realIp;

  const forwardedIp = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return forwardedIp && isIP(forwardedIp) ? forwardedIp : null;
}

function hashValue(secret, purpose, value) {
  return createHmac("sha256", secret)
    .update(`huniya-public-geocoding:${purpose}:v1\0`)
    .update(value)
    .digest("hex");
}

async function readQuery(request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { error: "Permintaan terlalu besar.", status: 413 };
  }

  if (!request.body) {
    return { error: "Permintaan pencarian tidak valid.", status: 400 };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return { error: "Permintaan terlalu besar.", status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { error: "Permintaan pencarian tidak valid.", status: 400 };
  } finally {
    reader.releaseLock();
  }

  let body;
  try {
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { error: "Permintaan pencarian tidak valid.", status: 400 };
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Permintaan pencarian tidak valid.", status: 400 };
  }

  const query = normalizePublicGeocodingQuery(body.q);
  if (!query) {
    return {
      error: "Masukkan alamat atau nama tempat minimal 5 karakter.",
      status: 400,
    };
  }

  return { query };
}

export async function POST(request) {
  const parsed = await readQuery(request);
  if (parsed.error) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const clientIp = getClientIp(request);
  const hashSecret = process.env.REGISTRATION_SESSION_SECRET;
  if (!clientIp || !hashSecret || Buffer.byteLength(hashSecret, "utf8") < 32) {
    console.error("Public geocoding rate-limit configuration is unavailable.");
    return jsonResponse(
      { error: "Pencarian lokasi sementara tidak tersedia." },
      503,
    );
  }

  const ipHash = hashValue(hashSecret, "ip", clientIp);
  const queryHash = hashValue(
    hashSecret,
    "query",
    parsed.query.toLocaleLowerCase("id-ID"),
  );

  let limit;
  try {
    limit = await consumePublicGeocodingRateLimit(ipHash);
  } catch (error) {
    console.error(
      "Public geocoding rate-limit check failed.",
      getSafeErrorCode(error),
    );
    return jsonResponse(
      { error: "Pencarian lokasi sementara tidak tersedia." },
      503,
    );
  }

  if (!limit.allowed) {
    const retryAfter = Math.max(
      1,
      Math.min(limit.retryAfterSeconds, PUBLIC_GEOCODING_RATE_WINDOW_SECONDS),
    );
    return jsonResponse(
      {
        error: "Terlalu banyak pencarian lokasi. Coba lagi sebentar.",
        retryAfter,
      },
      429,
      { "Retry-After": String(retryAfter) },
    );
  }

  let cachedSuggestions;
  try {
    cachedSuggestions = await getCachedPublicGeocodingSuggestions(queryHash);
  } catch (error) {
    console.error(
      "Public geocoding cache lookup failed.",
      getSafeErrorCode(error),
    );
    return jsonResponse(
      { error: "Pencarian lokasi sementara tidak tersedia." },
      503,
    );
  }

  if (cachedSuggestions) {
    return jsonResponse({ suggestions: cachedSuggestions, cached: true });
  }

  const result = await geocodePropertySearchAddress(parsed.query);
  if (result.status === "quota_exceeded") {
    return jsonResponse(
      {
        code: "DAILY_QUOTA_EXCEEDED",
        error:
          "Kuota harian pencarian lokasi sedang habis. Silakan coba lagi nanti.",
      },
      503,
    );
  }

  if (result.status !== "ok") {
    const status = result.status === "invalid" ? 400 : 503;
    return jsonResponse(
      {
        error:
          status === 400
            ? "Alamat pencarian tidak valid."
            : "Pencarian lokasi sedang mengalami kendala. Silakan coba lagi.",
      },
      status,
    );
  }

  try {
    await cachePublicGeocodingSuggestions(queryHash, result.suggestions);
  } catch (error) {
    console.error(
      "Public geocoding cache write failed.",
      getSafeErrorCode(error),
    );
  }

  return jsonResponse({ suggestions: result.suggestions, cached: false });
}
