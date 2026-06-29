export interface NaloResponse {
  status: number;
  headers: Record<string, string>;
  body: string | Buffer;
}

export interface NaloRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
}

export interface NaloSocket {
  id?: string;
  clientId?: string;
  profile?: unknown;
  sendJSON(payload: unknown): void;
  sendText(text: string): void;
  close(writeCloseFrame?: boolean): void;
}

export interface NaloStorage {
  get<T = unknown>(key: string, fallback?: T): Promise<T>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  list<T = Record<string, unknown>>(): Promise<T>;
}

export class NaloObject {
  id: string;
  type: string;
  storage: NaloStorage;
  runtime: NaloRuntime;
  constructor(context: {
    id: string;
    type: string;
    storage: NaloStorage;
    runtime: NaloRuntime;
  });
  http(request: NaloRequest): Promise<NaloResponse>;
  onConnect(socket: NaloSocket): Promise<void>;
  onDisconnect(socket: NaloSocket): Promise<void>;
  onMessage(socket: NaloSocket, message: unknown): Promise<void>;
  broadcast(payload: unknown): void;
}

export class NaloRuntime {
  constructor(options: {
    store: { namespace(name: string): NaloStorage };
    publicDir?: string | null;
    logger?: Pick<Console, "error" | "log">;
  });
  register(type: string, ObjectClass: typeof NaloObject): void;
  dispatch(type: string, id: string, request: Partial<NaloRequest>): Promise<NaloResponse>;
  listen(options?: { port?: number; host?: string }): Promise<import("node:http").Server>;
  closeLiveConnections(): void;
}

export function json(body: unknown, status?: number, headers?: Record<string, string>): NaloResponse;
