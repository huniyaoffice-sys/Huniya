import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
loadEnvConfig(projectRoot);

const TEST_PREFIX = "test-expiry-";
const TEST_EMAIL_DOMAIN = "@example.invalid";
const REMOTE_DATABASE_OPT_IN = "ALLOW_REMOTE_MEMBERSHIP_EXPIRY_TEST";
const PRODUCTION_MARKER =
  /(?:^|[._-])(?:prod|production|live|primary)(?:$|[._-])/i;
const DAY_MS = 24 * 60 * 60 * 1000;

class TestError extends Error {}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new TestError(`Missing required environment variable: ${name}.`);
  }
  return value;
}

function safeFailure(error) {
  if (error instanceof TestError) return error.message;
  if (error?.code) return `Operation failed with code ${error.code}.`;
  return `Operation failed (${error?.name || "unknown error"}).`;
}

function assertSafeEnvironment() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production"
  ) {
    throw new TestError("This test script cannot run in production.");
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(requiredEnv("DATABASE_URL"));
  } catch {
    throw new TestError("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }

  if (databaseUrl.protocol !== "postgres:" && databaseUrl.protocol !== "postgresql:") {
    throw new TestError("DATABASE_URL must use PostgreSQL.");
  }

  const databaseIdentity = [
    databaseUrl.hostname,
    databaseUrl.pathname.replace(/^\/+/, ""),
    databaseUrl.username,
  ].join(" ");
  if (PRODUCTION_MARKER.test(databaseIdentity)) {
    throw new TestError(
      "DATABASE_URL appears to target production; refusing to run.",
    );
  }

  const isLocalHost = (hostname) =>
    new Set(["localhost", "127.0.0.1", "[::1]"]).has(hostname.toLowerCase());
  if (
    !isLocalHost(databaseUrl.hostname) &&
    process.env[REMOTE_DATABASE_OPT_IN] !== "1"
  ) {
    throw new TestError(
      `Remote database detected. Verify it is a development database, then set ${REMOTE_DATABASE_OPT_IN}=1.`,
    );
  }

  let supabaseUrl;
  try {
    supabaseUrl = new URL(requiredEnv("NEXT_PUBLIC_SUPABASE_URL"));
  } catch {
    throw new TestError(
      "NEXT_PUBLIC_SUPABASE_URL must be a valid URL for the test Auth users.",
    );
  }
  if (
    PRODUCTION_MARKER.test(
      `${supabaseUrl.hostname} ${supabaseUrl.pathname.replace(/^\/+/, "")}`,
    )
  ) {
    throw new TestError(
      "NEXT_PUBLIC_SUPABASE_URL appears to target production; refusing to run.",
    );
  }
  if (
    !isLocalHost(supabaseUrl.hostname) &&
    process.env[REMOTE_DATABASE_OPT_IN] !== "1"
  ) {
    throw new TestError(
      `Remote Supabase Auth detected. Verify it is a development project, then set ${REMOTE_DATABASE_OPT_IN}=1.`,
    );
  }
}

function getTestCases(now, runId) {
  return [
    {
      key: "expired-yesterday",
      fullName: `${TEST_PREFIX}${runId}-expired-yesterday`,
      startedAt: new Date(now.getTime() - 31 * DAY_MS),
      expiresAt: new Date(now.getTime() - DAY_MS),
    },
    {
      key: "expires-in-2-minutes",
      fullName: `${TEST_PREFIX}${runId}-expires-in-2-minutes`,
      startedAt: new Date(now.getTime() - 30 * DAY_MS),
      expiresAt: new Date(now.getTime() + 2 * 60 * 1000),
    },
    {
      key: "expires-in-30-days",
      fullName: `${TEST_PREFIX}${runId}-expires-in-30-days`,
      startedAt: now,
      expiresAt: new Date(now.getTime() + 30 * DAY_MS),
    },
  ];
}

function getDisplayStatus(membership, now) {
  if (
    membership.status === "ACTIVE" &&
    membership.expiresAt.getTime() <= now.getTime()
  ) {
    return "EXPIRED";
  }
  return membership.status;
}

function isMissingAuthUser(error) {
  return error?.code === "user_not_found" || error?.status === 404;
}

function createSupabaseAdminClient() {
  return createClient(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
}

async function createTestMembers(prisma, supabase) {
  const now = new Date();
  const runId = randomUUID().slice(0, 8);
  const testCases = getTestCases(now, runId);
  const createdUsers = [];

  try {
    for (const testCase of testCases) {
      const email = `${testCase.fullName}${TEST_EMAIL_DOMAIN}`;
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: randomBytes(32).toString("base64url"),
        email_confirm: true,
        user_metadata: { full_name: testCase.fullName },
      });

      if (error) {
        throw new TestError(
          `Could not create an Auth test user (${error.status || error.code || "unknown"}).`,
        );
      }
      if (!data.user?.id) {
        throw new TestError("Supabase Auth returned no test-user ID.");
      }

      createdUsers.push({
        ...testCase,
        id: data.user.id,
        email,
      });
    }

    await prisma.$transaction(async (transaction) => {
      for (const testUser of createdUsers) {
        await transaction.profile.create({
          data: {
            id: testUser.id,
            role: "USER",
            fullName: testUser.fullName,
            email: testUser.email,
            registrationSource: "LEGACY",
          },
        });
        await transaction.membership.create({
          data: {
            userId: testUser.id,
            status: "ACTIVE",
            plan: "MONTHLY",
            startedAt: testUser.startedAt,
            expiresAt: testUser.expiresAt,
          },
        });
      }
    });
  } catch (error) {
    const rollbackFailures = [];
    for (const user of createdUsers.reverse()) {
      try {
        const { error: deleteError } = await supabase.auth.admin.deleteUser(
          user.id,
        );
        if (deleteError && !isMissingAuthUser(deleteError)) {
          rollbackFailures.push(safeFailure(deleteError));
        }
      } catch (deleteError) {
        rollbackFailures.push(safeFailure(deleteError));
      }
    }

    if (rollbackFailures.length > 0) {
      throw new TestError(
        `Test setup failed (${safeFailure(error)}); Auth cleanup also failed for ${rollbackFailures.length} user(s).`,
      );
    }
    throw error;
  }

  return createdUsers;
}

