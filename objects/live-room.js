import crypto from "node:crypto";
import { NaloObject, json } from "../lib/runtime.js";

const COLORS = ["#0f766e", "#2563eb", "#c2410c", "#7c3aed", "#be123c", "#15803d", "#9333ea", "#0e7490"];
const MAX_MESSAGES = 80;

export class LiveRoomObject extends NaloObject {
  constructor(context) {
    super(context);
    this.clients = new Map();
  }

  async http({ method }) {
    if (method !== "GET") {
      return json({ error: "Method not allowed" }, 405);
    }

    return json(await this.state());
  }

  async onConnect(socket) {
    socket.clientId = crypto.randomUUID();
    socket.profile = {
      id: socket.clientId,
      name: `guest-${socket.clientId.slice(0, 4)}`,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      x: 50,
      y: 50,
      lastSeen: new Date().toISOString()
    };

    this.clients.set(socket.clientId, socket.profile);

    socket.sendJSON({ type: "room.state", self: socket.clientId, state: await this.state() });
    this.broadcast({ type: "room.presence", state: await this.state() });
  }

  async onDisconnect(socket) {
    if (!socket.clientId) {
      return;
    }

    this.clients.delete(socket.clientId);
    this.broadcast({ type: "room.presence", state: await this.state() });
  }

  async onMessage(socket, message) {
    if (message.type === "profile") {
      await this.updateProfile(socket, message);
      return;
    }

    if (message.type === "cursor") {
      await this.updateCursor(socket, message);
      return;
    }

    if (message.type === "message") {
      await this.addMessage(socket, message);
      return;
    }

    socket.sendJSON({ type: "error", message: `Unknown room message: ${message.type}` });
  }

  async updateProfile(socket, message) {
    const profile = this.clients.get(socket.clientId) ?? socket.profile;
    profile.name = String(message.name || profile.name).slice(0, 32);
    profile.lastSeen = new Date().toISOString();
    socket.profile = profile;
    this.clients.set(socket.clientId, profile);

    this.broadcast({ type: "room.presence", state: await this.state() });
  }

  async updateCursor(socket, message) {
    const profile = this.clients.get(socket.clientId) ?? socket.profile;
    profile.x = clamp(Number(message.x), 0, 100);
    profile.y = clamp(Number(message.y), 0, 100);
    profile.lastSeen = new Date().toISOString();
    socket.profile = profile;
    this.clients.set(socket.clientId, profile);

    this.broadcast({
      type: "room.cursor",
      client: {
        id: profile.id,
        name: profile.name,
        color: profile.color,
        x: profile.x,
        y: profile.y
      }
    });
  }

  async addMessage(socket, message) {
    if (!message.text?.trim()) {
      return;
    }

    const messages = await this.storage.get("messages", []);
    const profile = socket.profile ?? { id: "unknown", name: "guest", color: "#111827" };
    const nextMessage = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      userId: profile.id,
      user: profile.name,
      color: profile.color,
      text: String(message.text).slice(0, 500),
      createdAt: new Date().toISOString()
    };

    messages.push(nextMessage);
    await this.storage.put("messages", messages.slice(-MAX_MESSAGES));
    this.broadcast({ type: "room.message", message: nextMessage });
  }

  async state() {
    return {
      id: this.id,
      clients: [...this.clients.values()],
      messages: await this.storage.get("messages", [])
    };
  }
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}
