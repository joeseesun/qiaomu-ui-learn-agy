import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConcurrencyQueue, mcpRemoteApi } from '../src/agy/mcp-bridge.js';

test('mcpRemoteApi unwraps structuredContent and rejects on error envelopes', async () => {
  const calls = [];
  const fakeApp = {
    async callServerTool(req) {
      calls.push(req);
      if (req.arguments.method === 'load') {
        return { structuredContent: { ok: true, value: { revision: 0, data: {} } } };
      }
      return { structuredContent: { ok: false, error: 'conflict' } };
    },
  };
  const api = mcpRemoteApi(fakeApp, ['load', 'save']);
  assert.deepEqual(await api.load(), { revision: 0, data: {} });
  assert.equal(calls[0].name, 'host_rpc');
  assert.deepEqual(calls[0].arguments, { method: 'load', args: [] });
  await assert.rejects(api.save({ revision: 0, data: {} }), /conflict/);
});

test('createConcurrencyQueue bounds in-flight calls to maxConcurrent', async () => {
  const enqueue = createConcurrencyQueue(3);
  let active = 0;
  let maxActive = 0;
  await Promise.all(
    Array.from({ length: 8 }, (_, idx) =>
      enqueue(async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 10));
        active -= 1;
        return idx;
      }),
    ),
  );
  assert.equal(maxActive, 3);
});
