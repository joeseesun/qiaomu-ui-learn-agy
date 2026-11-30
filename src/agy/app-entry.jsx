import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  App as McpApp,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { App } from '../native-app.jsx';
import { installSafeStorageShim, mcpRemoteApi } from './mcp-bridge.js';
import { createAgyChatBridge } from './agy-chat-bridge.js';
import { setHostClipboardWriter, writeClipboardText } from '../original-ui/learn-shared';
import hostCss from '../harness-ui.css';
import originalCss from '../original-ui/styles.css';
import agyCss from './agy.css';

installSafeStorageShim();

const styleEl = document.createElement('style');
styleEl.textContent = `${hostCss}\n${originalCss}\n${agyCss}`;
document.head.append(styleEl);

function applyThemeContext(ctx) {
  const theme = ctx?.theme === 'dark' ? 'dark' : 'light';
  applyDocumentTheme(theme);
  const dark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.classList.toggle('theme-dark', dark);
  document.documentElement.classList.toggle('theme-light', !dark);
  document.body.classList.toggle('theme-dark', dark);
  document.body.classList.toggle('theme-light', !dark);
  if (ctx?.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
}

function detectHostLanguage(ctx) {
  const loc = String(ctx?.locale || navigator.language || 'zh').toLowerCase();
  return loc.startsWith('en') ? 'en' : 'zh';
}

function createActionsBus() {
  let pending = null;
  let handler = null;
  return {
    changed() {},
    attach(fn) {
      handler = fn;
      if (pending) {
        const next = pending;
        pending = null;
        void handler(next);
      }
      return () => {
        if (handler === fn) handler = null;
      };
    },
    send(action) {
      if (handler) void handler(action);
      else pending = action;
    },
  };
}

function AgyRoot() {
  const actionsRef = useRef(createActionsBus());
  const [state, setState] = useState({
    ready: false,
    api: null,
    chatBridge: null,
    hostLanguage: 'zh',
    error: '',
  });

  useEffect(() => {
    let alive = true;
    const mcpApp = new McpApp(
      { name: 'qiaomu-ui-learn', version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.0' },
      {},
    );
    const chatBridge = createAgyChatBridge(mcpApp, { copyText: writeClipboardText });
    const api = mcpRemoteApi(mcpApp, [
      'load',
      'save',
      'notesList',
      'notesRead',
      'notesWrite',
      'referenceSource',
      'copyText',
    ]);
    setHostClipboardWriter((text) => api.copyText({ text }));

    mcpApp.onhostcontextchanged = (ctx) => {
      applyThemeContext(ctx);
    };

    mcpApp.ontoolresult = (result) => {
      const sc = result?.structuredContent;
      if (!sc) return;
      if (sc.tab && ['gallery', 'dictionary', 'styles', 'quiz'].includes(sc.tab)) {
        actionsRef.current.send(sc.tab);
      }
      if (typeof sc.query === 'string' && sc.query.trim()) {
        actionsRef.current.send({ kind: 'query', query: sc.query.trim() });
      }
    };

    mcpApp.ontoolinput = ({ arguments: args }) => {
      if (args?.tab && ['gallery', 'dictionary', 'styles', 'quiz'].includes(args.tab)) {
        actionsRef.current.send(args.tab);
      }
      if (typeof args?.query === 'string' && args.query.trim()) {
        actionsRef.current.send({ kind: 'query', query: args.query.trim() });
      }
    };

    mcpApp
      .connect()
      .then(() => {
        if (!alive) return;
        const ctx = mcpApp.getHostContext();
        applyThemeContext(ctx || { theme: 'light' });
        setState({
          ready: true,
          api,
          chatBridge,
          hostLanguage: detectHostLanguage(ctx),
          error: '',
        });
      })
      .catch((e) => {
        if (!alive) return;
        setState((prev) => ({
          ...prev,
          error: e?.message || String(e),
        }));
      });

    return () => {
      alive = false;
      setHostClipboardWriter(null);
    };
  }, []);

  let body;
  if (state.error) {
    body = <p role="alert" className="qpg-dsh-error">{state.error}</p>;
  } else if (!state.ready) {
    body = <div className="qpg-dsh-error" style={{ color: 'var(--text-muted)' }}>Loading Qiaomu UI Learn…</div>;
  } else {
    body = (
      <App
        api={state.api}
        actions={actionsRef.current}
        hostLanguage={state.hostLanguage}
        chatBridge={state.chatBridge}
      />
    );
  }

  return (
    <div className="qpg-dsh-surface qpg-dsh-host" data-plugin="qiaomu-ui-learn-agy">
      {body}
    </div>
  );
}

const mount = document.getElementById('app') || document.body;
createRoot(mount).render(<AgyRoot />);
