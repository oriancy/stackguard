import * as path from "node:path";
import { AuditResult, RuleCategory } from "../engine/types";
import { RULE_CATALOG } from "../rules/catalog";
import { STACKGUARD_VERSION } from "../version";
import { buildComplianceMarkdownReport } from "./complianceReport";

export interface HtmlAuditReportOptions {
  workspaceName?: string;
  client?: string;
  agency?: string;
  baseDir?: string;
  generatedAt?: string;
  toolVersion?: string;
  proEnabled?: boolean;
}

export interface HtmlAuditReportOutput {
  html: string;
  sha256: string;
  totalFindings: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  overallScore: number;
  suppressedProCount: number;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const LAYER_META: ReadonlyArray<{ key: RuleCategory; label: string; scope: string }> = [
  { key: "mcp", label: "MCP Configs", scope: "mcp.json · Cursor · Claude Desktop" },
  { key: "n8n", label: "n8n Workflows", scope: "*.n8n.json · Webhooks · HTTP · Code" },
  { key: "docker", label: "Docker Compose", scope: "docker-compose*.yml · UFW · Privileges" },
  { key: "proxy", label: "Caddy & Traefik", scope: "Caddyfile · traefik.yml/toml · TLS" },
];

/**
 * Generates an executive, client-ready, print-to-PDF HTML security audit report.
 * Matte print-safe design (zero neon glow, zero external assets, zero inline JS).
 */
export function buildHtmlAuditReport(
  results: AuditResult[],
  options: HtmlAuditReportOptions = {},
): HtmlAuditReportOutput {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const toolVersion = options.toolVersion ?? STACKGUARD_VERSION;
  const workspaceName = options.workspaceName ?? "Workspace";
  const clientName = options.client?.trim() || workspaceName;
  const agencyName = options.agency?.trim() || "Oriancy StackGuard";
  const proEnabled = options.proEnabled ?? true;

  const mdReport = buildComplianceMarkdownReport(results, {
    workspaceName: clientName,
    baseDir: options.baseDir,
    generatedAt,
    toolVersion,
  });

  const findings = results.flatMap((r) => r.findings);
  const suppressedProCount = results.reduce((acc, r) => acc + (r.suppressedProCount ?? 0), 0);
  const suppressedProRuleIds = [
    ...new Set(results.flatMap((r) => r.suppressedProRuleIds ?? [])),
  ].sort();

  const tally = (key: "soc2" | "iso27001" | "dora") => {
    const map = new Map<string, number>();
    for (const f of findings) {
      for (const c of f.compliance[key] ?? []) {
        map.set(c, (map.get(c) ?? 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  };

  const soc2 = tally("soc2");
  const iso = tally("iso27001");
  const dora = tally("dora");

  const verdictLabel =
    mdReport.errorCount === 0
      ? mdReport.warningCount === 0
        ? "PASS — Production Ready"
        : "PASS WITH WARNINGS — Hardening Recommended"
      : `ACTION REQUIRED — ${mdReport.errorCount} Blocking Error${mdReport.errorCount === 1 ? "" : "s"}`;

  const verdictClass =
    mdReport.errorCount === 0
      ? mdReport.warningCount === 0
        ? "badge-pass"
        : "badge-warn"
      : "badge-fail";

  const layerRowsHtml = LAYER_META.map((layer) => {
    const layerResults = results.filter((r) => r.targetType === layer.key);
    const layerFindings = layerResults.flatMap((r) => r.findings);
    const errs = layerFindings.filter((f) => f.severity === "error").length;
    const warns = layerFindings.filter((f) => f.severity === "warning").length;
    const avg =
      layerResults.length === 0
        ? null
        : Math.round(layerResults.reduce((acc, r) => acc + r.score, 0) / layerResults.length);
    const statusHtml =
      layerResults.length === 0
        ? '<span class="pill pill-muted">Not Present</span>'
        : errs > 0
          ? `<span class="pill pill-error">FAIL (${errs}E)</span>`
          : warns > 0
            ? `<span class="pill pill-warning">REVIEW (${warns}W)</span>`
            : '<span class="pill pill-pass">PASS</span>';
    return `<tr>
      <td><strong>${escapeHtml(layer.label)}</strong><div class="sub">${escapeHtml(layer.scope)}</div></td>
      <td class="num">${layerResults.length}</td>
      <td class="num">${avg === null ? "—" : `${avg}/100`}</td>
      <td class="num">${errs}</td>
      <td class="num">${warns}</td>
      <td>${statusHtml}</td>
    </tr>`;
  }).join("\n");

  const frameworkRow = (name: string, scope: string, entries: Array<[string, number]>) => {
    const total = entries.reduce((acc, [, v]) => acc + v, 0);
    const controlsHtml =
      entries.length === 0
        ? '<span class="muted">No control violations detected</span>'
        : entries
            .map(([k, v]) => `<code>${escapeHtml(k)}</code> <span class="muted">(${v})</span>`)
            .join(" · ");
    const status =
      total === 0
        ? '<span class="pill pill-pass">PASS</span>'
        : `<span class="pill pill-error">${total} Finding${total === 1 ? "" : "s"}</span>`;
    return `<tr>
      <td><strong>${escapeHtml(name)}</strong><div class="sub">${escapeHtml(scope)}</div></td>
      <td>${controlsHtml}</td>
      <td>${status}</td>
    </tr>`;
  };

  const findingRowsHtml =
    findings.length === 0
      ? '<tr><td colspan="5" class="empty">Zero security findings detected across audited artifacts.</td></tr>'
      : findings
          .map((f) => {
            const rel = options.baseDir
              ? path.relative(options.baseDir, f.filePath).replace(/\\/g, "/")
              : f.filePath;
            const controls = [
              f.compliance.cwe,
              ...(f.compliance.soc2 ?? []).map((c) => `SOC2:${c}`),
              ...(f.compliance.iso27001 ?? []).map((c) => `ISO:${c}`),
              ...(f.compliance.dora ?? []).map((c) => `DORA:${c}`),
            ]
              .filter(Boolean)
              .join(", ");
            const snippetHtml = f.snippet
              ? `<pre class="snippet">${escapeHtml(f.snippet)}</pre>`
              : "";
            return `<tr>
      <td><code>${escapeHtml(f.ruleId)}</code></td>
      <td><span class="pill pill-${escapeHtml(f.severity)}">${escapeHtml(f.severity.toUpperCase())}</span></td>
      <td><code>${escapeHtml(rel)}:${f.line}</code></td>
      <td>
        <div class="finding-msg">${escapeHtml(f.message)}</div>
        ${snippetHtml}
        <div class="remediation"><strong>Remediation:</strong> ${escapeHtml(f.remediation)}</div>
      </td>
      <td><span class="controls">${escapeHtml(controls)}</span></td>
    </tr>`;
          })
          .join("\n");

  const proNoticeHtml =
    !proEnabled && suppressedProCount > 0
      ? `<div class="notice-bar">
    <strong>Additional Pro Coverage Available:</strong> +${suppressedProCount} Pro check${suppressedProCount === 1 ? "" : "s"} triggered on this workspace (${escapeHtml(suppressedProRuleIds.slice(0, 6).join(", "))}${suppressedProRuleIds.length > 6 ? ", ..." : ""}). Run with <code>--license</code> to include all ${RULE_CATALOG.length} AST rules in client deliverables.
  </div>`
      : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Security Audit Report — ${escapeHtml(clientName)} | ${escapeHtml(agencyName)}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  :root {
    --bg: #ffffff;
    --surface: #f8fafc;
    --border: #e2e8f0;
    --border-strong: #cbd5e1;
    --ink: #0f172a;
    --muted: #475569;
    --subtle: #64748b;
    --red-bg: #fef2f2;
    --red-ink: #991b1b;
    --red-border: #fecaca;
    --amber-bg: #fffbeb;
    --amber-ink: #92400e;
    --amber-border: #fde68a;
    --blue-bg: #f0f9ff;
    --blue-ink: #075985;
    --blue-border: #bae6fd;
    --green-bg: #f0fdf4;
    --green-ink: #166534;
    --green-border: #bbf7d0;
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
    color: var(--ink);
    background: var(--bg);
    margin: 0;
    padding: 32px 24px 48px;
    line-height: 1.5;
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
  }
  .page { max-width: 1040px; margin: 0 auto; }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    padding-bottom: 20px;
    border-bottom: 2px solid var(--ink);
    margin-bottom: 24px;
  }
  .eyebrow {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--subtle);
    margin-bottom: 6px;
  }
  h1 { font-size: 24px; line-height: 1.2; margin: 0 0 8px; color: var(--ink); letter-spacing: -0.02em; }
  h2 { font-size: 16px; line-height: 1.3; margin: 28px 0 12px; color: var(--ink); padding-bottom: 6px; border-bottom: 1px solid var(--border); }
  .meta-line { font-size: 13px; color: var(--muted); margin: 0; }
  .header-right { text-align: right; flex-shrink: 0; }
  .agency-name { font-size: 15px; font-weight: 700; color: var(--ink); }
  .print-hint { font-size: 11px; color: var(--subtle); margin-top: 6px; }
  .verdict {
    display: inline-block;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.02em;
    margin-bottom: 8px;
    border: 1px solid transparent;
  }
  .badge-pass { background: var(--green-bg); color: var(--green-ink); border-color: var(--green-border); }
  .badge-warn { background: var(--amber-bg); color: var(--amber-ink); border-color: var(--amber-border); }
  .badge-fail { background: var(--red-bg); color: var(--red-ink); border-color: var(--red-border); }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin: 20px 0 24px;
  }
  .kpi {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px 16px;
    background: var(--surface);
  }
  .kpi-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--subtle); }
  .kpi-value { font-size: 26px; font-weight: 800; margin-top: 4px; color: var(--ink); letter-spacing: -0.02em; }
  .kpi-sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .notice-bar {
    border: 1px solid var(--amber-border);
    background: var(--amber-bg);
    color: var(--amber-ink);
    border-radius: 8px;
    padding: 12px 14px;
    font-size: 13px;
    margin: 0 0 20px;
  }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 24px; font-size: 13px; }
  th, td { border: 1px solid var(--border); padding: 10px 12px; text-align: left; vertical-align: top; }
  th { background: var(--surface); font-weight: 700; font-size: 12px; color: var(--ink); }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .sub { font-size: 11px; color: var(--subtle); margin-top: 2px; }
  .muted { color: var(--subtle); }
  .empty { text-align: center; color: var(--green-ink); background: var(--green-bg); font-weight: 600; padding: 18px; }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    background: #f1f5f9;
    padding: 1px 5px;
    border-radius: 4px;
    color: var(--ink);
  }
  .pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 4px;
    font-weight: 700;
    font-size: 11px;
    white-space: nowrap;
    border: 1px solid transparent;
  }
  .pill-error { background: var(--red-bg); color: var(--red-ink); border-color: var(--red-border); }
  .pill-warning { background: var(--amber-bg); color: var(--amber-ink); border-color: var(--amber-border); }
  .pill-info { background: var(--blue-bg); color: var(--blue-ink); border-color: var(--blue-border); }
  .pill-pass { background: var(--green-bg); color: var(--green-ink); border-color: var(--green-border); }
  .pill-muted { background: var(--surface); color: var(--subtle); border-color: var(--border); }
  .finding-msg { font-weight: 600; color: var(--ink); margin-bottom: 4px; }
  .snippet {
    margin: 6px 0;
    padding: 6px 8px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 4px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11px;
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-all;
    color: var(--ink);
  }
  .remediation { font-size: 12px; color: var(--muted); }
  .controls { font-size: 11px; color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .seal {
    border: 1px solid var(--border-strong);
    background: var(--surface);
    border-radius: 8px;
    padding: 14px 16px;
    margin-top: 24px;
    font-size: 12px;
    color: var(--muted);
  }
  .seal code { display: inline-block; margin-top: 4px; word-break: break-all; }
  .footer {
    margin-top: 28px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--subtle);
  }
  @media (max-width: 720px) {
    .header { flex-direction: column; }
    .header-right { text-align: left; }
    .kpi-grid { grid-template-columns: repeat(2, 1fr); }
  }
  @media print {
    @page { margin: 14mm; size: A4; }
    body { padding: 0; font-size: 11.5px; }
    .no-print { display: none !important; }
    .kpi, .seal, tr, .notice-bar { break-inside: avoid; }
    thead { display: table-header-group; }
    h2 { break-after: avoid; }
  }
