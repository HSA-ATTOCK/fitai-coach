/** Checks for the login and signup fields. Each returns "" when the value is fine. */

export const PASSWORD_MIN = 8;
/** Supabase cannot use more than 72 bytes of a password. */
const PASSWORD_MAX_BYTES = 72;

const DOMAIN_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gmaill.com": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "icloud.con": "icloud.com",
};

export function nameProblem(value: string) {
  return value.trim() ? "" : "Enter your name.";
}

export function emailProblem(value: string) {
  const email = value.trim();

  if (!email) return "Enter your email address.";
  if (/\s/.test(email)) return "An email address cannot contain spaces.";
  if (!email.includes("@")) return "Add the @ part, like you@example.com.";

  const parts = email.split("@");
  if (parts.length > 2) return "Use only one @ sign.";

  const [local, domain] = parts;
  if (!local) return "Add the part before the @ sign.";
  if (!domain) return "Add the part after the @ sign, like example.com.";

  const labels = domain.split(".");
  if (
    labels.length < 2 ||
    labels.some((label) => !label) ||
    labels[labels.length - 1].length < 2
  ) {
    return "The part after @ is not complete, like example.com.";
  }
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return "Check the dots before the @ sign.";
  }

  return "";
}

/** The corrected address when the domain looks mistyped, otherwise "". */
export function emailSuggestion(value: string) {
  const [local, domain] = value.trim().split("@");
  const fixed = DOMAIN_TYPOS[domain?.toLowerCase() ?? ""];

  return local && fixed ? `${local}@${fixed}` : "";
}

export function newPasswordProblem(value: string) {
  if (!value) return "Enter a password.";
  if (!value.trim()) return "A password cannot be only spaces.";
  if (value.length < PASSWORD_MIN) {
    const left = PASSWORD_MIN - value.length;
    return `Add ${left} more character${left === 1 ? "" : "s"}.`;
  }
  if (new TextEncoder().encode(value).length > PASSWORD_MAX_BYTES) {
    return "That password is too long. Use 72 characters or fewer.";
  }
  return "";
}

export function confirmProblem(password: string, confirm: string) {
  if (!confirm) return "Enter the password again.";
  return password === confirm ? "" : "Passwords do not match.";
}

/** True while the repeated password is still being typed correctly. */
export function isPartialMatch(password: string, confirm: string) {
  return password.length > confirm.length && password.startsWith(confirm);
}

export function passwordRules(value: string) {
  return [
    {
      label: `At least ${PASSWORD_MIN} characters`,
      met: value.length >= PASSWORD_MIN,
      required: true,
    },
    {
      label: "Small and capital letters",
      met: /\p{Ll}/u.test(value) && /\p{Lu}/u.test(value),
      required: false,
    },
    { label: "A number", met: /\d/.test(value), required: false },
    {
      label: "A symbol, like ! or #",
      met: /[^\p{L}\p{N}\s]/u.test(value),
      required: false,
    },
  ];
}

export type Strength = "Weak" | "Fair" | "Good" | "Strong";

const COMMON = /^(password|qwerty|12345678|iloveyou|admin|welcome|letmein|fitai)/i;

export function passwordStrength(value: string): Strength {
  if (
    newPasswordProblem(value) ||
    COMMON.test(value) ||
    new Set(value).size < 5
  ) {
    return "Weak";
  }

  const kinds = passwordRules(value).filter(
    (rule) => !rule.required && rule.met,
  ).length;
  const score = kinds + (value.length >= 12 ? 1 : 0) + (value.length >= 16 ? 1 : 0);

  if (score >= 4) return "Strong";
  if (score >= 2) return "Good";
  return score === 1 ? "Fair" : "Weak";
}

/** Readable text for login errors. */
export function loginMessage(error: { code?: string; message: string }) {
  switch (error.code) {
    case "invalid_credentials":
      return "The email or password is not correct.";
    case "email_not_confirmed":
      return "Confirm your email first. Open the link we sent to your inbox.";
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a moment and try again.";
    default:
      return error.message;
  }
}
