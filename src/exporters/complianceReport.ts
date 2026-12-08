import * as crypto from "node:crypto";
import * as path from "node:path";
import { AuditResult } from "../engine/types";
import { STACKGUARD_VERSION } from "../version";

export interface ComplianceReportOptions {
  workspaceName?: string;
  baseDir?: string;
  generatedAt?: string;
  toolVersion?: string;
}

export interface ComplianceReportOutput {
  markdown: string;
  sha256: string;
  totalFindings: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  overallScore: number;
}

/**
 * Generates an auditor-ready SOC 2 Type II / ISO 27001:2022 / EU DORA Markdown report
 * signed with a deterministic SHA-256 content integrity hash.
 */
export function buildComplianceMarkdownReport(
  results: AuditResult[],
  options: ComplianceReportOptions = {},
): ComplianceReportOutput {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const toolVersion = options.toolVersion ?? STACKGUARD_VERSION;
  const workspaceName = options.workspaceName ?? "Workspace";

  const findings = results.flatMap((r) => r.findings);
  const errorCount = findings.filter((f) => f.severity === "error").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const infoCount = findings.filter((f) => f.severity === "info").length;

  const overallScore =
    results.length === 0
      ? 100
      : Math.round(results.reduce((acc, r) => acc + r.score, 0) / results.length);

  const soc2Map = new Map<string, number>();
  const isoMap = new Map<string, number>();
  const doraMap = new Map<string, number>();

  for (const f of findings) {
    for (const c of f.compliance.soc2 ?? []) soc2Map.set(c, (soc2Map.get(c) ?? 0) + 1);
    for (const c of f.compliance.iso27001 ?? []) isoMap.set(c, (isoMap.get(c) ?? 0) + 1);
    for (const c of f.compliance.dora ?? []) doraMap.set(c, (doraMap.get(c) ?? 0) + 1);
  }

  const lines: string[] = [];
  lines.push(`# StackGuard Compliance & Security Audit Report`);
  lines.push("");
  lines.push(`- **Target Workspace:** ${workspaceName}`);
  lines.push(`- **Generated At (UTC):** ${generatedAt}`);
  lines.push(`- **Auditor Engine:** StackGuard v${toolVersion} (100% local, zero telemetry, zero code egress)`);
  lines.push(`- **Frameworks Mapped:** SOC 2 Type II · ISO/IEC 27001:2022 · EU DORA (Regulation 2022/2554)`);
  lines.push(`- **Files Audited:** ${results.length}`);
  lines.push(`- **Overall Health Score:** ${overallScore} / 100`);
  lines.push("");
  lines.push("## 1. Executive Summary");
  lines.push("");
  lines.push("| Severity | Count | Status |");
  lines.push("|---|---:|---|");
  lines.push(`| Critical / Error | ${errorCount} | ${errorCount === 0 ? "PASS" : "ACTION REQUIRED"} |`);
  lines.push(`| Warning | ${warningCount} | ${warningCount === 0 ? "PASS" : "REVIEW"} |`);
  lines.push(`| Info / Hardening | ${infoCount} | ${infoCount === 0 ? "PASS" : "ADVISORY"} |`);
  lines.push(`| **Total Findings** | **${findings.length}** | **${errorCount === 0 ? "COMPLIANT" : "NON-COMPLIANT"}** |`);
  lines.push("");

  lines.push("## 2. Control Framework Coverage (SOC 2 · ISO 27001 · DORA)");
  lines.push("");
  if (findings.length === 0) {
    lines.push("No control violations were detected across audited MCP, n8n, Docker Compose, and Caddy/Traefik artifacts.");
  } else {
    lines.push("| Framework | Triggered Controls | Findings |");
    lines.push("|---|---|---:|");
    const fmt = (m: Map<string, number>) =>
      [...m.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, v]) => `\`${k}\` (${v})`)
        .join(", ") || "None";
    const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    lines.push(`| **SOC 2 Type II** | ${fmt(soc2Map)} | ${sum(soc2Map)} |`);
    lines.push(`| **ISO/IEC 27001:2022** | ${fmt(isoMap)} | ${sum(isoMap)} |`);
    lines.push(`| **EU DORA** | ${fmt(doraMap)} | ${sum(doraMap)} |`);
  }
  lines.push("");

  lines.push("## 3. Audited Files");
  lines.push("");
  lines.push("| File | Type | Score | Findings |");
  lines.push("|---|---|---:|---:|");
  for (const r of results) {
    const rel = options.baseDir ? path.relative(options.baseDir, r.filePath) : r.filePath;
    lines.push(`| \`${rel.replace(/\\/g, "/")}\` | ${r.targetType} | ${r.score}/100 | ${r.findings.length} |`);
  }
  lines.push("");

  lines.push("## 4. Detailed Findings & Remediation");
  lines.push("");
  if (findings.length === 0) {
    lines.push("_All audited artifacts passed StackGuard static checks._");
  } else {
    lines.push("| Rule | Severity | Location | CWE / Controls | Finding & Remediation |");
    lines.push("|---|---|---|---|---|");
    for (const f of findings) {
      const rel = options.baseDir ? path.relative(options.baseDir, f.filePath) : f.filePath;
      const controls = [
        f.compliance.cwe,
        ...(f.compliance.soc2 ?? []).map((c) => `SOC2:${c}`),
        ...(f.compliance.iso27001 ?? []).map((c) => `ISO:${c}`),
        ...(f.compliance.dora ?? []).map((c) => `DORA:${c}`),
      ]
        .filter(Boolean)
        .join(", ");
      const safeMsg = f.message.replace(/\|/g, "\\|").replace(/\n/g, " ");
      const safeRem = f.remediation.replace(/\|/g, "\\|").replace(/\n/g, " ");
      lines.push(
        `| \`${f.ruleId}\` | ${f.severity.toUpperCase()} | \`${rel.replace(/\\/g, "/")}:${f.line}:${f.column}\` | ${controls} | ${safeMsg} **Fix:** ${safeRem} |`,
      );
    }
  }
  lines.push("");

  const bodyWithoutHash = lines.join("\n");
  const sha256 = crypto.createHash("sha256").update(bodyWithoutHash, "utf8").digest("hex");

  const markdown =
    bodyWithoutHash +
    "---\n\n" +
    "## 5. Evidence Integrity Seal\n\n" +
    `- **Report Content SHA-256:** \`${sha256}\`\n` +
    `- **Verification:** Compute SHA-256 over all lines above the \`---\` separator to verify report tamper-evidence.\n`;

  return {
    markdown,
    sha256,
    totalFindings: findings.length,
    errorCount,
    warningCount,
    infoCount,
    overallScore,
  };
}
