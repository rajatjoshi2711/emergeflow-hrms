/** Pure profile rules, shared by the browser and the server. */

export const MAX_PROFILE_FILE_BYTES = 4 * 1024 * 1024;
export const RESUME_REFRESH_MONTHS = 3;

const PDF = "application/pdf";
const WORD = ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
const IMAGES = ["image/jpeg", "image/png", "image/webp"];

export const PROFILE_FILE_TYPES = {
  photo: { mime: IMAGES, accept: ".jpg,.jpeg,.png,.webp", hint: "JPG, PNG or WebP" },
  resume: { mime: [PDF, ...WORD], accept: ".pdf,.doc,.docx", hint: "PDF or Word" },
  document: { mime: [PDF, ...IMAGES], accept: ".pdf,.jpg,.jpeg,.png,.webp", hint: "PDF or image" },
  certification: { mime: [PDF, ...IMAGES], accept: ".pdf,.jpg,.jpeg,.png,.webp", hint: "PDF or image" },
} as const;

export type ProfileFileKind = keyof typeof PROFILE_FILE_TYPES;

/** The documents everyone is expected to have on file. Each can be uploaded once. */
export const REQUIRED_DOCUMENTS = [
  { key: "aadhaar", label: "Aadhaar card" },
  { key: "pan", label: "PAN card" },
  { key: "education", label: "Highest education certificate" },
  { key: "relieving_letter", label: "Previous employer relieving letter" },
  { key: "offer_letter", label: "Signed offer letter" },
] as const;

export function isRequiredDocument(key: string): boolean {
  return REQUIRED_DOCUMENTS.some((d) => d.key === key);
}

/** The date a resume uploaded on `uploadedAt` is due to be refreshed. */
export function resumeDueDate(uploadedAt: Date): Date {
  const due = new Date(uploadedAt);
  const day = due.getUTCDate();
  due.setUTCDate(1);
  due.setUTCMonth(due.getUTCMonth() + RESUME_REFRESH_MONTHS);
  const lastDay = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate();
  due.setUTCDate(Math.min(day, lastDay));
  return due;
}

/** True when there is no resume, or the newest one is 3 months old or more. */
export function isResumeStale(latestUploadedAt: Date | null, now: Date = new Date()): boolean {
  if (!latestUploadedAt) return true;
  return now.getTime() >= resumeDueDate(latestUploadedAt).getTime();
}
