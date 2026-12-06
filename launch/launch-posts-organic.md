# StackGuard — Organic Launch Pack (Zero-Upload Scanner + 56 Local Rules)

All posts below follow a direct, verifiable engineering tone: lead with the free **0-upload browser scanner** (`https://stackguard.oriancy.com/#scanner`), state exact rule counts (`56` static AST rules: 18 MCP, 20 n8n, 18 Docker Compose), invite readers to verify `0 bytes` egress in DevTools Network tab, and disclose the optional one-time Pro license honestly.

---

## 1. Hacker News — Show HN

- **URL:** `https://stackguard.oriancy.com/`
- **Title (72 chars, <= 80 char HN limit):**
  `Show HN: StackGuard – 0-upload browser & IDE linter for MCP, n8n, Docker`

### First Comment (Author Context)

Hi HN,

I built StackGuard after noticing how many AI agent and self-hosted automation repos now commit `.cursor/mcp.json`, exported `*.n8n.json` workflows, and `docker-compose.yml` side by side—while standard linters ignore MCP configs and n8n JSON altogether.

You can test the full 56-rule TypeScript AST engine directly in your browser without uploading anything:
https://stackguard.oriancy.com/#scanner

Every rule is bundled into `scanner-bundle.js` (~171 KB minified) and runs locally in `< 10 ms`. If you open DevTools -> Network before pasting a config or clicking one of the 3 sample payloads, you will see zero outbound requests.

What the 56 rules check:
- **MCP configs (`MCP001–MCP018`)**: hardcoded keys in `env`/`headers`, unpinned `npx -y` / `uvx` / `docker` packages, `curl | sh` pipes, inline `eval`, `--allow-all` / `--dangerously-skip-permissions`, `0.0.0.0` binds, `~/.ssh` / `~/.aws` / `/` mounts, and tool-poisoning / prompt-injection patterns in config descriptions.
- **n8n workflows (`N8N001–N8N020`)**: `authentication: "none"` webhooks, wildcard CORS `*`, Execute Command OS injection, Code node `eval`/`child_process`, `allowUnauthorizedCerts: true`, hardcoded Bearer tokens, `$env` leaks in query strings, SQL expression interpolation, missing timeouts/error workflows, and `pinData`/`meta.instanceId` leaks.
- **Docker Compose (`DKR001–DKR018`)**: Postgres/Redis/Mongo/n8n ports bound to `0.0.0.0`, `privileged: true`, `/var/run/docker.sock`, sensitive host bind mounts, `:latest` tags, `network_mode: host`, dangerous `cap_add`, plaintext env secrets, missing `N8N_ENCRYPTION_KEY`, and missing healthchecks/memory limits/non-root users.

Distribution & pricing (full disclosure):
- The browser scanner (all 56 rules) is free and requires no account.
- The VS Code / Cursor / Windsurf `.vsix` is free (MIT, 19 critical IDE rules + 1-click Quick Fixes, zero telemetry).
- There is an optional one-time Pro license ($29 Solo / $49 Team, no subscription) for teams that want all 56 rules in the IDE/CLI, multi-repo headless scans, SARIF 2.1.0 for GitHub Code Scanning, and SHA-256 sealed SOC 2 / ISO 27001 / DORA Markdown reports.

Happy to hear about false positives, missing MCP/n8n failure modes, or edge cases in your real configs.

---

## 2. Reddit — `r/mcp`

- **Title:**
  `Built a 0-upload browser & IDE linter for mcp.json (18 MCP rules: unpinned npx -y, hardcoded keys, ~/.ssh mounts, tool poisoning)`

- **Body:**
  I kept seeing `.cursor/mcp.json`, `.vscode/mcp.json`, and `claude_desktop_config.json` files checked into repos or shared in docs with `npx -y` unpinned packages, hardcoded API keys, `0.0.0.0` binds, or overly broad filesystem roots (`~`, `/`, `~/.ssh`).

  So I built **StackGuard**—a static JSONC/YAML AST linter that runs 100% locally.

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

  The web scanner runs all 56 rules (MCP + n8n + Docker Compose) for free locally in your browser, and there is a free `.vsix` for VS Code / Cursor / Windsurf (optional one-time Pro upgrade for SARIF 2.1.0 CI output & compliance reports).

  If any rule flags a valid MCP setup you use in production, drop a redacted snippet and I will fix the false positive.

---

## 3. Reddit — `r/n8n`

- **Title:**
  `Free 0-upload browser auditor for n8n workflow JSONs (20 static rules: unauth webhooks, TLS bypass, OS/SQL injection, $env leaks)`

