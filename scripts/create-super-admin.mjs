import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
loadEnvConfig(projectRoot);

class BootstrapError extends Error {}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new BootstrapError(`Missing required environment variable: ${name}.`);
  }
  return value;
}

function safeFailure(error) {
  if (error instanceof BootstrapError) {
    return error.message;
  }
  if (error?.code) {
    return `Operation failed with code ${error.code}.`;
  }
  if (error?.status) {
    return `Operation failed with HTTP status ${error.status}.`;
  }
  return `Operation failed (${error?.name || "unknown error"}).`;
}

function readHidden(prompt) {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new BootstrapError(
      "Run this script in an interactive terminal so the password is not echoed.",
    );
  }

  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();

  return new Promise((resolvePassword, rejectPassword) => {
    let password = "";
    let finished = false;

    const finish = (error) => {
      if (finished) return;
      finished = true;
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) rejectPassword(error);
      else resolvePassword(password);
    };

    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003" || character === "\u0004") {
          finish(new BootstrapError("Password prompt cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u0008" || character === "\u007f") {
          password = Array.from(password).slice(0, -1).join("");
          continue;
        }
        if (character >= " ") {
          password += character;
        }
      }
    };

    stdin.on("data", onData);
  });
}

async function promptForDetails() {
  const readline = createInterface({ input: stdin, output: stdout });
  let email;
  let fullName;

  try {
    email = (await readline.question("Email: ")).trim().toLowerCase();
    fullName = (await readline.question("Name: ")).trim();
  } finally {
    readline.close();
  }

  const password = await readHidden("Password (input hidden): ");

  if (!email || !email.includes("@")) {
    throw new BootstrapError("Enter a valid email address.");
  }
  if (!fullName) {
    throw new BootstrapError("Name is required.");
  }
  if (password.length < 12) {
    throw new BootstrapError("Password must be at least 12 characters.");
  }

  return { email, fullName, password };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((argument) => argument !== "--force")) {
    throw new BootstrapError(
      "Usage: node scripts/create-super-admin.mjs [--force].",
    );
  }
  const force = args.includes("--force");

  const supabase = createClient(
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
  const prisma = new PrismaClient({
    datasources: { db: { url: requiredEnv("DIRECT_URL") } },
  });

  let authUserId;

  try {
    if (!force) {
      const existing = await prisma.profile.findFirst({
        where: { role: "SUPER_ADMIN" },
        select: { id: true },
      });
      if (existing) {
        throw new BootstrapError(
          "A SUPER_ADMIN profile already exists. Use --force only if another one is intentional.",
        );
      }
    }

    if (force) {
      console.warn("--force enabled: an additional SUPER_ADMIN may be created.");
    }

    const { email, fullName, password } = await promptForDetails();
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      throw new BootstrapError(
        `Supabase Auth user creation failed (${error.status || error.code || "unknown"}).`,
      );
    }
    if (!data.user?.id) {
      throw new BootstrapError(
        "Supabase Auth did not return the newly created user ID; inspect Auth before retrying.",
      );
    }
    authUserId = data.user.id;

    await prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`
        SELECT pg_catalog.pg_advisory_xact_lock(827342, 1)
      `;

      if (!force) {
        const existing = await transaction.profile.findFirst({
          where: { role: "SUPER_ADMIN" },
          select: { id: true },
        });
        if (existing) {
          throw new BootstrapError(
            "A SUPER_ADMIN profile was created concurrently; the new Auth user will be rolled back.",
          );
        }
      }

      await transaction.profile.create({
        data: {
          id: authUserId,
          role: "SUPER_ADMIN",
          fullName,
          email,
        },
      });
    });

    console.log("Confirmed Auth user and SUPER_ADMIN profile created.");
  } catch (error) {
    const failure = safeFailure(error);
    if (authUserId) {
      let rollbackFailure;
      try {
        const { error: rollbackError } =
          await supabase.auth.admin.deleteUser(authUserId);
        if (rollbackError) {
          rollbackFailure = safeFailure(rollbackError);
        }
      } catch (rollbackError) {
        rollbackFailure = safeFailure(rollbackError);
      }

      if (rollbackFailure) {
        console.error(
          `Bootstrap failed: ${failure} Auth-user rollback also failed (${rollbackFailure}). Inspect Auth and profiles before retrying.`,
        );
      } else {
        console.error(
          `Bootstrap failed: ${failure} The newly created Auth user was removed.`,
        );
      }
    } else {
      console.error(`Bootstrap failed: ${failure}`);
    }
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`Bootstrap failed: ${safeFailure(error)}`);
  process.exitCode = 1;
});
