import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export const REGISTRATION_COOKIE_NAME = "huniya-registration";
export const REGISTRATION_SESSION_TTL_SECONDS = 15 * 60;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSessionSecret() {
  const secret = process.env.REGISTRATION_SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error(
      "REGISTRATION_SESSION_SECRET must be configured with at least 32 bytes.",
    );
  }
  return secret;
}

function sign(payload) {
  return createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
}

export function createRegistrationSession(userId, claimId, email, expiresAt) {
  if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(claimId)) {
    throw new TypeError("Invalid registration session identity.");
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 254) {
    throw new TypeError("Invalid registration session email.");
  }

  const expiration = Math.floor(new Date(expiresAt).getTime() / 1000);
  if (!Number.isSafeInteger(expiration)) {
    throw new TypeError("Invalid registration session expiration.");
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  if (expiration <= issuedAt || expiration - issuedAt > REGISTRATION_SESSION_TTL_SECONDS) {
    throw new TypeError("Invalid registration session lifetime.");
  }

  const payload = Buffer.from(
    JSON.stringify({ userId, claimId, email: normalizedEmail, issuedAt, expiration }),
  ).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function verifyRegistrationSession(value) {
  if (typeof value !== "string") return null;

  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    return null;
  }

  try {
    const session = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (
      !UUID_PATTERN.test(session.userId) ||
      !UUID_PATTERN.test(session.claimId) ||
      typeof session.email !== "string" ||
      session.email !== session.email.trim().toLowerCase() ||
      session.email.length > 254 ||
      !Number.isSafeInteger(session.issuedAt) ||
      !Number.isSafeInteger(session.expiration) ||
      session.expiration <= Math.floor(Date.now() / 1000) ||
      session.issuedAt > Math.floor(Date.now() / 1000) + 60 ||
      session.expiration <= session.issuedAt ||
      session.expiration - session.issuedAt > REGISTRATION_SESSION_TTL_SECONDS
    ) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

export function getRegistrationCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/register",
    expires: new Date(expiresAt),
  };
}
