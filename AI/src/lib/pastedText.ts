// Long pasted text is shown as a compact "TXT" card instead of filling the screen.
export const PASTE_MIN_CHARS = 600;
export const PASTE_MIN_LINES = 8;

export function isLongText(text: string): boolean {
  return text.length >= PASTE_MIN_CHARS || text.split("\n").length >= PASTE_MIN_LINES;
}

/** The message that is sent: what was typed first, then every pasted block. */
export function combineMessage(typed: string, pastes: readonly string[]): string {
  return [typed, ...pastes].map((s) => s.trim()).filter(Boolean).join("\n\n");
}
