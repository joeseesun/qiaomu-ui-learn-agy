#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { UiLearnHost } from '../host.js';
import { flatten, pageUrl, previewUrl, thumbUrl } from '../original-ui/catalog.ts';
import { searchLearn } from '../original-ui/learnui-data.ts';
import catalog from '../../data/catalog.json' with { type: 'json' };
import learn from '../../data/learnui.json' with { type: 'json' };

const APP_URI = 'ui://qiaomu-ui-learn/app.html';
const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const ALLOWED_RPC_METHODS = new Set([
  'load',
  'save',
  'notesList',
  'notesRead',
  'notesWrite',
  'referenceSource',
  'copyText',
]);

const flatCatalog = flatten(catalog);

function resolveDataDir(argv = process.argv.slice(2)) {
  for (const arg of argv) {
    if (arg.startsWith('--data-dir=')) {
      const val = arg.slice('--data-dir='.length).trim();
      if (val) return path.resolve(val);
    }
  }
  if (process.env.PLUGIN_DATA?.trim()) {
    return path.resolve(process.env.PLUGIN_DATA.trim());
  }
  return undefined;
}

function readPackageMeta() {
  const candidates = [
    path.join(HERE, '..', 'package.json'),
    path.join(ROOT, 'package.json'),
  ];
  for (const file of candidates) {
    if (existsSync(file)) {
      try {
        return JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        // continue
      }
    }
  }
  return { name: 'qiaomu-ui-learn-agy', version: '0.1.0' };
}

function readAppHtml() {
  if (process.env.QIAOMU_UI_LEARN_APP_HTML && existsSync(process.env.QIAOMU_UI_LEARN_APP_HTML)) {
    return readFileSync(process.env.QIAOMU_UI_LEARN_APP_HTML, 'utf8');
  }
  const candidates = [
    path.join(HERE, 'app.html'),
    path.join(ROOT, 'dist', 'app.html'),
  ];
  for (const file of candidates) {
    if (existsSync(file)) return readFileSync(file, 'utf8');
  }
  throw new Error('MCP App bundle missing (expected dist/app.html). Run: npm run build');
}

