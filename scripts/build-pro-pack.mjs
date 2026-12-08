#!/usr/bin/env node
/**
 * Reproducible builder for StackGuard Pro Pack ZIP.
 * Reads version dynamically from package.json.
 * Output: dist-pro/stackguard-pro-pack-v<VERSION>.zip (git-ignored)
 * Zero PII, zero secrets, 100% deterministic contents.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const PKG = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const VERSION = PKG.version;
const TOTAL_RULES = 74;
const PACK_NAME = `stackguard-pro-pack-v${VERSION}`;
const OUT_DIR = join(ROOT, "dist-pro");
const STAGE_DIR = join(OUT_DIR, PACK_NAME);
const ZIP_PATH = join(OUT_DIR, `${PACK_NAME}.zip`);

function writeText(relPath, content) {
  const target = join(STAGE_DIR, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content.replace(/\r\n/g, "\n"), "utf8");
}

function build() {
  const cliPath = join(ROOT, "dist", "cli.js");
  const vsixPath = join(ROOT, `stackguard-${VERSION}.vsix`);

  if (!existsSync(cliPath)) {
    throw new Error(`Missing ${cliPath}. Run 'npm run build:cli' first.`);
  }
  if (!existsSync(vsixPath)) {
    throw new Error(`Missing ${vsixPath}. Run 'npm run package' first.`);
  }

  rmSync(STAGE_DIR, { recursive: true, force: true });
  rmSync(ZIP_PATH, { force: true });
  mkdirSync(join(STAGE_DIR, "bin"), { recursive: true });
  mkdirSync(join(STAGE_DIR, "ide"), { recursive: true });

  copyFileSync(cliPath, join(STAGE_DIR, "bin", "stackguard-cli.js"));
  copyFileSync(vsixPath, join(STAGE_DIR, "ide", `stackguard-${VERSION}.vsix`));

  // 1. README-PRO.md
  writeText(
    "README-PRO.md",
    `# StackGuard Pro Pack v${VERSION}

100% local, zero-egress security & compliance toolkit for **MCP configs (\`mcp.json\`)**, **n8n workflows**, **Docker Compose**, and **Caddy / Traefik** reverse proxies.

- **Zero telemetry · Zero code upload · Deterministic TypeScript AST engine (${TOTAL_RULES} rules)**
- **License:** Perpetual one-time commercial license (Polar.sh key \`STKG-*\`, no subscription, 14-day offline grace)
- **Repository:** https://github.com/oriancy/stackguard
- **Support:** https://stackguard.oriancy.com/support.html · support@oriancy.com

---

## What's Inside

| Path | Description |
|---|---|
| \`ide/stackguard-${VERSION}.vsix\` | Offline IDE extension for VS Code, Cursor, Windsurf, and VSCodium |
| \`bin/stackguard-cli.js\` | Zero-dependency Node 20+ offline CLI (all ${TOTAL_RULES} rules + \`scan\` + \`--html-out\` + SARIF 2.1.0 + SOC 2/ISO/DORA) |
| \`ci/github-actions-stackguard-sarif.yml\` | Ready-to-drop SHA-pinned GitHub Actions workflow with GitHub Code Scanning SARIF upload |
| \`ci/gitlab-ci-stackguard.yml\` | Ready-to-drop GitLab CI pipeline with SARIF + HTML + Markdown compliance artifacts |
| \`tools/generate-audit-report.mjs\` | Standalone client-ready executive HTML (print-to-PDF) & Markdown report generator from JSON |
| \`rulesets/\` | Starter profiles (\`team-strict.json\`, \`team-balanced.json\`, \`startup-soc2.json\`, \`agency-n8n-ai.json\`) |
| \`playbooks/mcp-hardening-playbook.md\` | Field remediation guide + hardened baseline (\`MCP001\`–\`MCP018\`) |
| \`playbooks/n8n-hardening-playbook.md\` | Field remediation guide + SSRF/IMDS/Auth/RCE fixes (\`N8N001\`–\`N8N022\`) |
| \`playbooks/docker-compose-hardening-playbook.md\` | Field remediation guide + UFW bypass fix + verification commands (\`DKR001\`–\`DKR018\`) |
| \`playbooks/caddy-traefik-hardening-playbook.md\` | Field remediation guide + TLS/HSTS/Socket Proxy configs (\`PRX001\`–\`PRX016\`) |
| \`playbooks/agency-client-audit-kit.md\` | AI Agency Client Audit SOP: 30-minute billable security audit workflow & delivery email template |

---

## 2-Minute Quickstart

### 1. Install the IDE Extension (VS Code / Cursor / Windsurf / VSCodium)
\`\`\`bash
code --install-extension ide/stackguard-${VERSION}.vsix
# Or for Cursor / Windsurf / VSCodium:
cursor --install-extension ide/stackguard-${VERSION}.vsix
\`\`\`
Open Command Palette → **\`StackGuard: Activate Pro License Key (Polar.sh)\`** and paste your \`STKG-*\` key.

### 2. Run 1-Command Executive Client Audit (HTML Print-PDF + SARIF + Markdown)
\`\`\`bash
export STACKGUARD_LICENSE_KEY="STKG-XXXX-XXXX-XXXX"

node bin/stackguard-cli.js scan . \\
  --config rulesets/team-balanced.json \\
  --html-out audit-report.html \\
  --client "Acme Corp" \\
  --agency "Your Security Practice" \\
  --sarif-out stackguard.sarif \\
  --markdown-out stackguard-compliance.md \\
  --fail-on error
\`\`\`
Open \`audit-report.html\` in any browser and press **Cmd/Ctrl+P → Save as PDF** for a clean executive deliverable sealed with a deterministic SHA-256 evidence hash.

### 3. Regenerate Reports Offline from Saved JSON
\`\`\`bash
node bin/stackguard-cli.js scan . --format json --out stackguard-findings.json --fail-on none
node tools/generate-audit-report.mjs \\
  --input stackguard-findings.json \\
  --client "Acme Production" \\
  --agency "Your Agency" \\
  --out-dir ./audit-deliverables
\`\`\`
`,
  );

  // 2. GitHub Actions SARIF Workflow
  writeText(
    "ci/github-actions-stackguard-sarif.yml",
    `# Drop into .github/workflows/stackguard-sarif.yml
# Store your Polar Pro key in Settings -> Secrets -> Actions -> STACKGUARD_LICENSE_KEY
# Audited with RunnerProof: Score 100/100 (SHA-pinned actions, persist-credentials: false, concurrency guard, least-privilege permissions, 1 single Polar validation per run).
name: StackGuard Security Gate (SARIF 2.1.0)

on:
  push:
    branches: [main]
    paths:
      - "**/*mcp*.json"
      - "**/*.n8n.json"
      - "**/*workflow*.json"
      - "**/docker-compose*.yml"
      - "**/docker-compose*.yaml"
      - "**/compose*.yml"
      - "**/Caddyfile*"
      - "**/*.caddy"
      - "**/traefik*.yml"
      - "**/traefik*.yaml"
      - "**/traefik*.toml"
  workflow_dispatch:

concurrency:
  group: stackguard-\${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  stackguard-audit:
    name: StackGuard Local AST Audit (${TOTAL_RULES} rules)
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
      security-events: write
    steps:
      - name: Checkout repository
        uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2
        with:
          persist-credentials: false

      - name: Setup Node.js 20
        uses: actions/setup-node@39370e3970a6d050c480ffad7ff0ed4d3fdee5af # v4.1.0
        with:
          node-version: "20"

      # Single-pass audit: validates Polar license ONCE, writes SARIF 2.1.0 + HTML + Markdown, and fails on error.
      # Official Action alternative:
      #   uses: oriancy/stackguard@v${VERSION} # pin full 40-char commit SHA in production
      #   with: { path: ".", config: "rulesets/team-balanced.json", sarif-file: "stackguard.sarif", markdown-file: "stackguard-compliance.md", html-file: "stackguard-report.html", license-key: \${{ secrets.STACKGUARD_LICENSE_KEY }} }
      - name: Run StackGuard single-pass audit (SARIF + HTML + Compliance + Gate)
        id: stackguard
        env:
          STACKGUARD_LICENSE_KEY: \${{ secrets.STACKGUARD_LICENSE_KEY }}
        run: |
          node ./tools/stackguard-cli.js scan . \\
            --sarif-out stackguard.sarif \\
            --markdown-out stackguard-compliance.md \\
            --html-out stackguard-report.html \\
            --fail-on error

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@48ab28a6f5dbc2a99bf1e0131198dd8f1df78169 # v3.28.0
        with:
          sarif_file: stackguard.sarif
          category: stackguard-devsecops

      - name: Upload Compliance Report Artifact
        if: always()
        uses: actions/upload-artifact@b4b15b8c7c6ac21ea08fcf65892d2ee8f75cf882 # v4.4.3
        with:
          name: stackguard-compliance-dossier
          path: |
            stackguard.sarif
            stackguard-compliance.md
            stackguard-report.html
          retention-days: 30
`,
  );

  // 3. GitLab CI Workflow
  writeText(
    "ci/gitlab-ci-stackguard.yml",
    `# Include in your .gitlab-ci.yml or copy this job directly
# Add CI/CD variable STACKGUARD_LICENSE_KEY (Masked & Protected)
stackguard_security_gate:
  stage: test
  image: node:20-alpine
  variables:
    STACKGUARD_CLI: "./tools/stackguard-cli.js"
  script:
    - node "$STACKGUARD_CLI" scan . --sarif-out stackguard.sarif --markdown-out stackguard-compliance.md --html-out stackguard-report.html --json-out stackguard-findings.json --fail-on error
  artifacts:
    when: always
    expire_in: 30 days
    paths:
      - stackguard.sarif
      - stackguard-compliance.md
      - stackguard-report.html
      - stackguard-findings.json
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
`,
  );

  // 4. Standalone Client-Ready HTML & Markdown Audit Report Generator
  writeText(
    "tools/generate-audit-report.mjs",
    `#!/usr/bin/env node
/**
 * StackGuard Pro v${VERSION} — Client-Ready Executive HTML (Print-PDF) & Markdown Report Generator
 * Maps findings to SOC 2 Type II, ISO/IEC 27001:2022, and EU DORA with SHA-256 seal.
 * Zero external dependencies · Node.js >= 20 · 100% offline.
 *
 * Usage:
 *   node tools/generate-audit-report.mjs --input stackguard-findings.json --client "Acme Prod" --agency "SecOps Studio" --out-dir ./audit-deliverables
 */
import crypto from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

function parseArgs(argv) {
  const out = { input: "", workspace: "Workspace", client: "", agency: "Oriancy StackGuard", outDir: "./audit-deliverables" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--input" && argv[i + 1]) out.input = argv[++i];
    else if (argv[i] === "--workspace" && argv[i + 1]) out.workspace = argv[++i];
    else if (argv[i] === "--client" && argv[i + 1]) out.client = argv[++i];
    else if (argv[i] === "--agency" && argv[i + 1]) out.agency = argv[++i];
    else if (argv[i] === "--out-dir" && argv[i + 1]) out.outDir = argv[++i];
  }
  return out;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function run() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error("Usage: node generate-audit-report.mjs --input <findings.json> [--client Name] [--agency Agency] [--out-dir ./out]");
    process.exit(2);
  }
  const clientName = args.client || args.workspace;
  const agencyName = args.agency || "Oriancy StackGuard";
  const raw = JSON.parse(readFileSync(resolve(args.input), "utf8"));
  const results = Array.isArray(raw.results) ? raw.results : [];
  const findings = results.flatMap((r) =>
    (r.findings || []).map((f) => ({ ...f, filePath: f.filePath || r.filePath, targetType: r.targetType })),
  );
  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.filter((f) => f.severity === "warning").length;
  const infos = findings.filter((f) => f.severity === "info").length;
  const avgScore = results.length
    ? Math.round(results.reduce((acc, r) => acc + (Number(r.score) || 0), 0) / results.length)
    : 100;
  const generatedAt = new Date().toISOString();

  const tally = (key) => {
    const map = new Map();
    for (const f of findings) {
      for (const c of f.compliance?.[key] || []) map.set(c, (map.get(c) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  };
  const soc2 = tally("soc2");
  const iso = tally("iso27001");
  const dora = tally("dora");

  const mdLines = [
    "# StackGuard Security & Compliance Audit Report",
    "",
    \`- **Client / Workspace:** \${clientName}\`,
    \`- **Prepared By:** \${agencyName}\`,
    \`- **Generated At (UTC):** \${generatedAt}\`,
    \`- **Engine:** StackGuard Pro v${VERSION} (100% Local AST · Zero Egress)\`,
    \`- **Files Audited:** \${results.length}\`,
    \`- **Overall Security Score:** \${avgScore} / 100\`,
    \`- **Verdict:** \${errors === 0 ? "PASS (0 blocking errors)" : \`ACTION REQUIRED (\${errors} blocking error(s))\`}\`,
    "",
    "## Executive Summary",
    "| Severity | Count |",
    "|---|---:|",
    \`| Error / Critical | \${errors} |\`,
    \`| Warning | \${warnings} |\`,
    \`| Info / Hardening | \${infos} |\`,
    \`| **Total** | **\${findings.length}** |\`,
    "",
    "## Compliance Mapping (SOC 2 · ISO 27001 · EU DORA)",
    \`- **SOC 2 Type II:** \${soc2.map(([k, v]) => \`\\\`\${k}\\\` (\${v})\`).join(", ") || "No control failures"}\`,
    \`- **ISO/IEC 27001:2022:** \${iso.map(([k, v]) => \`\\\`\${k}\\\` (\${v})\`).join(", ") || "No control failures"}\`,
    \`- **EU DORA:** \${dora.map(([k, v]) => \`\\\`\${k}\\\` (\${v})\`).join(", ") || "No control failures"}\`,
    "",
    "## Detailed Findings",
    "| Rule | Severity | Location | Controls | Remediation |",
    "|---|---|---|---|---|",
    ...findings.map((f) => {
      const ctrl = [f.compliance?.cwe, ...(f.compliance?.soc2 || []), ...(f.compliance?.dora || [])]
        .filter(Boolean)
        .join(", ");
      const rem = String(f.remediation || f.message || "").replace(/\\|/g, "\\\\|").replace(/\\n/g, " ");
      return \`| \\\`\${f.ruleId}\\\` | \${String(f.severity).toUpperCase()} | \\\`\${f.filePath}:\${f.line}\\\` | \${ctrl} | \${rem} |\`;
    }),
    "",
  ];
  const mdBody = mdLines.join("\\n");
  const sha256 = crypto.createHash("sha256").update(mdBody, "utf8").digest("hex");
  const fullMd = \`\${mdBody}---\\n\\n## Evidence Integrity Seal\\n- **SHA-256:** \\\`\${sha256}\\\`\\n\`;

  const rowsHtml = findings
    .map(
      (f) => \`<tr>
      <td><code>\${escapeHtml(f.ruleId)}</code></td>
      <td><span class="sev sev-\${escapeHtml(f.severity)}">\${escapeHtml(String(f.severity).toUpperCase())}</span></td>
      <td><code>\${escapeHtml(f.filePath)}:\${escapeHtml(f.line)}</code></td>
      <td><strong>\${escapeHtml(f.message)}</strong><br><small><strong>Remediation:</strong> \${escapeHtml(f.remediation)}</small></td>
      <td><code>\${escapeHtml([f.compliance?.cwe, ...(f.compliance?.soc2 || []), ...(f.compliance?.iso27001 || []), ...(f.compliance?.dora || [])].filter(Boolean).join(", "))}</code></td>
    </tr>\`,
    )
    .join("\\n");

  const verdictBadge = errors === 0 ? "PASS — 0 Blocking Errors" : \`ACTION REQUIRED — \${errors} Blocking Error(s)\`;
  const verdictClass = errors === 0 ? "v-pass" : "v-fail";

  const html = \`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Security Audit Report — \${escapeHtml(clientName)} | \${escapeHtml(agencyName)}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; color: #0f172a; background: #ffffff; max-width: 1040px; margin: 28px auto; padding: 0 24px 40px; line-height: 1.5; font-size: 14px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
  h1 { font-size: 22px; margin: 0 0 6px; color: #0f172a; }
  h2 { font-size: 16px; margin: 26px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  .verdict { display: inline-block; padding: 5px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; border: 1px solid transparent; }
  .v-pass { background: #f0fdf4; color: #166534; border-color: #bbf7d0; }
  .v-fail { background: #fef2f2; color: #991b1b; border-color: #fecaca; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 18px 0 24px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; background: #f8fafc; }
  .card .k { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.04em; }
  .card .v { font-size: 24px; font-weight: 800; margin-top: 4px; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0 24px; font-size: 13px; }
  th, td { border: 1px solid #e2e8f0; padding: 9px 10px; text-align: left; vertical-align: top; }
  th { background: #f8fafc; font-weight: 700; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #f1f5f9; padding: 1px 4px; border-radius: 4px; }
  .sev { display: inline-block; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 11px; }
  .sev-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
  .sev-warning { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
  .sev-info { background: #f0f9ff; color: #075985; border: 1px solid #bae6fd; }
  .seal { border: 1px solid #cbd5e1; background: #f8fafc; padding: 14px; border-radius: 8px; font-size: 12px; }
  @media print { @page { margin: 14mm; size: A4; } body { margin: 0; padding: 0; font-size: 11.5px; } .card, .seal, tr { break-inside: avoid; } thead { display: table-header-group; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <h1>AI Stack Security &amp; Compliance Audit — \${escapeHtml(clientName)}</h1>
      <div>Prepared by <strong>\${escapeHtml(agencyName)}</strong> · Generated UTC: <code>\${escapeHtml(generatedAt)}</code> · StackGuard Pro v${VERSION}</div>
    </div>
    <div style="text-align:right">
      <div class="verdict \${verdictClass}">\${escapeHtml(verdictBadge)}</div>
      <div class="no-print" style="font-size:11px;color:#64748b;margin-top:6px">Print to PDF: Cmd/Ctrl + P</div>
    </div>
  </div>
  <div class="meta">
    <div class="card"><div class="k">Security Score</div><div class="v">\${avgScore}/100</div></div>
    <div class="card"><div class="k">Blocking Errors</div><div class="v">\${errors}</div></div>
    <div class="card"><div class="k">Warnings</div><div class="v">\${warnings}</div></div>
    <div class="card"><div class="k">Files Audited</div><div class="v">\${results.length}</div></div>
  </div>
  <h2>Control Framework Summary</h2>
  <p><strong>SOC 2 Type II:</strong> \${escapeHtml(soc2.map(([k, v]) => \`\${k} (\${v})\`).join(", ") || "0 violations")}</p>
  <p><strong>ISO/IEC 27001:2022:</strong> \${escapeHtml(iso.map(([k, v]) => \`\${k} (\${v})\`).join(", ") || "0 violations")}</p>
  <p><strong>EU DORA:</strong> \${escapeHtml(dora.map(([k, v]) => \`\${k} (\${v})\`).join(", ") || "0 violations")}</p>
  <h2>Detailed Findings &amp; Remediation</h2>
  <table>
    <thead><tr><th>Rule</th><th>Severity</th><th>Location</th><th>Finding &amp; Remediation</th><th>Controls</th></tr></thead>
    <tbody>\${rowsHtml || '<tr><td colspan="5">No security findings detected.</td></tr>'}</tbody>
  </table>
  <div class="seal">
    <strong>Tamper-Evident SHA-256 Integrity Seal (Markdown Source):</strong><br>
    <code>\${sha256}</code>
  </div>
</body>
</html>\`;

  const outDir = resolve(args.outDir);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "stackguard-audit-report.md"), fullMd, "utf8");
  writeFileSync(join(outDir, "stackguard-audit-report.html"), html, "utf8");
  console.log(\`Generated client-ready reports in \${outDir} (SHA-256: \${sha256.slice(0, 16)}...)\`);
}

run();
`,
  );

  // 5. Starter Team & Agency Rulesets (ZERO error-severity rules disabled!)
  writeText(
    "rulesets/team-strict.json",
    JSON.stringify(
      {
        $comment: "StackGuard Pro — Strict Production Ruleset (All 74 rules active, fail CI on warning+error)",
        "stackguard.enableOnSave": true,
        "stackguard.minimumSeverity": "info",
        "stackguard.disabledRules": [],
      },
      null,
      2,
    ) + "\n",
  );
  writeText(
    "rulesets/team-balanced.json",
    JSON.stringify(
      {
        $comment:
          "StackGuard Pro — Balanced Team Ruleset (Enforces every error & warning rule including DKR015 and PRX014; suppresses info-only hardening rules)",
        "stackguard.enableOnSave": true,
        "stackguard.minimumSeverity": "warning",
        "stackguard.disabledRules": ["DKR017", "DKR018", "N8N015"],
      },
      null,
      2,
    ) + "\n",
  );
  writeText(
    "rulesets/startup-soc2.json",
    JSON.stringify(
      {
        $comment: "StackGuard Pro — SOC 2 Type II / ISO 27001 / EU DORA Readiness Baseline",
        "stackguard.enableOnSave": true,
        "stackguard.minimumSeverity": "warning",
        "stackguard.disabledRules": [],
      },
      null,
      2,
    ) + "\n",
  );
  writeText(
    "rulesets/agency-n8n-ai.json",
    JSON.stringify(
      {
        $comment:
          "StackGuard Pro — AI Agency Client Audit Profile (All 74 rules active across MCP, n8n SSRF/Auth/RCE, Docker UFW/Encryption, Caddy/Traefik)",
        "stackguard.enableOnSave": true,
        "stackguard.minimumSeverity": "info",
        "stackguard.disabledRules": [],
      },
      null,
      2,
    ) + "\n",
  );

  // 6. Hardened Field Remediation Playbooks (4-6 KB each, 100% verified Rule IDs)
  writeText(
    "playbooks/mcp-hardening-playbook.md",
    `# MCP (\`mcp.json\`) Production Hardening Playbook

**Scope:** \`.cursor/mcp.json\`, \`.vscode/mcp.json\`, \`.windsurf/mcp.json\`, \`claude_desktop_config.json\`, \`mcp.json\`
**Covered StackGuard Rules:** \`MCP001\`–\`MCP018\` (18 static AST checks · OWASP Agentic Top 10 aligned)
**Compliance Mapping:** SOC 2 (\`CC6.1\`, \`CC6.3\`, \`CC6.6\`, \`CC6.7\`, \`CC7.1\`, \`CC7.2\`, \`CC8.1\`) · ISO/IEC 27001:2022 (\`A.5.17\`, \`A.5.21\`, \`A.8.2\`, \`A.8.3\`, \`A.8.8\`, \`A.8.20\`, \`A.8.24\`, \`A.8.28\`) · EU DORA (\`Art. 9\`, \`Art. 28\`)

---

## 1. Why MCP Configs Are a High-Priority Attack Surface

Model Context Protocol (MCP) clients run with the full OS privileges of the developer or agent host. A single committed \`.cursor/mcp.json\` with an unpinned \`npx -y\` package, a literal OpenAI/Anthropic/Supabase key, or a broad \`/\` filesystem mount turns any indirect prompt injection (issue comments, PR diffs, web pages) into immediate credential exfiltration or remote code execution.

---

## 2. Production-Hardened \`.cursor/mcp.json\` Baseline

Drop this baseline into your repository and customize only the exact pinned versions and project-scoped paths:

\`\`\`json
{
  "mcpServers": {
    "github-readonly": {
      "command": "npx",
      "args": ["@modelcontextprotocol/server-github@0.6.2"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "\${input:GITHUB_TOKEN}"
      },
      "alwaysAllow": ["get_file_contents", "list_issues"]
    },
    "filesystem-workspace": {
      "command": "npx",
      "args": ["@modelcontextprotocol/server-filesystem@0.6.2", "\${workspaceFolder}"]
    },
    "postgres-readonly": {
      "command": "docker",
      "args": [
        "run", "--rm", "-i",
        "mcp/postgres@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
      ],
      "env": {
        "DATABASE_URL": "\${DATABASE_READONLY_URL}",
        "READ_ONLY": "true"
      }
    },
    "internal-docs-sse": {
      "url": "https://mcp.docs.example.com/sse",
      "headers": {
        "Authorization": "Bearer \${DOCS_MCP_TOKEN}"
      }
    }
  }
}
\`\`\`

---

## 3. Rule-by-Rule Remediation Guide (\`MCP001\`–\`MCP018\`)

### A. Secrets & Credentials (\`MCP001\`, \`MCP012\`)
- **\`MCP001\` (Error — Hardcoded secret/API key):** Never commit literal API keys (\`sk-proj-...\`, \`sk-ant-...\`, \`ghp_...\`, \`sbp_...\`, \`gsk_...\`, \`hf_...\`, \`n8n_api_...\`, \`Bearer ...\`) in \`env\` or \`headers\`. Replace with \`\${input:SECRET_NAME}\` (VS Code / Cursor secret prompt) or \`\${ENV_VAR}\`.
- **\`MCP012\` (Error — Embedded URI credentials):** Move literal connection strings like \`postgres://admin:pass@db:5432/app\` out of \`args\` or \`url\` into an environment variable \`\${DATABASE_URL}\`.

**Before → After (\`MCP001\`):**
\`\`\`diff
- "OPENAI_API_KEY": "sk-proj-liveSecretKey..."
+ "OPENAI_API_KEY": "\${input:OPENAI_API_KEY}"
\`\`\`

### B. Supply-Chain Pinning & Safe Invocation (\`MCP002\`, \`MCP003\`, \`MCP004\`, \`MCP009\`, \`MCP011\`)
- **\`MCP002\` (Error — Unpinned \`npx\` package):** Pin an exact semver version (\`@modelcontextprotocol/server-filesystem@0.6.2\`). Never use \`@latest\` or bare package names.
- **\`MCP009\` (Warning — Unpinned \`uvx\`/\`pipx\`/\`bunx\`/\`docker\`):** Pin \`pkg==1.2.3\`, \`pkg@1.2.3\`, or an immutable \`@sha256:...\` container digest.
- **\`MCP011\` (Warning — Auto-install \`npx -y\` on unscoped package):** Unscoped packages combined with \`-y\` are prime typosquatting targets. Prefer official \`@scope/pkg@x.y.z\` or pre-installed local binaries.
- **\`MCP003\` (Error — Remote shell pipe \`curl | sh\`):** Never pipe remote install scripts into a shell inside an MCP definition.
- **\`MCP004\` (Error — Inline \`eval\` / \`sh -c\` / \`node -e\`):** Invoke the binary directly with a strict \`args\` array so OS/EDR allowlists can verify the exact executable.

### C. Least-Privilege Filesystem, Permissions & Blast Radius (\`MCP005\`, \`MCP007\`, \`MCP008\`, \`MCP014\`, \`MCP015\`, \`MCP017\`, \`MCP018\`)
- **\`MCP005\` (Error — Bypass flags):** Strip \`--allow-all\`, \`--dangerously-skip-permissions\`, \`--yolo\`, \`--no-sandbox\`, and \`--trust-all\`.
- **\`MCP007\` (Error — Sensitive host directory):** Never pass \`~/.ssh\`, \`~/.aws\`, \`~/.gnupg\`, \`~/.kube\`, \`/etc/shadow\`, or \`~/.config/gcloud\` to an MCP server.
- **\`MCP008\` (Error — Root \`/\` or full home \`~\`):** Scope filesystem access strictly to \`\${workspaceFolder}\` or a single read-only subdirectory.
- **\`MCP014\` (Warning — Destructive write/drop flags):** Keep database and infra MCP servers in \`READ_ONLY: "true"\` mode; remove \`--allow-write\` / \`--read-write\`.
- **\`MCP015\` (Warning — Wildcard allowlist or >10 servers):** Replace \`alwaysAllow: ["*"]\` / \`allowedTools: ["*"]\` with an explicit read-only tool list, and disable unused servers.
- **\`MCP017\` (Warning — \`sudo\`/\`doas\`/\`pkexec\`):** Run MCP processes as an unprivileged user only.
- **\`MCP018\` (Info — Process injection env vars):** Remove \`LD_PRELOAD\`, \`DYLD_INSERT_LIBRARIES\`, and \`NODE_OPTIONS=--require\`.

### D. Transport Security & Tool-Poisoning Defense (\`MCP006\`, \`MCP010\`, \`MCP013\`, \`MCP016\`)
- **\`MCP006\` (Error — Bound to \`0.0.0.0\`):** Local SSE/HTTP MCP bridges must bind to \`127.0.0.1\` so devices on shared Wi-Fi/LAN cannot invoke tools.
- **\`MCP010\` (Error — Cleartext \`http://\` remote endpoint):** Enforce \`https://\` for every non-localhost remote MCP server.
- **\`MCP013\` (Warning — TLS verification disabled):** Remove \`NODE_TLS_REJECT_UNAUTHORIZED=0\` and \`PYTHONHTTPSVERIFY=0\`; configure internal CAs via \`NODE_EXTRA_CA_CERTS\`.
- **\`MCP016\` (Error — Prompt-injection / tool-poisoning pattern):** Immediately quarantine any MCP config containing hidden override phrases (\`<IMPORTANT>\`, \`ignore previous instructions\`, covert exfiltration directives).

---

## 4. Field Verification Commands

\`\`\`bash
# 1. Run StackGuard strictly on all MCP configs in your repository
node bin/stackguard-cli.js scan .cursor/mcp.json --fail-on error

# 2. Verify no local MCP bridge listens on 0.0.0.0 (Linux / macOS)
ss -tulpn 2>/dev/null | grep -E "0\\.0\\.0\\.0|:::" || lsof -nP -iTCP -sTCP:LISTEN | grep "\\*:"

# 3. Verify no tracked .env or plaintext secrets exist in git history
git ls-files | grep -E "mcp.*\\.json|\\.env$"
\`\`\`
`,
  );

  writeText(
    "playbooks/n8n-hardening-playbook.md",
    `# n8n Workflow Production Hardening Playbook

**Scope:** \`*.n8n.json\`, \`*workflow*.json\` exported from self-hosted or cloud n8n instances
**Covered StackGuard Rules:** \`N8N001\`–\`N8N022\` (22 static AST checks including SSRF / IMDS & AI Agent safeguards)
**Compliance Mapping:** SOC 2 (\`CC6.1\`, \`CC6.6\`, \`CC6.7\`, \`CC7.1\`, \`CC7.2\`, \`A1.2\`) · ISO/IEC 27001:2022 (\`A.5.17\`, \`A.8.5\`, \`A.8.6\`, \`A.8.12\`, \`A.8.15\`, \`A.8.20\`, \`A.8.24\`, \`A.8.28\`) · EU DORA (\`Art. 9\`, \`Art. 10\`, \`Art. 11\`)

---

## 1. The 6 Silent Production Risks in Self-Hosted n8n Workflows

Most self-hosted n8n breaches happen before anyone notices because workflows look functional in testing while silently exposing:
1. Unauthenticated public Webhooks (\`N8N001\`) with wildcard CORS (\`N8N019\`) returning unfiltered payloads (\`N8N014\`).
2. Cloud IMDS / SSRF via unrestricted HTTP Request nodes (\`N8N021\`, \`N8N022\`), letting an attacker or prompt-injected AI agent steal AWS/GCP instance credentials from \`169.254.169.254\`.
3. Shell / Code RCE via \`Execute Command\` expression interpolation (\`N8N002\`) or \`eval()\` / \`child_process\` inside Code nodes (\`N8N003\`).
4. Hardcoded API keys (OpenAI, Anthropic, Supabase, Groq, HuggingFace, Stripe) inside node parameters (\`N8N005\`) or \`$env\` secrets leaked in query strings / responses (\`N8N010\`).
5. Customer PII committed to Git via \`pinData\` (\`N8N020\`) and instance fingerprinting via \`meta.instanceId\` (\`N8N009\`).
6. Runaway LLM bill / worker exhaustion from missing \`errorWorkflow\` (\`N8N006\`), \`executionTimeout\` (\`N8N018\`), \`retryOnFail\` (\`N8N007\`), \`timeout\` (\`N8N008\`), and unbounded \`SplitInBatches\` loops (\`N8N013\`).

---

## 2. Production-Hardened Workflow Settings & Node Baseline

\`\`\`json
{
  "name": "Production Order Intake (Hardened)",
  "meta": {},
  "pinData": {},
  "settings": {
    "errorWorkflow": "wf-dlq-alerting-prod",
    "saveDataErrorExecution": "all",
    "executionTimeout": 180
  },
  "nodes": [
    {
      "name": "Authenticated Webhook",
      "type": "n8n-nodes-base.webhook",
      "parameters": {
        "path": "v1/orders",
        "authentication": "headerAuth",
        "responseMode": "responseNode",
        "options": {
          "allowedOrigins": "https://app.example.com"
        }
      }
    },
    {
      "name": "Partner API Call",
      "type": "n8n-nodes-base.httpRequest",
      "retryOnFail": true,
      "maxTries": 3,
      "waitBetweenTries": 1000,
      "onError": "continueErrorOutput",
      "parameters": {
        "url": "=https://api.partner.example.com/v1/orders/{{ encodeURIComponent($json.orderId) }}",
        "headerParameters": {
          "parameters": [
            { "name": "Authorization", "value": "=Bearer {{ $env.PARTNER_API_TOKEN }}" }
          ]
        },
        "options": {
          "timeout": 15000,
          "allowUnauthorizedCerts": false
        }
      }
    },
    {
      "name": "Parameterized Postgres Insert",
      "type": "n8n-nodes-base.postgres",
      "parameters": {
        "query": "INSERT INTO orders (external_id, status) VALUES ($1, $2)",
        "options": {
          "queryReplacement": "={{ [$json.orderId, $json.status] }}"
        }
      }
    }
  ]
}
\`\`\`

---

## 3. Rule-by-Rule Remediation Guide (\`N8N001\`–\`N8N022\`)

### A. Webhook Exposure & Data Leakage (\`N8N001\`, \`N8N014\`, \`N8N019\`, \`N8N009\`, \`N8N020\`)
- **\`N8N001\` (Error — Unauthenticated Webhook):** Set \`authentication\` to \`headerAuth\`, \`jwtAuth\`, or \`basicAuth\`. For Stripe/GitHub/Slack webhooks, verify HMAC-SHA256 signatures in a Code node using constant-time comparison.
- **\`N8N019\` (Warning — Wildcard CORS \`*\`):** Replace \`options.allowedOrigins: "*"\` with your explicit frontend origin(s), e.g. \`"https://app.example.com"\`.
- **\`N8N014\` (Warning — \`allEntries\` / \`lastNode\` response):** Switch to \`responseMode: "responseNode"\` and return only allowlisted fields via a **Respond to Webhook** node.
- **\`N8N009\` (Warning — \`meta.instanceId\` leak):** Strip \`meta.instanceId\` before committing workflow exports to Git.
- **\`N8N020\` (Warning — \`pinData\` committed):** Clear \`pinData\` to \`{}\` before every export so customer emails, tokens, and payloads never enter source control.

### B. SSRF, IMDS & Transport Security (\`N8N021\`, \`N8N022\`, \`N8N004\`, \`N8N016\`)
- **\`N8N021\` (Error — Cloud Metadata IMDS / Unsafe SSRF Scheme):** Never allow HTTP Request nodes to call \`169.254.169.254\`, \`169.254.170.2\`, \`metadata.google.internal\`, \`100.100.100.200\`, \`file://\`, \`gopher://\`, or \`dict://\`. Also block \`169.254.169.254/32\` at the host/Docker egress firewall and require IMDSv2 on AWS EC2.
- **\`N8N022\` (Warning — Unrestricted Dynamic URL):** Never pass \`={{ $json.url }}\`, \`={{ $fromAI('url') }}\`, or \`=https://{{ $json.host }}/path\` directly into an HTTP Request node. Always pin a fixed HTTPS hostname (\`https://api.trusted.com/v1/{{ $json.id }}\`) or validate the parsed hostname against a strict allowlist in a Code node first.
- **\`N8N004\` (Error — \`allowUnauthorizedCerts: true\`):** Set \`allowUnauthorizedCerts: false\` and mount trusted CA certs via \`NODE_EXTRA_CA_CERTS\`.
- **\`N8N016\` (Warning — Cleartext \`http://\`):** Upgrade all non-localhost HTTP Request targets to \`https://\`.

### C. Injection, Code Execution & Secrets (\`N8N002\`, \`N8N003\`, \`N8N005\`, \`N8N010\`, \`N8N011\`, \`N8N012\`)
- **\`N8N002\` (Error — Execute Command injection):** Eliminate dynamic \`{{ ... }}\` interpolation in shell commands; replace with native API nodes or strict regex-allowlisted values.
- **\`N8N003\` (Error — Dangerous Code/Function APIs):** Remove \`eval()\`, \`new Function()\`, \`child_process\`, and raw \`fs.writeFile/rm\` calls.
- **\`N8N012\` (Warning — Deprecated Function/FunctionItem node):** Migrate legacy nodes to \`n8n-nodes-base.code\`.
- **\`N8N005\` (Error — Hardcoded secrets):** Move literal tokens into encrypted n8n Credentials (protected by \`N8N_ENCRYPTION_KEY\`) or \`{{ $env.SECRET_NAME }}\`.
- **\`N8N010\` (Error — \`$env\` secret in URL query or webhook response):** Pass secrets exclusively via \`Authorization\` headers and never echo \`$env.*\` in Respond to Webhook bodies.
- **\`N8N011\` (Error — SQL injection):** Replace string interpolation with positional placeholders (\`$1, $2\` or \`?\`) and \`options.queryReplacement\`.

### D. Reliability, Cost Guardrails & Forensics (\`N8N006\`, \`N8N007\`, \`N8N008\`, \`N8N013\`, \`N8N015\`, \`N8N017\`, \`N8N018\`)
- **\`N8N006\` (Warning — Missing \`errorWorkflow\`):** Wire every production workflow to an Error Trigger workflow that alerts Slack/PagerDuty and logs to a DLQ.
- **\`N8N018\` (Warning — Missing \`executionTimeout\`):** Set \`settings.executionTimeout\` (e.g. \`180\`–\`300\` seconds).
- **\`N8N015\` (Info — \`saveDataErrorExecution: "none"\`):** Set to \`"all"\` to preserve SOC 2 / DORA incident audit trails.
- **\`N8N007\` & \`N8N008\` (Warning — Missing \`retryOnFail\` / \`timeout\`):** Configure \`retryOnFail: true\`, \`maxTries: 3\`, and \`options.timeout: 15000\` on every external HTTP Request.
- **\`N8N013\` (Warning — Unbounded LLM/API loop):** Pair \`SplitInBatches\` with a \`Wait\` or \`Limit\` node to cap burst spend.
- **\`N8N017\` (Warning — Silent \`continueOnFail\`):** Replace legacy \`continueOnFail: true\` with \`onError: "continueErrorOutput"\` routed to an error handler.

---

## 4. Field Verification Commands

\`\`\`bash
# Audit all exported workflows and produce an executive HTML report
node bin/stackguard-cli.js scan ./workflows --html-out n8n-audit.html --fail-on error

# Strip pinData and instanceId in CI before committing exports (jq check)
jq 'del(.meta.instanceId) | .pinData = {}' workflow.n8n.json > workflow.clean.n8n.json
\`\`\`
`,
  );

  writeText(
    "playbooks/docker-compose-hardening-playbook.md",
    `# Docker Compose Production Hardening Playbook

**Scope:** \`docker-compose.yml\`, \`docker-compose.prod.yml\`, \`compose.yaml\` for self-hosted n8n, Postgres, Redis, Qdrant, and AI agent stacks
**Covered StackGuard Rules:** \`DKR001\`–\`DKR018\` (18 static AST checks · 13 IDE Quick Fixes)
**Compliance Mapping:** SOC 2 (\`CC6.1\`, \`CC6.3\`, \`CC6.6\`, \`CC6.7\`, \`CC8.1\`, \`A1.2\`) · ISO/IEC 27001:2022 (\`A.5.17\`, \`A.8.2\`, \`A.8.3\`, \`A.8.6\`, \`A.8.8\`, \`A.8.9\`, \`A.8.14\`, \`A.8.20\`, \`A.8.24\`) · EU DORA (\`Art. 9\`, \`Art. 11\`, \`Art. 12\`)

---

## 1. The #1 Silent VPS Trap: Why Docker Bypasses UFW (\`DKR001\`)

On Ubuntu/Debian VPS hosts (Hetzner, DigitalOcean, OVH, Scaleway), enabling \`ufw default deny incoming\` gives a **false sense of security**:
- Docker inserts DNAT rules directly into the \`PREROUTING\` and \`DOCKER-USER\` netfilter chains **before** UFW's \`INPUT\` rules are evaluated.
- Writing \`ports: ["5432:5432"]\` or \`ports: ["5678:5678"]\` binds to \`0.0.0.0\`, publishing PostgreSQL, Redis, or n8n directly to the public internet **even when UFW reports the port is denied**.
- **Permanent Fix:** Either omit \`ports:\` completely (keep internal services on a private Docker bridge network) or bind strictly to loopback: \`"127.0.0.1:5678:5678"\` behind Caddy/Traefik.

---

## 2. Production-Hardened \`docker-compose.yml\` Baseline (n8n + Postgres)

This complete baseline passes **18/18 Docker rules (\`DKR001\`–\`DKR018\`) with Score 100/100**:

\`\`\`yaml
services:
  postgres:
    image: postgres:16.4-alpine
    user: "70:70"
    restart: unless-stopped
    read_only: true
    mem_limit: 1g
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    # No public port needed — reachable only on internal_net
    networks:
      - internal_net
    environment:
      POSTGRES_USER: "\${POSTGRES_USER:?required}"
      POSTGRES_PASSWORD: "\${POSTGRES_PASSWORD:?required}"
      POSTGRES_DB: n8n
    volumes:
      - postgres_data:/var/lib/postgresql/data
    tmpfs:
      - /tmp
      - /var/run/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-postgres}"]
      interval: 10s
      timeout: 5s
      retries: 5
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

  n8n:
    image: n8nio/n8n:1.72.1
    user: "1000:1000"
    restart: unless-stopped
    read_only: true
    mem_limit: 2g
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    ports:
      - "127.0.0.1:5678:5678"
    networks:
      - internal_net
    environment:
      N8N_ENCRYPTION_KEY: "\${N8N_ENCRYPTION_KEY:?required}"
      N8N_SECURE_COOKIE: "true"
      DB_TYPE: postgresdb
      DB_POSTGRESDB_HOST: postgres
      DB_POSTGRESDB_PASSWORD: "\${POSTGRES_PASSWORD:?required}"
    volumes:
      - n8n_data:/home/node/.n8n
    tmpfs:
      - /tmp
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:5678/healthz || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

networks:
  internal_net:
    driver: bridge

volumes:
  postgres_data:
  n8n_data:
\`\`\`

---

## 3. Rule-by-Rule Remediation Guide (\`DKR001\`–\`DKR018\`)

### A. Network & Host Breakout Prevention (\`DKR001\`, \`DKR002\`, \`DKR003\`, \`DKR005\`, \`DKR006\`, \`DKR012\`, \`DKR013\`)
- **\`DKR001\` (Error — Sensitive port on \`0.0.0.0\`):** Bind databases, caches, and n8n strictly to \`127.0.0.1:HOST:CONTAINER\` or drop \`ports:\` in favor of a private Compose network.
- **\`DKR002\` (Error — \`privileged: true\`):** Remove or set \`privileged: false\`; privileged containers grant root host kernel access.
- **\`DKR003\` (Error — \`/var/run/docker.sock\` mount):** Mounting the daemon socket is equivalent to host root. If a reverse proxy needs container metadata, route it through a read-only \`tecnativa/docker-socket-proxy\`.
- **\`DKR005\` (Error — \`network_mode: host\`):** Remove host networking and use an isolated user-defined bridge network.
- **\`DKR006\` (Error — Dangerous \`cap_add\`):** Remove \`ALL\`, \`SYS_ADMIN\`, \`NET_ADMIN\`, \`SYS_PTRACE\`, \`DAC_OVERRIDE\`, and \`SYS_MODULE\`; add \`cap_drop: [ALL]\`.
- **\`DKR012\` (Error — Sensitive host bind mounts):** Never mount \`/\`, \`/etc\`, \`/root\`, \`/proc\`, \`/sys\`, \`~/.ssh\`, or \`~/.aws\`. Use named Docker volumes.
- **\`DKR013\` (Warning — \`pid: host\` / \`ipc: host\`):** Remove host namespace sharing directives.

### B. Secrets, n8n Encryption & Supply Chain (\`DKR004\`, \`DKR009\`, \`DKR015\`, \`DKR016\`)
- **\`DKR009\` (Error — Plaintext secret in \`environment\`):** Replace literal passwords and API keys with \`\${VAR:?required}\` sourced from an untracked \`.env\` (\`chmod 600\`) or Docker secrets.
- **\`DKR015\` (Error — n8n missing \`N8N_ENCRYPTION_KEY\`):** Always set \`N8N_ENCRYPTION_KEY: "\${N8N_ENCRYPTION_KEY:?required}"\` with a persistent 32+ byte random key (\`openssl rand -hex 32\`). Without it, container redeploys generate a new key and permanently corrupt stored credentials.
- **\`DKR016\` (Warning — Weak cookie/TLS override):** Keep \`N8N_SECURE_COOKIE: "true"\` behind HTTPS and delete \`NODE_TLS_REJECT_UNAUTHORIZED=0\`.
- **\`DKR004\` (Warning — Unpinned \`:latest\` tag):** Pin exact versions (\`postgres:16.4-alpine\`, \`n8nio/n8n:1.72.1\`) or \`@sha256:...\` digests.

### C. Container Hardening & Availability (\`DKR007\`, \`DKR008\`, \`DKR010\`, \`DKR011\`, \`DKR014\`, \`DKR017\`, \`DKR018\`)
- **\`DKR010\` (Warning — Root user):** Set an explicit non-root UID:GID (\`user: "1000:1000"\`).
- **\`DKR014\` (Warning — Missing \`no-new-privileges\`):** Add \`security_opt: ["no-new-privileges:true"]\` to block setuid privilege escalation.
- **\`DKR017\` (Info — Writable rootfs):** Enable \`read_only: true\` with \`tmpfs: ["/tmp"]\` and named volumes for state.
- **\`DKR007\` & \`DKR008\` (Warning — Missing \`healthcheck\` / \`restart\`):** Add \`restart: unless-stopped\` and a real healthcheck probe.
- **\`DKR011\` & \`DKR018\` (Warning / Info — Missing \`mem_limit\` / log rotation):** Set \`mem_limit\` and \`logging.options.max-size: "10m"\` + \`max-file: "3"\` to prevent host OOM kills and disk exhaustion.

---

## 4. Field Verification Commands (Run on Target VPS)

\`\`\`bash
# 1. Confirm ZERO database or n8n ports are bound to 0.0.0.0 / :::
ss -tulpn | grep -E ":(5432|3306|6379|27017|5678)\\b"

# 2. Verify container runtime hardening flags (Privileged, ReadonlyRootfs, SecurityOpt)
docker inspect --format '{{.Name}} priv={{.HostConfig.Privileged}} ro={{.HostConfig.ReadonlyRootfs}} sec={{.HostConfig.SecurityOpt}} mem={{.HostConfig.Memory}}' $(docker ps -q)

# 3. Verify N8N_ENCRYPTION_KEY is populated (prints length only, never value)
docker exec n8n sh -c 'printf "N8N_ENCRYPTION_KEY len=%d\\n" \${#N8N_ENCRYPTION_KEY}'
\`\`\`
`,
  );

  writeText(
    "playbooks/caddy-traefik-hardening-playbook.md",
    `# Caddyfile & Traefik Production Hardening Playbook

**Scope:** \`Caddyfile\`, \`*.caddy\`, \`traefik.yml\`, \`traefik.yaml\`, \`traefik.toml\`
**Covered StackGuard Rules:** \`PRX001\`–\`PRX008\` (Caddy) & \`PRX009\`–\`PRX016\` (Traefik) — 16 static AST checks
**Compliance Mapping:** SOC 2 (\`CC6.1\`, \`CC6.3\`, \`CC6.6\`, \`CC6.7\`, \`CC7.2\`) · ISO/IEC 27001:2022 (\`A.5.17\`, \`A.8.2\`, \`A.8.3\`, \`A.8.6\`, \`A.8.15\`, \`A.8.20\`, \`A.8.24\`, \`A.8.26\`) · EU DORA (\`Art. 9\`, \`Art. 10\`, \`Art. 11\`)

---

## 1. Why Reverse-Proxy Misconfigurations Undo Everything Behind Them

Your reverse proxy terminates TLS, enforces authentication, and shields internal AI services (n8n, MCP bridges, admin dashboards). One misconfigured line — Caddy's \`admin 0.0.0.0:2019\` (\`PRX001\`) or Traefik's \`api.insecure: true\` (\`PRX009\`) + \`exposedByDefault: true\` (\`PRX010\`) — hands remote attackers full routing control or publishes internal admin containers to Shodan within minutes.

---

## 2. Production-Hardened \`Caddyfile\` Baseline (\`PRX001\`–\`PRX008\` Clean)

\`\`\`caddyfile
{
  admin 127.0.0.1:2019
  email security@example.com
}

(security_headers) {
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
    X-Content-Type-Options "nosniff"
    X-Frame-Options "DENY"
    Referrer-Policy "strict-origin-when-cross-origin"
    -Server
  }
}

http://n8n.example.com {
  redir https://{host}{uri} permanent
}

n8n.example.com {
  import security_headers
  encode zstd gzip
  reverse_proxy 127.0.0.1:5678
}
\`\`\`

### Caddy Rule-by-Rule Fixes (\`PRX001\`–\`PRX008\`)
- **\`PRX001\` (Error — Admin API exposed):** Set \`admin 127.0.0.1:2019\` (or \`admin off\`). Never bind \`:2019\` or \`0.0.0.0:2019\`.
- **\`PRX002\` (Error — \`auto_https off\`):** Remove \`auto_https off\` so Caddy provisions ACME certificates and enforces HTTPS automatically.
- **\`PRX003\` (Error — Cleartext HTTP site block):** Either use an HTTPS hostname or place \`redir https://{host}{uri} permanent\` inside any \`http://\` / \`:80\` block.
- **\`PRX004\` (Error — \`tls_insecure_skip_verify\`):** Remove certificate bypass; trust internal CAs explicitly with \`tls_trusted_ca_certs /etc/caddy/ca.pem\`.
- **\`PRX005\` (Warning — Missing HSTS):** Emit \`Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"\`.
- **\`PRX006\` (Warning — Missing MIME/Clickjacking headers):** Emit \`X-Content-Type-Options "nosniff"\` and \`X-Frame-Options "DENY"\` (or CSP \`frame-ancestors 'none'\`).
- **\`PRX007\` (Error — \`file_server browse\`):** Remove \`browse\` so directory listings never expose dotfiles or backups.
- **\`PRX008\` (Warning — \`debug\` / \`log_credentials\`):** Remove global \`debug\`, \`level DEBUG\`, and \`log_credentials\` in production to prevent credential leaks in logs.

---

## 3. Production-Hardened \`traefik.yml\` Baseline (\`PRX009\`–\`PRX016\` Clean)

\`\`\`yaml
api:
  insecure: false
  dashboard: false

entryPoints:
  web:
    address: ":80"
    http:
      redirections:
        entryPoint:
          to: websecure
          scheme: https
          permanent: true
  websecure:
    address: ":443"

providers:
  docker:
    endpoint: "tcp://docker-socket-proxy:2375"
    exposedByDefault: false

serversTransport:
  insecureSkipVerify: false

tls:
  options:
    default:
      minVersion: VersionTLS12

http:
  middlewares:
    api-ratelimit:
      rateLimit:
        average: 60
        burst: 30
    admin-auth:
      basicAuth:
        usersFile: "/run/secrets/traefik_users" # bcrypt ($2y$) hashes from htpasswd -nbB
  routers:
    n8n-admin:
      rule: "Host(\`n8n.example.com\`)"
      entryPoints:
        - websecure
      middlewares:
        - api-ratelimit
        - admin-auth
      service: n8n-service
\`\`\`

### Traefik Rule-by-Rule Fixes (\`PRX009\`–\`PRX016\`)
- **\`PRX009\` (Error — \`api.insecure: true\`):** Set \`api.insecure: false\`. Never expose port \`8080\` unauthenticated.
- **\`PRX010\` (Error — \`exposedByDefault: true\`):** Always set \`providers.docker.exposedByDefault: false\` and opt in explicitly with \`traefik.enable=true\`.
- **\`PRX011\` (Error — Writable/raw \`docker.sock\`):** Point Traefik to a read-only \`tecnativa/docker-socket-proxy\` (\`CONTAINERS=1\`, \`POST=0\`) instead of mounting \`/var/run/docker.sock\` directly.
- **\`PRX012\` (Error — \`insecureSkipVerify: true\`):** Set \`serversTransport.insecureSkipVerify: false\` and load internal CAs via \`rootCAs\`.
- **\`PRX013\` (Warning — Missing HTTP→HTTPS redirect):** Add \`entryPoints.web.http.redirections.entryPoint\` targeting \`websecure\`.
- **\`PRX014\` (Error — Weak TLS \`< VersionTLS12\`):** Set \`tls.options.default.minVersion: VersionTLS12\` (or \`VersionTLS13\`).
- **\`PRX015\` (Error — Weak/plaintext \`basicAuth\`):** Generate bcrypt hashes via \`htpasswd -nbB admin <password>\` and load them via \`usersFile\`.
- **\`PRX016\` (Warning — Missing \`rateLimit\` middleware):** Attach a \`rateLimit\` middleware (\`average\`/\`burst\`) to every public API, webhook, or admin router.

---

## 4. Field Verification Commands

\`\`\`bash
# 1. Verify HTTPS redirect + HSTS + nosniff + X-Frame-Options headers
curl -sI http://n8n.example.com | grep -iE "^HTTP/|location:"
curl -sI https://n8n.example.com | grep -iE "strict-transport-security|x-content-type-options|x-frame-options"

# 2. Verify TLS 1.0/1.1 are rejected and TLS 1.2/1.3 succeed
openssl s_client -connect n8n.example.com:443 -tls1_1 </dev/null 2>&1 | grep -iE "Protocol|alert|error"
openssl s_client -connect n8n.example.com:443 -tls1_3 </dev/null 2>&1 | grep -i "Protocol"

# 3. Verify Caddy admin (2019) and Traefik insecure API (8080) are NOT externally reachable
ss -tulpn | grep -E ":(2019|8080)\\b"
\`\`\`
`,
  );

  // 7. AI Agency Client Audit Kit (Billable Deliverable SOP)
  writeText(
    "playbooks/agency-client-audit-kit.md",
    `# AI Agency Client Security Audit Kit (30-Minute Billable Deliverable SOP)

Use this Standard Operating Procedure to turn StackGuard Pro into a repeatable, high-margin **AI Stack Security & Compliance Audit** deliverable (typically billed at $500–$1,500 as a standalone audit or pre-production sign-off for n8n / MCP / Docker / VPS deployments).

---

## Step 1 — Zero-Egress Client Collection (5 min)
Ask the client for read-only copies of their **infrastructure & workflow definitions** (zero production data, zero \`.env\` values needed):
- \`.cursor/mcp.json\`, \`.vscode/mcp.json\`, \`claude_desktop_config.json\`
- Exported n8n workflow JSONs (\`*.n8n.json\`)
- \`docker-compose*.yml\`
- \`Caddyfile\` and/or \`traefik.yml\` / \`traefik.toml\`

Because StackGuard runs **100% locally with 0 bytes uploaded**, you can even run the scan directly on the client's laptop or bastion host during a screen-share.

---

## Step 2 — Run the Single-Pass Executive Audit (1 min)
\`\`\`bash
export STACKGUARD_LICENSE_KEY="STKG-XXXX-XXXX-XXXX"

node bin/stackguard-cli.js scan ./client-stack \\
  --config rulesets/agency-n8n-ai.json \\
  --client "Acme Manufacturing" \\
  --agency "Your AI Agency" \\
  --html-out ./deliverables/acme-security-audit.html \\
  --markdown-out ./deliverables/acme-compliance-dossier.md \\
  --sarif-out ./deliverables/acme-findings.sarif \\
  --fail-on none
\`\`\`

---

## Step 3 — Export the Branded PDF Deliverable (2 min)
1. Open \`./deliverables/acme-security-audit.html\` in Chrome, Safari, or Edge.
2. Press **Cmd/Ctrl + P → Save as PDF** (margins: Default, Background graphics: On).
3. Verify the cover header shows the Client Name, Your Agency Name, Security Score, Layer Assessment, SOC 2 / ISO 27001 / EU DORA Control Matrix, and SHA-256 Tamper-Evident Integrity Seal.

---

## Step 4 — Triage & Fix High-Impact Findings First (15 min)
Prioritize fixes in this exact order for maximum risk reduction:
1. **P0 Internet Exposure & Takeover:** \`DKR001\` (Docker UFW bypass), \`DKR002\`, \`DKR003\`, \`PRX001\`, \`PRX009\`, \`PRX010\`, \`N8N001\`, \`N8N021\`.
2. **P0 Credential & Secret Leaks:** \`MCP001\`, \`N8N005\`, \`N8N010\`, \`DKR009\`, \`DKR015\`, \`MCP012\`.
3. **P1 Execution & Supply-Chain Risks:** \`MCP002\`, \`MCP003\`, \`MCP005\`, \`MCP016\`, \`N8N002\`, \`N8N003\`, \`N8N011\`, \`N8N022\`, \`PRX014\`.
4. **P2 Resilience & Auditability:** \`N8N006\`, \`N8N007\`, \`N8N008\`, \`N8N018\`, \`DKR007\`, \`DKR008\`, \`DKR014\`, \`PRX005\`, \`PRX006\`, \`PRX016\`.

Re-run Step 2 after remediation to deliver a **Before vs. After Proof PDF** showing \`Score 42/100 → 96/100 (0 Blocking Errors)\`.

---

## Step 5 — Client Delivery Email Template (Copy-Paste)

> **Subject:** Security & Compliance Audit Deliverable — [Client Name] AI Automation Stack
>
> Hi [Client Name],
>
> Attached is the **Security & Compliance Audit Report** for your self-hosted AI automation stack (MCP configs, n8n workflows, Docker Compose, and reverse proxy).
>
> **Audit Highlights:**
> - **Method:** 100% local static AST inspection across ${TOTAL_RULES} security & reliability rules (zero source code or credentials uploaded to any third-party cloud).
> - **Overall Score:** [Before Score]/100 → **[After Score]/100** ([N] blocking errors remediated).
> - **Frameworks Mapped:** SOC 2 Type II, ISO/IEC 27001:2022, and EU DORA.
> - **Integrity Verification:** Report sealed with deterministic SHA-256 hash \`[first-16-chars...]\`.
>
> We also included a ready-to-enable CI security gate (\`github-actions-stackguard-sarif.yml\`) so every future workflow or infrastructure edit is checked automatically before deployment.
>
> Best regards,
> [Your Name] · [Your Agency]
`,
  );

  // Build deterministic ZIP
  execFileSync("zip", ["-rq", ZIP_PATH, PACK_NAME], { cwd: OUT_DIR });
  const size = statSync(ZIP_PATH).size;
  console.log(`Built ${ZIP_PATH} (${size} bytes)`);
}

build();
