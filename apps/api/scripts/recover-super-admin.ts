import 'reflect-metadata';
import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { argon2id, hash } from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const USER_ID = 'cmyb31wan0000vlpcvchqhgnt';
const OLD_EMAIL = 'owner@example.invalid';
const NEW_EMAIL = 'rmin.alborzi@gmail.com';
const ROLE_KEY = 'SUPER_ADMIN';
const ROLE_SCOPE = 'GLOBAL';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  const password = process.env.SUPER_ADMIN_RECOVERY_PASSWORD;

  if (!connectionString) throw new Error('DATABASE_URL is missing.');
  if (!password || password.length < 14 || password.length > 128) {
    throw new Error('Password must contain between 14 and 128 characters.');
  }

  const passwordHash = await hash(password, {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: USER_ID },
        select: {
          id: true,
          email: true,
          emailNormalized: true,
          status: true,
          deletedAt: true,
        },
      });

      if (!user) throw new Error('Target administrator account not found.');
      if (user.emailNormalized !== OLD_EMAIL) {
        throw new Error('Account email does not match the expected original email.');
      }
      if (user.status !== 'ACTIVE' || user.deletedAt) {
        throw new Error('Administrator account is not active.');
      }

      const emailOwner = await tx.user.findUnique({
        where: { emailNormalized: NEW_EMAIL },
        select: { id: true },
      });

      if (emailOwner && emailOwner.id !== USER_ID) {
        throw new Error('The new email already belongs to another account.');
      }

      const role = await tx.role.findUnique({
        where: {
          key_scope: { key: ROLE_KEY, scope: ROLE_SCOPE },
        },
        select: { id: true },
      });

      if (!role) throw new Error('SUPER_ADMIN/GLOBAL role does not exist.');

      const assignment = await tx.userRole.findUnique({
        where: {
          userId_roleId: { userId: USER_ID, roleId: role.id },
        },
        select: { userId: true },
      });

      if (!assignment) {
        throw new Error('Target account does not have SUPER_ADMIN/GLOBAL.');
      }

      const now = new Date();

      await tx.user.update({
        where: { id: USER_ID },
        data: {
          email: NEW_EMAIL,
          emailNormalized: NEW_EMAIL,
          passwordHash,
          passwordChangedAt: now,
          emailVerifiedAt: null,
        },
      });

      await tx.accountSession.updateMany({
        where: { userId: USER_ID, revokedAt: null },
        data: {
          revokedAt: now,
          revokeReason: 'admin_credential_recovery',
        },
      });

      await tx.refreshToken.updateMany({
        where: {
          session: { is: { userId: USER_ID } },
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId: USER_ID, consumedAt: null },
        data: { consumedAt: now },
      });

      await tx.emailVerificationToken.updateMany({
        where: { userId: USER_ID, consumedAt: null },
        data: { consumedAt: now },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: USER_ID,
          action: 'auth.admin_credentials_recovered',
          targetType: 'user',
          targetId: USER_ID,
          metadata: {
            method: 'manual_recovery_script',
            previousEmail: OLD_EMAIL,
            newEmail: NEW_EMAIL,
            sessionsRevoked: true,
            emailVerificationReset: true,
          },
        },
      });

      return {
        id: USER_ID,
        email: NEW_EMAIL,
        role: 'SUPER_ADMIN/GLOBAL',
      };
    }, { isolationLevel: 'Serializable' });

    console.log('Administrator credentials successfully updated.');
    console.log(`User ID: ${result.id}`);
    console.log(`Login email: ${result.email}`);
    console.log(`Role preserved: ${result.role}`);
    console.log('Previous sessions and recovery tokens revoked.');
    console.log('New email verification is pending.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Administrator recovery failed:',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exitCode = 1;
});
