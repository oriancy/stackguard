import * as fs from "node:fs";
import * as path from "node:path";
import { auditContent, auditWorkspaceDirectory } from "../engine/auditor";
import { AuditOptions, AuditResult, Severity } from "../engine/types";
import { buildComplianceMarkdownReport } from "../exporters/complianceReport";
import { buildSarifReport } from "../exporters/sarifExporter";
import { validatePolarLicense } from "../licensing/polarLicense";
import { RULE_CATALOG } from "../rules/catalog";
import { resolvePackageVersion } from "../version";

interface CliArgs {
  targets: string[];
  format: "text" | "json" | "sarif" | "markdown";
  outFile?: string;
  sarifOut?: string;
  markdownOut?: string;
  jsonOut?: string;
  configPath?: string;
  failOn: "none" | "warning" | "error";
  licenseKey?: string;
  offlineFree: boolean;
  listRules: boolean;
  version: boolean;
  help: boolean;
}

interface RulesetConfig {
  disabledRules?: string[];
  minimumSeverity?: Severity;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    targets: [],
    format: "text",
    failOn: "error",
    licenseKey: process.env.STACKGUARD_LICENSE_KEY,
    offlineFree: false,
    listRules: false,
    version: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") args.help = true;
    else if (a === "-v" || a === "--version") args.version = true;
    else if (a === "--list-rules") args.listRules = true;
    else if (a === "--free") args.offlineFree = true;
    else if (a === "--format" && argv[i + 1]) {
      const f = argv[++i];
      if (f === "text" || f === "json" || f === "sarif" || f === "markdown") args.format = f;
    } else if (a === "--out" && argv[i + 1]) {
      args.outFile = argv[++i];
    } else if (a === "--sarif-out" && argv[i + 1]) {
      args.sarifOut = argv[++i];
    } else if (a === "--markdown-out" && argv[i + 1]) {
      args.markdownOut = argv[++i];
    } else if (a === "--json-out" && argv[i + 1]) {
      args.jsonOut = argv[++i];
    } else if ((a === "--config" || a === "-c") && argv[i + 1]) {
      args.configPath = argv[++i];
    } else if (a === "--fail-on" && argv[i + 1]) {
      const s = argv[++i];
      if (s === "none" || s === "warning" || s === "error") args.failOn = s;
    } else if ((a === "--license" || a === "--license-key") && argv[i + 1]) {
      args.licenseKey = argv[++i];
    } else if (!a.startsWith("-")) {
      args.targets.push(a);
    }
  }
  if (args.targets.length === 0) {
    args.targets.push(".");
  }
  return args;
}

