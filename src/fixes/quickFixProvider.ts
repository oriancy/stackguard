import * as vscode from "vscode";
import { Finding } from "../engine/types";

export class StackGuardQuickFixProvider implements vscode.CodeActionProvider {
  public static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  constructor(private readonly findingsByUri: Map<string, Finding[]>) {}

  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
  ): vscode.CodeAction[] {
    const findings = this.findingsByUri.get(document.uri.toString()) ?? [];
    if (findings.length === 0) return [];

    const actions: vscode.CodeAction[] = [];

    for (const finding of findings) {
      if (!finding.quickFix) continue;

      const startPos = document.positionAt(finding.startOffset);
      const endPos = document.positionAt(Math.max(finding.startOffset, finding.endOffset));
      const findingRange = new vscode.Range(startPos, endPos);

      if (!findingRange.intersection(range)) continue;

      const action = new vscode.CodeAction(
        `StackGuard [${finding.ruleId}]: ${finding.quickFix.title}`,
        vscode.CodeActionKind.QuickFix,
      );

      const edit = new vscode.WorkspaceEdit();
      const editStart = document.positionAt(finding.quickFix.startOffset);
      const editEnd = document.positionAt(finding.quickFix.endOffset);
      edit.replace(document.uri, new vscode.Range(editStart, editEnd), finding.quickFix.replacement);
      action.edit = edit;
      action.isPreferred = true;

      const matchingDiags = context.diagnostics.filter(
        (d) =>
          d.source === "StackGuard" &&
          ((typeof d.code === "string" && d.code === finding.ruleId) ||
            (typeof d.code === "object" && d.code !== null && String(d.code.value) === finding.ruleId)),
      );
      if (matchingDiags.length > 0) {
        action.diagnostics = matchingDiags;
      }

      actions.push(action);
    }

    return actions;
  }
}
