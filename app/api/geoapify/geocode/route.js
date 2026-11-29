import { getAdminAccess } from "../../../../lib/auth/server";
import {
  logPerformanceFlag,
  measurePerformance,
} from "../../../../lib/performance/timing";

const MIN_QUERY_LENGTH = 5;
const MAX_QUERY_LENGTH = 300;
const MAX_RESULTS = 3;
const RESPONSE_HEADERS = { "Cache-Control": "private, no-store" };
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/;

function jsonResponse(body, status = 200) {
  return Response.json(body, { status, headers: RESPONSE_HEADERS });
}

function getErrorName(error) {
  return typeof error?.name === "string" &&
    /^[A-Za-z0-9_-]{1,32}$/.test(error.name)
    ? error.name
    : "UnknownError";
}

function simplifyAddressQuery(query) {
  // Examples: "Jl. Mawar No. 12, RT.3/RW.6" -> "Jl. Mawar";
  // "Kec. Menteng, Kota Jakarta" -> "Menteng, Jakarta";
  // "Daerah Khusus Ibukota Jakarta, Provinsi DKI" -> "Jakarta, DKI".
  return query
    .replace(/\bRT\.?\s*\d+\s*(?:\/\s*|\s+)RW\.?\s*\d+\b/gi, " ")
    .replace(/\bNo\.?\s*\d+[A-Za-z]?\b/gi, " ")
    .replace(/\b(?:Kec|Kel|Kab)\.?\s+/gi, " ")
    .replace(/\bKota\s+/gi, " ")
    .replace(/\bDaerah\s+Khusus\s+Ibukota\b/gi, " ")
    .replace(/\bProvinsi\b/gi, " ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/,\s*,/g, ",")
    .replace(/\s+/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .trim();
}

async function requestGeocoding(query, apiKey) {
  const url = new URL("https://api.geoapify.com/v1/geocode/search");
  url.searchParams.set("text", query);
  url.searchParams.set("filter", "countrycode:id");
  url.searchParams.set("lang", "id");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(MAX_RESULTS));
  url.searchParams.set("apiKey", apiKey);

  let response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    return { error: "network", errorName: getErrorName(error) };
  }

  if (!response.ok) {
    return { error: "http", status: response.status };
  }

  try {
    const data = await response.json();
    return {
      results: Array.isArray(data?.results) ? data.results : [],
    };
  } catch (error) {
    return { error: "json", errorName: getErrorName(error) };
  }
}

function getRequestErrorResponse(result) {
  if (result.error === "http") {
    console.error("Geoapify geocoding returned HTTP", result.status);
    return jsonResponse(
      {
        error:
          result.status === 429
            ? "Pencarian alamat sedang sibuk. Coba lagi sebentar."
            : "Layanan pencarian alamat mengalami kendala. Silakan coba lagi.",
      },
      result.status === 429 ? 503 : 502,
    );
  }

  if (result.error === "network") {
    console.error("Geoapify geocoding request failed.", result.errorName);
    return jsonResponse(
      {
        error:
          "Tidak dapat menghubungi layanan pencarian alamat. Silakan coba lagi.",
      },
      502,
    );
  }

  console.error("Geoapify geocoding returned invalid JSON.", result.errorName);
  return jsonResponse(
    { error: "Hasil pencarian alamat tidak dapat dibaca." },
    502,
  );
}

function normalizeResults(results) {
  return results
    .map((result) => {
      if (!result || typeof result !== "object") return null;

      const { latitude, longitude } = {
        latitude: result.lat,
        longitude: result.lon,
      };
      if (
        typeof latitude !== "number" ||
        !Number.isFinite(latitude) ||
        typeof longitude !== "number" ||
        !Number.isFinite(longitude)
      ) {
        return null;
      }

      const confidence = result.rank?.confidence;
      return {
        formatted: typeof result.formatted === "string" ? result.formatted : "",
        province: result.state || result.state_code || "",
        city: result.city || "",
        district: result.district || result.county || "",
        subdistrict: result.suburb || result.neighbourhood || "",
        postalCode: result.postcode || "",
        latitude,
        longitude,
        matchLevel:
          typeof result.result_type === "string" ? result.result_type : null,
        confidence:
          typeof confidence === "number" &&
          Number.isFinite(confidence) &&
          confidence >= 0 &&
          confidence <= 1
            ? confidence
            : null,
      };
    })
    .filter(Boolean)
    .slice(0, MAX_RESULTS);
}

export async function GET(request) {
  const access = await getAdminAccess();
  if (!access.ok) {
    const error =
      access.status === 401
        ? "Sesi admin diperlukan."
        : access.status === 403
          ? "Akses admin ditolak."
          : "Akses tidak dapat diverifikasi. Silakan coba lagi.";
    return jsonResponse({ error }, access.status);
  }

  const rawQuery = request.nextUrl.searchParams.get("q") || "";
  if (CONTROL_CHARACTERS.test(rawQuery)) {
    return jsonResponse(
      { error: "Alamat tidak boleh mengandung karakter kontrol." },
      400,
    );
  }

  const query = rawQuery.trim();
  if (query.length < MIN_QUERY_LENGTH) {
    return jsonResponse(
      { error: `Masukkan alamat minimal ${MIN_QUERY_LENGTH} karakter.` },
      400,
    );
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return jsonResponse(
      { error: `Alamat maksimal ${MAX_QUERY_LENGTH} karakter.` },
      400,
    );
  }

  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (!apiKey) {
    console.error("GEOAPIFY_API_KEY is not configured.");
    return jsonResponse(
      { error: "Pencarian alamat sedang tidak tersedia." },
      503,
    );
  }

  const initialResult = await measurePerformance(
    "geoapify.initial_request",
    () => requestGeocoding(query, apiKey),
  );
  if (initialResult.error) {
    logPerformanceFlag("geoapify.fallback_used", false);
    return getRequestErrorResponse(initialResult);
  }

  let suggestions = normalizeResults(initialResult.results);
  let usedFallback = false;

  if (suggestions.length === 0) {
    const fallbackQuery = simplifyAddressQuery(query);
    if (fallbackQuery) {
      usedFallback = true;
      const fallbackResult = await measurePerformance(
        "geoapify.fallback_request",
        () => requestGeocoding(fallbackQuery, apiKey),
      );
      if (fallbackResult.error) {
        logPerformanceFlag("geoapify.fallback_used", true);
        return getRequestErrorResponse(fallbackResult);
      }
      suggestions = normalizeResults(fallbackResult.results);
    }
  }

  logPerformanceFlag("geoapify.fallback_used", usedFallback);
  return jsonResponse({ suggestions, usedFallback });
}
