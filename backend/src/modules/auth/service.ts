import type { FastifyReply, FastifyRequest } from "fastify";
import type { ConnectionCodePurpose, PrismaClient, User } from "@prisma/client";
import { env } from "../../config/env.js";
import { SESSION_COOKIE_NAME } from "../../plugins/auth-guard.js";
import { TooManyRequestsError } from "../../lib/errors.js";
import { generateSecretCode, hashSecret, verifySecret } from "../../lib/password.js";

const CONNECTION_CODE_TTL_HOURS = 48;

/** Génère un nouveau code de connexion (activation ou réinitialisation), en invalidant les
 * codes non utilisés de même finalité pour cet utilisateur afin qu'un seul reste valide à la fois. */
export async function issueConnectionCode(
  prisma: PrismaClient,
  userId: string,
  purpose: ConnectionCodePurpose,
  createdById: string | null,
): Promise<string> {
  await prisma.connectionCode.updateMany({
    where: { userId, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });

  const code = generateSecretCode();
  await prisma.connectionCode.create({
    data: {
      userId,
      purpose,
      createdById,
      codeHash: await hashSecret(code),
      expiresAt: new Date(Date.now() + CONNECTION_CODE_TTL_HOURS * 60 * 60 * 1000),
    },
  });
  return code;
}

/** Vérifie un code de connexion saisi par un utilisateur et le marque comme utilisé s'il est valide. */
export async function consumeConnectionCode(
  prisma: PrismaClient,
  email: string,
  code: string,
): Promise<User | null> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return null;

  const candidates = await prisma.connectionCode.findMany({
    where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });

  for (const candidate of candidates) {
    if (await verifySecret(candidate.codeHash, code)) {
      await prisma.connectionCode.update({ where: { id: candidate.id }, data: { usedAt: new Date() } });
      return user;
    }
  }
  return null;
}

const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_MAX_ATTEMPTS = 5;

export async function assertNotLockedOut(prisma: PrismaClient, email: string): Promise<void> {
  const since = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60 * 1000);
  const failedCount = await prisma.loginAttempt.count({
    where: { email, success: false, createdAt: { gte: since } },
  });
  if (failedCount >= LOGIN_MAX_ATTEMPTS) {
    throw new TooManyRequestsError(
      `Trop de tentatives de connexion. Réessayez dans ${LOGIN_WINDOW_MINUTES} minutes.`,
    );
  }
}

export function recordLoginAttempt(
  prisma: PrismaClient,
  email: string,
  ipAddress: string,
  success: boolean,
): Promise<unknown> {
  return prisma.loginAttempt.create({ data: { email, ipAddress, success } });
}

export async function createSessionForUser(
  prisma: PrismaClient,
  request: FastifyRequest,
  reply: FastifyReply,
  userId: string,
): Promise<void> {
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  const session = await prisma.session.create({
    data: {
      userId,
      expiresAt,
      userAgent: request.headers["user-agent"] ?? undefined,
      ipAddress: request.ip,
    },
  });

  reply.setCookie(SESSION_COOKIE_NAME, session.id, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    signed: true,
    path: "/",
    maxAge: env.SESSION_TTL_DAYS * 24 * 60 * 60,
  });
}

export async function revokeCurrentSession(
  prisma: PrismaClient,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const cookieValue = request.cookies[SESSION_COOKIE_NAME];
  if (cookieValue) {
    const unsigned = request.unsignCookie(cookieValue);
    if (unsigned.valid && unsigned.value) {
      await prisma.session.updateMany({
        where: { id: unsigned.value, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }
  reply.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
}

export function revokeAllSessions(prisma: PrismaClient, userId: string): Promise<unknown> {
  return prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
