export type RuleCategory = "mcp" | "n8n" | "docker" | "proxy";

export type Severity = "error" | "warning" | "info";

export type RuleTier = "free" | "pro";

export interface ComplianceMapping {
  cwe?: string;
  soc2?: string[];
  iso27001?: string[];
  dora?: string[];
}

export interface RuleDefinition {
  id: string;
  title: string;
  category: RuleCategory;
  severity: Severity;
  tier: RuleTier;
  description: string;
  remediation: string;
  compliance: ComplianceMapping;
  helpUri: string;
}

export interface QuickFixEdit {
  title: string;
  startOffset: number;
  endOffset: number;
  replacement: string;
}

export interface Finding {
  ruleId: string;
  category: RuleCategory;
  severity: Severity;
  tier: RuleTier;
  message: string;
  filePath: string;
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  startOffset: number;
  endOffset: number;
  snippet: string;
  remediation: string;
  compliance: ComplianceMapping;
  quickFix?: QuickFixEdit;
}

export interface AuditOptions {
  /** Whether Pro rules are unlocked. Defaults to true in CLI/tests when explicitly enabled, false for Free IDE users. */
  proEnabled?: boolean;
  /** Optional list of rule IDs to suppress. */
  disabledRules?: string[];
  /** Minimum severity to return. */
  minimumSeverity?: Severity;
}

export interface AuditResult {
  filePath: string;
  targetType: RuleCategory | "unknown";
  findings: Finding[];
  suppressedProCount: number;
  suppressedProRuleIds?: string[];
  score: number;
  ruleCountEvaluated: number;
  durationMs: number;
}
