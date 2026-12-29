import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Job, Module } from '../../src/types.ts';

/** The value of the OpenFal-Signature header for a request body. */
export function sign(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

/** A message that has not been accepted or given up on yet. */
interface Delivery {
  id: string;
  job: string;
  body: string;
}

function readPending(dir: string): Delivery[] {
  const pending: Delivery[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    try {
      const delivery = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Delivery;
      if (!delivery.id || !delivery.job || !delivery.body) throw new Error('not a delivery record');
      pending.push(delivery);
    } catch (error) {
      console.warn(`webhooks: skipping unreadable delivery ${name}: ${(error as Error).message}`);
    }
  }
  return pending;
}

/** Tell your app when a job ends, so it does not have to poll. */
export function webhooks(retryDelaysMs = [1000, 5000, 30_000]): Module {
  const closing = new AbortController();

  let resume = () => {};

  /** Resolves true when the message is finished with: accepted or given up on. */
  async function deliver(url: string, secret: string | undefined, { id: delivery, job: id, body }: Delivery, stopped: AbortSignal): Promise<boolean> {
    for (let attempt = 0; ; attempt += 1) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      let problem: string;
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'openfal-delivery': delivery,
            'openfal-timestamp': timestamp,
            ...(secret ? { 'openfal-signature': sign(secret, timestamp, body) } : {}),
          },
          body,
          redirect: 'manual',
          signal: AbortSignal.any([stopped, AbortSignal.timeout(10_000)]),
        });
        await response.body?.cancel();
        if (response.ok) return true;
        problem = `status ${response.status}`;
      } catch (failure) {
        problem = (failure as Error).message;
      }
      if (stopped.aborted) return false;
      const delay = retryDelaysMs[attempt];
      if (delay === undefined) {
        console.warn(`webhooks: gave up on job ${id} after ${attempt + 1} attempts (${problem})`);
        return true;
      }
      await new Promise<void>((done) => {
        const timer = setTimeout(done, delay);
        stopped.addEventListener('abort', () => (clearTimeout(timer), done()), { once: true });
      });
      if (stopped.aborted) return false;
    }
  }

  return {
    id: 'webhooks',
    init(app) {
      const dir = join(app.dataDir, 'webhooks');
      const path = (delivery: Delivery) => join(dir, `${delivery.id}.json`);
      /** Messages not finished with, and how to stop sending each one. */
      const waiting = new Map<Delivery, AbortController>();
      // A deleted job takes its unsent messages with it, even with the webhook now turned off.
      app.jobs.onRemove((job) => {
        for (const delivery of existsSync(dir) ? readPending(dir) : []) {
          if (delivery.job === job.id) rmSync(path(delivery), { force: true });
        }
        for (const [delivery, forget] of waiting) {
          if (delivery.job !== job.id) continue;
          forget.abort();
          waiting.delete(delivery);
        }
      });
      const url = app.env.OPENFAL_WEBHOOK_URL;
      if (!url) return;
      if (!/^https?:$/.test(URL.parse(url)?.protocol ?? '')) throw new Error('OPENFAL_WEBHOOK_URL must be an http or https URL');
      const secret = app.env.OPENFAL_WEBHOOK_SECRET;
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const send = async (delivery: Delivery) => {
        const forget = waiting.get(delivery);
        if (!forget) return; // Its job was deleted before this could start.
        try {
          const stopped = AbortSignal.any([closing.signal, forget.signal]);
          if (await deliver(url, secret, delivery, stopped)) rmSync(path(delivery), { force: true });
        } catch (error) {
          console.error('webhooks:', error);
        }
        waiting.delete(delivery);
      };
      // Read before any module's start() can finish a job, so nothing is sent twice.
      const pending = readPending(dir);
      for (const delivery of pending) waiting.set(delivery, new AbortController());
      resume = () => pending.forEach((delivery) => void send(delivery));
      app.jobs.onChange((job: Job) => {
        if (job.status !== 'succeeded' && job.status !== 'failed' && job.status !== 'cancelled') return;
        // Inputs are left out: they can hold whole uploaded files.
        const { id, model, status, output, error, requestKey, createdAt, finishedAt } = job;
        const body = JSON.stringify({ id, model, status, output, error, requestKey, createdAt, finishedAt });
        const delivery = { id: randomUUID(), job: id, body };
        // Saved before the first attempt, so a crash cannot lose it.
        writeFileSync(`${path(delivery)}.tmp`, JSON.stringify(delivery), { mode: 0o600 });
        renameSync(`${path(delivery)}.tmp`, path(delivery));
        waiting.set(delivery, new AbortController());
        void send(delivery);
      });
    },
    start: () => resume(),
    close: () => closing.abort(),
  };
}

export default webhooks();
