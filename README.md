# StackGuard

**100% local, zero-telemetry static security & reliability linter for `mcp.json`, n8n workflows, Docker Compose, Caddyfile & Traefik — 74 AST rules, 1-click Quick Fixes, executive HTML/PDF client reports, SARIF 2.1.0 & SOC 2 / ISO 27001 / DORA compliance.**

[![CI](https://github.com/oriancy/stackguard/actions/workflows/ci.yml/badge.svg)](https://github.com/oriancy/stackguard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![npm](https://img.shields.io/npm/v/@oriancy/stackguard?label=npm)](https://www.npmjs.com/package/@oriancy/stackguard)
[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/oriancy.stackguard?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=oriancy.stackguard)
[![Open VSX](https://img.shields.io/open-vsx/v/oriancy/stackguard?label=Open%20VSX)](https://open-vsx.org/extension/oriancy/stackguard)
[![Open VSX Downloads](https://img.shields.io/open-vsx/dt/oriancy/stackguard?label=Open%20VSX%20Downloads)](https://open-vsx.org/extension/oriancy/stackguard)
[![GitHub Marketplace](https://img.shields.io/badge/GitHub%20Marketplace-Action%20v0.3.1-2088FF?logo=githubactions&logoColor=white)](https://github.com/marketplace/actions/stackguard-security-audit-mcp-n8n-docker-proxy)
[![Rules: 74](https://img.shields.io/badge/Rules-74%20Static%20AST-0f172a.svg)](https://stackguard.oriancy.com/rules.html)
[![Zero Telemetry](https://img.shields.io/badge/Egress-0%20bytes-brightgreen.svg)](https://stackguard.oriancy.com/#scanner)

> **[Try Free 0-Upload Browser Scanner (All 74 Rules, < 10 ms)](https://stackguard.oriancy.com/?s=gh-sg#scanner)** · **[View Sample HTML/PDF Client Report](https://stackguard.oriancy.com/sample-audit-report.html)** · **[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=oriancy.stackguard)** · **[Open VSX (Cursor / Windsurf / VSCodium)](https://open-vsx.org/extension/oriancy/stackguard)** · **[GitHub Marketplace Action](https://github.com/marketplace/actions/stackguard-security-audit-mcp-n8n-docker-proxy)** · **[npm (`@oriancy/stackguard`)](https://www.npmjs.com/package/@oriancy/stackguard)** · **[Unlock Pro Team — $39.20 Founding (-20%, first 25 · reg. $49)](https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF?s=gh-sg&discount_code=FOUNDING)** · **[Pro Solo ($29)](https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe)**
>
> **14-day no-questions-asked money-back guarantee** via Polar.sh (Merchant of Record · instant VAT/Sales Tax invoice · one-time license, zero subscription).

Verify the zero-egress guarantee yourself: open **DevTools → Network** on [stackguard.oriancy.com](https://stackguard.oriancy.com/?s=gh-sg#scanner), paste any config or click a vulnerable preset — **0 bytes** leave your device.

---

## Free Core (MIT) vs. Pro Pack ($29 Solo / $39.20 Founding Team)

| Capability | Free Core (MIT) | Pro Pack — Solo (`$29`) / Team (`$49` → `$39.20` Founding) |
|---|---|---|
| Browser diagnostics ([stackguard.oriancy.com](https://stackguard.oriancy.com/?s=gh-sg)) | **All 74 rules (0 upload)** | **All 74 rules (0 upload)** |
| IDE diagnostics & Quick Fixes (VS Code Marketplace & Open VSX) | 25 critical rules | **All 74 rules + 30+ 1-click Quick Fixes** |
| CLI scanning (`stackguard scan .`) | `--free` (25 critical rules, offline) | **All 74 rules + multi-repo workspace** |
| **Executive HTML / Print-PDF Client Audit Report** (`--html-out`) | Free 25-rule preview | **Full 74-rule white-label `--client` / `--agency` PDF + SHA-256 seal** |
| **SARIF 2.1.0 export** (GitHub Code Scanning PR gate) | 3-line browser preview | **Full CLI & CI SARIF 2.1.0 export** |
| **SOC 2 / ISO 27001 / DORA** compliance dossier + 5 field playbooks | 3-line browser preview | **Full auditor dossier + 4–6 KB Playbooks + AI Agency Audit Kit** |
| License (one-time via Polar.sh · **14-day no-questions-asked refund** · 0 subscription) | MIT (`$0`) | **3 seats (`$29`) / 10 seats (`$39.20` Founding -20% · reg. `$49`)** |

- **StackGuard Pro Team — Founding Batch `-20%` (`$39.20` · reg. `$49`, 10 seats, first 25 licenses, auto-applied):** [Buy Team via Polar.sh](https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF?s=gh-sg&discount_code=FOUNDING) · [See full details & live sample report](https://stackguard.oriancy.com/?s=gh-sg&discount_code=FOUNDING#pricing)
- **StackGuard Pro Solo (`$29` one-time, 3 seats):** [Buy Solo via Polar.sh](https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe)
- **Oriancy DevSecOps Quartet Bundle** (StackGuard + [ComplyProof](https://github.com/oriancy/complyproof) + RunnerProof + LeastProof — all 4 local CLIs & auditor packs, one-time): [**Solo `$111.20` Founding (-20% · reg. `$139`, save `$47+`)**](https://buy.polar.sh/polar_cl_xiP6MgTNEa7FvtiUf53Vh8FB3UvMM1QYjR0mH0VbT6Y?s=gh-sg&discount_code=FOUNDING) · [Team `$249` (save `$147`)](https://buy.polar.sh/polar_cl_hnJpkutnVnBghDVEi8mMHl9kWItLkTCf6kN440UiWh1)
- **Risk-free purchase:** Instant Polar.sh Merchant of Record VAT/Sales Tax invoice + **14-day no-questions-asked money-back guarantee** + 14-day offline license grace cache.

<details>
<summary><strong>Sample Output Preview — Real SARIF 2.1.0 + Executive Fix Plan (0 email required)</strong></summary>

See the full interactive print-to-PDF HTML client deliverable at **[stackguard.oriancy.com/sample-audit-report.html](https://stackguard.oriancy.com/sample-audit-report.html)**.

```json
{
  "version": "2.1.0",
  "$schema": "https://json.schemastore.org/sarif-2.1.0.json",
  "runs": [{
    "tool": { "driver": { "name": "StackGuard", "version": "0.3.1" } },
    "results": [
      {
        "ruleId": "MCP001",
        "level": "error",
        "message": { "text": "Hardcoded API key detected in MCP server env (OPENAI_API_KEY)." },
        "locations": [{ "physicalLocation": { "artifactLocation": { "uri": ".cursor/mcp.json" }, "region": { "startLine": 7 } } }],
        "properties": { "cwe": "CWE-798", "soc2": ["CC6.1"], "iso27001": ["A.8.24"], "dora": ["Art.9"] }
      },
      {
        "ruleId": "DKR001",
        "level": "error",
        "message": { "text": "PostgreSQL port 5432 published on 0.0.0.0 (bypasses UFW firewall)." },
        "locations": [{ "physicalLocation": { "artifactLocation": { "uri": "docker-compose.yml" }, "region": { "startLine": 19 } } }],
        "properties": { "cwe": "CWE-668", "soc2": ["CC6.6"], "iso27001": ["A.8.20"], "dora": ["Art.9(3)"] }
      }
    ]
  }]
}
```

```markdown
# StackGuard Executive Fix Plan — demo-ai-stack (Score: 42/100 · HIGH RISK)
- Generated locally by StackGuard v0.3.1 (0 bytes uploaded) · Integrity SHA-256: e3b0c44298fc...
| Priority | Rule | File:Line | Compliance | 1-Step Remediation |
| --- | --- | --- | --- | --- |
| P0 | `MCP001` | `.cursor/mcp.json:7` | CWE-798 · SOC 2 CC6.1 | Replace secret literal with `${input:OPENAI_API_KEY}` and rotate key |
| P0 | `N8N021` | `workflows/intake.n8n.json:28` | CWE-918 · ISO A.8.20 | Block cloud IMDS `169.254.169.254` target and enforce HTTPS allowlist |
| P0 | `DKR001` | `docker-compose.yml:19` | CWE-668 · DORA Art.9(3) | Bind to `127.0.0.1:5432:5432` or keep Postgres on a private bridge network |
```

</details>

---

## 10-Second Install & CLI Quickstart

### npm / `npx` (Zero-Install — Recommended)

```bash
# Audit the current workspace locally (0 bytes uploaded)
npx @oriancy/stackguard@0.3.1 scan . --free

# Generate a client-ready executive HTML / Print-PDF audit report in 1 command
npx @oriancy/stackguard@0.3.1 scan . --free --html-out audit-report.html --client "Acme Corp" --agency "Your Agency"

# List all 74 built-in AST rules
npx @oriancy/stackguard@0.3.1 --list-rules
```

### Homebrew (macOS & Linux)

```bash
brew install oriancy/tap/stackguard

# Audit the current workspace locally (0 bytes uploaded)
stackguard scan . --free

# Generate a client-ready executive HTML / Print-PDF audit report in 1 command
stackguard scan . --free --html-out audit-report.html --client "Acme Corp" --agency "Your Agency"

# List all 74 built-in rules
stackguard --list-rules
```

### IDE Extension (VS Code, Cursor, Windsurf, VSCodium)

- **VS Code Marketplace:** Install [`oriancy.stackguard`](https://marketplace.visualstudio.com/items?itemName=oriancy.stackguard) directly from the Extensions panel or via `code --install-extension oriancy.stackguard`.
- **Cursor / Windsurf / VSCodium (Open VSX):** Install [`oriancy.stackguard`](https://open-vsx.org/extension/oriancy/stackguard) directly from the Extensions panel.
- **Offline `.vsix` (GitHub Release `v0.3.1`):**
  ```bash
  curl -fsSLO https://github.com/oriancy/stackguard/releases/download/v0.3.1/stackguard-0.3.1.vsix
  code --install-extension stackguard-0.3.1.vsix
  ```

### From Source (Node.js `>= 20`)

```bash
git clone https://github.com/oriancy/stackguard.git
cd stackguard
npm ci && npm run build

# Run 25 free critical rules strictly offline across the current workspace
node dist/cli.js scan . --free
```

For CI pipelines & Agency deliverables (Pro license — single-pass SARIF 2.1.0 + HTML Print-PDF + SOC 2 / ISO / DORA Markdown):

```bash
STACKGUARD_LICENSE_KEY="STKG-..." stackguard scan . \
  --config rulesets/team-balanced.json \
  --html-out audit-report.html \
  --client "Acme Production" \
  --agency "Your Security Practice" \
  --sarif-out stackguard.sarif \
  --markdown-out compliance-report.md \
  --fail-on error
```

### GitHub Action & `pre-commit`

Use the official [GitHub Marketplace Action](https://github.com/marketplace/actions/stackguard-security-audit-mcp-n8n-docker-proxy) (`action.yml`, Node 20 native, 0 external action dependencies):

```yaml
- name: StackGuard Security Audit
  uses: oriancy/stackguard@v0.3.1 # pin to full 40-char commit SHA in production
  with:
    path: "."
    fail-on: "error"
    # Optional executive HTML report & Pro exports:
    # html-file: "stackguard-report.html"
    # client: "Acme Production"
    # agency: "Internal SecOps"
    # sarif-file: "stackguard.sarif"
    # markdown-file: "stackguard-compliance.md"
    # license-key: ${{ secrets.STACKGUARD_LICENSE_KEY }}
```

Or enable shift-left scanning via `.pre-commit-config.yaml`:

```yaml
repos:
  - repo: https://github.com/oriancy/stackguard
    rev: v0.3.1
    hooks:
      - id: stackguard
```

---

## Rule Coverage (74 Static AST Rules)

| Target | Rule IDs | Count | Key Failure Modes Caught |
|---|---|---:|---|
| **MCP Configs** (`mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `claude_desktop_config.json`) | `MCP001`–`MCP018` | 18 | Hardcoded API keys (OpenAI, Anthropic, Supabase, Groq, HuggingFace, n8n, Stripe, GitHub, AWS), unpinned `npx -y` / `uvx` / `docker` packages, `curl \| sh` pipes, `eval`/shell wrappers, `--allow-all` / `--dangerously-skip-permissions`, `0.0.0.0` binds, `~/.ssh` / `~/.aws` / `/` mounts, cleartext `http://`, TLS bypass, tool-poisoning / prompt-injection strings |
| **n8n Workflows** (`*.n8n.json`, `*workflow*.json`) | `N8N001`–`N8N022` | 22 | Unauthenticated webhooks (`authentication: "none"`), SSRF / Cloud IMDS (`169.254.169.254`, `metadata.google.internal`, `file://`), unrestricted dynamic HTTP Request URLs (`={{ $json.url }}`), wildcard CORS `*`, `Execute Command` OS injection, `Code` node `eval` / `child_process`, `allowUnauthorizedCerts: true`, hardcoded Bearer/API tokens, `$env` leaks in URLs, SQL interpolation, missing `errorWorkflow` / `retryOnFail` / `timeout`, `pinData` PII & `meta.instanceId` leaks |
| **Docker Compose** (`docker-compose*.yml`, `compose*.yml`) | `DKR001`–`DKR018` | 18 | Postgres/Redis/Mongo/n8n ports exposed on `0.0.0.0` (bypassing UFW), `privileged: true`, `/var/run/docker.sock` mount, sensitive host mounts, `:latest` tags, `network_mode: host`, dangerous `cap_add`, plaintext secrets, missing `N8N_ENCRYPTION_KEY`, missing `healthcheck` / `mem_limit` / non-root `user` / `no-new-privileges` / `read_only` / log rotation (13 1-click Quick Fixes) |
| **Caddy & Traefik** (`Caddyfile`, `*.caddy`, `traefik*.yml`, `traefik*.toml`) | `PRX001`–`PRX016` | 16 | Exposed Caddy admin API (`0.0.0.0:2019`), `auto_https off`, cleartext `:80` without HTTPS redirect, `tls_insecure_skip_verify`, missing HSTS / security headers, `file_server browse`, `debug` / `log_credentials`, Traefik `api.insecure: true`, `exposedByDefault: true`, writable `docker.sock`, TLS `< 1.2`, weak `basicAuth`, missing `rateLimit` |
| **Total** | **`MCP` + `N8N` + `DKR` + `PRX`** | **74** | **100% deterministic TypeScript AST analysis, `< 10 ms` per file** |

---

## Comparisons & Hardening Guides

Explore side-by-side comparisons and zero-upload hardening playbooks on [stackguard.oriancy.com](https://stackguard.oriancy.com/):

### Tool Comparisons
- [**StackGuard vs Checkov (2026)**](https://stackguard.oriancy.com/vs/checkov.html) — Structural AST coverage for Docker Compose, MCP & n8n vs traditional IaC scanning
- [**StackGuard vs Semgrep (2026)**](https://stackguard.oriancy.com/vs/semgrep.html) — Zero-config MCP, n8n & reverse-proxy security linting vs custom SAST rules
- [**StackGuard vs Snyk IaC (2026)**](https://stackguard.oriancy.com/vs/snyk-iac.html) — Zero-upload one-time local auditing vs cloud seat subscriptions

### Hardening Guides & Checklists
- [**Cursor `mcp.json` Security Hardening Guide**](https://stackguard.oriancy.com/guides/cursor-mcp-security.html) — Hardening `.cursor/mcp.json` against token leaks, unpinned `npx`, shell pipes & tool poisoning (`MCP001`–`MCP018`)
- [**Claude Desktop MCP Hardening Guide**](https://stackguard.oriancy.com/guides/claude-desktop-mcp-hardening.html) — Locking down `claude_desktop_config.json` with loopback bindings, pinned packages & minimal filesystem mounts
- [**n8n Self-Hosted Security Checklist (2026)**](https://stackguard.oriancy.com/guides/n8n-self-hosted-security-checklist.html) — Production hardening for n8n webhooks, SSRF/IMDS guards, Docker UFW bypasses & `N8N_ENCRYPTION_KEY`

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
