#!/usr/bin/env node

import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createDemoRuntime } from "../lib/demo-runtime.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

function displayHost(host) {
  return host === "0.0.0.0" ? "127.0.0.1" : host;
}

async function main() {
  const command = process.argv[2] ?? "dev";
  const port = parsePort(process.env.NALO_PORT ?? (command === "create" ? "8787" : process.argv[3]) ?? "8787");
  const host = process.env.NALO_HOST ?? "0.0.0.0";
  const dataFile = process.env.NALO_DATA ?? path.join(process.cwd(), ".nalo", "state.json");
  const publicDir = path.join(root, "public");

  if (command === "create") {
    const target = process.argv[3];
    if (!target) {
      console.error("Usage: nalo create <directory>");
      process.exitCode = 1;
      return;
    }
    await createProject(path.resolve(process.cwd(), target));
    console.log(`Created Nalo app in ${target}`);
    console.log(`Next: cd ${target} && npm start`);
    return;
  }

  if (command === "dev" || command === "demo") {
    const runtime = createDemoRuntime({ dataFile, publicDir });
    const server = await runtime.listen({ port, host });
    const shownHost = displayHost(host);

    console.log(`Nalo runtime listening on http://${shownHost}:${server.address().port}`);
    console.log(`Host binding: ${host}`);
    console.log(`Live room:    http://${shownHost}:${server.address().port}/room.html`);
    console.log(`Counter:      http://${shownHost}:${server.address().port}/counter.html`);
    console.log(`Chat:         http://${shownHost}:${server.address().port}/chat.html`);
    console.log(`Todo:         http://${shownHost}:${server.address().port}/todo.html`);
    console.log("Press Ctrl+C to stop.");
    return;
  }

  if (command === "doctor") {
    console.log("Nalo doctor");
    console.log(`Node: ${process.version}`);
    console.log(`Data file: ${dataFile}`);
    console.log(`Public dir: ${publicDir}`);
    return;
  }

  console.error(`Unknown command: ${command}`);
  console.error("Usage: nalo [dev|demo|doctor] [port]");
  console.error("       nalo create <directory>");
  process.exitCode = 1;
}

async function createProject(targetDir) {
  await fs.mkdir(path.join(targetDir, "lib"), { recursive: true });
  await fs.mkdir(path.join(targetDir, "objects"), { recursive: true });
  await fs.mkdir(path.join(targetDir, "public"), { recursive: true });

  await fs.copyFile(path.join(root, "lib", "runtime.js"), path.join(targetDir, "lib", "runtime.js"));
  await fs.copyFile(path.join(root, "lib", "storage.js"), path.join(targetDir, "lib", "storage.js"));
  await fs.copyFile(path.join(root, "lib", "websocket.js"), path.join(targetDir, "lib", "websocket.js"));

  await fs.writeFile(
    path.join(targetDir, "package.json"),
    `${JSON.stringify(
      {
        name: path.basename(targetDir),
        version: "0.1.0",
        type: "module",
        private: true,
        scripts: {
          start: "node server.js"
        }
      },
      null,
      2
    )}\n`,
    "utf8"
  );

  await fs.writeFile(
    path.join(targetDir, "server.js"),
    `import path from "node:path";
import { fileURLToPath } from "node:url";
import { NaloRuntime } from "./lib/runtime.js";
import { JSONFileStore } from "./lib/storage.js";
import { RoomObject } from "./objects/room.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const runtime = new NaloRuntime({
  store: new JSONFileStore(path.join(root, ".nalo", "state.json")),
  publicDir: path.join(root, "public")
});

runtime.register("room", RoomObject);

const host = process.env.HOST ?? "0.0.0.0";
const server = await runtime.listen({ port: Number(process.env.PORT ?? 8787), host });
const shownHost = host === "0.0.0.0" ? "127.0.0.1" : host;
console.log(\`Nalo app listening on http://\${shownHost}:\${server.address().port}\`);
`,
    "utf8"
  );

  await fs.writeFile(
    path.join(targetDir, "objects", "room.js"),
    `import { NaloObject, json } from "../lib/runtime.js";

export class RoomObject extends NaloObject {
  async http() {
    return json(await this.state());
  }

  async onConnect(socket) {
    socket.sendJSON({ type: "room.state", state: await this.state() });
  }

  async onMessage(socket, message) {
    if (!message.text?.trim()) return;

    const messages = await this.storage.get("messages", []);
    const next = {
      text: String(message.text).slice(0, 500),
      createdAt: new Date().toISOString()
    };
    messages.push(next);
    await this.storage.put("messages", messages.slice(-100));
    this.broadcast({ type: "room.message", message: next });
  }

  async state() {
    return {
      messages: await this.storage.get("messages", [])
    };
  }
}
`,
    "utf8"
  );

  await fs.writeFile(
    path.join(targetDir, "public", "index.html"),
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Nalo app</title>
  </head>
  <body>
    <h1>Nalo app</h1>
    <form id="form">
      <input id="text" autocomplete="off" placeholder="message" />
      <button>Send</button>
    </form>
    <ul id="messages"></ul>
    <script>
      const list = document.querySelector("#messages");
      const text = document.querySelector("#text");
      const ws = new WebSocket(\`\${location.protocol === "https:" ? "wss" : "ws"}://\${location.host}/ws/room/main\`);

      function add(message) {
        const item = document.createElement("li");
        item.textContent = message.text;
        list.append(item);
      }

      ws.addEventListener("message", (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "room.state") data.state.messages.forEach(add);
        if (data.type === "room.message") add(data.message);
      });

      document.querySelector("#form").addEventListener("submit", (event) => {
        event.preventDefault();
        ws.send(JSON.stringify({ text: text.value }));
        text.value = "";
      });
    </script>
  </body>
</html>
`,
    "utf8"
  );
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
