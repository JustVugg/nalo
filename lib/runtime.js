import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { URL } from "node:url";
import { acceptWebSocket } from "./websocket.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

const STATIC_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"]
]);

export class NaloObject {
  constructor(context) {
    this.id = context.id;
    this.type = context.type;
    this.storage = context.storage;
    this.runtime = context.runtime;
  }

  async http() {
    return json({ error: "Not found" }, 404);
  }

  async onConnect() {}

  async onDisconnect() {}

  async onMessage() {}

  broadcast(payload) {
    this.runtime.broadcast(this.type, this.id, payload);
  }
}

export class NaloRuntime {
  constructor({ store, publicDir = null, logger = console } = {}) {
    if (!store) {
      throw new Error("NaloRuntime requires a store");
    }

    this.store = store;
    this.publicDir = publicDir;
    this.logger = logger;
    this.registry = new Map();
    this.objects = new Map();
    this.channels = new Map();
  }

  register(type, ObjectClass) {
    if (!/^[a-z][a-z0-9-]*$/.test(type)) {
      throw new Error(`Invalid object type: ${type}`);
    }
    this.registry.set(type, ObjectClass);
  }

  createObject(type, id) {
    const ObjectClass = this.registry.get(type);
    if (!ObjectClass) {
      return null;
    }

    const key = channelKey(type, id);
    const cached = this.objects.get(key);
    if (cached) {
      return cached;
    }

    const object = new ObjectClass({
      id,
      type,
      runtime: this,
      storage: this.store.namespace(`${type}:${id}`)
    });
    this.objects.set(key, object);
    return object;
  }

  async dispatch(type, id, request) {
    const object = this.createObject(type, id);
    if (!object) {
      return json({ error: `Unknown object type: ${type}` }, 404);
    }

    return object.http(request);
  }

  async listen({ port = 8787, host = "127.0.0.1" } = {}) {
    const server = http.createServer((req, res) => {
      this.handleHTTP(req, res).catch((error) => {
        this.logger.error(error);
        sendNodeResponse(res, json({ error: "Internal server error" }, 500));
      });
    });

    server.on("upgrade", (req, socket, head) => {
      this.handleUpgrade(req, socket, head).catch((error) => {
        this.logger.error(error);
        socket.destroy();
      });
    });

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.off("error", reject);
        resolve();
      });
    });
    return server;
  }

  async handleHTTP(req, res) {
    const url = new URL(req.url, "http://nalo.local");
    const apiMatch = url.pathname.match(/^\/o\/([^/]+)\/([^/]+)(\/.*)?$/);

    if (apiMatch) {
      const [, type, id, objectPath = "/"] = apiMatch;
      const body = await readJSONBody(req);
      const response = await this.dispatch(type, id, {
        method: req.method,
        path: objectPath,
        query: url.searchParams,
        headers: req.headers,
        body
      });

      sendNodeResponse(res, response);
      return;
    }

    const staticResponse = await this.serveStatic(url.pathname);
    sendNodeResponse(res, staticResponse);
  }

  async handleUpgrade(req, socket, head) {
    const url = new URL(req.url, "http://nalo.local");
    const match = url.pathname.match(/^\/ws\/([^/]+)\/([^/]+)$/);

    if (!match) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    const [, type, id] = match;
    const object = this.createObject(type, id);
    if (!object) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    const connection = acceptWebSocket(req, socket, head);
    const key = channelKey(type, id);
    const subscribers = this.channels.get(key) ?? new Set();
    subscribers.add(connection);
    this.channels.set(key, subscribers);

    connection.on("message", (message) => {
      object.onMessage(connection, parseSocketMessage(message)).catch((error) => {
        connection.sendJSON({ type: "error", message: error.message });
      });
    });

    connection.on("close", () => {
      subscribers.delete(connection);
      if (subscribers.size === 0) {
        this.channels.delete(key);
      }
      object.onDisconnect(connection).catch((error) => {
        this.logger.error(error);
      });
    });

    await object.onConnect(connection);
  }

  broadcast(type, id, payload) {
    const subscribers = this.channels.get(channelKey(type, id));
    if (!subscribers) {
      return;
    }

    for (const connection of subscribers) {
      connection.sendJSON(payload);
    }
  }

  closeLiveConnections() {
    for (const subscribers of this.channels.values()) {
      for (const connection of subscribers) {
        connection.close();
      }
    }
    this.channels.clear();
  }

  async serveStatic(urlPath) {
    if (!this.publicDir) {
      return json({ error: "Not found" }, 404);
    }

    const publicRoot = path.resolve(this.publicDir);
    let requestedPath;

    try {
      requestedPath = decodeURIComponent(urlPath === "/" ? "/index.html" : urlPath);
    } catch {
      return json({ error: "Not found" }, 404);
    }

    const relativePath = requestedPath.replace(/^[/\\]+/, "");
    const resolvedPath = path.resolve(publicRoot, relativePath);
    const relativeToRoot = path.relative(publicRoot, resolvedPath);

    if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot)) {
      return json({ error: "Not found" }, 404);
    }

    try {
      const body = await fs.readFile(resolvedPath);
      const contentType = STATIC_TYPES.get(path.extname(resolvedPath)) ?? "application/octet-stream";
      return {
        status: 200,
        headers: {
          "content-type": contentType,
          "cache-control": "no-store"
        },
        body
      };
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "EISDIR") {
        return json({ error: "Not found" }, 404);
      }
      throw error;
    }
  }
}

export function json(body, status = 200, headers = {}) {
  return {
    status,
    headers: {
      ...JSON_HEADERS,
      ...headers
    },
    body: JSON.stringify(body)
  };
}

function channelKey(type, id) {
  return `${type}:${id}`;
}

function parseSocketMessage(message) {
  try {
    return JSON.parse(message);
  } catch {
    return { type: "text", text: message };
  }
}

async function readJSONBody(req) {
  if (req.method === "GET" || req.method === "HEAD") {
    return null;
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function sendNodeResponse(res, response) {
  res.writeHead(response.status, response.headers);
  res.end(response.body);
}
