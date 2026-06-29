import { NaloObject, json } from "../lib/runtime.js";

const MAX_MESSAGES = 100;

export class ChatRoomObject extends NaloObject {
  async http({ method }) {
    if (method !== "GET") {
      return json({ error: "Method not allowed" }, 405);
    }

    return json(await this.state());
  }

  async onConnect(socket) {
    socket.sendJSON({ type: "chat.history", state: await this.state() });
  }

  async onMessage(socket, message) {
    if (message.type !== "message" || !message.text?.trim()) {
      socket.sendJSON({ type: "error", message: "Expected { type: 'message', text }" });
      return;
    }

    const messages = await this.storage.get("messages", []);
    const nextMessage = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      user: String(message.user ?? "guest").slice(0, 32),
      text: String(message.text).slice(0, 500),
      createdAt: new Date().toISOString()
    };

    messages.push(nextMessage);
    await this.storage.put("messages", messages.slice(-MAX_MESSAGES));
    this.broadcast({ type: "chat.message", message: nextMessage });
  }

  async state() {
    return {
      id: this.id,
      messages: await this.storage.get("messages", [])
    };
  }
}
