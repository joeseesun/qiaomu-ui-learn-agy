import path from "node:path";
import { homedir } from "node:os";
import { StateStore } from "./storage.js";
import { NotesStore } from "./notes.js";
import { fetchReference } from "./source.js";

export class UiLearnHost {
  constructor(options = {}) {
    const dataDir =
      options.dataDir ||
      path.join(homedir(), ".qiaomu-agy", "qiaomu-ui-learn");
    this.store = new StateStore(dataDir);
    this.notes = new NotesStore(
      options.notesRoot || path.join(path.dirname(this.store.file), "notes"),
    );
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

  load() {
    return this.store.load();
  }

  save(request) {
    return this.store.save(request);
  }
}

export default UiLearnHost;
