// Display-name rule, shared by the phone and the server.

export const NAME_MIN = 3;
export const NAME_MAX = 20;

/**
 * Strips spaces (merging adjacent characters) and removes unsupported characters so
 * only letters, digits, `_`, `.`, and `-` remain. Never returns spaces or null.
 */
export function sanitizeName(raw: string): string {
  return (raw ?? "").replace(/[^A-Za-z0-9_.-]+/g, "").slice(0, NAME_MAX);
}

/** Display names: unique, 3 to 20 of letters, digits, and _ . - with no spaces. */
export function nameProblem(raw: string): string | null {
  const name = raw ?? "";
  if (/\s/.test(name)) return "Spaces are not allowed.";
  if (name.length < NAME_MIN) return `Use at least ${NAME_MIN} characters.`;
  if (name.length > NAME_MAX) return `Use ${NAME_MAX} characters or fewer.`;
  if (!/^[A-Za-z0-9_.-]+$/.test(name)) return "Use letters, numbers, and _ . - only.";
  return null;
}