function loadRulesetConfig(configPath: string): RulesetConfig {
  const absPath = path.resolve(configPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`StackGuard: Config file not found: ${absPath}`);
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(fs.readFileSync(absPath, "utf8")) as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      `StackGuard: Invalid JSON in config file ${absPath}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`StackGuard: Config file must contain a JSON object: ${absPath}`);
  }

  const rawDisabled = parsed.disabledRules ?? parsed["stackguard.disabledRules"];
  let disabledRules: string[] | undefined;
  if (rawDisabled !== undefined) {
    if (!Array.isArray(rawDisabled) || !rawDisabled.every((x) => typeof x === "string")) {
      throw new Error(`StackGuard: disabledRules must be an array of rule ID strings in ${absPath}`);
    }
    disabledRules = rawDisabled as string[];
  }

  const rawMinSev = parsed.minimumSeverity ?? parsed["stackguard.minimumSeverity"];
  let minimumSeverity: Severity | undefined;
  if (rawMinSev !== undefined) {
    if (rawMinSev !== "info" && rawMinSev !== "warning" && rawMinSev !== "error") {
      throw new Error(
        `StackGuard: minimumSeverity must be "info", "warning", or "error" in ${absPath}`,
      );
    }
    minimumSeverity = rawMinSev;
  }

  return { disabledRules, minimumSeverity };
}

function printHelp(version: string): void {
  console.log(`StackGuard CLI v${version} — 100% Local MCP, n8n, Docker & Caddy/Traefik Security Auditor

Usage:
  stackguard-cli [path ...] [options]

Options:
  --format <text|json|sarif|markdown>  Output format (default: text; sarif/markdown require Pro license)
  --out <file>                         Write primary output to file instead of stdout
  --sarif-out <file>                   Also write SARIF 2.1.0 report in the same pass (Pro)
  --markdown-out <file>                Also write SOC 2/ISO/DORA Markdown dossier in the same pass (Pro)
  --json-out <file>                    Also write JSON findings report in the same pass
  -c, --config <ruleset.json>          Load ruleset JSON (supports disabledRules & minimumSeverity)
  --fail-on <error|warning|none>       Exit code 1 threshold (default: error)
  --license <key>                      Polar.sh Pro license key (or env STACKGUARD_LICENSE_KEY)
  --free                               Run 25 free critical rules strictly offline
  --list-rules                         List all ${RULE_CATALOG.length} built-in rules
  -v, --version                        Print StackGuard CLI version
  -h, --help                           Show this help
`);
}

function buildQuartetTip(baseDir: string): string {
  try {
    if (fs.existsSync(path.join(baseDir, ".github", "workflows"))) {
      return "Tip: .github/workflows detected — audit CI/CD supply-chain & SHA pinning locally with RunnerProof (https://runnerproof.oriancy.com/)";
    }
    const entries = fs.readdirSync(baseDir);
    if (entries.some((e) => e.endsWith(".tf") || /iam|policy/i.test(e))) {
      return "Tip: Terraform/IAM files detected — audit AWS least-privilege locally with LeastProof (https://leastproof.oriancy.com/)";
    }
    if (entries.includes("package.json") || entries.includes("requirements.txt") || entries.includes("pyproject.toml")) {
      return "Tip: Project manifests detected — generate a local EU AI Act / DORA AI-BOM with ComplyProof (https://complyproof.oriancy.com/)";
    }
  } catch {
    // ignore filesystem inspection errors
  }
  return "Tip: Full Oriancy local DevSecOps Quartet (RunnerProof · LeastProof · ComplyProof) → https://oriancy.com/#quartet-bundles";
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
  lines.push(buildQuartetTip(baseDir));
  return lines.join("\n");
}

function writeOutFile(targetPath: string, content: string): void {
  const abs = path.resolve(targetPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
}

async function main(): Promise<void> {
  const version = resolvePackageVersion();
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp(version);
    return;
  }
  if (args.version) {
    console.log(version);
    return;
  }

  if (args.listRules) {
    for (const r of RULE_CATALOG) {
      console.log(`${r.id}  [${r.category.padEnd(6)}] [${r.severity.padEnd(7)}] [${r.tier.padEnd(4)}]  ${r.title}`);
    }
    return;
  }

  let ruleset: RulesetConfig = {};
  if (args.configPath) {
    ruleset = loadRulesetConfig(args.configPath);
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

  const requiresPro =
    args.format === "sarif" ||
    args.format === "markdown" ||
    Boolean(args.sarifOut) ||
    Boolean(args.markdownOut);

  if (requiresPro && !proEnabled) {
    console.error(
      `StackGuard: SARIF/Markdown exports require a valid StackGuard Pro license key (--license or STACKGUARD_LICENSE_KEY).`,
    );
    process.exit(2);
  }

  const auditOptions: AuditOptions = {
    proEnabled,
    disabledRules: ruleset.disabledRules,
    minimumSeverity: ruleset.minimumSeverity,
  };

  const results: AuditResult[] = [];
  let baseDir = process.cwd();

  for (let idx = 0; idx < args.targets.length; idx++) {
    const absTarget = path.resolve(args.targets[idx]);
    if (!fs.existsSync(absTarget)) {
      console.error(`StackGuard: Target not found: ${absTarget}`);
      process.exit(2);
    }
    const stat = fs.statSync(absTarget);
    if (idx === 0 && args.targets.length === 1) {
      baseDir = stat.isDirectory() ? absTarget : path.dirname(absTarget);
    }
    if (stat.isDirectory()) {
      results.push(...auditWorkspaceDirectory(absTarget, auditOptions));
    } else {
      const content = fs.readFileSync(absTarget, "utf8");
      const single = auditContent(absTarget, content, auditOptions);
      if (single.targetType !== "unknown") {
        results.push(single);
      }
    }
  }

  let output = "";
  if (args.format === "sarif") {
    output = JSON.stringify(buildSarifReport(results, { baseDir, toolVersion: version }), null, 2);
  } else if (args.format === "markdown") {
    output = buildComplianceMarkdownReport(results, {
      workspaceName: path.basename(baseDir),
      baseDir,
      toolVersion: version,
    }).markdown;
  } else if (args.format === "json") {
    output = JSON.stringify({ results }, null, 2);
  } else {
    output = formatText(results, baseDir);
  }

  if (args.outFile) {
    writeOutFile(args.outFile, output);
  } else {
    console.log(output);
  }

  if (args.sarifOut) {
    const sarif = JSON.stringify(buildSarifReport(results, { baseDir, toolVersion: version }), null, 2);
    writeOutFile(args.sarifOut, sarif);
  }
  if (args.markdownOut) {
    const md = buildComplianceMarkdownReport(results, {
      workspaceName: path.basename(baseDir),
      baseDir,
      toolVersion: version,
    }).markdown;
    writeOutFile(args.markdownOut, md);
  }
  if (args.jsonOut) {
    writeOutFile(args.jsonOut, JSON.stringify({ results }, null, 2));
  }

  const severities = new Set<Severity>(results.flatMap((r) => r.findings.map((f) => f.severity)));
  if (args.failOn === "error" && severities.has("error")) process.exit(1);
  if (args.failOn === "warning" && (severities.has("error") || severities.has("warning"))) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
});
