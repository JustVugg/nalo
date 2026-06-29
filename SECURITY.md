# Security

Nalo v0.1 is a single-node runtime intended for local development, internal
tools, demos, and early self-hosted experiments.

Do not expose a Nalo app directly to the public internet without putting it
behind your own authentication, TLS termination, origin controls, and reverse
proxy limits.

Security-sensitive production work still needs:

- authentication and authorization
- WebSocket origin policy
- TLS termination
- request/body limits at the proxy layer
- durable production storage
- operational logging and metrics

Report security issues privately to the repository owner before opening public
issues.
