import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

export class JSONFileStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = new Map();
    this.persistQueue = Promise.resolve();
    this.load();
  }

  namespace(name) {
    return new ObjectStorage(this, name);
  }

  load() {
    if (!fs.existsSync(this.filePath)) {
      return;
    }

    const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    this.data = new Map(Object.entries(parsed.objects ?? {}));
  }

  persist() {
    this.persistQueue = this.persistQueue.then(() => this.writeSnapshot());
    return this.persistQueue;
  }

  async writeSnapshot() {
    await fsp.mkdir(path.dirname(this.filePath), { recursive: true });
    const payload = JSON.stringify(
      {
        version: 1,
        objects: Object.fromEntries(this.data)
      },
      null,
      2
    );
    const tempFile = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tempFile, payload, "utf8");
    await fsp.rename(tempFile, this.filePath);
  }

  getNamespace(name) {
    if (!this.data.has(name)) {
      this.data.set(name, {});
    }
    return this.data.get(name);
  }
}

export class MemoryStore {
  constructor(initialData = {}) {
    this.data = new Map(Object.entries(initialData));
  }

  namespace(name) {
    return new ObjectStorage(this, name);
  }

  async persist() {}

  getNamespace(name) {
    if (!this.data.has(name)) {
      this.data.set(name, {});
    }
    return this.data.get(name);
  }
}

export class ObjectStorage {
  constructor(store, namespace) {
    this.store = store;
    this.namespace = namespace;
  }

  async get(key, fallback = null) {
    const values = this.store.getNamespace(this.namespace);
    if (!Object.hasOwn(values, key)) {
      return clone(fallback);
    }
    return clone(values[key]);
  }

  async put(key, value) {
    const values = this.store.getNamespace(this.namespace);
    values[key] = clone(value);
    await this.store.persist();
  }

  async delete(key) {
    const values = this.store.getNamespace(this.namespace);
    delete values[key];
    await this.store.persist();
  }

  async list() {
    return clone(this.store.getNamespace(this.namespace));
  }
}

function clone(value) {
  if (value === undefined || value === null) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}
