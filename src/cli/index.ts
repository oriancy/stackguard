import * as fs from "node:fs";
import * as path from "node:path";
import { auditContent, auditWorkspaceDirectory } from "../engine/auditor";
import { AuditResult, Severity } from "../engine/types";
import { buildComplianceMarkdownReport } from "../exporters/complianceReport";
import { buildSarifReport } from "../exporters/sarifExporter";
import { validatePolarLicense } from "../licensing/polarLicense";
import { RULE_CATALOG } from "../rules/catalog";

interface CliArgs {
  target: string;
  format: "text" | "json" | "sarif" | "markdown";
  outFile?: string;
  failOn: "none" | "warning" | "error";
  licenseKey?: string;
  offlineFree: boolean;
  listRules: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    target: ".",
    format: "text",
    failOn: "error",
    licenseKey: process.env.STACKGUARD_LICENSE_KEY,
    offlineFree: false,
    listRules: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") args.help = true;
    else if (a === "--list-rules") args.listRules = true;
    else if (a === "--free") args.offlineFree = true;
    else if (a === "--format" && argv[i + 1]) {
      const f = argv[++i];
      if (f === "text" || f === "json" || f === "sarif" || f === "markdown") args.format = f;
    } else if (a === "--out" && argv[i + 1]) {
      args.outFile = argv[++i];
    } else if (a === "--fail-on" && argv[i + 1]) {
      const s = argv[++i];
      if (s === "none" || s === "warning" || s === "error") args.failOn = s;
    } else if (a === "--license" && argv[i + 1]) {
      args.licenseKey = argv[++i];
    } else if (!a.startsWith("-")) {
      args.target = a;
    }
  }
  return args;
}

function printHelp(): void {
  console.log(`StackGuard CLI v0.2.0 — 100% Local MCP, n8n, Docker & Caddy/Traefik Security Auditor

Usage:
  stackguard-cli [path] [options]

Options:
  --format <text|json|sarif|markdown>  Output format (default: text; sarif/markdown require Pro license)
  --out <file>                         Write output to file instead of stdout
  --fail-on <error|warning|none>       Exit code 1 threshold (default: error)
  --license <key>                      Polar.sh Pro license key (or env STACKGUARD_LICENSE_KEY)
  --free                               Run 25 free critical rules strictly offline
  --list-rules                         List all ${RULE_CATALOG.length} built-in rules
  -h, --help                           Show this help
`);
}

function formatText(results: AuditResult[], baseDir: string): string {
  const lines: string[] = [];
  let total = 0;
  for (const r of results) {
    const rel = path.relative(baseDir, r.filePath) || r.filePath;
    lines.push(`\n${rel} [${r.targetType.toUpperCase()}] — Score ${r.score}/100 (${r.findings.length} finding(s))`);
    for (const f of r.findings) {
      total++;
      lines.push(`  ${f.line}:${f.column}  ${f.severity.toUpperCase().padEnd(7)}  ${f.ruleId}  ${f.message}`);
    }
  }
  lines.push(`\nSummary: ${results.length} file(s) audited, ${total} finding(s).`);
  return lines.join("\n");
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  if (args.listRules) {
    for (const r of RULE_CATALOG) {
      console.log(`${r.id}  [${r.category.padEnd(6)}] [${r.severity.padEnd(7)}] [${r.tier.padEnd(4)}]  ${r.title}`);
    }
    return;
  }

  let proEnabled = false;
  if (!args.offlineFree && args.licenseKey) {
    const validation = await validatePolarLicense(args.licenseKey);
    if (!validation.valid) {
      console.error(`StackGuard: License key validation failed (HTTP ${validation.statusCode}).`);
      process.exit(2);
    }
    proEnabled = true;
  }

  if ((args.format === "sarif" || args.format === "markdown") && !proEnabled) {
    console.error(
      `StackGuard: --format ${args.format} requires a valid StackGuard Pro license key (--license or STACKGUARD_LICENSE_KEY).`,
    );
    process.exit(2);
  }

  const absTarget = path.resolve(args.target);
  if (!fs.existsSync(absTarget)) {
    console.error(`StackGuard: Target not found: ${absTarget}`);
    process.exit(2);
  }

  const stat = fs.statSync(absTarget);
  const baseDir = stat.isDirectory() ? absTarget : path.dirname(absTarget);
  let results: AuditResult[];

  if (stat.isDirectory()) {
    results = auditWorkspaceDirectory(absTarget, { proEnabled });
  } else {
    const content = fs.readFileSync(absTarget, "utf8");
    const single = auditContent(absTarget, content, { proEnabled });
    results = single.targetType === "unknown" ? [] : [single];
  }

  let output = "";
  if (args.format === "sarif") {
    output = JSON.stringify(buildSarifReport(results, { baseDir }), null, 2);
  } else if (args.format === "markdown") {
    output = buildComplianceMarkdownReport(results, {
      workspaceName: path.basename(baseDir),
      baseDir,
    }).markdown;
  } else if (args.format === "json") {
    output = JSON.stringify({ results }, null, 2);
  } else {
    output = formatText(results, baseDir);
  }

  if (args.outFile) {
    fs.writeFileSync(args.outFile, output, "utf8");
  } else {
    console.log(output);
  }

  const severities = new Set<Severity>(results.flatMap((r) => r.findings.map((f) => f.severity)));
  if (args.failOn === "error" && severities.has("error")) process.exit(1);
  if (args.failOn === "warning" && (severities.has("error") || severities.has("warning"))) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
});
