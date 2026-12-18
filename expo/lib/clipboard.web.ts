/** Copies text to the browser clipboard when available. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Ignore permission failure and report false so caller can fall back cleanly.
  }
  return false;
}
