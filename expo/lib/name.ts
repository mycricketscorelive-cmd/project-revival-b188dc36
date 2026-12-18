// Display-name rule, shared by the phone and the server.

/** Display names: 3 to 24 of letters, digits, @ _ - . and spaces. */
export function nameProblem(raw: string): string | null {
  const name = raw.trim();
  if (name.length < 3) return "Use at least 3 characters.";
  if (name.length > 24) return "Use 24 characters or fewer.";
  if (!/^[A-Za-z0-9@_\-. ]+$/.test(name)) return "Use letters, numbers, spaces and @ _ - . only.";
  return null;
}
