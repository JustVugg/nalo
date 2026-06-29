import type { NaloStorage } from "./runtime.js";

export class JSONFileStore {
  constructor(filePath: string);
  namespace(name: string): NaloStorage;
  persist(): Promise<void>;
}

export class MemoryStore {
  constructor(initialData?: Record<string, unknown>);
  namespace(name: string): NaloStorage;
  persist(): Promise<void>;
}
