import * as crypto from "node:crypto";
import * as path from "node:path";
import { AuditResult, Severity } from "../engine/types";
import { RULE_CATALOG } from "../rules/catalog";
import { STACKGUARD_VERSION } from "../version";

function toSarifLevel(sev: Severity): "error" | "warning" | "note" {
  if (sev === "error") return "error";
  if (sev === "warning") return "warning";
  return "note";
}

function toSecuritySeverity(sev: Severity): string {
  if (sev === "error") return "8.5";
  if (sev === "warning") return "5.5";
  return "2.5";
}

function normalizeUri(filePath: string, baseDir?: string): string {
  const rel = baseDir ? path.relative(baseDir, filePath) : filePath;
  return rel.replace(/\\/g, "/").replace(/^\.\//, "");
}

export interface SarifExportOptions {
  toolVersion?: string;
  baseDir?: string;
}

/**
 * Generates a strict SARIF 2.1.0 document compatible with GitHub Code Scanning,
 * GitLab SAST, and Azure DevOps Advanced Security.
 */
export function buildSarifReport(
  results: AuditResult[],
  options: SarifExportOptions = {},
): Record<string, unknown> {
  const toolVersion = options.toolVersion ?? STACKGUARD_VERSION;
  const allFindings = results.flatMap((r) => r.findings);
  const triggeredRuleIds = new Set(allFindings.map((f) => f.ruleId));

  // Include all triggered rules (or full catalog if requested by scanners)
  const rules = RULE_CATALOG.filter(
    (r) => triggeredRuleIds.size === 0 || triggeredRuleIds.has(r.id),
  ).map((r) => ({
    id: r.id,
    name: r.title.replace(/[^A-Za-z0-9]/g, ""),
    shortDescription: { text: r.title },
    fullDescription: { text: r.description },
    help: {
      text: `${r.description}\n\nRemediation: ${r.remediation}`,
      markdown: `**${r.title}**\n\n${r.description}\n\n**Remediation:** ${r.remediation}`,
    },
    helpUri: r.helpUri,
    defaultConfiguration: {
      level: toSarifLevel(r.severity),
    },
    properties: {
      tags: [
        "security",
        r.category,
        ...(r.compliance.cwe ? [r.compliance.cwe] : []),
        ...(r.compliance.soc2 ?? []).map((c) => `SOC2:${c}`),
        ...(r.compliance.iso27001 ?? []).map((c) => `ISO27001:${c}`),
        ...(r.compliance.dora ?? []).map((c) => `DORA:${c}`),
      ],
      "security-severity": toSecuritySeverity(r.severity),
      precision: "high",
    },
  }));

  const sarifResults = allFindings.map((f) => {
    const uri = normalizeUri(f.filePath, options.baseDir);
    const fingerprint = crypto
      .createHash("sha256")
      .update(`${f.ruleId}|${uri}|${f.line}|${f.snippet}`)
      .digest("hex")
      .slice(0, 32);

    return {
      ruleId: f.ruleId,
      level: toSarifLevel(f.severity),
      message: { text: f.message },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri },
            region: {
              startLine: Math.max(1, f.line),
              startColumn: Math.max(1, f.column),
              endLine: Math.max(1, f.endLine),
              endColumn: Math.max(1, f.endColumn),
              snippet: { text: f.snippet },
            },
          },
        },
      ],
      partialFingerprints: {
        primaryLocationLineHash: fingerprint,
      },
      properties: {
        category: f.category,
        remediation: f.remediation,
        compliance: f.compliance,
      },
    };
  });

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "StackGuard",
            fullName: "StackGuard — Local MCP, n8n, Docker & Caddy/Traefik Security Auditor",
            version: toolVersion,
            informationUri: "https://stackguard.oriancy.com/",
            rules,
          },
        },
        results: sarifResults,
        columnKind: "utf16CodeUnits",
      },
    ],
  };
}
