import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { HttpError } from './errors.ts';
import type { FileStore } from './files.ts';
import type { Input, Job, Model, RunContext } from './types.ts';
import { validateInput } from './validate.ts';

export type JobListener = (job: Job) => void;

export interface QueueOptions {
  models: Map<string, Model>;
  files: FileStore;
  workDir: string;
  concurrency: number;
}

/**
 * An in-process job queue. Each lane runs its jobs in the order they were submitted, so a full
 * lane does not hold up the others.
 */
export class JobQueue {
  #jobs = new Map<string, Job>();
  #requestKeys = new Map<string, string>();
  #waiting: string[] = [];
  #running = new Map<string, { controller: AbortController; lane: string }>();
  #listeners: JobListener[] = [];
  #removers: JobListener[] = [];
  #started = false;
  #stopped = false;
  #options: QueueOptions;

  constructor(options: QueueOptions) {
    this.#options = options;
  }

  /** Called with a job every time its status changes. */
  onChange(listener: JobListener): void {
    this.#listeners.push(listener);
  }

  /** Called with a job that is being deleted. Throwing keeps the job. */
  onRemove(listener: JobListener): void {
    this.#removers.push(listener);
  }

  get(id: string): Job | undefined {
    return this.#jobs.get(id);
  }

  /** Newest first. */
  list(): Job[] {
    return [...this.#jobs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Add a job. Repeating a requestKey with the same model and input returns the
   * first job instead of starting the work twice.
   */
  submit(modelId: string, rawInput: unknown, requestKey?: string): { job: Job; created: boolean } {
    const model = this.#options.models.get(modelId);
    if (!model) throw new HttpError(404, `Unknown model "${modelId}"`);
    const input: Input = validateInput(model, rawInput);
    if (requestKey) {
      if (requestKey.length > 200) throw new HttpError(400, 'Request key is longer than 200 characters');
      const existing = this.#jobs.get(this.#requestKeys.get(requestKey) ?? '');
      if (existing) {
        if (existing.model !== modelId || !isDeepStrictEqual(existing.input, input)) {
          throw new HttpError(409, 'This request key was already used with a different model or input');
        }
        return { job: existing, created: false };
      }
    }
    const job: Job = { id: randomUUID(), model: modelId, input, status: 'queued', createdAt: new Date().toISOString(), requestKey };
    this.#add(job);
    this.#waiting.push(job.id);
    this.#emit(job);
    this.#pump();
    return { job, created: true };
  }

  /** Put back a job saved earlier. Queued jobs are queued again. */
  restore(job: Job): void {
    this.#add(job);
    if (job.status === 'queued') {
      this.#waiting.push(job.id);
      this.#pump();
    }
  }

  /** Give up on a restored job that was running when the server stopped. */
  fail(id: string, reason: string): void {
    const job = this.#jobs.get(id);
    if (!job || job.status !== 'running' || this.#running.has(id)) return;
    job.error = reason;
    this.#finish(job, 'failed');
  }

  cancel(id: string): Job {
    const job = this.#jobs.get(id);
    if (!job) throw new HttpError(404, 'Job not found');
    if (job.status !== 'queued' && job.status !== 'running') throw new HttpError(409, `Job already ${job.status}`);
    this.#waiting = this.#waiting.filter((other) => other !== id);
    this.#finish(job, 'cancelled');
    this.#running.get(id)?.controller.abort();
    return job;
  }

  /** Forget a finished job and delete its result files. Its request key can then be used again. */
  remove(id: string): void {
    const job = this.#jobs.get(id);
    if (!job) throw new HttpError(404, 'Job not found');
    if (job.status === 'queued' || job.status === 'running') throw new HttpError(409, 'Cancel the job before deleting it');
    // A cancelled model may still be writing until it settles.
    if (this.#running.has(id)) throw new HttpError(409, 'The job is still stopping. Try again shortly.');
    const folder = `/files/${id}/`;
    for (const other of [...this.#waiting, ...this.#running.keys()]) {
      if (Object.values(this.#jobs.get(other)!.input).some((value) => String(value).startsWith(folder))) {
        throw new HttpError(409, `Job ${other} still needs a result of this one`);
      }
    }
    // Files and saved records go first: if that fails, the job is still listed and can be deleted again.
    this.#options.files.remove(id);
    for (const listener of this.#removers) listener(job);
    this.#jobs.delete(id);
    if (job.requestKey && this.#requestKeys.get(job.requestKey) === id) this.#requestKeys.delete(job.requestKey);
  }

  start(): void {
    this.#started = true;
    this.#pump();
  }

  /** Abort running jobs without recording a result for them. */
  stop(): void {
    this.#stopped = true;
    for (const { controller } of this.#running.values()) controller.abort();
  }

  #add(job: Job): void {
    this.#jobs.set(job.id, job);
    if (job.requestKey) this.#requestKeys.set(job.requestKey, job.id);
  }

  #emit(job: Job): void {
    for (const listener of this.#listeners) {
      try {
        listener(job);
      } catch (error) {
        console.error('Job listener failed:', error);
      }
    }
  }

  #finish(job: Job, status: 'succeeded' | 'failed' | 'cancelled'): void {
    job.status = status;
    job.finishedAt = new Date().toISOString();
    this.#emit(job);
  }

  /** Jobs without a lane, including any whose model is gone, share the server's own slots. */
  #lane(id: string): { name: string; jobs: number } {
    const lane = this.#options.models.get(this.#jobs.get(id)!.model)?.lane;
    return lane ?? { name: '', jobs: this.#options.concurrency };
  }

  #hasRoom(id: string): boolean {
    const { name, jobs } = this.#lane(id);
    let busy = 0;
    for (const running of this.#running.values()) if (running.lane === name) busy += 1;
    return busy < jobs;
  }

  #pump(): void {
    while (this.#started && !this.#stopped) {
      const next = this.#waiting.findIndex((id) => this.#hasRoom(id));
      if (next < 0) return;
      const [id] = this.#waiting.splice(next, 1);
      void this.#run(this.#jobs.get(id!)!);
    }
  }

  async #run(job: Job): Promise<void> {
    const controller = new AbortController();
    this.#running.set(job.id, { controller, lane: this.#lane(job.id).name });
    const workDir = join(this.#options.workDir, job.id);
    job.status = 'running';
    job.startedAt = new Date().toISOString();
    this.#emit(job);
    try {
      const model = this.#options.models.get(job.model);
      if (!model) throw new Error(`Model "${job.model}" is not available on this server`);
      mkdirSync(workDir, { recursive: true });
      const files = this.#options.files;
      const context: RunContext = {
        jobId: job.id,
        signal: controller.signal,
        workDir,
        saveFile: (name, data) => files.save(job.id, name, data),
        readFile: (ref) => files.read(ref),
      };
      const output = await model.run(job.input, context);
      // A cancelled or stopped job keeps its state even if the model finishes late.
      if (!controller.signal.aborted) {
        job.output = output;
        this.#finish(job, 'succeeded');
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        job.error = error instanceof Error ? error.message : String(error);
        this.#finish(job, 'failed');
      }
    } finally {
      rmSync(workDir, { recursive: true, force: true });
      this.#running.delete(job.id);
      this.#pump();
    }
  }
}