- **Body:**
  Exporting `*.n8n.json` workflows to Git is great for version control, until an unauthenticated webhook, `allowUnauthorizedCerts: true`, hardcoded Bearer token, or `pinData` customer record slips into production.

  I put together **StackGuard**, a local static analyzer for n8n workflows (plus Docker Compose & MCP configs). You can paste any exported workflow JSON into the browser scanner here:
  https://stackguard.oriancy.com/#scanner

  Everything runs client-side in `scanner-bundle.js`—zero bytes are uploaded (you can verify in DevTools Network tab or even disconnect Wi-Fi after page load).

  What the 20 n8n rules (`N8N001–N8N020`) check:
  - Webhook triggers with `authentication: "none"` or wildcard `allowedOrigins: "*"`
  - `Execute Command` nodes interpolating untrusted `$json` expressions (OS command injection)
  - `Code` nodes using `eval`, `Function`, or `child_process`
  - `allowUnauthorizedCerts: true` and cleartext `http://` requests
  - Hardcoded Bearer tokens / API keys and `$env` secrets interpolated into URL query strings
  - SQL injection patterns in database nodes
  - Reliability gaps: missing `errorWorkflow`, `retryOnFail`, HTTP `timeout`, workflow `executionTimeout`
  - Hygiene leaks: `pinData` payloads left in exported JSON and `meta.instanceId` exposure

  It also audits `docker-compose.yml` for n8n deployments (including missing `N8N_ENCRYPTION_KEY`, exposed port `5678` on `0.0.0.0`, and unpinned `:latest` tags).

  Browser scanner is free (no login). Free `.vsix` for VS Code/Cursor/Windsurf is available on the page, with an optional one-time Pro license for SARIF/CI reports. Feedback on false positives or missing n8n node checks is welcome.

---

## 4. Reddit — `r/selfhosted`

- **Title:**
  `Built a 100% client-side browser scanner for docker-compose.yml, n8n & MCP configs (0 bytes uploaded, 56 static rules)`

- **Body:**
  A lot of self-hosted stacks combine Docker Compose with automation tools like n8n and local AI MCP servers—and the same misconfigurations show up repeatedly: Postgres/Redis/n8n ports bound to `0.0.0.0` (bypassing UFW on Docker!), `privileged: true`, `/var/run/docker.sock` mounts, plaintext DB passwords, and missing `N8N_ENCRYPTION_KEY`.

  I built **StackGuard** so you can paste a `docker-compose.yml` (or n8n workflow / `mcp.json`) and get an instant line-by-line audit with exact remediations:
  https://stackguard.oriancy.com/#scanner

  Privacy note: the entire 56-rule parser is compiled to JS and executes strictly inside your browser. Zero bytes are sent to any backend (check DevTools Network tab; it keeps working offline once loaded).

  Docker Compose rules (`DKR001–DKR018`) include:
  - Sensitive ports (`5432`, `6379`, `27017`, `5678`, etc.) exposed on `0.0.0.0` instead of `127.0.0.1`
  - `privileged: true`, `/var/run/docker.sock`, sensitive host mounts (`/etc`, `/root`, `~/.ssh`)
  - `network_mode: host`, `pid: host`, `ipc: host`, dangerous `cap_add` (`SYS_ADMIN`, `NET_ADMIN`, `ALL`)
  - Unpinned `:latest` tags, plaintext secrets in `environment`, missing `N8N_ENCRYPTION_KEY`
  - Hardening checks: `restart` policy, `healthcheck`, `mem_limit`, non-root `user`, `no-new-privileges`, `read_only`, log rotation

  Free to use in the browser and available as a free local `.vsix` extension for VS Code / Cursor / Windsurf (with an optional one-time Pro license for SARIF 2.1.0 & CI compliance reports). Would love feedback from the self-hosted crowd on any rules that feel too noisy.

---

## 5. Reddit — `r/devops`

- **Title:**
  `StackGuard: local AST linter for mcp.json, n8n workflows & Docker Compose with SARIF 2.1.0 + 0-upload browser demo`

- **Body:**
  Traditional SAST/IaC scanners cover Terraform and Dockerfiles well, but developer workstations and internal automation repos increasingly ship three files that slip past CI gates:
  1. AI agent configs (`.cursor/mcp.json`, `.vscode/mcp.json`, `claude_desktop_config.json`)
  2. Exported workflow JSONs (`*.n8n.json`)
  3. Local/self-hosted `docker-compose.yml` stacks

  I built **StackGuard** (56 deterministic JSONC/YAML AST rules, CWE + SOC 2 + ISO 27001 + DORA mappings, zero telemetry).

  - **0-upload browser demo (all 56 rules, < 10 ms local scan):** https://stackguard.oriancy.com/#scanner
  - **IDE extension (.vsix for VS Code / Cursor / Windsurf):** 19 critical rules + 1-click Quick Fixes free (MIT)
  - **CI CLI (`stackguard-cli`) & Pro (one-time $29 Solo / $49 Team, no SaaS seat tax):** unlocks all 56 rules in IDE/CLI, multi-repo scans, SARIF 2.1.0 for GitHub Code Scanning, and SHA-256 sealed Markdown audit reports.

  Quick CLI example for GitHub Code Scanning:
  ```bash
  stackguard-cli . --format sarif --out stackguard.sarif
  ```

  Curious what MCP or workflow-automation guardrails your AppSec / DevSecOps teams are enforcing in CI today.
