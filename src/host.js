import { spawn } from "node:child_process";
import path from "node:path";
import { homedir } from "node:os";
import { StateStore } from "./storage.js";
import { NotesStore } from "./notes.js";
import { fetchReference } from "./source.js";

const CLIPBOARD_MAX_BYTES = 2 * 1024 * 1024;
const CLIPBOARD_TIMEOUT_MS = 5000;

function runClipboardCommand(cmd, args, text, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ["pipe", "ignore", "pipe"],
      env: { ...process.env, ...extraEnv },
      windowsHide: true,
    });
    let stderr = "";
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error(`Clipboard command timed out: ${cmd}`));
    }, CLIPBOARD_TIMEOUT_MS);

    child.stderr?.on("data", (chunk) => {
      if (stderr.length < 1024) stderr += String(chunk);
    });
    child.on("error", finish);
    child.on("close", (code) => {
      if (code === 0) finish(null);
      else finish(new Error(stderr.trim() || `${cmd} exited with code ${code}`));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(text, "utf8");
  });
}

export async function writeSystemClipboard(text, platform = process.platform) {
  if (typeof text !== "string") {
    throw new Error("Clipboard text must be a string");
  }
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes > CLIPBOARD_MAX_BYTES) {
    throw new Error("Clipboard text exceeds 2 MB limit");
  }
  if (platform === "darwin") {
    await runClipboardCommand("pbcopy", [], text, {
      LANG: "en_US.UTF-8",
      LC_ALL: "en_US.UTF-8",
    });
    return bytes;
  }
  if (platform === "win32") {
    await runClipboardCommand("clip", [], text);
    return bytes;
  }
  const candidates = [
    ["wl-copy", []],
    ["xclip", ["-selection", "clipboard"]],
    ["xsel", ["--clipboard", "--input"]],
  ];
  let lastError = new Error("No clipboard utility found");
  for (const [cmd, args] of candidates) {
    try {
      await runClipboardCommand(cmd, args, text);
      return bytes;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

export class UiLearnHost {
  constructor(options = {}) {
    const dataDir =
      options.dataDir ||
      path.join(homedir(), ".qiaomu-agy", "qiaomu-ui-learn");
    this.store = new StateStore(dataDir);
    this.notes = new NotesStore(
      options.notesRoot || path.join(path.dirname(this.store.file), "notes"),
    );
    this.clipboardWriter =
      typeof options.clipboardWriter === "function"
        ? options.clipboardWriter
        : writeSystemClipboard;
  }

  notesList(request = {}) {
    return this.notes.list(request?.folder || "");
  }

  notesRead(request) {
    return this.notes.read(request.path);
  }

  notesWrite(request) {
    return this.notes.write(request);
  }

  referenceSource(request) {
    return fetchReference(request);
  }

  async copyText(request = {}) {
    const text = request?.text;
    if (typeof text !== "string") {
      throw new Error("Clipboard text must be a string");
    }
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes > CLIPBOARD_MAX_BYTES) {
      throw new Error("Clipboard text exceeds 2 MB limit");
    }
    await this.clipboardWriter(text);
    return { ok: true, bytes };
  }

  load() {
    return this.store.load();
  }

  save(request) {
    return this.store.save(request);
  }
}

export default UiLearnHost;
