# Show HN: Nalo - Open-source Durable Objects for live apps

Nalo is a small open-source runtime for live applications.

The idea is:

```text
object = compute + durable storage + realtime channel
```

Instead of wiring Redis, WebSockets, sticky sessions, workers, locks, and
database tables for every realtime feature, you address a live entity directly:

```text
WS  /ws/live-room/demo
GET /o/live-room/demo
```

That object owns state and connected clients.

The repo includes a demo room with collaborative cursors, presence, chat, and
persistent room messages. Open `/room.html` in two tabs.

Current status: v0.1 single-node runtime, no dependencies, atomic JSON
persistence, in-memory test storage, CLI app generator, browser demos, and
TypeScript declarations.

It is intentionally not a distributed cloud runtime yet. The next hard work is
distribution, placement, replication, auth, storage adapters, and managed
hosting.

Why I built it: most realtime apps are secretly stateful, but the stateful
coordination layer is usually rebuilt from scratch.
