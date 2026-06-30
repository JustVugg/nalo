import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { createDemoRuntime } from "../lib/demo-runtime.js";
import { NaloRuntime } from "../lib/runtime.js";
import { JSONFileStore, MemoryStore } from "../lib/storage.js";
import { CounterObject } from "../objects/counter.js";

const tests = [
  ["package manifest includes runtime assets", testPackageManifest],
  ["README logo exists", testReadmeLogo],
  ["README demo GIF exists", testReadmeDemoGif],
  ["JSONFileStore persists object namespaces", testStorage],
  ["MemoryStore supports object namespaces", testMemoryStore],
  ["counter object changes durable state", testCounter],
  ["runtime serves object HTTP API", testHTTP],
  ["runtime blocks static path traversal", testStaticTraversal],
  ["chat object broadcasts over WebSocket", testWebSocket],
  ["live room tracks presence and cursor messages", testLiveRoom],
  ["CLI doctor uses the current directory for state", testDoctorUsesCwd],
  ["CLI create generates a self-contained app", testCreateCLI]
];

async function testPackageManifest() {
  const pkg = JSON.parse(await fs.readFile(path.join(process.cwd(), "package.json"), "utf8"));
  const shippedRoots = new Set(pkg.files);

  for (const required of [
    "bin",
    "lib",
    "objects",
    "public",
    "assets",
    "docs",
    "scripts",
    "README.md",
    "LICENSE",
    "ROADMAP.md"
  ]) {
    assert.equal(shippedRoots.has(required), true, `${required} must be included in npm package files`);
  }
}

async function testReadmeDemoGif() {
  const readme = await fs.readFile(path.join(process.cwd(), "README.md"), "utf8");
  const match = readme.match(/!\[[^\]]*]\((assets\/[^)]+\.gif)\)/);
  assert.ok(match, "README must include a demo GIF");

  const asset = await fs.readFile(path.join(process.cwd(), match[1]));
  assert.equal(asset.subarray(0, 6).toString("ascii"), "GIF89a");
}

async function testReadmeLogo() {
  const readme = await fs.readFile(path.join(process.cwd(), "README.md"), "utf8");
  const match = readme.match(/<img src="(assets\/[^"]+\.png)"[^>]+alt="Nalo logo"/);
  assert.ok(match, "README must include the Nalo logo");

  const asset = await fs.readFile(path.join(process.cwd(), match[1]));
  assert.equal(asset.subarray(1, 4).toString("ascii"), "PNG");
}

async function testStorage() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-store-"));
  const file = path.join(dir, "state.json");

  const first = new JSONFileStore(file);
  await first.namespace("counter:global").put("count", 7);

  const second = new JSONFileStore(file);
  assert.equal(await second.namespace("counter:global").get("count"), 7);
}

async function testMemoryStore() {
  const store = new MemoryStore();
  await store.namespace("room:a").put("value", { ok: true });
  assert.deepEqual(await store.namespace("room:a").get("value"), { ok: true });
}

async function testCounter() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-counter-"));
  const runtime = new NaloRuntime({
    store: new JSONFileStore(path.join(dir, "state.json"))
  });
  runtime.register("counter", CounterObject);

  await runtime.dispatch("counter", "global", {
    method: "POST",
    body: { action: "inc", by: 3 }
  });

  const response = await runtime.dispatch("counter", "global", {
    method: "GET"
  });

  assert.equal(JSON.parse(response.body).count, 3);
}

async function testHTTP() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-http-"));
  const runtime = createDemoRuntime({
    dataFile: path.join(dir, "state.json"),
    publicDir: path.join(process.cwd(), "public")
  });
  const server = await runtime.listen({ port: 0, host: "127.0.0.1" });
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    const mutation = await requestJSON(base, "/o/counter/global", {
      method: "POST",
      body: { action: "inc" }
    });
    assert.equal(mutation.status, 200);

    const response = await requestJSON(base, "/o/counter/global");
    assert.equal(response.body.count, 1);
  } finally {
    await closeServer(server);
  }
}

