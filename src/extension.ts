import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { auditContent, auditWorkspaceDirectory } from "./engine/auditor";
import { detectTargetType } from "./engine/textUtils";
import { AuditResult, Finding, Severity } from "./engine/types";
import { buildComplianceMarkdownReport } from "./exporters/complianceReport";
import { buildSarifReport } from "./exporters/sarifExporter";
import { StackGuardQuickFixProvider } from "./fixes/quickFixProvider";
import {
  POLAR_CHECKOUT_SOLO_URL,
  POLAR_CHECKOUT_TEAM_URL,
  PolarLicenseManager,
  SecretStorageAdapter,
} from "./licensing/polarLicense";
import { OneTimePostScanPrompt } from "./licensing/postScanPrompt";
import { getRule } from "./rules/catalog";

const EXTENSION_VERSION = "0.2.2";

function toVsCodeSeverity(sev: Severity): vscode.DiagnosticSeverity {
  if (sev === "error") return vscode.DiagnosticSeverity.Error;
  if (sev === "warning") return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const diagnosticCollection = vscode.languages.createDiagnosticCollection("stackguard");
  const findingsByUri = new Map<string, Finding[]>();
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = "stackguard.licenseStatus";
  statusBarItem.text = "$(shield) StackGuard";
  statusBarItem.tooltip = "StackGuard local security auditor (100% offline, zero telemetry)";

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
    const tierTag = proActive ? "Pro" : "Free";
    if (!result || result.targetType === "unknown") {
      statusBarItem.text = `$(shield) StackGuard (${tierTag})`;
      statusBarItem.tooltip = `${lastLicenseReason}\nClick to view or activate license.`;
      statusBarItem.show();
      return;
    }
    const errCount = result.findings.filter((f) => f.severity === "error").length;
    const warnCount = result.findings.filter((f) => f.severity === "warning").length;
    statusBarItem.text = `$(shield) StackGuard: ${result.score}/100 (${errCount}E/${warnCount}W)`;
    const proNote =
      !proActive && result.suppressedProCount > 0
        ? `\n+${result.suppressedProCount} additional Pro finding(s) available with StackGuard Pro.`
        : "";
    statusBarItem.tooltip = `StackGuard ${tierTag} — ${result.targetType.toUpperCase()} (${result.ruleCountEvaluated} rules)${proNote}\n${lastLicenseReason}`;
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
      `${featureName} requires StackGuard Pro (one-time Polar.sh license: $29 Solo / $49 Team).`,
      "Activate License Key",
      "Buy Solo ($29)",
      "Buy Team ($49)",
    );
    if (pick === "Activate License Key") {
      await vscode.commands.executeCommand("stackguard.activateLicense");
    } else if (pick === "Buy Solo ($29)") {
      await vscode.env.openExternal(vscode.Uri.parse(POLAR_CHECKOUT_SOLO_URL));
    } else if (pick === "Buy Team ($49)") {
      await vscode.env.openExternal(vscode.Uri.parse(POLAR_CHECKOUT_TEAM_URL));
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
        vscode.window.showInformationMessage("StackGuard Pro activated! All 72 rules, SARIF & Compliance exports unlocked.");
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
        await promptProUpgrade("StackGuard Pro (72 rules + SARIF + SOC 2/ISO 27001/DORA)");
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
