import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import UiLearnHost from '../src/host.js';
import { TOOL_DEFINITIONS } from '../src/agy/mcp-server.mjs';

function startMcpClient(dataDir) {
  const child = spawn(
    process.execPath,
    ['dist/mcp-server.mjs', `--data-dir=${dataDir}`],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  );
  const pending = new Map();
  let nextId = 1;
  const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    if (msg.id != null && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });
  const request = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  const close = async () => {
    rl.close();
    child.stdin.end();
    await new Promise((resolve) => child.once('exit', resolve));
  };
  return { request, close };
}

test('bundled MCP stdio server handles initialize, tools, resources, and host_rpc persistence', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'qiaomu-ui-learn-agy-'));
  const client = startMcpClient(dir);
  try {
    const init = await client.request('initialize', { protocolVersion: '2025-06-18' });
    assert.equal(init.protocolVersion, '2025-06-18');
    assert.equal(init.serverInfo.name, 'qiaomu-ui-learn-agy');

    const { tools } = await client.request('tools/list');
    const names = tools.map((t) => t.name);
    assert.deepEqual(names, ['open_ui_learn', 'ui_learn_search', 'ui_learn_notes', 'host_rpc']);
    const launcher = tools.find((t) => t.name === 'open_ui_learn');
    assert.equal(launcher._meta.ui.resourceUri, 'ui://qiaomu-ui-learn/app.html');
    assert.equal(launcher._meta['com.google.antigravity/ui'].entrypoints.length, 2);

    const { resources } = await client.request('resources/list');
    assert.equal(resources[0].uri, 'ui://qiaomu-ui-learn/app.html');
    assert.equal(resources[0].mimeType, 'text/html;profile=mcp-app');

    const readRes = await client.request('resources/read', { uri: 'ui://qiaomu-ui-learn/app.html' });
    const appHtml = readRes.contents[0].text;
    assert.ok(appHtml.includes('<!doctype html>'));
    assert.ok(appHtml.includes('qpg-dsh-surface qpg-dsh-host'), 'app.html must mount inside qpg-dsh-surface qpg-dsh-host');
    assert.match(appHtml, /--text-normal:\s*var\(--color-text-primary/, 'app.html must bridge --text-normal from --color-text-primary');

    const openEmpty = await client.request('tools/call', { name: 'open_ui_learn', arguments: {} });
    assert.equal(openEmpty.structuredContent.tab, 'gallery');

    const searchRes = await client.request('tools/call', {
      name: 'ui_learn_search',
      arguments: { query: 'glassmorphism', scope: 'all', limit: 3 },
    });
    assert.ok(searchRes.structuredContent.styles.length >= 1);

    const writeNote = await client.request('tools/call', {
      name: 'ui_learn_notes',
      arguments: { action: 'write', path: 'study.md', text: '# Notes\nTest' },
    });
    assert.equal(writeNote.structuredContent.path, 'study.md');

    const loaded = await client.request('tools/call', {
      name: 'host_rpc',
      arguments: { method: 'load', args: [] },
    });
    assert.equal(loaded.structuredContent.ok, true);
    assert.equal(loaded.structuredContent.value.revision, 0);

    const saved = await client.request('tools/call', {
      name: 'host_rpc',
      arguments: { method: 'save', args: [{ revision: 0, data: { language: 'zh' } }] },
    });
    assert.equal(saved.structuredContent.ok, true);
    assert.equal(saved.structuredContent.value.revision, 1);

    const badCopyType = await client.request('tools/call', {
      name: 'host_rpc',
      arguments: { method: 'copyText', args: [{ text: 123 }] },
    });
    assert.equal(badCopyType.structuredContent.ok, false);
    assert.match(badCopyType.structuredContent.error, /string/);

    const oversizeCopy = await client.request('tools/call', {
      name: 'host_rpc',
      arguments: { method: 'copyText', args: [{ text: 'a'.repeat(2 * 1024 * 1024 + 1) }] },
    });
    assert.equal(oversizeCopy.structuredContent.ok, false);
    assert.match(oversizeCopy.structuredContent.error, /2 MB/);
  } finally {
    await client.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('UiLearnHost.copyText delegates valid text to configured clipboardWriter', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'qiaomu-ui-learn-host-copy-'));
  const copied = [];
  try {
    const host = new UiLearnHost({
      dataDir: dir,
      clipboardWriter: async (text) => {
        copied.push(text);
        return Buffer.byteLength(text, 'utf8');
      },
    });
    const res = await host.copyText({ text: '乔木 UI 复刻提示词' });
    assert.equal(res.ok, true);
    assert.equal(res.bytes, Buffer.byteLength('乔木 UI 复刻提示词', 'utf8'));
    assert.deepEqual(copied, ['乔木 UI 复刻提示词']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('tool input schemas satisfy strict function-calling validators', () => {
  // Gemini rejects an array-typed property without `items` (or items without `type`)
  // with 400 INVALID_ARGUMENT, breaking the whole tool list, so keep schemas strict-safe.
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((value, index) => walk(value, `${path}[${index}]`));
      return;
    }
    if (node.type === 'array') {
      assert.ok(node.items && typeof node.items === 'object', `${path} must declare items`);
      assert.ok(node.items.type, `${path}.items must declare a type`);
    }
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  };
  for (const tool of TOOL_DEFINITIONS) walk(tool.inputSchema, tool.name);
});
