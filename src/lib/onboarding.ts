export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const MAX_ADDRESS_LENGTH = 500;

/** A phone number: digits with optional +, spaces, dashes or brackets, 10 to 15 digits in all. */
export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 15;
}
