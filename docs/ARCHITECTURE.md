# Architecture

Nalo is built around one primitive:

```text
object = compute + durable storage + realtime channel
```

Every object has an address:

```text
GET /o/<type>/<id>
WS  /ws/<type>/<id>
```

The runtime routes both HTTP requests and WebSocket messages for the same
address to the same in-memory object instance. That object owns its durable
storage namespace and its connected clients.

## Runtime

`NaloRuntime` owns:

- object type registry
- object instance cache
- WebSocket subscriber channels
- static file serving
- HTTP dispatch
- WebSocket upgrades

## Object Lifecycle

Objects extend `NaloObject` and implement:

- `http(request)` for object HTTP APIs
- `onConnect(socket)` when a WebSocket joins
- `onMessage(socket, message)` for realtime events
- `onDisconnect(socket)` when a client leaves

## Storage

`JSONFileStore` persists state by namespace:

```text
<type>:<id>
```

Writes are serialized and committed through a temporary file followed by rename.
`MemoryStore` provides the same storage interface for tests and embedded use.

## Product Boundary

Nalo v0.1 is single-node. It does not yet solve distributed placement,
replication, multi-region routing, authentication, or production database
adapters. Those are roadmap items rather than hidden assumptions.
