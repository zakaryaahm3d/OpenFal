import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { startApp } from '../../src/app.ts';
import { finished, runModel, testApp } from '../../test/helpers.ts';
import type { Module } from '../../src/types.ts';
import history from '../history/index.ts';
import { sign, webhooks } from './index.ts';

const fake: Module = {
  id: 'fake',
  models: [
    { id: 'ok', title: 'Ok', inputs: { note: { type: 'string' } }, run: async () => ({ text: 'done' }) },
    { id: 'bad', title: 'Bad', inputs: {}, run: async () => Promise.reject(new Error('boom')) },
  ],
};

/** A receiver that answers with the given statuses in turn, then 200. */
async function receiver(t: TestContext, statuses: number[] = []) {
  const calls: { headers: IncomingHttpHeaders; body: string }[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    calls.push({ headers: req.headers, body });
    res.writeHead(statuses.shift() ?? 200).end();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const until = async (count: number) => {
    for (let i = 0; i < 500 && calls.length < count; i += 1) await new Promise((done) => setTimeout(done, 10));
    assert.equal(calls.length, count);
  };
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`, calls, until };
}

test('sends a signed result and retries until accepted', async (t) => {
  const { url, calls, until } = await receiver(t, [500, 302]);
  const app = await testApp(t, { modules: [fake, webhooks([5, 5, 5])], env: { OPENFAL_WEBHOOK_URL: url, OPENFAL_WEBHOOK_SECRET: 's3cret' } });
  const job = await runModel(app, 'ok', { note: 'private' });
  await until(3);
  const { headers, body } = calls[2]!;
  assert.equal(headers['openfal-signature'], sign('s3cret', headers['openfal-timestamp'] as string, body));
  assert.equal(new Set(calls.map((call) => call.headers['openfal-delivery'])).size, 1);
  assert.equal(JSON.parse(body).id, job.id);
  assert.equal(JSON.parse(body).output.text, 'done');
  assert.ok(!body.includes('private'));
});

test('reports failures and stops after the last retry', async (t) => {
  const { url, calls, until } = await receiver(t, [500, 500, 500, 500]);
  const app = await testApp(t, { modules: [fake, webhooks([5, 5])], env: { OPENFAL_WEBHOOK_URL: url } });
  await runModel(app, 'bad', {});
  await until(3);
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(calls.length, 3);
  assert.equal(JSON.parse(calls[0]!.body).error, 'boom');
  assert.equal(calls[0]!.headers['openfal-signature'], undefined);
});

test('rejects a URL that is not http', async (t) => {
  await assert.rejects(testApp(t, { modules: [webhooks()], env: { OPENFAL_WEBHOOK_URL: 'file:///tmp/x' } }), /http or https/);
});

/** Starts servers one after another on the same data folder, as restarts do. */
function server(t: TestContext) {
  const dataDir = mkdtempSync(join(tmpdir(), 'openfal-hooks-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const pending = () => readdirSync(join(dataDir, 'webhooks'));
  const start = async (url: string, modules: Module[]) => {
    const app = await startApp({ modules, dataDir, env: { OPENFAL_WEBHOOK_URL: url }, port: 0 });
    // Also closes it when an assertion fails, so the test run cannot hang.
    t.after(() => (app.server.listening ? app.close() : undefined));
    return app;
  };
  return { dataDir, pending, start };
}

const settled = async (check: () => boolean) => {
  for (let i = 0; i < 500 && !check(); i += 1) await new Promise((done) => setTimeout(done, 10));
  assert.ok(check());
};

test('sends an unaccepted message again after a restart, then forgets it', async (t) => {
  const { url, calls, until } = await receiver(t, [503]);
  const { pending, start } = server(t);
  const first = await start(url, [fake, webhooks([60_000])]);
  await runModel(first, 'ok', {});
  await until(1);
  await first.close();
  assert.equal(pending().length, 1);

  const second = await start(url, [fake, webhooks([60_000])]);
  await until(2);
  assert.equal(calls[1]!.headers['openfal-delivery'], calls[0]!.headers['openfal-delivery']);
  assert.equal(calls[1]!.body, calls[0]!.body);
  await settled(() => pending().length === 0);
});

test('reports a job interrupted by a restart, once', async (t) => {
  const { url, calls, until } = await receiver(t);
  const { pending, start } = server(t);
  const slow: Module = {
    id: 'slow',
    models: [{ id: 'slow', title: 'Slow', inputs: {}, run: (_input, ctx) => new Promise((_done, fail) => ctx.signal.addEventListener('abort', () => fail(new Error('stopped')))) }],
  };
  const first = await start(url, [slow, history, webhooks()]);
  const { job } = first.jobs.submit('slow', {});
  await settled(() => first.jobs.get(job.id)!.status === 'running');
  await first.close();
  assert.equal(calls.length, 0);

  const second = await start(url, [slow, history, webhooks()]);
  await until(1);
  assert.equal(JSON.parse(calls[0]!.body).status, 'failed');
  assert.match(JSON.parse(calls[0]!.body).error, /server stopped/);
  assert.equal((await finished(second, job.id)).status, 'failed');
  await settled(() => pending().length === 0);
  await second.close();

  await start(url, [slow, history, webhooks()]);
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(calls.length, 1);
});

test('drops a message after the last retry and skips a damaged one', async (t) => {
  const { url, until } = await receiver(t, [500, 500]);
  const { dataDir, pending, start } = server(t);
  const first = await start(url, [fake, webhooks([5])]);
  await runModel(first, 'ok', {});
  await until(2);
  await settled(() => pending().length === 0);
  await first.close();

  writeFileSync(join(dataDir, 'webhooks', 'broken.json'), '{');
  const second = await start(url, [fake, webhooks([5])]);
  await runModel(second, 'ok', {});
  await until(3);
});

test('deleting a job drops its unsent message', async (t) => {
  const { url, calls, until } = await receiver(t, [503, 503]);
  const { pending, start } = server(t);
  const first = await start(url, [fake, history, webhooks([30])]);
  const job = await runModel(first, 'ok', {});
  await until(1);
  first.jobs.remove(job.id);
  assert.equal(pending().length, 0);
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(calls.length, 1, 'no retry after the job was deleted');

  // The same when the message is left over from a run with the webhook on.
  const other = await runModel(first, 'ok', {});
  await until(2);
  await first.close();
  assert.equal(pending().length, 1);
  const off = await start('', [fake, history, webhooks()]);
  off.jobs.remove(other.id);
  assert.equal(pending().length, 0);
});
