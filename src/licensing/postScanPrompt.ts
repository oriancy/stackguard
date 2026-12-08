export const FIRST_FINDING_PROMPT_STATE_KEY = "stackguard.firstFindingPromptShown.v1";
export const IDE_SCAN_PRICING_URL =
  "https://stackguard.oriancy.com/?s=ide-pro&discount_code=FOUNDING#pricing";
export const VIEW_PRO_PACK_BUTTON = "View Pro Pack";
export const NOT_NOW_BUTTON = "Not now";

export interface GlobalStateLike {
  get<T>(key: string, defaultValue: T): T;
  update(key: string, value: unknown): PromiseLike<void> | void;
}

export interface PostScanPromptDeps {
  globalState: GlobalStateLike;
  showInformationMessage(message: string, ...items: string[]): PromiseLike<string | undefined>;
  openExternalUrl(url: string): PromiseLike<unknown>;
}

export function buildFirstFindingPromptMessage(findingCount: number): string {
  const n = Math.max(1, Math.floor(findingCount));
  const noun = n === 1 ? "issue" : "issues";
  return `StackGuard found ${n} ${noun}. Export SARIF / CI gate / auto-fix checklist with StackGuard Pro — Founding Batch -20%.`;
}

/**
 * Displays a single, non-blocking upgrade prompt per user (persisted in
 * context.globalState) only after a real scan detects >= 1 security finding.
 * Never blocks diagnostics, never repeats after dismissal or click.
 */
export class OneTimePostScanPrompt {
  private triggeredInSession = false;

  constructor(private readonly deps: PostScanPromptDeps) {}

  async maybePrompt(findingCount: number, proActive: boolean): Promise<boolean> {
    if (proActive || findingCount < 1 || this.triggeredInSession) {
      return false;
    }
    if (this.deps.globalState.get<boolean>(FIRST_FINDING_PROMPT_STATE_KEY, false)) {
      this.triggeredInSession = true;
      return false;
    }

    this.triggeredInSession = true;
    await this.deps.globalState.update(FIRST_FINDING_PROMPT_STATE_KEY, true);

    const pick = await this.deps.showInformationMessage(
      buildFirstFindingPromptMessage(findingCount),
      VIEW_PRO_PACK_BUTTON,
      NOT_NOW_BUTTON,
    );

    if (pick === VIEW_PRO_PACK_BUTTON) {
      await this.deps.openExternalUrl(IDE_SCAN_PRICING_URL);
    }

    return true;
  }
}
