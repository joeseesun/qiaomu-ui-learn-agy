export function createAgyChatBridge(app, { copyText } = {}) {
  const getCaps = () => app?.getHostCapabilities?.() || {};

  const copyFallback = async (value) => {
    if (typeof copyText === 'function') {
      return (await copyText(value)) ? { ok: true, mode: 'clipboard' } : { ok: false, reason: 'clipboard_failed' };
    }
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return { ok: true, mode: 'clipboard' };
    }
    return { ok: false, reason: 'unsupported' };
  };

  return {
    canSend() {
      return Boolean(getCaps().message);
    },
    canAttach() {
      return Boolean(getCaps().updateModelContext);
    },
    async sendToChat(text, { newChat = false } = {}) {
      const value = String(text || '').trim();
      if (!value) return { ok: false, reason: 'empty' };
      const caps = getCaps();
      if (caps.message) {
        await app.sendMessage(
          { role: 'user', content: [{ type: 'text', text: value }] },
          newChat
            ? { _meta: { 'com.google.antigravity/message': { target: 'new' } } }
            : undefined,
        );
        return { ok: true, mode: newChat ? 'new-chat' : 'send' };
      }
      if (caps.updateModelContext) {
        await app.updateModelContext({ content: [{ type: 'text', text: value }] });
        return { ok: true, mode: 'context' };
      }
      return copyFallback(value);
    },
    async attachContext(text) {
      const value = String(text || '').trim();
      if (!value) return { ok: false, reason: 'empty' };
      const caps = getCaps();
      if (caps.updateModelContext) {
        await app.updateModelContext({ content: [{ type: 'text', text: value }] });
        return { ok: true, mode: 'context' };
      }
      return copyFallback(value);
    },
  };
}
