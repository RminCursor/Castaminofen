import dotenv from 'dotenv';
import { resolve } from 'node:path';
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { Pool } from 'pg';
import { assertWaveformTools, processEpisodeWaveform, waveformJobId } from './audio/waveform-processor';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6391';
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
const queueName = 'audio-waveform-acceptance-v2';
const queue = new Queue(queueName, { connection });

async function enqueuePendingWaveforms(): Promise<number> {
  const pending = await pool.query<{ id: string; audioUrl: string; durationSeconds: number | null }>(
    `SELECT "id", "audioUrl", "durationSeconds" FROM "episodes"
     WHERE "status" = 'PUBLISHED' AND "audioUrl" LIKE 'https://%'
       AND ("waveformPeaks" IS NULL OR "waveformAudioUrl" IS DISTINCT FROM "audioUrl")
     ORDER BY "createdAt" DESC LIMIT 250`,
  );
  for (const episode of pending.rows) {
    await queue.add('generate-waveform', {
      episodeId: episode.id,
      audioUrl: episode.audioUrl,
      durationSeconds: episode.durationSeconds,
    }, {
      jobId: waveformJobId(episode.id, episode.audioUrl),
      attempts: 4,
      backoff: { type: 'exponential', delay: 60_000 },
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
  return pending.rows.length;
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  await connection.ping();
  await pool.query('SELECT 1');
  await assertWaveformTools();
  const worker = new Worker<{ episodeId: string; audioUrl: string; durationSeconds: number | null }>(
    queueName,
    async (job) => {
      const result = await processEpisodeWaveform(pool, job.data);
      process.stdout.write(`${JSON.stringify({ service: 'acceptance-waveform-worker', jobId: job.id, ...result })}\n`);
      return result;
    },
    { connection, concurrency: 2, limiter: { max: 4, duration: 60_000 } },
  );
  worker.on('failed', (job, error) => process.stderr.write(`${JSON.stringify({ service: 'acceptance-waveform-worker', jobId: job?.id, error: error.message })}\n`));
  const queued = await enqueuePendingWaveforms();
  process.stdout.write(`${JSON.stringify({ service: 'acceptance-waveform-worker', redis: 'ready', ffmpeg: 'ready', queued })}\n`);
  const shutdown = async () => {
    await worker.close();
    await queue.close();
    await pool.end();
    await connection.quit();
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

void main().catch(async (error: unknown) => {
  process.stderr.write(`Acceptance worker startup failed: ${error instanceof Error ? error.message : error}\n`);
  await Promise.all([queue.close(), pool.end(), connection.quit()]);
  process.exitCode = 1;
});
