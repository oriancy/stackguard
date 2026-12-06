# StackGuard — Local MCP, n8n, Docker & Caddy/Traefik Security Auditor

**100% local, zero-telemetry static security & reliability linter** for VS Code, Cursor, Windsurf, and CI pipelines.

StackGuard audits your AI agent, automation, and reverse-proxy infrastructure files right inside your editor—with **zero code egress** and **zero cloud backend**:

- **MCP Configurations (`mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `claude_desktop_config.json`)** — **18 rules (`MCP001`–`MCP018`)**: hardcoded API keys, unpinned `npx`/`uvx` supply-chain risks, `curl | sh` pipes, `eval` / shell wrappers, `--allow-all` bypass flags, `0.0.0.0` bindings, `~/.ssh` / `~/.aws` / `/` mounts, cleartext `http://`, TLS bypass, tool-poisoning patterns.
- **n8n Workflows (`*.n8n.json`, `*workflow*.json`)** — **20 rules (`N8N001`–`N8N020`)**: unauthenticated webhooks, `Execute Command` OS injection, `Code` node `eval`/`child_process`, `allowUnauthorizedCerts: true`, hardcoded API keys/Bearer tokens, missing `errorWorkflow`, missing `retryOnFail` / `timeout`, `meta.instanceId` leak, SQL injection, runaway LLM loops, `pinData` PII leaks.
- **Docker Compose (`docker-compose*.yml`, `compose*.yml`)** — **18 rules (`DKR001`–`DKR018`)**: DB/Redis/admin ports exposed on `0.0.0.0`, `privileged: true`, `/var/run/docker.sock` mount, unpinned `:latest` tags, `network_mode: host`, dangerous `cap_add`, missing `healthcheck` / `restart` / `mem_limit` / `user` / `security_opt` / log rotation, plaintext secrets, `N8N_ENCRYPTION_KEY`.
- **Reverse Proxies (`Caddyfile`, `traefik*.yml`, `traefik*.toml`)** — **16 rules (`PRX001`–`PRX016`)**: exposed Caddy admin API (`0.0.0.0:2019`), `auto_https off`, cleartext `http://` without TLS redirect, `tls_insecure_skip_verify`, missing HSTS / `X-Content-Type-Options` / `X-Frame-Options`, `file_server browse`, `debug` / `log_credentials`, Traefik `api.insecure: true`, `exposedByDefault: true`, writable `/var/run/docker.sock`, `insecureSkipVerify: true`, HTTP `:80` without HTTPS redirect, TLS `< 1.2`, weak/plaintext `basicAuth`, missing `rateLimit`.

## Free vs. StackGuard Pro

| Capability | Free (MIT) | Pro Solo ($29) / Team ($49) |
|---|---|---|
| Real-time Diagnostics & Status Bar Score | 25 critical rules | **All 72 rules** |
| 1-Click Quick Fixes | Included on free rules | **Full suite** |
| Multi-Repo Workspace Audit | Single file | **Full Workspace + `stackguard-cli`** |
| SARIF 2.1.0 Export (GitHub Code Scanning) | — | **Included** |
| SOC 2 / ISO 27001 / DORA Markdown Report + SHA-256 Seal | — | **Included** |
| Machine Activations (One-time Polar.sh license, 14-day offline grace) | — | **3 seats (Solo) / 10 seats (Team)** |

- **Website & Docs:** https://stackguard.oriancy.com/
- **Buy Solo License ($29 one-time):** https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe
- **Buy Team License ($49 one-time):** https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF

## Privacy & Zero-Telemetry Guarantee

- StackGuard never transmits your source code, `mcp.json`, `*.n8n.json`, `docker-compose.yml`, `Caddyfile`, or `traefik.yml` contents over the network.
- Pro license keys are validated directly against Polar.sh's public Customer Portal API (`POST https://api.polar.sh/v1/customer-portal/license-keys/validate`) with no middleman server and a 14-day offline grace period stored in VS Code `SecretStorage`.

## Publisher

Sébastien Borne — EI (d/b/a Oriancy) · SIREN 889 882 015 · Saint-Symphorien-d'Ozon, 69360, France · `support@oriancy.com`
