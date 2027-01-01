import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { argon2id, hash } from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function wavBuffer(seconds = 12): Buffer {
  const sampleRate = 44_100;
  const samples = sampleRate * seconds;
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i += 1) {
    const t = i / sampleRate;
    const value = Math.sin(2 * Math.PI * 440 * t) * 0.25 + Math.sin(2 * Math.PI * 660 * t) * 0.12;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(value * 32767))), 44 + i * 2);
  }
  return buffer;
}

async function main(): Promise<void> {
  const databaseUrl = required('ACCEPTANCE_DATABASE_URL');
  const listenerEmail = required('ACCEPTANCE_LISTENER_EMAIL').toLowerCase();
  const listenerPassword = required('ACCEPTANCE_LISTENER_PASSWORD');
  const adminEmail = required('ACCEPTANCE_ADMIN_EMAIL').toLowerCase();
  const adminPassword = required('ACCEPTANCE_ADMIN_PASSWORD');
  const s3Endpoint = required('ACCEPTANCE_S3_ENDPOINT');
  const publicEndpoint = required('ACCEPTANCE_S3_PUBLIC_ENDPOINT').replace(/\/$/, '');
  const bucket = required('ACCEPTANCE_S3_BUCKET');
  const accessKey = required('ACCEPTANCE_S3_ACCESS_KEY');
  const secretKey = required('ACCEPTANCE_S3_SECRET_KEY');

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  const fixturePath = join(tmpdir(), `castaminofen-acceptance-${randomUUID()}.wav`);

  try {
    const listenerHash = await hash(listenerPassword, { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    const adminHash = await hash(adminPassword, { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    const now = new Date();

    const listener = await prisma.user.upsert({
      where: { emailNormalized: listenerEmail },
      create: {
        email: listenerEmail,
        emailNormalized: listenerEmail,
        passwordHash: listenerHash,
        status: 'ACTIVE',
        emailVerifiedAt: now,
        profile: {
          create: {
            displayName: 'Acceptance Listener',
            handle: 'acceptance_listener',
            locale: 'fa',
          },
        },
      },
      update: { passwordHash: listenerHash, status: 'ACTIVE', deletedAt: null },
    });
    const admin = await prisma.user.upsert({
      where: { emailNormalized: adminEmail },
      create: {
        email: adminEmail,
        emailNormalized: adminEmail,
        passwordHash: adminHash,
        status: 'ACTIVE',
        emailVerifiedAt: now,
        profile: {
          create: {
            displayName: 'Acceptance Admin',
            handle: 'acceptance_admin',
            locale: 'fa',
          },
        },
      },
      update: { passwordHash: adminHash, status: 'ACTIVE', deletedAt: null },
    });

    const superAdminRole = await prisma.role.upsert({
      where: { key_scope: { key: 'SUPER_ADMIN', scope: 'GLOBAL' } },
      create: { key: 'SUPER_ADMIN', name: 'Super Admin', scope: 'GLOBAL', isSystem: true },
      update: {},
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: superAdminRole.id } },
      create: { userId: admin.id, roleId: superAdminRole.id, assignedBy: admin.id },
      update: {},
    });

    const podcast = await prisma.podcast.upsert({
      where: { slug: 'acceptance-podcast' },
      create: {
        title: 'Acceptance Podcast',
        slug: 'acceptance-podcast',
        description: 'Dedicated test podcast for browser acceptance.',
        language: 'fa',
        author: 'Acceptance Test',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        isFeatured: true,
        totalEpisodes: 2,
        publishedAt: now,
        createdByUserId: admin.id,
      },
      update: {
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        totalEpisodes: 2,
        publishedAt: now,
        createdByUserId: admin.id,
      },
    });

    const wav = wavBuffer();
    for (let index = 1; index <= 2; index += 1) {
      const key = `acceptance/episode-${index}.wav`;
      writeFileSync(fixturePath, wav);
      const upload = spawnSync('curl', [
        '--fail',
        '--silent',
        '--show-error',
        '--aws-sigv4',
        'aws:amz:us-east-1:s3',
        '--user',
        `${accessKey}:${secretKey}`,
        '--upload-file',
        fixturePath,
        '--header',
        'Content-Type: audio/wav',
        '--request',
        'PUT',
        `${s3Endpoint}/${bucket}/${key}`,
      ], { encoding: 'utf8' });
      if (upload.status !== 0) {
        throw new Error(`MinIO test object upload failed for ${key}: ${upload.stderr.trim()}`);
      }
      const audioUrl = `${publicEndpoint}/${bucket}/${key}`;
      await prisma.episode.upsert({
        where: { podcastId_slug: { podcastId: podcast.id, slug: `acceptance-episode-${index}` } },
        create: {
          podcastId: podcast.id,
          guid: `acceptance-episode-${index}-${randomUUID()}`,
          title: `Acceptance Episode ${index}`,
          slug: `acceptance-episode-${index}`,
          description: 'Dedicated playable test episode.',
          audioUrl,
          audioMimeType: 'audio/wav',
          audioFileSize: BigInt(wav.length),
          durationSeconds: 12,
          status: 'PUBLISHED',
          publishedAt: now,
          episodeNumber: index,
        },
        update: {
          title: `Acceptance Episode ${index}`,
          description: 'Dedicated playable test episode.',
          audioUrl,
          audioMimeType: 'audio/wav',
          audioFileSize: BigInt(wav.length),
          durationSeconds: 12,
          status: 'PUBLISHED',
          publishedAt: now,
          episodeNumber: index,
        },
      });
    }

    console.log('Acceptance accounts, role assignment, podcast, episodes, and audio objects provisioned.');
    console.log(`Listener user id: ${listener.id}`);
    console.log(`Admin user id: ${admin.id}`);
  } finally {
    await prisma.$disconnect();
    rmSync(fixturePath, { force: true });
  }
}

main().catch((error: unknown) => {
  console.error('Acceptance provisioning failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
