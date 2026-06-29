# Release Checklist

For `v0.1.0`:

- [x] Runtime object lifecycle
- [x] HTTP object API
- [x] WebSocket object routing
- [x] Atomic JSON persistence
- [x] Memory storage adapter
- [x] CLI app generator
- [x] TypeScript declarations
- [x] Browser demos
- [x] README demo GIF
- [x] Open source community files
- [x] End-to-end tests
- [x] GitHub Actions CI
- [x] MIT license

Before publishing:

```bash
npm test
npm pack --dry-run
```

Suggested tag:

```bash
git tag v0.1.0
```
