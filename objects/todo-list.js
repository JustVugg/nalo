import { NaloObject, json } from "../lib/runtime.js";

export class TodoListObject extends NaloObject {
  async http({ method, body }) {
    if (method === "GET") {
      return json(await this.state());
    }

    if (method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const state = await this.applyAction(body ?? {});
    this.broadcast({ type: "todo.state", state });
    return json(state);
  }

  async onConnect(socket) {
    socket.sendJSON({ type: "todo.state", state: await this.state() });
  }

  async onMessage(socket, message) {
    const state = await this.applyAction(message);
    this.broadcast({ type: "todo.state", state });
  }

  async applyAction(action) {
    const todos = await this.storage.get("todos", []);

    if (action.type === "add" && action.text?.trim()) {
      todos.push({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        text: String(action.text).slice(0, 200),
        done: false
      });
    } else if (action.type === "toggle" && action.id) {
      const todo = todos.find((item) => item.id === action.id);
      if (todo) {
        todo.done = !todo.done;
      }
    } else if (action.type === "clear") {
      const remaining = todos.filter((item) => !item.done);
      await this.storage.put("todos", remaining);
      return this.state();
    } else {
      return this.state();
    }

    await this.storage.put("todos", todos);
    return this.state();
  }

  async state() {
    return {
      id: this.id,
      todos: await this.storage.get("todos", [])
    };
  }
}
