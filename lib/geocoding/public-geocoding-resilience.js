const DATABASE_TIMEOUT_MS = 1500;
const FALLBACK_WARNING_INTERVAL_MS = 60_000;
const MAX_FALLBACK_IPS = 10_000;

const RECOVERABLE_DATABASE_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2021",
  "PUBLIC_GEOCODING_DB_TIMEOUT",
]);

const fallbackRateLimits = new Map();
let lastFallbackCleanupAt = 0;
let lastFallbackWarningAt = 0;

export function isRecoverablePublicGeocodingDatabaseError(error) {
  if (RECOVERABLE_DATABASE_CODES.has(error?.code)) return true;
  if (error?.name === "TimeoutError") return true;
  if (
    error?.name === "PrismaClientInitializationError" &&
    /can't reach database server|timed out/i.test(error.message || "")
  ) {
    return true;
  }

  if (error?.code !== "P2010") return false;
  if (error?.meta?.code === "42P01") return true;

  const message = error?.meta?.message;
  return (
    typeof message === "string" &&
    /relation .*public_geocoding_(?:rate_limits|cache).* does not exist/i.test(
      message,
    )
  );
}

export async function withPublicGeocodingDatabaseTimeout(
  operation,
  timeoutMs = DATABASE_TIMEOUT_MS,
) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error("Public geocoding database operation timed out.");
      error.name = "PublicGeocodingDatabaseTimeoutError";
      error.code = "PUBLIC_GEOCODING_DB_TIMEOUT";
      reject(error);
    }, timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve().then(operation), timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}

function clearExpiredFallbackRateLimits(now, windowMs) {
  if (now - lastFallbackCleanupAt < windowMs) return;

  for (const [ipHash, entry] of fallbackRateLimits) {
    if (entry.expiresAt <= now) fallbackRateLimits.delete(ipHash);
  }
  lastFallbackCleanupAt = now;
}

export function consumeInMemoryPublicGeocodingRateLimit(
  ipHash,
  limit,
  windowSeconds,
  now = Date.now(),
) {
  if (
    typeof ipHash !== "string" ||
    !ipHash ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    !Number.isInteger(windowSeconds) ||
    windowSeconds < 1
  ) {
    throw new TypeError("Invalid in-memory public geocoding rate-limit input.");
  }

  const windowMs = windowSeconds * 1000;
  clearExpiredFallbackRateLimits(now, windowMs);

  let entry = fallbackRateLimits.get(ipHash);
  if (!entry || entry.expiresAt <= now) {
    if (fallbackRateLimits.size >= MAX_FALLBACK_IPS) {
      for (const [knownIpHash, knownEntry] of fallbackRateLimits) {
        if (knownEntry.expiresAt <= now) {
          fallbackRateLimits.delete(knownIpHash);
        }
      }
    }

    if (fallbackRateLimits.size >= MAX_FALLBACK_IPS) {
      return { allowed: false, retryAfterSeconds: windowSeconds };
    }

    entry = { count: 0, expiresAt: now + windowMs };
    fallbackRateLimits.set(ipHash, entry);
  }

  entry.count = Math.min(entry.count + 1, limit + 1);
  return {
    allowed: entry.count <= limit,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((entry.expiresAt - now) / 1000),
    ),
  };
}

function reportDatabaseFallback(error, onDatabaseFallback) {
  if (onDatabaseFallback) {
    onDatabaseFallback(error);
    return;
  }

  const now = Date.now();
  if (now - lastFallbackWarningAt < FALLBACK_WARNING_INTERVAL_MS) return;
  lastFallbackWarningAt = now;

  const safeCode =
    typeof error?.code === "string" &&
    /^[A-Za-z0-9_-]{1,40}$/.test(error.code)
      ? error.code
      : "UNKNOWN";
  console.warn(
    "Public geocoding database unavailable; using in-memory rate limiting and bypassing cache.",
    safeCode,
  );
}

export async function resolvePublicGeocodingRequest({
  ipHash,
  limit,
  windowSeconds,
  consumeDatabaseRateLimit,
  getCachedSuggestions,
  geocode,
  dbTimeoutMs = DATABASE_TIMEOUT_MS,
  onDatabaseFallback,
}) {
  let usingFallback = false;
  let rateLimit;

  try {
    rateLimit = await withPublicGeocodingDatabaseTimeout(
      consumeDatabaseRateLimit,
      dbTimeoutMs,
    );
  } catch (error) {
    if (!isRecoverablePublicGeocodingDatabaseError(error)) throw error;
    reportDatabaseFallback(error, onDatabaseFallback);
    usingFallback = true;
    rateLimit = consumeInMemoryPublicGeocodingRateLimit(
      ipHash,
      limit,
      windowSeconds,
    );
  }

  if (!rateLimit.allowed) {
    return {
      status: "rate-limited",
      retryAfterSeconds: rateLimit.retryAfterSeconds,
      cacheEnabled: false,
    };
  }

  if (!usingFallback) {
    try {
      const cachedSuggestions = await withPublicGeocodingDatabaseTimeout(
        getCachedSuggestions,
        dbTimeoutMs,
      );
      if (cachedSuggestions !== null) {
        return {
          status: "cached",
          suggestions: cachedSuggestions,
          cacheEnabled: true,
        };
      }
    } catch (error) {
      if (!isRecoverablePublicGeocodingDatabaseError(error)) throw error;
      reportDatabaseFallback(error, onDatabaseFallback);
      usingFallback = true;
      rateLimit = consumeInMemoryPublicGeocodingRateLimit(
        ipHash,
        limit,
        windowSeconds,
      );
      if (!rateLimit.allowed) {
        return {
          status: "rate-limited",
          retryAfterSeconds: rateLimit.retryAfterSeconds,
          cacheEnabled: false,
        };
      }
    }
  }

  return {
    status: "geocoded",
    result: await geocode(),
    cacheEnabled: !usingFallback,
  };
}

export function reportPublicGeocodingDatabaseFallback(error) {
  if (isRecoverablePublicGeocodingDatabaseError(error)) {
    reportDatabaseFallback(error);
  }
}