async function testStaticTraversal() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-static-"));
  const publicDir = path.join(dir, "public");
  await fs.mkdir(publicDir);
  await fs.writeFile(path.join(publicDir, "index.html"), "ok", "utf8");
  await fs.writeFile(path.join(dir, "secret.txt"), "secret", "utf8");

  const runtime = new NaloRuntime({
    store: new MemoryStore(),
    publicDir
  });

  const response = await runtime.serveStatic("/%2e%2e/secret.txt");
  assert.equal(response.status, 404);
}

async function testWebSocket() {
  await withTimeout(async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-ws-"));
    const runtime = createDemoRuntime({
      dataFile: path.join(dir, "state.json"),
      publicDir: path.join(process.cwd(), "public")
    });
    const server = await runtime.listen({ port: 0, host: "127.0.0.1" });
    const client = await connectWebSocket(server.address().port, "/ws/chat-room/lobby");

    try {
      const nextMessage = client.waitFor((data) => data.type === "chat.message");
      client.sendJSON({ type: "message", user: "test", text: "hello" });

      const event = await nextMessage;
      assert.equal(event.message.text, "hello");
      assert.equal(event.message.user, "test");
    } finally {
      runtime.closeLiveConnections();
      client.close();
      await closeServer(server);
    }
  }, 3000);
}

async function testLiveRoom() {
  await withTimeout(async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-room-"));
    const runtime = createDemoRuntime({
      dataFile: path.join(dir, "state.json"),
      publicDir: path.join(process.cwd(), "public")
    });
    const server = await runtime.listen({ port: 0, host: "127.0.0.1" });
    const first = await connectWebSocket(server.address().port, "/ws/live-room/demo");
    const second = await connectWebSocket(server.address().port, "/ws/live-room/demo");

    try {
      const cursorEvent = second.waitFor((data) => data.type === "room.cursor");
      first.sendJSON({ type: "profile", name: "alice" });
      first.sendJSON({ type: "cursor", x: 22, y: 33 });

      const event = await cursorEvent;
      assert.equal(event.client.name, "alice");
      assert.equal(event.client.x, 22);
      assert.equal(event.client.y, 33);
    } finally {
      runtime.closeLiveConnections();
      first.close();
      second.close();
      await closeServer(server);
    }
  }, 3000);
}

async function testCreateCLI() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-create-"));
  const target = path.join(dir, "app");
  await execFilePromise(process.execPath, [path.join(process.cwd(), "bin", "nalo.js"), "create", target]);

  const expectedFiles = [
    "package.json",
    "server.js",
    "lib/runtime.js",
    "lib/storage.js",
    "lib/websocket.js",
    "objects/room.js",
    "public/index.html"
  ];
  for (const file of expectedFiles) {
    const stat = await fs.stat(path.join(target, file));
    assert.equal(stat.isFile(), true);
  }

  await execFilePromise(process.execPath, ["--check", path.join(target, "server.js")]);
  await execFilePromise(process.execPath, ["--check", path.join(target, "objects", "room.js")]);
}

async function testDoctorUsesCwd() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-doctor-"));
  const { stdout } = await execFilePromise(process.execPath, [path.join(process.cwd(), "bin", "nalo.js"), "doctor"], {
    cwd: dir
  });

  assert.equal(stdout.includes(`Data file: ${path.join(dir, ".nalo", "state.json")}`), true);
}

