import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL =
  "postgresql://test:test@127.0.0.1:1/test?connect_timeout=1";

const [{ PrismaClient }, resilience] = await Promise.all([
  import("@prisma/client"),
  import("./public-geocoding-resilience.js"),
]);

const { resolvePublicGeocodingRequest } = resilience;
const {
  consumeInMemoryPublicGeocodingRateLimit,
  isRecoverablePublicGeocodingDatabaseError,
} = resilience;

const makeIpHash = () =>
  `${Date.now()}${Math.random()}`.replace(/\D/g, "").padEnd(64, "0").slice(0, 64);
const makeSuggestion = () => ({
  formatted: "Menara Pertiwi, Jakarta Selatan",
  latitude: -6.224,
  longitude: 106.832,
});

test("uses Geoapify suggestions when DATABASE_URL cannot be reached", async () => {
  const prisma = new PrismaClient();
  const fallbackCodes = [];
  try {
    const resolution = await resolvePublicGeocodingRequest({
      ipHash: makeIpHash(),
      limit: 30,
      windowSeconds: 60,
      consumeDatabaseRateLimit: () => prisma.$queryRaw`SELECT 1`,
      getCachedSuggestions: async () => null,
      geocode: async () => ({
        status: "ok",
        suggestions: [makeSuggestion()],
      }),
      onDatabaseFallback: (error) =>
        fallbackCodes.push(error.name || error.code),
    });

    assert.deepEqual(fallbackCodes, ["PrismaClientInitializationError"]);
    assert.equal(resolution.status, "geocoded");
    assert.equal(resolution.cacheEnabled, false);
    assert.deepEqual(resolution.result.suggestions, [makeSuggestion()]);
  } finally {
    await prisma.$disconnect();
  }
});

test("uses the in-memory rate limit and returns 429 state after 30 requests", async () => {
  let geocodeCalls = 0;
  const fallbackOptions = {
    ipHash: makeIpHash(),
    limit: 30,
    windowSeconds: 60,
    consumeDatabaseRateLimit: async () => {
      throw Object.assign(new Error("database unavailable"), {
        code: "P1001",
      });
    },
    getCachedSuggestions: async () => null,
    geocode: async () => {
      geocodeCalls += 1;
      return { status: "ok", suggestions: [makeSuggestion()] };
    },
    onDatabaseFallback: () => {},
  };

  for (let request = 0; request < 30; request += 1) {
    const resolution = await resolvePublicGeocodingRequest(fallbackOptions);
    assert.equal(resolution.status, "geocoded");
  }

  const limited = await resolvePublicGeocodingRequest(fallbackOptions);
  assert.equal(limited.status, "rate-limited");
  assert.ok(limited.retryAfterSeconds > 0);
  assert.equal(geocodeCalls, 30);
});

test("falls back on missing cache tables but preserves unrelated errors", async () => {
  let fallbackCount = 0;
  const recovered = await resolvePublicGeocodingRequest({
    ipHash: makeIpHash(),
    limit: 30,
    windowSeconds: 60,
    consumeDatabaseRateLimit: async () => ({
      allowed: true,
      retryAfterSeconds: 60,
    }),
    getCachedSuggestions: async () => {
      throw Object.assign(new Error("table missing"), { code: "P2021" });
    },
    geocode: async () => ({
      status: "ok",
      suggestions: [makeSuggestion()],
    }),
    onDatabaseFallback: () => {
      fallbackCount += 1;
    },
  });

  assert.equal(recovered.status, "geocoded");
  assert.equal(recovered.cacheEnabled, false);
  assert.equal(fallbackCount, 1);

  await assert.rejects(
    resolvePublicGeocodingRequest({
      ipHash: makeIpHash(),
      limit: 30,
      windowSeconds: 60,
      consumeDatabaseRateLimit: async () => {
        throw new TypeError("unexpected programming error");
      },
      getCachedSuggestions: async () => null,
      geocode: async () => ({ status: "ok", suggestions: [] }),
      onDatabaseFallback: () => {},
    }),
    TypeError,
  );
});

test("expires in-memory rate-limit entries and recognizes raw missing-table errors", () => {
  const ipHash = makeIpHash();
  assert.deepEqual(
    consumeInMemoryPublicGeocodingRateLimit(ipHash, 1, 1, 1_000),
    { allowed: true, retryAfterSeconds: 1 },
  );
  assert.deepEqual(
    consumeInMemoryPublicGeocodingRateLimit(ipHash, 1, 1, 1_100),
    { allowed: false, retryAfterSeconds: 1 },
  );
  assert.deepEqual(
    consumeInMemoryPublicGeocodingRateLimit(ipHash, 1, 1, 2_000),
    { allowed: true, retryAfterSeconds: 1 },
  );
  assert.equal(
    isRecoverablePublicGeocodingDatabaseError({
      code: "P2010",
      meta: {
        message:
          'relation "public.public_geocoding_rate_limits" does not exist',
      },
    }),
    true,
  );
});

test("falls back when database access exceeds the configured timeout", async () => {
  const fallbackCodes = [];
  const resolution = await resolvePublicGeocodingRequest({
    ipHash: makeIpHash(),
    limit: 30,
    windowSeconds: 60,
    dbTimeoutMs: 10,
    consumeDatabaseRateLimit: () => new Promise(() => {}),
    getCachedSuggestions: async () => null,
    geocode: async () => ({
      status: "ok",
      suggestions: [makeSuggestion()],
    }),
    onDatabaseFallback: (error) => fallbackCodes.push(error.code),
  });

  assert.deepEqual(fallbackCodes, ["PUBLIC_GEOCODING_DB_TIMEOUT"]);
  assert.equal(resolution.status, "geocoded");
  assert.equal(resolution.cacheEnabled, false);
});
