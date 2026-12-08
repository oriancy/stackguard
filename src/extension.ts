import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { auditContent, auditWorkspaceDirectory } from "./engine/auditor";
import { detectTargetType } from "./engine/textUtils";
import { AuditResult, Finding, Severity } from "./engine/types";
import { buildComplianceMarkdownReport } from "./exporters/complianceReport";
import { buildHtmlAuditReport } from "./exporters/htmlReport";
import { buildSarifReport } from "./exporters/sarifExporter";
import { StackGuardQuickFixProvider } from "./fixes/quickFixProvider";
import {
  IDE_PRO_PRICING_URL,
  POLAR_CHECKOUT_SOLO_URL,
  POLAR_CHECKOUT_TEAM_FOUNDING_URL,
  PolarLicenseManager,
  SecretStorageAdapter,
} from "./licensing/polarLicense";
import { OneTimePostScanPrompt } from "./licensing/postScanPrompt";
import { getRule, RULE_CATALOG } from "./rules/catalog";
import { STACKGUARD_VERSION } from "./version";

const EXTENSION_VERSION = STACKGUARD_VERSION;
const OPEN_VSX_URL = "https://open-vsx.org/extension/oriancy/stackguard";

function toVsCodeSeverity(sev: Severity): vscode.DiagnosticSeverity {
  if (sev === "error") return vscode.DiagnosticSeverity.Error;
  if (sev === "warning") return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const diagnosticCollection = vscode.languages.createDiagnosticCollection("stackguard");
  const findingsByUri = new Map<string, Finding[]>();
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = "stackguard.quickMenu";
  statusBarItem.text = "$(shield) StackGuard";
  statusBarItem.tooltip = "StackGuard local security auditor (100% offline, zero telemetry)";
  let lastActiveResult: AuditResult | undefined;

  const secretAdapter: SecretStorageAdapter = {
    get: async (k) => context.secrets.get(k),
    store: async (k, v) => context.secrets.store(k, v),
    delete: async (k) => context.secrets.delete(k),
  };
  const licenseManager = new PolarLicenseManager(secretAdapter);
  const postScanPrompt = new OneTimePostScanPrompt({
    globalState: context.globalState,
    showInformationMessage: (message, ...items) =>
      vscode.window.showInformationMessage(message, ...items),
    openExternalUrl: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
  });

  let proActive = false;
  let lastLicenseReason = "Free tier (25 critical rules active).";

  const refreshLicenseState = async (forceOnline = false): Promise<boolean> => {
    const check = await licenseManager.verify(forceOnline);
    proActive = check.valid;
    lastLicenseReason = check.reason;
    return proActive;
  };

  await refreshLicenseState(false);

  const getAuditConfig = () => {
    const cfg = vscode.workspace.getConfiguration("stackguard");
    return {
      enableOnSave: cfg.get<boolean>("enableOnSave", true),
      disabledRules: cfg.get<string[]>("disabledRules", []),
      minimumSeverity: cfg.get<Severity>("minimumSeverity", "info"),
      proEnabled: proActive,
    };
  };

  const updateStatusBar = (result?: AuditResult) => {
    lastActiveResult = result;
    const tierTag = proActive ? "Pro" : "Free";
    if (!result || result.targetType === "unknown") {
      statusBarItem.text = `$(shield) StackGuard (${tierTag})`;
      statusBarItem.tooltip = `${lastLicenseReason}\nClick to open StackGuard security menu.`;
      statusBarItem.show();
      return;
    }
    const errCount = result.findings.filter((f) => f.severity === "error").length;
    const warnCount = result.findings.filter((f) => f.severity === "warning").length;
    if (!proActive && result.suppressedProCount > 0) {
      const visiblePart = errCount > 0 ? `${errCount}E` : warnCount > 0 ? `${warnCount}W` : "0E";
      statusBarItem.text = `$(shield) StackGuard: ${visiblePart} · +${result.suppressedProCount} Pro`;
    } else {
      statusBarItem.text = `$(shield) StackGuard: ${result.score}/100 (${errCount}E/${warnCount}W)`;
    }
    const proIds = (result.suppressedProRuleIds ?? []).slice(0, 5);
    const proIdHint = proIds.length > 0 ? ` (${proIds.join(", ")}${(result.suppressedProRuleIds?.length ?? 0) > 5 ? ", ..." : ""})` : "";
    const proNote =
      !proActive && result.suppressedProCount > 0
        ? `\n+${result.suppressedProCount} additional Pro finding(s)${proIdHint} available with StackGuard Pro ($39.20 Founding -20%).`
        : "";
    statusBarItem.tooltip = `StackGuard ${tierTag} — ${result.targetType.toUpperCase()} (${result.ruleCountEvaluated} rules)${proNote}\n${lastLicenseReason}\nClick to open StackGuard menu.`;
    statusBarItem.show();
  };

  const auditDocument = (doc: vscode.TextDocument): AuditResult | undefined => {
    if (doc.uri.scheme !== "file" && doc.uri.scheme !== "untitled") return undefined;
    const content = doc.getText();
    const targetType = detectTargetType(doc.fileName, content);
    if (targetType === "unknown") {
      diagnosticCollection.delete(doc.uri);
      findingsByUri.delete(doc.uri.toString());
      return undefined;
    }

    const cfg = getAuditConfig();
    const result = auditContent(doc.fileName, content, cfg);
    findingsByUri.set(doc.uri.toString(), result.findings);

    const diagnostics = result.findings.map((f) => {
      const startPos = doc.positionAt(f.startOffset);
      const endPos = doc.positionAt(Math.max(f.startOffset + 1, f.endOffset));
      const range = new vscode.Range(startPos, endPos);
      const diag = new vscode.Diagnostic(range, f.message, toVsCodeSeverity(f.severity));
      diag.source = "StackGuard";
      const rule = getRule(f.ruleId);
      diag.code = { value: f.ruleId, target: vscode.Uri.parse(rule.helpUri) };
      return diag;
    });

    diagnosticCollection.set(doc.uri, diagnostics);
    if (vscode.window.activeTextEditor?.document.uri.toString() === doc.uri.toString()) {
      updateStatusBar(result);
    }
    if (!proActive && result.findings.length >= 1) {
      void postScanPrompt.maybePrompt(result.findings.length, proActive);
    }
    return result;
  };

  const promptProUpgrade = async (featureName: string): Promise<void> => {
    const pick = await vscode.window.showInformationMessage(
      `${featureName} requires StackGuard Pro (one-time Polar.sh license: $39.20 Team Founding -20% / $29 Solo · 14-day refund).`,
      "Activate License Key",
      "Unlock Pro Team ($39.20 Founding)",
      "View Pro Pack",
      "Buy Solo ($29)",
    );
    if (pick === "Activate License Key") {
      await vscode.commands.executeCommand("stackguard.activateLicense");
    } else if (pick === "Unlock Pro Team ($39.20 Founding)") {
      await vscode.env.openExternal(vscode.Uri.parse(POLAR_CHECKOUT_TEAM_FOUNDING_URL));
    } else if (pick === "View Pro Pack") {
      await vscode.env.openExternal(vscode.Uri.parse(IDE_PRO_PRICING_URL));
    } else if (pick === "Buy Solo ($29)") {
      await vscode.env.openExternal(vscode.Uri.parse(POLAR_CHECKOUT_SOLO_URL));
    }
  };

  const runWorkspaceAudit = async (): Promise<AuditResult[] | undefined> => {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      vscode.window.showWarningMessage("StackGuard: Open a folder or workspace first.");
      return undefined;
    }
    const cfg = getAuditConfig();
    const allResults: AuditResult[] = [];
    for (const folder of folders) {
      const folderResults = auditWorkspaceDirectory(folder.uri.fsPath, cfg);
      allResults.push(...folderResults);
    }

    // Populate Problems panel for every discovered file
    for (const res of allResults) {
      const uri = vscode.Uri.file(res.filePath);
      findingsByUri.set(uri.toString(), res.findings);
      const diags = res.findings.map((f) => {
        const range = new vscode.Range(
          Math.max(0, f.line - 1),
          Math.max(0, f.column - 1),
          Math.max(0, f.endLine - 1),
          Math.max(0, f.endColumn - 1),
        );
        const d = new vscode.Diagnostic(range, f.message, toVsCodeSeverity(f.severity));
        d.source = "StackGuard";
        const rule = getRule(f.ruleId);
        d.code = { value: f.ruleId, target: vscode.Uri.parse(rule.helpUri) };
        return d;
      });
      diagnosticCollection.set(uri, diags);
    }

    return allResults;
  };

  // Register Quick Fix provider for JSON, JSONC, YAML, TOML, and Caddyfile documents
  const selector: vscode.DocumentSelector = [
    { language: "json" },
    { language: "jsonc" },
    { language: "yaml" },
    { language: "toml" },
    { language: "caddyfile" },
    { pattern: "**/Caddyfile*" },
    { pattern: "**/*.caddy" },
    { pattern: "**/*.caddyfile" },
    { pattern: "**/traefik*.{yml,yaml,toml}" },
  ];
  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      selector,
      new StackGuardQuickFixProvider(findingsByUri),
      { providedCodeActionKinds: StackGuardQuickFixProvider.providedCodeActionKinds },
    ),
  );

  // Event listeners
  context.subscriptions.push(
    diagnosticCollection,
    statusBarItem,
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (getAuditConfig().enableOnSave) auditDocument(doc);
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (getAuditConfig().enableOnSave) auditDocument(doc);
    }),
    vscode.workspace.onDidChangeTextDocument((ev) => {
      if (getAuditConfig().enableOnSave) auditDocument(ev.document);
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) {
        const res = auditDocument(editor.document);
        updateStatusBar(res);
      } else {
        updateStatusBar(undefined);
      }
    }),
  );

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand("stackguard.quickMenu", async () => {
      type QuickAction = vscode.QuickPickItem & { action: string };
      const items: QuickAction[] = [
        {
          label: "$(search) Audit Active File",
          description: "Run local AST audit on the active editor",
          action: "auditActive",
        },
      ];
      if (!proActive && lastActiveResult && lastActiveResult.suppressedProCount > 0) {
        const sampleIds = (lastActiveResult.suppressedProRuleIds ?? []).slice(0, 5).join(", ");
        items.push({
          label: `$(lock) +${lastActiveResult.suppressedProCount} Pro check(s) available`,
          description: sampleIds ? `${sampleIds} · $39.20 Founding (-20%)` : "Unlock all 74 rules · $39.20 Founding (-20%)",
          action: "openProPricing",
        });
      }
      items.push(
        {
          label: `$(folder-opened) Audit Entire Workspace${proActive ? "" : " (Pro)"}`,
          description: `Scan all MCP, n8n, Docker & Caddy/Traefik files (${RULE_CATALOG.length} rules)`,
          action: "auditWorkspace",
        },
        {
          label: `$(file-code) Export SARIF 2.1.0 Report${proActive ? "" : " (Pro)"}`,
          description: "GitHub Code Scanning / GitLab SAST output",
          action: "exportSarif",
        },
        {
          label: "$(file-text) Export Executive HTML/PDF Audit Report",
          description: "Client-ready print-to-PDF deliverable with SHA-256 seal",
          action: "exportHtml",
        },
        {
          label: `$(shield) Export SOC 2 / ISO 27001 / DORA Markdown${proActive ? "" : " (Pro)"}`,
          description: "Tamper-evident compliance dossier",
          action: "exportCompliance",
        },
        {
          label: proActive ? "$(verified) Show Pro License Status" : "$(key) Activate Pro License Key",
          description: proActive ? lastLicenseReason : "Enter Polar.sh STKG-* key",
          action: proActive ? "licenseStatus" : "activateLicense",
        },
      );
      if (!proActive) {
        items.push({
          label: "$(sparkle) Unlock StackGuard Pro — $39.20 Founding (-20%)",
          description: "10 seats · 74 rules · SARIF · Agency HTML/PDF · 14-day refund",
          action: "openProPricing",
        });
      }
      items.push({
        label: "$(star-empty) Rate StackGuard on Open VSX",
        description: "Support local zero-egress security tooling",
        action: "openVsx",
      });

      const picked = await vscode.window.showQuickPick(items, {
        title: `StackGuard v${EXTENSION_VERSION} (${proActive ? "Pro" : "Free · 25/74 rules"})`,
        placeHolder: "Select a local security audit action (0 bytes uploaded)",
      });
      if (!picked) return;
      if (picked.action === "auditActive") {
        await vscode.commands.executeCommand("stackguard.auditActiveFile");
      } else if (picked.action === "auditWorkspace") {
        await vscode.commands.executeCommand("stackguard.auditWorkspace");
      } else if (picked.action === "exportSarif") {
        await vscode.commands.executeCommand("stackguard.exportSarif");
      } else if (picked.action === "exportHtml") {
        await vscode.commands.executeCommand("stackguard.exportHtmlReport");
      } else if (picked.action === "exportCompliance") {
        await vscode.commands.executeCommand("stackguard.exportComplianceReport");
      } else if (picked.action === "activateLicense") {
        await vscode.commands.executeCommand("stackguard.activateLicense");
      } else if (picked.action === "licenseStatus") {
        await vscode.commands.executeCommand("stackguard.licenseStatus");
      } else if (picked.action === "openProPricing") {
        await vscode.env.openExternal(vscode.Uri.parse(IDE_PRO_PRICING_URL));
      } else if (picked.action === "openVsx") {
        await vscode.env.openExternal(vscode.Uri.parse(OPEN_VSX_URL));
      }
    }),

    vscode.commands.registerCommand("stackguard.auditActiveFile", () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage("StackGuard: No active editor.");
        return;
      }
      const res = auditDocument(editor.document);
      if (!res) {
        vscode.window.showInformationMessage(
          "StackGuard: Active file is not a recognized MCP, n8n, Docker Compose, Caddyfile, or Traefik file.",
        );
        return;
      }
      vscode.window.showInformationMessage(
        `StackGuard (${res.targetType.toUpperCase()}): Score ${res.score}/100 — ${res.findings.length} finding(s).`,
      );
    }),

    vscode.commands.registerCommand("stackguard.auditWorkspace", async () => {
      if (!proActive) {
        await promptProUpgrade("Full workspace multi-repo audit");
        return;
      }
      const results = await runWorkspaceAudit();
      if (!results) return;
      const totalFindings = results.reduce((acc, r) => acc + r.findings.length, 0);
      vscode.window.showInformationMessage(
        `StackGuard Pro: Audited ${results.length} file(s), found ${totalFindings} issue(s).`,
      );
    }),

    vscode.commands.registerCommand("stackguard.exportSarif", async () => {
      if (!proActive) {
        await promptProUpgrade("SARIF 2.1.0 Export");
        return;
      }
      const results = await runWorkspaceAudit();
      if (!results) return;
      const baseDir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      const sarif = buildSarifReport(results, { toolVersion: EXTENSION_VERSION, baseDir });
      const defaultUri = baseDir ? vscode.Uri.file(path.join(baseDir, "stackguard.sarif")) : undefined;
      const saveUri = await vscode.window.showSaveDialog({
        defaultUri,
        filters: { "SARIF 2.1.0": ["sarif", "json"] },
        title: "Save StackGuard SARIF 2.1.0 Report",
      });
      if (!saveUri) return;
      fs.writeFileSync(saveUri.fsPath, JSON.stringify(sarif, null, 2), "utf8");
      vscode.window.showInformationMessage(`StackGuard: Exported SARIF 2.1.0 report to ${saveUri.fsPath}`);
    }),

    vscode.commands.registerCommand("stackguard.exportHtmlReport", async () => {
      const results = await runWorkspaceAudit();
      if (!results) return;
      const folder = vscode.workspace.workspaceFolders?.[0];
      const baseDir = folder?.uri.fsPath;
      const report = buildHtmlAuditReport(results, {
        workspaceName: folder?.name ?? "Workspace",
        client: folder?.name ?? "Workspace",
        baseDir,
        toolVersion: EXTENSION_VERSION,
        proEnabled: proActive,
      });
      const defaultUri = baseDir
        ? vscode.Uri.file(path.join(baseDir, "stackguard-audit-report.html"))
        : undefined;
      const saveUri = await vscode.window.showSaveDialog({
        defaultUri,
        filters: { "HTML Report": ["html"] },
        title: "Save StackGuard Executive HTML/PDF Report",
      });
      if (!saveUri) return;
      fs.writeFileSync(saveUri.fsPath, report.html, "utf8");
      vscode.window.showInformationMessage(
        `StackGuard: Executive HTML report saved (Score ${report.overallScore}/100 · SHA-256: ${report.sha256.slice(0, 12)}…).`,
      );
    }),

    vscode.commands.registerCommand("stackguard.exportComplianceReport", async () => {
      if (!proActive) {
        await promptProUpgrade("SOC 2 / ISO 27001 / DORA Compliance Report");
        return;
      }
      const results = await runWorkspaceAudit();
      if (!results) return;
      const folder = vscode.workspace.workspaceFolders?.[0];
      const baseDir = folder?.uri.fsPath;
      const report = buildComplianceMarkdownReport(results, {
        workspaceName: folder?.name ?? "Workspace",
        baseDir,
        toolVersion: EXTENSION_VERSION,
      });
      const defaultUri = baseDir
        ? vscode.Uri.file(path.join(baseDir, "stackguard-compliance-report.md"))
        : undefined;
      const saveUri = await vscode.window.showSaveDialog({
        defaultUri,
        filters: { Markdown: ["md"] },
        title: "Save StackGuard SOC 2 / ISO 27001 / DORA Report",
      });
      if (!saveUri) return;
      fs.writeFileSync(saveUri.fsPath, report.markdown, "utf8");
      vscode.window.showInformationMessage(
        `StackGuard: Compliance report saved (SHA-256: ${report.sha256.slice(0, 12)}…).`,
      );
    }),

    vscode.commands.registerCommand("stackguard.activateLicense", async () => {
      const key = await vscode.window.showInputBox({
        prompt: "Enter your StackGuard Pro Polar.sh license key (e.g. STKG-XXXX-XXXX-XXXX)",
        placeHolder: "STKG-...",
        password: true,
        ignoreFocusOut: true,
      });
      if (!key) return;
      try {
        const label = `${os.hostname()}-${os.platform()}`;
        await licenseManager.activateAndSave(key, label);
        await refreshLicenseState(false);
        for (const doc of vscode.workspace.textDocuments) auditDocument(doc);
        updateStatusBar(
          vscode.window.activeTextEditor ? auditDocument(vscode.window.activeTextEditor.document) : undefined,
        );
        vscode.window.showInformationMessage(`StackGuard Pro activated! All ${RULE_CATALOG.length} rules, SARIF & Compliance exports unlocked.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`StackGuard License Activation failed: ${msg}`);
      }
    }),

    vscode.commands.registerCommand("stackguard.licenseStatus", async () => {
      await refreshLicenseState(true);
      updateStatusBar(
        vscode.window.activeTextEditor ? auditDocument(vscode.window.activeTextEditor.document) : undefined,
      );
      if (proActive) {
        vscode.window.showInformationMessage(`StackGuard Pro: ${lastLicenseReason}`);
      } else {
        await promptProUpgrade(`StackGuard Pro (${RULE_CATALOG.length} rules + SARIF + SOC 2/ISO 27001/DORA)`);
      }
    }),

    vscode.commands.registerCommand("stackguard.deactivateLicense", async () => {
      await licenseManager.clear();
      await refreshLicenseState(false);
      for (const doc of vscode.workspace.textDocuments) auditDocument(doc);
      updateStatusBar(
        vscode.window.activeTextEditor ? auditDocument(vscode.window.activeTextEditor.document) : undefined,
      );
      vscode.window.showInformationMessage("StackGuard Pro license removed from local secret storage.");
    }),
  );

  // Audit already-open documents on activation
  for (const doc of vscode.workspace.textDocuments) {
    auditDocument(doc);
  }
  updateStatusBar(
    vscode.window.activeTextEditor ? auditDocument(vscode.window.activeTextEditor.document) : undefined,
  );
}

export function deactivate(): void {
  // All disposables cleaned via context.subscriptions
}
