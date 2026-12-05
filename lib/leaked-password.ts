/**
 * Whether a password is in the Have I Been Pwned list of leaked passwords.
 * Only the first 5 characters of its SHA-1 hash leave the device
 * (k-anonymity), so the password itself is never sent. Returns null when the
 * list cannot be reached: the check must never block signing up.
 */
export async function passwordLeaked(password: string): Promise<boolean | null> {
  try {
    const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
    const hash = [...new Uint8Array(bytes)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const [prefix, suffix] = [hash.slice(0, 5), hash.slice(5)];

    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      // Answers of the same size, so that the request reveals nothing.
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;

    return (await response.text())
      .split("\n")
      .some((line) => {
        const [rest, count] = line.trim().split(":");
        return rest === suffix && Number(count) > 0;
      });
  } catch {
    return null;
  }
}

export const LEAKED_PASSWORD =
  "This password has appeared in a data leak, so attackers may try it. Please choose another one.";
