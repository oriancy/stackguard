# Changelog

## 0.1.0 — 2026-12-06

- Initial release of **StackGuard** (VS Code, Cursor, Windsurf & Open VSX).
- 100% local, zero-telemetry static security & reliability audit engine with **56 rules**:
  - **18 MCP rules** (`MCP001`–`MCP018`): hardcoded secrets, unpinned `npx`/`uvx`, dangerous shell flags/pipes, sensitive filesystem mounts, insecure HTTP, `0.0.0.0` bindings, excessive privileges, tool poisoning patterns.
  - **20 n8n rules** (`N8N001`–`N8N020`): unauthenticated webhooks, command/code injection, `allowUnauthorizedCerts: true`, hardcoded API keys/Bearer tokens, missing `errorWorkflow`, missing retries/timeouts on HTTP nodes, `meta.instanceId` leaks, runaway loops, deprecated nodes.
  - **18 Docker Compose rules** (`DKR001`–`DKR018`): DB/Redis/admin ports exposed on `0.0.0.0`, `privileged: true`, `/var/run/docker.sock` mounts, unpinned `:latest` tags, `network_mode: host`, dangerous `cap_add`, missing `healthcheck`, `restart`, `mem_limit`, `user`, plaintext secrets in `environment`, `N8N_ENCRYPTION_KEY` checks.
- Native VS Code diagnostics, status bar health score, and **1-click Quick Fixes**.
- **StackGuard Pro** via Polar.sh client-side license keys (zero backend, 14-day offline grace): full workspace audit, SARIF 2.1.0 export, SOC 2 / ISO 27001 / DORA Markdown compliance report with SHA-256 integrity digest, and `stackguard-cli`.
