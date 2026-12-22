// The first-day checklist for new joiners. No IO, so client components can use it too.
// Keys are stored in the database: reword a step freely, but don't change its key.

export type ChecklistStep = { key: string; text: string; optional?: boolean };

export const JOINING_CHECKLIST: readonly ChecklistStep[] = [
  {
    key: "agreement",
    text: "Review and sign the internship agreement, employment agreement, or offer letter (if not already completed).",
  },
  { key: "nda", text: "Review and sign the Non-Disclosure Agreement (NDA)." },
  { key: "phishing", text: "Review and sign the Phishing Awareness Employee Document." },
  {
    key: "laptop",
    text: "Review and sign the Laptop Acceptance & Responsibility Document, if applicable.",
    optional: true,
  },
  { key: "documents", text: "Submit all pending personal, educational, and previous employment documents." },
  {
    key: "it_setup",
    text: "Finish IT setup. Obtain your official company email ID, set up mandatory MFA on it, and set up the Teams and Outlook apps on your laptop and mobile.",
  },
  { key: "email_signature", text: "Set up your official email signature." },
  {
    key: "linkedin",
    text: "Update your LinkedIn profile. Add the company name and your designation, and post that you've joined EmergeFlow. Connect with your EmergeFlow colleagues on LinkedIn.",
  },
  { key: "bank_details", text: "Provide bank account details for salary/stipend processing." },
  { key: "hr_formalities", text: "Complete all remaining HR onboarding formalities and required declarations." },
  {
    key: "confirm_details",
    text: "Confirm your date of joining, designation, reporting manager, and work location with HR.",
  },
  { key: "policies", text: "Acknowledge receipt and understanding of the company's policies and guidelines." },
];

export function isChecklistKey(key: unknown): key is string {
  return JOINING_CHECKLIST.some((s) => s.key === key);
}

/** Steps that must be ticked and aren't yet. */
export function missingSteps(doneKeys: Iterable<string>): ChecklistStep[] {
  const done = new Set(doneKeys);
  return JOINING_CHECKLIST.filter((s) => !s.optional && !done.has(s.key));
}