async function getMembershipSummaryStatus(prisma, userId) {
  const [summary] = await prisma.$queryRaw`
    SELECT
      latest.status,
      latest.status = 'ACTIVE'
        AND latest.expires_at > pg_catalog.now() AS is_active,
      latest.status = 'EXPIRED'
        OR (
          latest.status = 'ACTIVE'
          AND latest.expires_at <= pg_catalog.now()
        ) AS is_expired
    FROM public.profiles AS profile
    LEFT JOIN LATERAL (
      SELECT membership.status, membership.expires_at
      FROM public.memberships AS membership
      WHERE membership.user_id = profile.id
      ORDER BY membership.created_at DESC, membership.id DESC
      LIMIT 1
    ) AS latest ON TRUE
    WHERE profile.id = ${userId}::uuid
      AND profile.role = 'USER'
  `;

  if (!summary) throw new TestError("Test profile missing from summary query.");
  if (summary.is_active) return "ACTIVE";
  if (summary.is_expired) return "EXPIRED";
  return summary.status ?? "NONE";
}

async function getPublicDetailsAccess(prisma, userId) {
  const [result] = await prisma.$queryRaw`
    SELECT (
      SELECT membership.status = 'ACTIVE'
        AND membership.expires_at > NOW()
      FROM public.memberships AS membership
      WHERE membership.user_id = ${userId}::uuid
      ORDER BY membership.created_at DESC, membership.id DESC
      LIMIT 1
    ) AS allowed
  `;

  return result?.allowed === true;
}

