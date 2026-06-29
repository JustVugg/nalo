import { NaloRuntime } from "./runtime.js";
import { JSONFileStore } from "./storage.js";
import { CounterObject } from "../objects/counter.js";
import { ChatRoomObject } from "../objects/chat-room.js";
import { LiveRoomObject } from "../objects/live-room.js";
import { TodoListObject } from "../objects/todo-list.js";

export function createDemoRuntime({ dataFile, publicDir }) {
  const runtime = new NaloRuntime({
    store: new JSONFileStore(dataFile),
    publicDir
  });

  runtime.register("counter", CounterObject);
  runtime.register("chat-room", ChatRoomObject);
  runtime.register("live-room", LiveRoomObject);
  runtime.register("todo-list", TodoListObject);

  return runtime;
}
