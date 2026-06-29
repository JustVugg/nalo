# Roadmap

Nalo v0.1 is intentionally narrow: a finished single-node runtime for addressed
stateful objects.

## v0.1

- Stateful object lifecycle
- HTTP object API
- WebSocket object routing
- JSON file persistence with atomic writes
- In-memory storage for tests and embedded use
- Browser demos
- CLI app generator
- TypeScript declarations
- CI and integration tests

## v0.2

- Storage adapter interface examples for production databases
- WebSocket origin controls
- Request and message size limits
- Auth examples for private rooms and user-scoped objects
- Structured runtime logs
- Deployment guides for common VPS and container hosts

## v0.3

- Object placement design
- Multi-process routing prototype
- Replication strategy
- Managed hosting design notes
- Backpressure and overload behavior

## Non-goals for now

- Replacing a full database
- Pretending the v0.1 runtime is distributed
- Hiding operational tradeoffs behind magic
