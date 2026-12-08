# StackGuard v0.3.1 — Organic Launch Pack (Zero-Upload Scanner + 74 Local Rules)

All posts below follow a direct, verifiable engineering tone: lead with the free **0-upload browser scanner** (`https://stackguard.oriancy.com/#scanner`), its public open-core repository (`https://github.com/oriancy/stackguard`), and its 4th dedicated scanner (`/caddy-traefik-hardening.html`), state exact rule counts (`74` static AST rules: `18` MCP, `22` n8n, `18` Docker Compose, `16` Caddy/Traefik), invite readers to verify `0 bytes` egress in DevTools Network tab, and disclose the optional one-time Pro license honestly.

---

## 1. Hacker News — Show HN

- **URL:** `https://stackguard.oriancy.com/`
- **Title (73 chars, <= 80 char HN limit):**
  `Show HN: StackGuard – 0-upload linter for MCP, n8n, Docker, Caddy/Traefik`

### First Comment (Author Context)

Hi HN,

I built StackGuard after noticing how many AI agent and self-hosted automation repos now commit `.cursor/mcp.json`, exported `*.n8n.json` workflows, `docker-compose.yml`, and reverse-proxy configs (`Caddyfile`, `traefik.yml`/`traefik.toml`) side by side—while standard linters ignore MCP configs and n8n JSON altogether, and rarely check reverse-proxy hardening alongside Compose.

