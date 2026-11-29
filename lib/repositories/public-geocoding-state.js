import "server-only";

import { prisma } from "../prisma";

export const PUBLIC_GEOCODING_RATE_LIMIT = 30;
export const PUBLIC_GEOCODING_RATE_WINDOW_SECONDS = 60;

function isValidHash(value) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export async function consumePublicGeocodingRateLimit(ipHash) {
  if (!isValidHash(ipHash)) {
    throw new TypeError("Invalid public geocoding rate-limit key.");
  }

  await prisma.$executeRaw`
    DELETE FROM public.public_geocoding_rate_limits
    WHERE ip_hash IN (
      SELECT ip_hash
      FROM public.public_geocoding_rate_limits
      WHERE window_started_at < clock_timestamp() - INTERVAL '1 day'
      ORDER BY window_started_at
      LIMIT 100
    )
  `;

  const rows = await prisma.$queryRaw`
    INSERT INTO public.public_geocoding_rate_limits AS current_limit (
      ip_hash,
      window_started_at,
      request_count
    )
    VALUES (${ipHash}, clock_timestamp(), 1)
    ON CONFLICT (ip_hash) DO UPDATE
    SET
      request_count = CASE
        WHEN current_limit.window_started_at
          <= clock_timestamp() - INTERVAL '1 minute'
        THEN 1
        ELSE LEAST(current_limit.request_count + 1, 2147483647)
      END,
      window_started_at = CASE
        WHEN current_limit.window_started_at
          <= clock_timestamp() - INTERVAL '1 minute'
        THEN clock_timestamp()
        ELSE current_limit.window_started_at
      END
    RETURNING
      request_count AS "requestCount",
      window_started_at AS "windowStartedAt"
  `;

  const row = rows[0];
  if (!row) throw new Error("Public geocoding rate limit was not recorded.");

  const windowStartedAt = new Date(row.windowStartedAt).getTime();
  const retryAfterSeconds = Number.isFinite(windowStartedAt)
    ? Math.max(
        1,
        Math.ceil(
          (windowStartedAt +
            PUBLIC_GEOCODING_RATE_WINDOW_SECONDS * 1000 -
            Date.now()) /
            1000,
        ),
      )
    : PUBLIC_GEOCODING_RATE_WINDOW_SECONDS;

  return {
    allowed: row.requestCount <= PUBLIC_GEOCODING_RATE_LIMIT,
    retryAfterSeconds,
  };
}

export async function getCachedPublicGeocodingSuggestions(queryHash) {
  if (!isValidHash(queryHash)) {
    throw new TypeError("Invalid public geocoding cache key.");
  }

  await prisma.$executeRaw`
    DELETE FROM public.public_geocoding_cache
    WHERE query_hash IN (
      SELECT query_hash
      FROM public.public_geocoding_cache
      WHERE expires_at <= clock_timestamp()
      ORDER BY expires_at
      LIMIT 100
    )
  `;

  const rows = await prisma.$queryRaw`
    SELECT suggestions
    FROM public.public_geocoding_cache
    WHERE query_hash = ${queryHash}
      AND expires_at > clock_timestamp()
    LIMIT 1
  `;

  const suggestions = rows[0]?.suggestions;
  return Array.isArray(suggestions) ? suggestions : null;
}

export async function cachePublicGeocodingSuggestions(
  queryHash,
  suggestions,
) {
  if (
    !isValidHash(queryHash) ||
    !Array.isArray(suggestions) ||
    suggestions.length > 3
  ) {
    throw new TypeError("Invalid public geocoding cache entry.");
  }

  await prisma.$executeRaw`
    INSERT INTO public.public_geocoding_cache (
      query_hash,
      suggestions,
      expires_at
    )
    VALUES (
      ${queryHash},
      ${JSON.stringify(suggestions)}::jsonb,
      clock_timestamp() + INTERVAL '24 hours'
    )
    ON CONFLICT (query_hash) DO UPDATE
    SET
      suggestions = EXCLUDED.suggestions,
      expires_at = EXCLUDED.expires_at
  `;
}
