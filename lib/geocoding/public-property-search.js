import "server-only";

const MIN_QUERY_LENGTH = 5;
const MAX_QUERY_LENGTH = 300;
const MAX_RESULTS = 3;
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/;

function getSafeErrorName(error) {
  return typeof error?.name === "string" &&
    /^[A-Za-z0-9_-]{1,32}$/.test(error.name)
    ? error.name
    : "UnknownError";
}

export async function geocodePropertySearchAddress(rawQuery) {
  if (
    typeof rawQuery !== "string" ||
    CONTROL_CHARACTERS.test(rawQuery) ||
    rawQuery.trim().length < MIN_QUERY_LENGTH ||
    rawQuery.trim().length > MAX_QUERY_LENGTH
  ) {
    return { status: "invalid" };
  }

  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (!apiKey) {
    console.error("GEOAPIFY_API_KEY is not configured.");
    return { status: "unavailable" };
  }

  const url = new URL("https://api.geoapify.com/v1/geocode/search");
  url.searchParams.set("text", rawQuery.trim());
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
    console.error(
      "Public property search geocoding failed.",
      getSafeErrorName(error),
    );
    return { status: "unavailable" };
  }

  if (!response.ok) {
    console.error(
      "Public property search geocoding returned HTTP",
      response.status,
    );
    return { status: "unavailable" };
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    console.error(
      "Public property search geocoding returned invalid JSON.",
      getSafeErrorName(error),
    );
    return { status: "unavailable" };
  }

  const suggestions = (Array.isArray(data?.results) ? data.results : [])
    .map((result) => {
      const { lat: latitude, lon: longitude } = result ?? {};
      if (
        typeof result?.formatted !== "string" ||
        typeof latitude !== "number" ||
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        typeof longitude !== "number" ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        return null;
      }

      return { formatted: result.formatted, latitude, longitude };
    })
    .filter(Boolean)
    .slice(0, MAX_RESULTS);

  return { status: "ok", suggestions };
}