You can test the full 74-rule TypeScript AST engine directly in your browser without uploading anything:
https://stackguard.oriancy.com/#scanner
(Dedicated reverse-proxy scanner for Caddyfile & Traefik: https://stackguard.oriancy.com/caddy-traefik-hardening.html)
Public GitHub repo (MIT Core & CLI): https://github.com/oriancy/stackguard

Every rule is bundled into `scanner-bundle.js` (~215 KB minified) and runs locally in `< 10 ms`. If you open DevTools -> Network before pasting a config or clicking one of the built-in sample payloads (MCP, n8n, Docker Compose, Caddyfile, Traefik), you will see zero outbound requests.

What the 74 rules check:
- **MCP configs (`MCP001–MCP018`, 18 rules)**: hardcoded keys in `env`/`headers`, unpinned `npx -y` / `uvx` / `docker` packages, `curl | sh` pipes, inline `eval`, `--allow-all` / `--dangerously-skip-permissions`, `0.0.0.0` binds, `~/.ssh` / `~/.aws` / `/` mounts, and tool-poisoning / prompt-injection patterns in config descriptions.
- **n8n workflows (`N8N001–N8N022`, 22 rules)**: `authentication: "none"` webhooks, wildcard CORS `*`, Execute Command OS injection, Code node `eval`/`child_process`, `allowUnauthorizedCerts: true`, hardcoded Bearer tokens, `$env` leaks in query strings, SQL expression interpolation, cloud IMDS / SSRF targets (`N8N021`), unrestricted dynamic HTTP Request URLs (`N8N022`), missing timeouts/error workflows, and `pinData`/`meta.instanceId` leaks.
- **Docker Compose (`DKR001–DKR018`, 18 rules)**: Postgres/Redis/Mongo/n8n ports bound to `0.0.0.0`, `privileged: true`, `/var/run/docker.sock`, sensitive host bind mounts, `:latest` tags, `network_mode: host`, dangerous `cap_add`, plaintext env secrets, missing `N8N_ENCRYPTION_KEY`, and missing healthchecks/memory limits/non-root users.
- **Caddy & Traefik (`PRX001–PRX016`, 16 rules)**: exposed Caddy admin API outside localhost, `auto_https off`, cleartext `:80` without HTTPS redirect, `tls_insecure_skip_verify`, missing HSTS / `X-Content-Type-Options` / `X-Frame-Options`, `file_server browse`, debug/credential logging, Traefik `api.insecure: true`, `exposedByDefault: true`, writable `/var/run/docker.sock`, `insecureSkipVerify: true`, TLS `< 1.2`, weak `basicAuth` hashes, and missing rate-limit middleware.

Distribution & pricing (full disclosure):
- The browser scanner (all 74 rules, including `/caddy-traefik-hardening.html`) is free and requires no account.
- The VS Code / Cursor / Windsurf `.vsix` (`stackguard-0.3.1.vsix`, also on Open VSX) and Homebrew CLI (`brew install oriancy/tap/stackguard`) are free (MIT, 25 critical IDE rules + 1-click Quick Fixes, zero telemetry).
- There is an optional one-time Pro license ($29 Solo / $49 Team, $39.20 Founding -20%, no subscription) for teams that want all 74 rules in the IDE/CLI, multi-repo headless scans, SARIF 2.1.0 for GitHub Code Scanning, and SHA-256 sealed print-PDF HTML / SOC 2 / ISO 27001 / DORA reports.

Happy to hear about false positives, missing MCP/n8n/Caddy/Traefik failure modes, or edge cases in your real configs.

---

## 2. Reddit — `r/mcp`

- **Title:**
  `Built a 0-upload browser & IDE linter for mcp.json (18 MCP rules: unpinned npx -y, hardcoded keys, ~/.ssh mounts, tool poisoning)`

- **Body:**
  I kept seeing `.cursor/mcp.json`, `.vscode/mcp.json`, and `claude_desktop_config.json` files checked into repos or shared in docs with `npx -y` unpinned packages, hardcoded API keys, `0.0.0.0` binds, or overly broad filesystem roots (`~`, `/`, `~/.ssh`).

  So I built **StackGuard v0.3.1**—a static JSONC/YAML/Caddyfile/TOML AST linter that runs 100% locally.

  You can try it right in your browser (0 bytes sent to any server—check the Network tab):
  https://stackguard.oriancy.com/#scanner

  The 18 MCP rules (`MCP001–MCP018`) check for:
  - Hardcoded secrets/API keys in `env` or `headers` (with Quick Fix to `${input:VAR}`)
  - Unpinned `npx -y` / `uvx` / `pipx` / `docker` packages (supply-chain risk)
  - Remote shell pipes (`curl | sh`), inline `eval`, `sudo` wrappers
  - Bypass flags (`--allow-all`, `--dangerously-skip-permissions`, wildcard `alwaysAllow: ["*"]`)
  - Cleartext `http://` remote SSE/HTTP endpoints and `0.0.0.0` listeners
  - Sensitive host directory exposure (`~/.ssh`, `~/.aws`, `/`, `~`)
  - Prompt-injection / tool-poisoning strings embedded in server metadata
  - `NODE_TLS_REJECT_UNAUTHORIZED=0`, `LD_PRELOAD`, and oversized server blast radius

  The web scanner runs all 74 rules (18 MCP + 22 n8n + 18 Docker Compose + 16 Caddy/Traefik) for free locally in your browser, and there is a free `.vsix` (`stackguard-0.3.1.vsix`, 25 critical IDE rules, also on Open VSX) for VS Code / Cursor / Windsurf (optional one-time Pro upgrade for SARIF 2.1.0 CI output & compliance reports).

  If any rule flags a valid MCP setup you use in production, drop a redacted snippet and I will fix the false positive.

---

## 3. Reddit — `r/n8n`

- **Title:**
  `Free 0-upload browser auditor for n8n workflow JSONs (22 static rules: unauth webhooks, SSRF/IMDS, TLS bypass, OS/SQL injection, $env leaks)`

- **Body:**
  Exporting `*.n8n.json` workflows to Git is great for version control, until an unauthenticated webhook, `allowUnauthorizedCerts: true`, cloud IMDS SSRF, hardcoded Bearer token, or `pinData` customer record slips into production.

  I put together **StackGuard v0.3.1**, a local static analyzer for n8n workflows (plus Docker Compose, Caddy/Traefik reverse proxies & MCP configs). You can paste any exported workflow JSON into the browser scanner here:
  https://stackguard.oriancy.com/#scanner

  Everything runs client-side in `scanner-bundle.js`—zero bytes are uploaded (you can verify in DevTools Network tab or even disconnect Wi-Fi after page load).

  What the 22 n8n rules (`N8N001–N8N022`) check:
  - Webhook triggers with `authentication: "none"` or wildcard `allowedOrigins: "*"`
  - `Execute Command` nodes interpolating untrusted `$json` expressions (OS command injection)
  - `Code` nodes using `eval`, `Function`, or `child_process`
  - `allowUnauthorizedCerts: true` and cleartext `http://` requests
  - Cloud metadata IMDS & SSRF targets (`N8N021`: `169.254.169.254`, `169.254.170.2`, `fd00:ec2::254`, `::ffff:169.254.169.254`, `metadata.google.internal`) and unrestricted dynamic HTTP Request URLs (`N8N022`)
  - Hardcoded Bearer tokens / API keys and `$env` secrets interpolated into URL query strings
  - SQL injection patterns in database nodes
  - Reliability gaps: missing `errorWorkflow`, `retryOnFail`, HTTP `timeout`, workflow `executionTimeout`
  - Hygiene leaks: `pinData` payloads left in exported JSON and `meta.instanceId` exposure

  It also audits `docker-compose.yml` for n8n deployments (missing `N8N_ENCRYPTION_KEY`, exposed port `5678` on `0.0.0.0`, unpinned `:latest` tags) and Caddy/Traefik reverse proxies (`https://stackguard.oriancy.com/caddy-traefik-hardening.html`).

  Browser scanner is free (all 74 rules, no login). Free `.vsix` (`stackguard-0.3.1.vsix`) for VS Code/Cursor/Windsurf is available on GitHub Releases & Open VSX, with an optional one-time Pro license for SARIF/CI reports. Feedback on false positives or missing n8n node checks is welcome.

---

## 4. Reddit — `r/selfhosted`

- **Title:**
  `Built a 100% client-side browser scanner for Docker Compose, Caddy/Traefik, n8n & MCP configs (0 bytes uploaded, 74 static rules)`

- **Body:**
  A lot of self-hosted stacks combine Docker Compose with a reverse proxy (Caddy or Traefik), automation tools like n8n, and local AI MCP servers—and the same misconfigurations show up repeatedly: Postgres/Redis/n8n ports bound to `0.0.0.0` (bypassing UFW on Docker!), `privileged: true`, writable `/var/run/docker.sock`, Traefik `api.insecure: true` / `exposedByDefault: true`, exposed Caddy admin APIs, plaintext DB passwords, and missing `N8N_ENCRYPTION_KEY`.

  I built **StackGuard v0.3.1** so you can paste a `docker-compose.yml`, `Caddyfile`, `traefik.yml`/`traefik.toml` (or n8n workflow / `mcp.json`) and get an instant line-by-line audit with exact remediations:
  - Full 74-rule scanner: https://stackguard.oriancy.com/#scanner
  - Dedicated Caddyfile & Traefik 16-rule hardening scanner: https://stackguard.oriancy.com/caddy-traefik-hardening.html

  Privacy note: the entire 74-rule parser is compiled to JS and executes strictly inside your browser. Zero bytes are sent to any backend (check DevTools Network tab; it keeps working offline once loaded).

  Docker Compose (`DKR001–DKR018`, 18 rules) + Caddy/Traefik (`PRX001–PRX016`, 16 rules) include:
  - Sensitive ports (`5432`, `6379`, `27017`, `5678`, etc.) exposed on `0.0.0.0` instead of `127.0.0.1`
  - `privileged: true`, writable `/var/run/docker.sock`, sensitive host mounts (`/etc`, `/root`, `~/.ssh`)
  - `network_mode: host`, `pid: host`, `ipc: host`, dangerous `cap_add` (`SYS_ADMIN`, `NET_ADMIN`, `ALL`)
  - Unpinned `:latest` tags, plaintext secrets in `environment`, missing `N8N_ENCRYPTION_KEY`, hardening (`healthcheck`, `mem_limit`, non-root `user`, `no-new-privileges`, `read_only`)
  - Caddy admin API exposure, `auto_https off`, `tls_insecure_skip_verify`, `file_server browse`, missing HSTS/security headers, debug credential logging
  - Traefik `api.insecure: true`, `exposedByDefault: true`, writable Docker socket, `insecureSkipVerify: true`, cleartext `:80` without redirect, TLS `< 1.2`, weak `basicAuth`, missing rate limits

  Free to use in the browser and available as a free local `.vsix` extension (`stackguard-0.3.1.vsix`, 25 critical IDE rules) for VS Code / Cursor / Windsurf (with an optional one-time Pro license for SARIF 2.1.0 & CI compliance reports). Would love feedback from the self-hosted crowd on any rules that feel too noisy.

---

## 5. Reddit — `r/devops`

- **Title:**
  `StackGuard v0.3.1: local AST linter for mcp.json, n8n, Docker Compose & Caddy/Traefik (74 rules, SARIF 2.1.0 + 0-upload browser demo)`

- **Body:**
  Traditional SAST/IaC scanners cover Terraform and Dockerfiles well, but developer workstations and self-hosted automation repos increasingly ship four config surfaces that slip past CI gates:
  1. AI agent configs (`.cursor/mcp.json`, `.vscode/mcp.json`, `claude_desktop_config.json`) — 18 rules (`MCP001–MCP018`)
  2. Exported workflow JSONs (`*.n8n.json`) — 22 rules (`N8N001–N8N022`)
  3. Local/self-hosted `docker-compose.yml` stacks — 18 rules (`DKR001–DKR018`)
  4. Reverse proxies (`Caddyfile`, `traefik.yml`, `traefik.toml`) — 16 rules (`PRX001–PRX016`)

  I built **StackGuard v0.3.1** (74 deterministic JSONC/YAML/Caddyfile/TOML AST rules, CWE + SOC 2 + ISO 27001 + DORA mappings, zero telemetry).

  - **0-upload browser demo (all 74 rules, < 10 ms local scan):** https://stackguard.oriancy.com/#scanner
  - **Dedicated Caddyfile & Traefik hardening scanner (16 rules):** https://stackguard.oriancy.com/caddy-traefik-hardening.html
  - **IDE extension (`stackguard-0.3.1.vsix` on GitHub Releases & Open VSX for VS Code / Cursor / Windsurf):** 25 critical rules + 1-click Quick Fixes free (MIT)
  - **CI CLI (`brew install oriancy/tap/stackguard`) & Pro (one-time $29 Solo / $49 Team, $39.20 Founding -20%, no SaaS seat tax):** unlocks all 74 rules in IDE/CLI, multi-repo scans, SARIF 2.1.0 for GitHub Code Scanning, and SHA-256 sealed print-PDF HTML / Markdown audit reports.

  Quick CLI example for GitHub Code Scanning:
  ```bash
  stackguard scan . --format sarif --out stackguard.sarif
  ```

  Curious what MCP, workflow-automation, or reverse-proxy guardrails your AppSec / DevSecOps teams are enforcing in CI today.
