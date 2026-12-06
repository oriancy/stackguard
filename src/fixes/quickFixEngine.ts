import { QuickFixEdit } from "../engine/types";

/**
 * Pure deterministic Quick Fix application used by both unit tests and CLI/IDE helpers.
 */
export function applyQuickFix(content: string, edit: QuickFixEdit): string {
  if (
    edit.startOffset < 0 ||
    edit.endOffset < edit.startOffset ||
    edit.endOffset > content.length
  ) {
    throw new RangeError(
      `Invalid QuickFix offsets [${edit.startOffset}, ${edit.endOffset}] for length ${content.length}`,
    );
  }
  return content.slice(0, edit.startOffset) + edit.replacement + content.slice(edit.endOffset);
}
