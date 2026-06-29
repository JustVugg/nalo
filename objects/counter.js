import { NaloObject, json } from "../lib/runtime.js";

export class CounterObject extends NaloObject {
  async http({ method, body }) {
    if (method === "GET") {
      return json(await this.state());
    }

    if (method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const action = body?.action ?? "inc";
    const current = await this.storage.get("count", 0);
    let count = current;

    if (action === "inc") {
      count += Number(body?.by ?? 1);
    } else if (action === "dec") {
      count -= Number(body?.by ?? 1);
    } else if (action === "reset") {
      count = Number(body?.to ?? 0);
    } else {
      return json({ error: `Unknown counter action: ${action}` }, 400);
    }

    await this.storage.put("count", count);
    const state = await this.state();
    this.broadcast({ type: "counter.state", state });
    return json(state);
  }

  async onConnect(socket) {
    socket.sendJSON({ type: "counter.state", state: await this.state() });
  }

  async state() {
    return {
      id: this.id,
      count: await this.storage.get("count", 0)
    };
  }
}
