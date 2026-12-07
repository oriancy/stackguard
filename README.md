# StackGuard

**100% local, zero-telemetry static security & reliability linter for `mcp.json`, n8n workflows, Docker Compose, Caddyfile & Traefik — 72 AST rules, 1-click Quick Fixes, SARIF 2.1.0 & SOC 2 / ISO 27001 / DORA reports.**

[![CI](https://github.com/sebastienborne42/stackguard/actions/workflows/ci.yml/badge.svg)](https://github.com/sebastienborne42/stackguard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/oriancy.stackguard?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=oriancy.stackguard)
[![Open VSX](https://img.shields.io/open-vsx/v/oriancy/stackguard?label=Open%20VSX)](https://open-vsx.org/extension/oriancy/stackguard)
[![Rules: 72](https://img.shields.io/badge/Rules-72%20Static%20AST-0f172a.svg)](https://stackguard.oriancy.com/rules.html)
[![Zero Telemetry](https://img.shields.io/badge/Egress-0%20bytes-brightgreen.svg)](https://stackguard.oriancy.com/#scanner)

> **[Try Free 0-Upload Browser Scanner (All 72 Rules, < 10 ms)](https://stackguard.oriancy.com/#scanner)** · **[Browse All 72 Rules (`/rules.html`)](https://stackguard.oriancy.com/rules.html)** · **[StackGuard vs mcp-scan & Trivy](https://stackguard.oriancy.com/stackguard-vs-mcp-scan-trivy.html)** · **[Install on VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=oriancy.stackguard)** · **[Unlock Pro Pack ($29 Solo / $49 Team · Polar.sh)](https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe)**

Verify the zero-egress guarantee yourself: open **DevTools → Network** on [stackguard.oriancy.com](https://stackguard.oriancy.com/#scanner), paste any config or click a vulnerable preset — **0 bytes** leave your device.

---

## 10-Second CLI Quickstart

Requires Node.js `>= 20` (tested on Node 22). Zero cloud backend, zero API keys, zero signup.

```bash
git clone https://github.com/sebastienborne42/stackguard.git
cd stackguard
npm ci && npm run build

# Run 25 free critical rules strictly offline across the current workspace
node dist/cli.js . --free

# List all 72 built-in rules
node dist/cli.js --list-rules
```

---

## Free Core (MIT) vs. Pro Pack ($29 Solo / $49 Team)

| Capability | Free Core (MIT) | Pro Pack — Solo (`$29`) / Team (`$49`) |
|---|---|---|
| Browser diagnostics ([stackguard.oriancy.com](https://stackguard.oriancy.com/)) | **All 72 rules (0 upload)** | **All 72 rules (0 upload)** |
| VS Code / Cursor / Windsurf IDE diagnostics & Quick Fixes | 25 critical rules | **All 72 rules + full Quick Fix suite** |
| CLI scanning (`stackguard-cli`) | `--free` (25 critical rules, offline) | **All 72 rules + multi-repo workspace** |
| **SARIF 2.1.0 export** (GitHub Code Scanning PR gate) | 3-line browser preview | **Full CLI & CI SARIF 2.1.0 export** |
| **SOC 2 / ISO 27001 / DORA** HTML + Markdown report (SHA-256) | 3-line browser preview | **Full auditor dossier + SHA-256 seal** |
| License (one-time via Polar.sh · 14-day money-back guarantee · 0 subscription) | MIT (`$0`) | **3 seats (`$29`) / 10 seats (`$49`)** |

- **StackGuard Pro Solo (`$29` one-time, 3 seats):** [Buy via Polar.sh](https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe) · [See full details on stackguard.oriancy.com](https://stackguard.oriancy.com/#pricing)
- **StackGuard Pro Team (`$49` one-time, 10 seats, expense-ready MoR VAT invoice):** [Buy via Polar.sh](https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF)
- **Oriancy DevSecOps Quartet Bundle** (StackGuard + [ComplyProof](https://github.com/sebastienborne42/complyproof) + RunnerProof + LeastProof — all 4 local CLIs & auditor packs, one-time): [Solo `$139` (save `$47`)](https://buy.polar.sh/polar_cl_xiP6MgTNEa7FvtiUf53Vh8FB3UvMM1QYjR0mH0VbT6Y) · [Team `$249` (save `$147`)](https://buy.polar.sh/polar_cl_hnJpkutnVnBghDVEi8mMHl9kWItLkTCf6kN440UiWh1)
- **Risk-free purchase:** Instant Polar.sh Merchant of Record VAT/Sales Tax invoice + **14-day no-questions-asked money-back guarantee** + 14-day offline license grace cache.

For CI pipelines (Pro license — single-pass SARIF 2.1.0 + SOC 2 / ISO / DORA Markdown + team ruleset):

```bash
STACKGUARD_LICENSE_KEY="STKG-..." node dist/cli.js . \
  --config rulesets/team-balanced.json \
  --sarif-out stackguard.sarif \
  --markdown-out compliance-report.md \
  --fail-on error
```

### GitHub Action & `pre-commit`

Use the built-in `action.yml` in any workflow (Node 20 native, 0 external action dependencies):

```yaml
- name: StackGuard Security Audit
  uses: sebastienborne42/stackguard@v0.2.1 # pin to full 40-char commit SHA in production
  with:
    path: "."
    fail-on: "error"
    # Optional Pro inputs for SARIF + SOC 2/ISO/DORA exports:
    # sarif-file: "stackguard.sarif"
    # markdown-file: "stackguard-compliance.md"
    # license-key: ${{ secrets.STACKGUARD_LICENSE_KEY }}
```

Or enable shift-left scanning via `.pre-commit-config.yaml`:

```yaml
repos:
  - repo: https://github.com/sebastienborne42/stackguard
    rev: v0.2.1
    hooks:
      - id: stackguard
```

---

## Rule Coverage (72 Static AST Rules)

| Target | Rule IDs | Count | Key Failure Modes Caught |
|---|---|---:|---|
| **MCP Configs** (`mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `claude_desktop_config.json`) | `MCP001`–`MCP018` | 18 | Hardcoded API keys in `env`/`headers`, unpinned `npx -y` / `uvx` / `docker` packages, `curl \| sh` pipes, `eval`/shell wrappers, `--allow-all` / `--dangerously-skip-permissions`, `0.0.0.0` binds, `~/.ssh` / `~/.aws` / `/` mounts, cleartext `http://`, TLS bypass, tool-poisoning / prompt-injection strings |
| **n8n Workflows** (`*.n8n.json`, `*workflow*.json`) | `N8N001`–`N8N020` | 20 | Unauthenticated webhooks (`authentication: "none"`), wildcard CORS `*`, `Execute Command` OS injection, `Code` node `eval` / `child_process`, `allowUnauthorizedCerts: true`, hardcoded Bearer/API tokens, `$env` leaks in URLs, SQL interpolation, missing `errorWorkflow` / `retryOnFail` / `timeout`, `pinData` PII & `meta.instanceId` leaks |
| **Docker Compose** (`docker-compose*.yml`, `compose*.yml`) | `DKR001`–`DKR018` | 18 | Postgres/Redis/Mongo/n8n ports exposed on `0.0.0.0` (bypassing UFW), `privileged: true`, `/var/run/docker.sock` mount, sensitive host mounts, `:latest` tags, `network_mode: host`, dangerous `cap_add`, plaintext secrets, missing `N8N_ENCRYPTION_KEY`, missing `healthcheck` / `mem_limit` / non-root `user` / `no-new-privileges` |
| **Caddy & Traefik** (`Caddyfile`, `*.caddy`, `traefik*.yml`, `traefik*.toml`) | `PRX001`–`PRX016` | 16 | Exposed Caddy admin API (`0.0.0.0:2019`), `auto_https off`, cleartext `:80` without HTTPS redirect, `tls_insecure_skip_verify`, missing HSTS / security headers, `file_server browse`, `debug` / `log_credentials`, Traefik `api.insecure: true`, `exposedByDefault: true`, writable `docker.sock`, TLS `< 1.2`, weak `basicAuth`, missing `rateLimit` |
| **Total** | **`MCP` + `N8N` + `DKR` + `PRX`** | **72** | **100% deterministic TypeScript AST analysis, `< 10 ms` per file** |

---

## Development & Verification

```bash
npm ci
npm run typecheck
npm test
npm audit --omit=dev
```

## Privacy & Zero-Telemetry Guarantee

- StackGuard never transmits your source code, `mcp.json`, `*.n8n.json`, `docker-compose.yml`, `Caddyfile`, or `traefik.yml` contents over the network.
- Optional Pro license keys are validated directly against Polar.sh's public Customer Portal API (`POST https://api.polar.sh/v1/customer-portal/license-keys/validate`) with no middleman backend and a 14-day offline grace period cached locally.

## License & Publisher

MIT License — see [LICENSE](LICENSE).

Published by [Oriancy](https://oriancy.com/) · [Legal notice](https://oriancy.com/legal.html) · `support@oriancy.com`