function requestJSON(base, pathname, { method = "GET", body = null } = {}) {
  const url = new URL(pathname, base);

  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        agent: false,
        headers: payload
          ? {
              "content-type": "application/json",
              "content-length": Buffer.byteLength(payload)
            }
          : undefined
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({
            status: res.statusCode,
            body: text ? JSON.parse(text) : null
          });
        });
      }
    );

    req.setTimeout(2000, () => {
      req.destroy(new Error(`Timed out requesting ${pathname}`));
    });
    req.on("error", reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

function connectWebSocket(port, pathname) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1");
    const key = crypto.randomBytes(16).toString("base64");
    let buffer = Buffer.alloc(0);

    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timed out waiting for WebSocket handshake"));
    }, 2000);

    socket.once("error", reject);
    socket.once("close", () => {
      clearTimeout(timer);
      reject(new Error("Socket closed before WebSocket handshake completed"));
    });
    socket.once("connect", () => {
      socket.write(
        [
          `GET ${pathname} HTTP/1.1`,
          "Host: 127.0.0.1",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Key: ${key}`,
          "Sec-WebSocket-Version: 13",
          "",
          ""
        ].join("\r\n")
      );
    });

    socket.on("data", function onHandshake(chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      const headerEnd = buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) {
        return;
      }

      const header = buffer.subarray(0, headerEnd).toString("utf8");
      if (!header.startsWith("HTTP/1.1 101")) {
        clearTimeout(timer);
        socket.destroy();
        reject(new Error(`WebSocket handshake failed: ${header}`));
        return;
      }

      clearTimeout(timer);
      socket.off("data", onHandshake);
      const client = new RawWebSocketClient(socket, buffer.subarray(headerEnd + 4));
      resolve(client);
    });
  });
}

class RawWebSocketClient {
  constructor(socket, initialBuffer) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.messages = [];
    this.waiters = [];
    this.socket.on("data", (chunk) => this.consume(chunk));
    if (initialBuffer.length) {
      this.consume(initialBuffer);
    }
  }

  waitFor(predicate, timeoutMs = 2000) {
    const existingIndex = this.messages.findIndex(predicate);
    if (existingIndex !== -1) {
      const [message] = this.messages.splice(existingIndex, 1);
      return Promise.resolve(message);
    }

    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter((item) => item !== waiter);
        reject(new Error("Timed out waiting for WebSocket message"));
      }, timeoutMs);
      this.waiters.push(waiter);
    });
  }

  sendJSON(payload) {
    const payloadBuffer = Buffer.from(JSON.stringify(payload), "utf8");
    const mask = crypto.randomBytes(4);
    let header;

    if (payloadBuffer.length < 126) {
      header = Buffer.alloc(2);
      header[1] = 0x80 | payloadBuffer.length;
    } else {
      header = Buffer.alloc(4);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(payloadBuffer.length, 2);
    }
    header[0] = 0x81;

    const masked = Buffer.from(payloadBuffer);
    for (let i = 0; i < masked.length; i += 1) {
      masked[i] ^= mask[i % 4];
    }

    this.socket.write(Buffer.concat([header, mask, masked]));
  }

  consume(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= 2) {
      const opcode = this.buffer[0] & 0x0f;
      let length = this.buffer[1] & 0x7f;
      let offset = 2;

      if (length === 126) {
        if (this.buffer.length < 4) {
          return;
        }
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) {
          return;
        }
        length = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      if (this.buffer.length < offset + length) {
        return;
      }

      const payload = this.buffer.subarray(offset, offset + length);
      this.buffer = this.buffer.subarray(offset + length);

      if (opcode === 0x1) {
        this.pushMessage(JSON.parse(payload.toString("utf8")));
      }
    }
  }

  pushMessage(message) {
    if (process.env.NALO_TEST_DEBUG) {
      console.error("ws message", JSON.stringify(message));
    }

    const waiter = this.waiters.find((item) => item.predicate(message));
    if (!waiter) {
      this.messages.push(message);
      return;
    }

    clearTimeout(waiter.timer);
    this.waiters = this.waiters.filter((item) => item !== waiter);
    waiter.resolve(message);
  }

  close() {
    this.socket.end();
    this.socket.destroy();
  }
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
}

function withTimeout(fn, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);
    fn()
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

function execFilePromise(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { cwd: process.cwd(), ...options }, (error, stdout, stderr) => {
      if (error) {
        error.message = `${error.message}\n${stdout}\n${stderr}`;
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

let failures = 0;

for (const [name, run] of tests) {
  try {
    await run();
    console.log(`ok - ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`not ok - ${name}`);
    console.error(error.stack ?? error.message);
  }
}

if (failures > 0) {
  process.exitCode = 1;
}
