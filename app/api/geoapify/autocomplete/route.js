import { getAdminAccess } from "../../../../lib/auth/server";

const MAX_QUERY_LENGTH = 200;
const MAX_SUGGESTIONS = 5;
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
      { error: "Pencarian tidak boleh mengandung karakter kontrol." },
      400,
    );
  }

  const query = rawQuery.trim();
  if (query.length < 3) {
    return jsonResponse(
      { error: "Masukkan alamat minimal 3 karakter." },
      400,
    );
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return jsonResponse(
      { error: `Pencarian maksimal ${MAX_QUERY_LENGTH} karakter.` },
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

  const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
  url.searchParams.set("text", query);
  url.searchParams.set("filter", "countrycode:id");
  url.searchParams.set("lang", "id");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(MAX_SUGGESTIONS));
  url.searchParams.set("apiKey", apiKey);

  let response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    console.error(
      "Geoapify autocomplete request failed.",
      getErrorName(error),
    );
    return jsonResponse(
      { error: "Tidak dapat menghubungi layanan pencarian alamat. Silakan coba lagi." },
      502,
    );
  }

  if (!response.ok) {
    console.error("Geoapify autocomplete returned HTTP", response.status);
    return jsonResponse(
      {
        error:
          response.status === 429
            ? "Pencarian alamat sedang sibuk. Coba lagi sebentar."
            : "Layanan pencarian alamat mengalami kendala. Silakan coba lagi.",
      },
      response.status === 429 ? 503 : 502,
    );
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    console.error(
      "Geoapify autocomplete returned invalid JSON.",
      getErrorName(error),
    );
    return jsonResponse(
      { error: "Hasil pencarian alamat tidak dapat dibaca." },
      502,
    );
  }

  const suggestions = (Array.isArray(data?.results) ? data.results : [])
    .map((result) => ({
      formatted: result.formatted || "",
      province: result.state || result.state_code || "",
      city: result.city || "",
      district: result.district || result.county || "",
      subdistrict: result.suburb || result.neighbourhood || "",
      postalCode: result.postcode || "",
      latitude: typeof result.lat === "number" ? result.lat : null,
      longitude: typeof result.lon === "number" ? result.lon : null,
    }))
    .filter((result) => result.formatted)
    .slice(0, MAX_SUGGESTIONS);

  return jsonResponse({ suggestions });
}
