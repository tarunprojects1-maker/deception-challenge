import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export const SESSION_COOKIE_NAME = "dd_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const SCRYPT_KEY_LENGTH = 64;

export interface SessionRecord {
  sessionId: string;
  username: string;
  expiresAt: number;
}

export interface AuthRequest extends Request {
  session?: SessionRecord;
}

const sessions = new Map<string, SessionRecord>();

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error("SESSION_SECRET environment variable is required");
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex || expectedHex.length % 2 !== 0) {
    return false;
  }

  let expectedBuf: Buffer;
  try {
    expectedBuf = Buffer.from(expectedHex, "hex");
  } catch {
    return false;
  }
  if (expectedBuf.length === 0) {
    return false;
  }

  const actualBuf = crypto.scryptSync(password, saltHex, expectedBuf.length);
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Still run timingSafeEqual on equal-length dummy buffers to reduce timing leak
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPasswordAsync(
  password: string,
  storedHash: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(":");
    if (parts.length !== 2) {
      resolve(false);
      return;
    }
    const [saltHex, expectedHex] = parts;
    if (!saltHex || !expectedHex || expectedHex.length % 2 !== 0) {
      resolve(false);
      return;
    }

    let expectedBuf: Buffer;
    try {
      expectedBuf = Buffer.from(expectedHex, "hex");
    } catch {
      resolve(false);
      return;
    }
    if (expectedBuf.length === 0) {
      resolve(false);
      return;
    }

    crypto.scrypt(password, saltHex, expectedBuf.length, (err, actualBuf) => {
      if (err || actualBuf.length !== expectedBuf.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(actualBuf, expectedBuf));
    });
  });
}

export function verifyCredentials(username: string, password: string): boolean {
  const expectedUser = process.env.REVIEWER_USERNAME ?? "";
  const expectedHash = process.env.REVIEWER_PASSWORD_HASH ?? "";

  if (!expectedUser || !expectedHash) {
    return false;
  }

  const userOk = safeCompareStrings(username, expectedUser);
  const passOk = verifyPassword(password, expectedHash);
  return userOk && passOk;
}

export async function verifyCredentialsAsync(
  username: string,
  password: string,
): Promise<boolean> {
  const expectedUser = process.env.REVIEWER_USERNAME ?? "";
  const expectedHash = process.env.REVIEWER_PASSWORD_HASH ?? "";

  if (!expectedUser || !expectedHash) {
    return false;
  }

  const userOk = safeCompareStrings(username, expectedUser);
  const passOk = await verifyPasswordAsync(password, expectedHash);
  return userOk && passOk;
}

function signSessionId(sessionId: string): string {
  const secret = getSessionSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(sessionId)
    .digest("hex");
}

function verifySignedToken(token: string): string | null {
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex === token.length - 1) {
    return null;
  }

  const sessionId = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  let expectedSig: string;
  try {
    expectedSig = signSessionId(sessionId);
  } catch {
    return null;
  }

  const providedBuf = Buffer.from(providedSig, "hex");
  const expectedBuf = Buffer.from(expectedSig, "hex");
  if (
    providedBuf.length === 0 ||
    providedBuf.length !== expectedBuf.length
  ) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  return sessionId;
}

function parseCookieHeader(
  header: string | undefined,
): Record<string, string> {
  const map: Record<string, string> = {};
  if (!header) {
    return map;
  }

  for (const part of header.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) {
      continue;
    }
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key.length > 0) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        // Ignore malformed percent-encoding instead of throwing URIError (500)
      }
    }
  }

  return map;
}

function pruneExpiredSessions(now = Date.now()): void {
  for (const [id, record] of sessions) {
    if (record.expiresAt <= now) {
      sessions.delete(id);
    }
  }
}

export function createSession(username: string): {
  session: SessionRecord;
  cookieValue: string;
} {
  pruneExpiredSessions();
  const sessionId = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const session: SessionRecord = { sessionId, username, expiresAt };
  sessions.set(sessionId, session);

  const signature = signSessionId(sessionId);
  return {
    session,
    cookieValue: `${sessionId}.${signature}`,
  };
}

export function getSessionFromCookieHeader(
  cookieHeader: string | undefined,
): SessionRecord | null {
  const cookies = parseCookieHeader(cookieHeader);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return null;
  }

  const sessionId = verifySignedToken(rawToken);
  if (!sessionId) {
    return null;
  }

  const record = sessions.get(sessionId);
  if (!record) {
    return null;
  }

  if (record.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }

  return record;
}

export function destroySessionFromCookieHeader(
  cookieHeader: string | undefined,
): void {
  const cookies = parseCookieHeader(cookieHeader);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return;
  }
  const sessionId = verifySignedToken(rawToken);
  if (sessionId) {
    sessions.delete(sessionId);
  }
}

export function clearAllSessions(): void {
  sessions.clear();
}

export function setSessionCookie(res: Response, cookieValue: string): void {
  res.cookie(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const session = getSessionFromCookieHeader(req.headers.cookie);
  if (!session) {
    res.status(401).json({ error: "UNAUTHORIZED" });
    return;
  }
  (req as AuthRequest).session = session;
  next();
}
