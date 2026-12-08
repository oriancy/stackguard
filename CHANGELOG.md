# Changelog

## 0.2.2 — 2026-12-08

- Added a one-time, non-blocking post-scan notification (`context.globalState`) shown only after a real audit detects ≥ 1 security finding, linking directly to StackGuard Pro (Founding Batch -20%).
- Updated README with verified `185+` installs badge, inline SARIF / Executive Fix Plan sample preview, and 14-day money-back guarantee.

## 0.2.1 — 2026-12-07

- Updated extension icon to the harmonized **Oriancy** visual identity (`media/icon.png`, 128×128).
- Cleaned up Marketplace and Open VSX README store links (`stackguard.oriancy.com`, VS Code Marketplace, Open VSX).

## 0.2.0 — 2026-12-06

- Added **16 Reverse-Proxy Hardening Rules (`PRX001`–`PRX016`)** bringing StackGuard from **56 to 72 total rules**:
  - **8 Caddyfile rules (`PRX001`–`PRX008`)**: exposed `admin` API outside `localhost`, `auto_https off`, cleartext `http://` without HTTPS redirect, `tls_insecure_skip_verify`, missing `Strict-Transport-Security`, missing `X-Content-Type-Options`/`X-Frame-Options`, `file_server browse`, `debug` / `level DEBUG` / `log_credentials`.
  - **8 Traefik YAML/TOML/flag rules (`PRX009`–`PRX016`)**: `api.insecure: true` / `--api.insecure=true`, `providers.docker.exposedByDefault: true`, writable `/var/run/docker.sock` without `:ro`, `insecureSkipVerify: true`, HTTP `:80` entrypoint missing HTTPS redirect, TLS `< VersionTLS12`, plaintext/weak `basicAuth.users`, missing `rateLimit` middleware on sensitive routes.
- Added 1-click VS Code Quick Fixes for Caddyfile and Traefik rules, full `stackguard-cli` / SARIF 2.1.0 / SOC 2 / ISO 27001 / DORA support, and browser scanner support.

## 0.1.0 — 2026-12-06

- Initial release of **StackGuard** (VS Code, Cursor, Windsurf & Open VSX).
- 100% local, zero-telemetry static security & reliability audit engine with **56 rules**:
  - **18 MCP rules** (`MCP001`–`MCP018`): hardcoded secrets, unpinned `npx`/`uvx`, dangerous shell flags/pipes, sensitive filesystem mounts, insecure HTTP, `0.0.0.0` bindings, excessive privileges, tool poisoning patterns.
  - **20 n8n rules** (`N8N001`–`N8N020`): unauthenticated webhooks, command/code injection, `allowUnauthorizedCerts: true`, hardcoded API keys/Bearer tokens, missing `errorWorkflow`, missing retries/timeouts on HTTP nodes, `meta.instanceId` leaks, runaway loops, deprecated nodes.
  - **18 Docker Compose rules** (`DKR001`–`DKR018`): DB/Redis/admin ports exposed on `0.0.0.0`, `privileged: true`, `/var/run/docker.sock` mounts, unpinned `:latest` tags, `network_mode: host`, dangerous `cap_add`, missing `healthcheck`, `restart`, `mem_limit`, `user`, plaintext secrets in `environment`, `N8N_ENCRYPTION_KEY` checks.
- Native VS Code diagnostics, status bar health score, and **1-click Quick Fixes**.
- **StackGuard Pro** via Polar.sh client-side license keys (zero backend, 14-day offline grace): full workspace audit, SARIF 2.1.0 export, SOC 2 / ISO 27001 / DORA Markdown compliance report with SHA-256 integrity digest, and `stackguard-cli`.