export function searchUiLearn({ query = '', scope = 'all', limit = 8 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const cap = Math.max(1, Math.min(25, Number(limit) || 8));
  const out = { query: String(query || ''), scope, dictionary: [], styles: [], designs: [] };

  if (scope === 'all' || scope === 'dictionary' || scope === 'styles') {
    const hits = searchLearn(learn, q);
    if (scope === 'all' || scope === 'dictionary') {
      out.dictionary = hits.entries.slice(0, cap).map((e) => ({
        slug: e.slug,
        name: e.name,
        nameZh: e.nameZh,
        platform: e.platform,
        tagline: e.taglineZh || e.tagline,
        parts: e.parts.slice(0, 6).map((p) => ({
          name: p.nameZh ? `${p.nameZh} (${p.name})` : p.name,
          api: p.api,
        })),
        api: e.api.slice(0, 5),
        prompt: e.promptZh || e.prompt,
      }));
    }
    if (scope === 'all' || scope === 'styles') {
      out.styles = hits.styles.slice(0, cap).map((s) => ({
        slug: s.slug,
        name: s.name,
        nameZh: s.nameZh,
        tagline: s.taglineZh || s.tagline,
        signals: s.signals.slice(0, 6).map((g) => ({
          name: g.nameZh ? `${g.nameZh} (${g.name})` : g.name,
          role: g.role,
          facet: g.facet,
        })),
        brief: s.briefZh || s.brief,
      }));
    }
  }

  if (scope === 'all' || scope === 'gallery') {
    const terms = q.split(/\s+/).filter(Boolean);
    const matches = flatCatalog.filter((item) => {
      if (!terms.length) return true;
      const hay = `${item.row[0]} ${item.cat.n} ${item.cat.s} ${item.cat.k}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    out.designs = matches.slice(0, cap).map((item) => ({
      key: item.key,
      title: item.row[0],
      kind: item.cat.k,
      category: item.cat.n,
      thumbUrl: thumbUrl(item.row),
      previewUrl: previewUrl(item.row, item.cat.k),
      pageUrl: pageUrl(item.row),
    }));
  }

  return out;
}

const RESOURCE_META = {
  ui: {
    prefersBorder: false,
    csp: {
      resourceDomains: ['https://kombai-assets.b-cdn.net', 'https://agent.kombai.com'],
      frameDomains: ['https://agent.kombai.com', 'https://player.vimeo.com'],
    },
  },
};

export const TOOL_DEFINITIONS = [
  {
    name: 'open_ui_learn',
    title: '乔木 UI 学习',
    description:
      'Open the Qiaomu UI Learn studio in the Antigravity side pane or full page: browse 13,500+ designs, 62 UI component entries, 44 visual styles, and the aesthetic quiz.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        tab: {
          type: 'string',
          enum: ['gallery', 'dictionary', 'styles', 'quiz'],
          description: 'Optional initial tab to open.',
        },
        query: {
          type: 'string',
          description: 'Optional search query to pre-filter the active tab.',
        },
      },
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: '乔木 UI 学习' },
          { type: 'global', title: '乔木 UI 学习' },
        ],
      },
    },
  },
  {
    name: 'ui_learn_search',
    title: 'Search Qiaomu UI Learn',
    description:
      'Search the bundled 13,500+ UI design gallery, 62 interactive UI component dictionary entries, and 44 visual styles to retrieve design tokens, anatomy, APIs, and Vibe Coding prompts.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['query'],
      properties: {
        query: { type: 'string', description: 'Search keyword (English or Chinese).' },
        scope: {
          type: 'string',
          enum: ['all', 'gallery', 'dictionary', 'styles'],
          description: 'Which dataset to search (default: all).',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 25,
          description: 'Maximum results per section (default: 8).',
        },
      },
    },
  },
  {
    name: 'ui_learn_notes',
    title: 'Qiaomu UI Learn Notes',
    description: 'List, read, or write Markdown UI study notes stored in the plugin data directory.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['list', 'read', 'write'] },
        folder: { type: 'string' },
        path: { type: 'string' },
        text: { type: 'string' },
        etag: { type: ['string', 'null'] },
      },
    },
  },
  {
    name: 'host_rpc',
    title: 'UI Learn Host RPC',
    description: 'Internal bridge used by the Qiaomu UI Learn MCP App.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['method'],
      properties: {
        method: { type: 'string', enum: [...ALLOWED_RPC_METHODS] },
        args: { type: 'array' },
      },
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
];

export function createMcpRuntime(options = {}) {
  const pkg = readPackageMeta();
  const host = new UiLearnHost({
    dataDir: options.dataDir ?? resolveDataDir(),
    notesRoot: options.notesRoot,
  });

  async function callTool(name, args = {}) {
    if (name === 'open_ui_learn') {
      const tab = ['gallery', 'dictionary', 'styles', 'quiz'].includes(args.tab)
        ? args.tab
        : 'gallery';
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      return {
        content: [
          {
            type: 'text',
            text: query
              ? `Opened 乔木 UI 学习 (${tab}, query: ${query}).`
              : `Opened 乔木 UI 学习 (${tab}).`,
          },
        ],
        structuredContent: { tab, query },
      };
    }

    if (name === 'ui_learn_search') {
      const res = searchUiLearn(args);
      const summary = `Found ${res.dictionary.length} dictionary entries, ${res.styles.length} styles, and ${res.designs.length} gallery designs for "${res.query}".`;
      return {
        content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(res, null, 2)}` }],
        structuredContent: res,
      };
    }

    if (name === 'ui_learn_notes') {
      const action = args.action;
      let result;
      if (action === 'list') result = await host.notesList({ folder: args.folder || '' });
      else if (action === 'read') result = await host.notesRead({ path: args.path });
      else if (action === 'write') {
        result = await host.notesWrite({
          path: args.path,
          text: args.text,
          etag: args.etag ?? null,
        });
      } else {
        throw new Error(`Unsupported notes action: ${action}`);
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      };
    }

    if (name === 'host_rpc') {
      const method = String(args.method || '');
      if (!ALLOWED_RPC_METHODS.has(method)) {
        return {
          content: [{ type: 'text', text: `Unknown host_rpc method: ${method}` }],
          structuredContent: { ok: false, error: `Unknown host_rpc method: ${method}` },
        };
      }
      const rpcArgs = Array.isArray(args.args) ? args.args : [];
      try {
        const value = await host[method](...rpcArgs);
        return {
          content: [{ type: 'text', text: 'ok' }],
          structuredContent: { ok: true, value },
        };
      } catch (e) {
        const msg = e?.message || String(e);
        return {
          content: [{ type: 'text', text: msg }],
          structuredContent: { ok: false, error: msg },
        };
      }
    }

    throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32601 });
  }

  async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;
    const ok = (result) => (isNotification ? null : { jsonrpc: '2.0', id, result });
    const err = (code, message) => (isNotification ? null : { jsonrpc: '2.0', id, error: { code, message } });

    try {
      if (method === 'initialize') {
        const reqVer = params?.protocolVersion;
        const protocolVersion = SUPPORTED_VERSIONS.includes(reqVer) ? reqVer : SUPPORTED_VERSIONS[0];
        return ok({
          protocolVersion,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: 'qiaomu-ui-learn-agy', version: pkg.version || '0.1.0' },
        });
      }
      if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        return null;
      }
      if (method === 'ping') return ok({});
      if (method === 'tools/list') return ok({ tools: TOOL_DEFINITIONS });
      if (method === 'tools/call') {
        try {
          return ok(await callTool(params?.name, params?.arguments || {}));
        } catch (e) {
          if (e.code) return err(e.code, e.message);
          return ok({ isError: true, content: [{ type: 'text', text: e?.message || String(e) }] });
        }
      }
      if (method === 'resources/list') {
        return ok({
          resources: [
            {
              uri: APP_URI,
              name: '乔木 UI 学习',
              description: 'Interactive UI design gallery, component dictionary, style atlas, and aesthetic quiz.',
              mimeType: 'text/html;profile=mcp-app',
              _meta: RESOURCE_META,
            },
          ],
        });
      }
      if (method === 'resources/read') {
        if (params?.uri !== APP_URI) return err(-32002, `Resource not found: ${params?.uri}`);
        return ok({
          contents: [
            {
              uri: APP_URI,
              mimeType: 'text/html;profile=mcp-app',
              text: readAppHtml(),
              _meta: RESOURCE_META,
            },
          ],
        });
      }
      return err(-32601, `Method not found: ${method}`);
    } catch (e) {
      return err(-32603, e?.message || String(e));
    }
  }

  return { host, handleMessage, close: async () => {} };
}

async function main() {
  const runtime = createMcpRuntime();
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const send = (obj) => {
    if (obj) process.stdout.write(JSON.stringify(obj) + '\n');
  };

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    send(await runtime.handleMessage(msg));
  });

  const shutdown = async () => {
    await runtime.close().catch(() => {});
    process.exit(0);
  };
  rl.on('close', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((e) => {
    process.stderr.write(`[qiaomu-ui-learn-agy] fatal: ${e?.stack || e?.message || e}\n`);
    process.exit(1);
  });
}
