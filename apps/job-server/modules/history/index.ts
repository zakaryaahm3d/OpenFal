import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Job, Module } from '../../src/types.ts';

const INTERRUPTED =
  'The server stopped while this job was running. The model may or may not have finished, so it was not run again. Submit a new job to retry.';

/** Save every job to <data>/jobs/<id>.json and load them again at startup. */
const history: Module = {
  id: 'history',
  init(app) {
    const dir = join(app.dataDir, 'jobs');
    mkdirSync(dir, { recursive: true, mode: 0o700 });

    const save = (job: Job) => {
      // Write then rename, so a crash never leaves half a file behind.
      const target = join(dir, `${job.id}.json`);
      writeFileSync(`${target}.tmp`, JSON.stringify(job), { mode: 0o600 });
      renameSync(`${target}.tmp`, target);
    };
    app.jobs.onChange(save);
    app.jobs.onRemove((job) => rmSync(join(dir, `${job.id}.json`), { force: true }));
  },
  // Restoring here, after every module has added its models, lets queued jobs run.
  start(app) {
    const dir = join(app.dataDir, 'jobs');
    const saved: Job[] = [];
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const job = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Job;
        if (!job.id || !job.model || !job.status || !job.createdAt) throw new Error('not a job record');
        saved.push(job);
      } catch (error) {
        console.warn(`Skipping unreadable job file ${name}: ${(error as Error).message}`);
      }
    }
    for (const job of saved.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      app.jobs.restore(job);
      // Reported as a normal status change, so it is saved and webhooks hear of it.
      if (job.status === 'running') app.jobs.fail(job.id, INTERRUPTED);
    }
    if (saved.length) console.log(`Loaded ${saved.length} saved job(s)`);
  },
};

export default history;