async function inspectTestUser(prisma, testUser) {
  const observedAt = new Date();
  const latest = await prisma.membership.findFirst({
    where: { userId: testUser.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { status: true, expiresAt: true },
  });
  if (!latest) throw new TestError(`Membership missing for ${testUser.fullName}.`);

  const [dashboardCount, searchMembership, summaryStatus, detailsAccess] =
    await Promise.all([
      prisma.profile.count({
        where: {
          id: testUser.id,
          role: "USER",
          memberships: {
            some: {
              status: "ACTIVE",
              expiresAt: { gt: new Date() },
            },
          },
        },
      }),
      prisma.membership.findFirst({
        where: { userId: testUser.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { status: true, expiresAt: true },
      }),
      getMembershipSummaryStatus(prisma, testUser.id),
      getPublicDetailsAccess(prisma, testUser.id),
    ]);

  const listingStatus = getDisplayStatus(latest, observedAt);
  const dashboardStatus = dashboardCount > 0 ? "ACTIVE" : "INACTIVE";
  const searchStatus =
    searchMembership?.status === "ACTIVE" &&
    searchMembership.expiresAt.getTime() > Date.now()
      ? "ALLOWED"
      : "DENIED";
  const renewalIsActive =
    latest.status === "ACTIVE" &&
    latest.expiresAt.getTime() > observedAt.getTime();

  console.log(`\n${testUser.fullName}`);
  console.log(`  expiresAt: ${testUser.expiresAt.toISOString()}`);
  console.log(`  database status: ${latest.status}`);
  console.log(`  /admin/memberships row: ${listingStatus}`);
  console.log(`  membership summary RPC logic: ${summaryStatus}`);
  console.log(`  /admin dashboard member count: ${dashboardStatus}`);
  console.log(`  public nearby-search address: ${searchStatus}`);
  console.log(
    `  public property-detail address: ${detailsAccess ? "ALLOWED" : "DENIED"}`,
  );
  console.log(
    `  renewal panel: ${renewalIsActive ? "Perpanjang" : "Aktifkan"} membership`,
  );
}

async function cleanupTestMembers(prisma, supabase) {
  const profiles = await findTestProfiles(prisma);

  if (profiles.length === 0) {
    console.log("No membership-expiry test users found.");
    return;
  }

  const ids = profiles.map(({ id }) => id);
  await prisma.membership.deleteMany({
    where: { userId: { in: ids } },
  });

  const failures = [];
  for (const profile of profiles) {
    try {
      const { error } = await supabase.auth.admin.deleteUser(profile.id);
      if (error && !isMissingAuthUser(error)) {
        failures.push(`${profile.fullName}: ${safeFailure(error)}`);
      }
    } catch (error) {
      failures.push(`${profile.fullName}: ${safeFailure(error)}`);
    }
  }

  if (failures.length > 0) {
    throw new TestError(
      `Could not delete ${failures.length} test Auth user(s). Re-run with --cleanup after resolving the Auth error.`,
    );
  }

  console.log(`Removed ${profiles.length} membership-expiry test user(s).`);
}

async function findTestProfiles(prisma) {
  const profiles = await prisma.profile.findMany({
    where: {
      role: "USER",
      fullName: { startsWith: TEST_PREFIX },
      email: {
        startsWith: TEST_PREFIX,
        endsWith: TEST_EMAIL_DOMAIN,
      },
    },
    select: {
      id: true,
      fullName: true,
      memberships: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { expiresAt: true },
      },
    },
  });

  return profiles.map(({ memberships, ...profile }) => ({
    ...profile,
    expiresAt: memberships[0]?.expiresAt ?? null,
  }));
}

async function checkTestMembers(prisma) {
  const testUsers = await findTestProfiles(prisma);
  if (testUsers.length === 0) {
    console.log("No membership-expiry test users found.");
    return;
  }

  for (const testUser of testUsers) {
    if (!testUser.expiresAt) {
      console.log(`\n${testUser.fullName}: membership missing`);
      continue;
    }
    await inspectTestUser(prisma, testUser);
  }
}

function printUsage() {
  console.log(
    "Usage: node scripts/test-membership-expiry.mjs [--check | --cleanup]\n" +
      "Creates three test members by default. --check reports existing test " +
      "members; --cleanup removes only users created with the test-expiry- " +
      "prefix and @example.invalid email domain.\n" +
      `For a verified remote development database, set ${REMOTE_DATABASE_OPT_IN}=1.`,
  );
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    printUsage();
    return;
  }
  const modes = new Set(["--check", "--cleanup"]);
  if (args.length > 1 || args.some((argument) => !modes.has(argument))) {
    throw new TestError(
      "Usage: node scripts/test-membership-expiry.mjs [--check | --cleanup].",
    );
  }

  assertSafeEnvironment();
  const supabase = createSupabaseAdminClient();
  const prisma = new PrismaClient({
    datasources: { db: { url: requiredEnv("DATABASE_URL") } },
  });

  try {
    if (args.includes("--cleanup")) {
      await cleanupTestMembers(prisma, supabase);
      return;
    }
    if (args.includes("--check")) {
      await checkTestMembers(prisma);
      return;
    }

    const testUsers = await createTestMembers(prisma, supabase);
    console.log(
      `Created ${testUsers.length} test users. Database status is intentionally left ACTIVE; expiry is calculated by readers.`,
    );
    for (const testUser of testUsers) {
      await inspectTestUser(prisma, testUser);
    }
    console.log("\nRun with --cleanup to remove these test users.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(safeFailure(error));
  process.exitCode = 1;
});
