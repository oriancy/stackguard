import { LineIndex } from "../engine/textUtils";
import { Finding, QuickFixEdit } from "../engine/types";
import { getRule } from "./catalog";

export function makeFinding(params: {
  ruleId: string;
  filePath: string;
  lineIndex: LineIndex;
  startOffset: number;
  endOffset: number;
  message?: string;
  quickFix?: QuickFixEdit;
}): Finding {
  const rule = getRule(params.ruleId);
  const start = params.lineIndex.positionAt(params.startOffset);
  const end = params.lineIndex.positionAt(Math.max(params.startOffset, params.endOffset));

  return {
    ruleId: rule.id,
    category: rule.category,
    severity: rule.severity,
    tier: rule.tier,
    message: params.message ?? `${rule.title}: ${rule.description}`,
    filePath: params.filePath,
    line: start.line,
    column: start.column,
    endLine: end.line,
    endColumn: end.column,
    startOffset: params.startOffset,
    endOffset: params.endOffset,
    snippet: params.lineIndex.snippetAt(params.startOffset, params.endOffset),
    remediation: rule.remediation,
    compliance: rule.compliance,
    quickFix: params.quickFix,
  };
}