</style>
</head>
<body>
<div class="page">
  <header class="header">
    <div>
      <div class="eyebrow">Executive Security &amp; Compliance Audit Deliverable</div>
      <h1>AI Stack Security Audit — ${escapeHtml(clientName)}</h1>
      <p class="meta-line">
        Prepared by <strong>${escapeHtml(agencyName)}</strong> · Generated UTC: <code>${escapeHtml(generatedAt)}</code> · Engine: StackGuard v${escapeHtml(toolVersion)} (100% Local AST · 0 Bytes Uploaded)
      </p>
    </div>
    <div class="header-right">
      <div class="verdict ${verdictClass}">${escapeHtml(verdictLabel)}</div>
      <div class="agency-name">${escapeHtml(agencyName)}</div>
      <div class="print-hint no-print">Print to PDF: Cmd/Ctrl + P → Save as PDF</div>
    </div>
  </header>

  <section class="kpi-grid" aria-label="Audit Key Metrics">
    <div class="kpi">
      <div class="kpi-label">Security Score</div>
      <div class="kpi-value">${mdReport.overallScore}/100</div>
      <div class="kpi-sub">${mdReport.overallScore >= 85 ? "Hardened baseline" : mdReport.overallScore >= 60 ? "Remediation advised" : "High exposure"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Blocking Errors</div>
      <div class="kpi-value">${mdReport.errorCount}</div>
      <div class="kpi-sub">P0 / P1 critical risks</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Warnings &amp; Info</div>
      <div class="kpi-value">${mdReport.warningCount + mdReport.infoCount}</div>
      <div class="kpi-sub">${mdReport.warningCount} warning · ${mdReport.infoCount} info</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Files Audited</div>
      <div class="kpi-value">${results.length}</div>
      <div class="kpi-sub">${proEnabled ? `${RULE_CATALOG.length} Pro rules active` : "25 Free critical rules"}</div>
    </div>
  </section>

  ${proNoticeHtml}

  <h2>1. Stack Layer Assessment</h2>
  <table>
    <thead>
      <tr>
        <th>Stack Layer</th>
        <th class="num">Files</th>
        <th class="num">Avg Score</th>
        <th class="num">Errors</th>
        <th class="num">Warnings</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${layerRowsHtml}
    </tbody>
  </table>

  <h2>2. Control Framework Matrix (SOC 2 · ISO 27001 · EU DORA)</h2>
  <table>
    <thead>
      <tr>
        <th>Framework</th>
        <th>Triggered Controls</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${frameworkRow("SOC 2 Type II", "Trust Services Criteria (CC6 / CC7 / CC8 / A1)", soc2)}
      ${frameworkRow("ISO/IEC 27001:2022", "Annex A Technical & Organizational Controls", iso)}
      ${frameworkRow("EU DORA", "Regulation (EU) 2022/2554 ICT Risk & Resilience", dora)}
    </tbody>
  </table>

  <h2>3. Prioritized Findings &amp; Remediation Plan</h2>
  <table>
    <thead>
      <tr>
        <th>Rule</th>
        <th>Severity</th>
        <th>Location</th>
        <th>Finding, Evidence &amp; Remediation</th>
        <th>Controls</th>
      </tr>
    </thead>
    <tbody>
      ${findingRowsHtml}
    </tbody>
  </table>

  <section class="seal">
    <strong>Tamper-Evident SHA-256 Integrity Seal (Canonical Audit Evidence):</strong><br>
    <code>${mdReport.sha256}</code>
  </section>

  <footer class="footer">
    <span>Client: ${escapeHtml(clientName)} · Auditor: ${escapeHtml(agencyName)}</span>
    <span>StackGuard v${escapeHtml(toolVersion)} · Zero-Upload Local Static AST · https://stackguard.oriancy.com</span>
  </footer>
</div>
</body>
</html>
`;

  return {
    html,
    sha256: mdReport.sha256,
    totalFindings: mdReport.totalFindings,
    errorCount: mdReport.errorCount,
    warningCount: mdReport.warningCount,
    infoCount: mdReport.infoCount,
    overallScore: mdReport.overallScore,
    suppressedProCount,
  };
}
