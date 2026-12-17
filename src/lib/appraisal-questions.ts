/**
 * The appraisal form, from HR's "Appraisal form.xlsx". Question ids are stored with the
 * answers, so never change or reuse an id: add new ones instead. Every question is
 * mandatory. Name and employee ID are shown from the person's record, not asked.
 */
export type AppraisalQuestion = { id: string; text: string; kind: "text" | "rating" };
export type AppraisalSection = { title: string; note?: string; questions: AppraisalQuestion[] };

const text = (id: string, question: string): AppraisalQuestion => ({ id, text: question, kind: "text" });
const rating = (id: string, question: string): AppraisalQuestion => ({ id, text: question, kind: "rating" });

const RATING_NOTE = "1 = Poor, 5 = Excellent";

export const APPRAISAL_SECTIONS: AppraisalSection[] = [
  {
    title: "About yourself",
    questions: [
      text("achievements", "List down your 3 to 5 achievements in the last appraisal cycle."),
      text("improvement_areas", "List down your areas of improvement as per you. Also mention how you plan to improve them."),
      text("kpi_improvements", "List improvements done by you since the last appraisal in your assigned KPIs (if not applicable, say so)."),
      text("initiatives", "Have you taken any initiatives outside of your job role? Please describe."),
    ],
  },
  {
    title: "Rate yourself",
    note: RATING_NOTE,
    questions: [
      rating("self_technical", "Technical abilities"),
      rating("self_communication", "Communication"),
      rating("self_attitude", "Attitude towards work"),
      rating("self_improvement", "Consistent improvement"),
      rating("self_commitment", "Commitment"),
      rating("self_ownership", "Project ownership"),
    ],
  },
  {
    title: "Certifications and targets",
    questions: [
      text("learnings", "List down the new things you have learnt in the last appraisal cycle."),
      text("certifications", "List of all certifications done by you in the last appraisal cycle (if none, say so)."),
      text("professional_targets", "Your professional targets for the next appraisal cycle."),
      text(
        "non_professional_targets",
        "Your non-professional targets for the next appraisal cycle. These are not directly related to your core job but might help indirectly, for example training in a different technology, new productivity methods, or starting a tech blog."
      ),
    ],
  },
  {
    title: "Peer feedback",
    questions: [
      rating("peer_collaboration", "Rate your collaboration and communication with your peers."),
      text("supported_colleague", "Share one instance where you supported a colleague."),
      text("supported_by_colleague", "Share one instance where you were supported by a colleague."),
    ],
  },
  {
    title: "Manager feedback",
    questions: [
      text("manager_positive", "Give some positive feedback to your immediate manager."),
      text("manager_negative", "Give some negative feedback to your immediate manager."),
      text("manager_generic", "Give some generic feedback to your immediate manager."),
    ],
  },
  {
    title: "Rate your immediate manager",
    note: RATING_NOTE,
    questions: [
      rating("manager_project", "Project understanding"),
      rating("manager_technology", "Technology understanding"),
      rating("manager_empathy", "Employee empathy"),
      rating("manager_leadership", "Leadership and vision"),
      rating("manager_impartial", "Impartial behavior towards team members"),
      rating("manager_communication", "Communication"),
      rating("manager_commitment", "Commitment"),
      rating("manager_attitude_work", "Attitude towards work"),
      rating("manager_attitude_team", "Attitude towards team members"),
      rating("manager_ownership", "Project ownership"),
    ],
  },
  {
    title: "Company feedback",
    questions: [
      text("company_positive", "Give some positive feedback to the company, its operations and the policies."),
      text("company_negative", "Give some negative feedback to the company, its operations and the policies."),
      text("company_generic", "Give any generic feedback to the company."),
    ],
  },
  {
    title: "Rate the company",
    note: RATING_NOTE,
    questions: [
      rating("company_policies", "Policies"),
      rating("company_salaries", "Salaries"),
      rating("company_culture", "Culture"),
      rating("company_balance", "Work-life balance"),
      rating("company_hr", "HR"),
      rating("company_ease", "Ease of work"),
      rating("company_approachability", "Approachability"),
      rating("company_hierarchy", "Hierarchy"),
      rating("company_image", "Public image"),
      text("company_rating_comments", "Your comments on the above ratings."),
    ],
  },
  {
    title: "Trainings",
    questions: [
      text("trainings_done", "List of trainings you've undergone in the last appraisal cycle."),
      text("trainings_wanted", "List all the trainings you would like to undergo in the next appraisal cycle."),
      text("trainings_to_give", "Would you like to give any training to your peers in future? If yes, mention a few topics."),
    ],
  },
  {
    title: "AI readiness",
    questions: [
      text("ai_trainings", "List all AI related trainings you've undergone in the last appraisal cycle."),
      text("ai_tools", "List all AI tools you've used in the last appraisal cycle that helped you in your day-to-day job."),
      text("ai_moat", "List all the efforts you've taken to build a moat against the increasing power and capabilities of AI."),
      text("ai_research", "List all the research activities you performed in the last appraisal cycle to keep up to date with the world of AI."),
      text("ai_gaps", "List areas (related to the use of AI) where you feel you still lack."),
      text("ai_expectations", "List your expectations from the company, to make yourself best positioned in a world heavily influenced by AI."),
    ],
  },
  {
    title: "Miscellaneous",
    questions: [
      text("policy_change", "If you wish to change one policy in the company, what would you change and how?"),
      text("other_company", "What is something you liked in a different company, which lacks in us?"),
      text("five_year_vision", "As a valuable employee, you are a part of the company's goals and vision. Is there anything you'd like to be part of the company's 5-year vision?"),
    ],
  },
  {
    title: "Expectations",
    questions: [text("hike_expectation", "What is your salary hike expectation (in terms of % of CTC)?")],
  },
];

export const APPRAISAL_QUESTIONS = APPRAISAL_SECTIONS.flatMap((s) => s.questions);

export const MAX_ANSWER_LENGTH = 5000;

export type AppraisalAnswers = Record<string, string | number>;

/**
 * Keeps only known questions with well-formed values: text trimmed and capped, ratings
 * whole numbers 1-5. Returns the clean answers and the ids still unanswered.
 */
export function cleanAnswers(input: unknown): { answers: AppraisalAnswers; missing: string[] } {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const answers: AppraisalAnswers = {};
  for (const q of APPRAISAL_QUESTIONS) {
    const value = raw[q.id];
    if (q.kind === "rating") {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 1 && n <= 5) answers[q.id] = n;
    } else if (typeof value === "string" && value.trim()) {
      answers[q.id] = value.trim().slice(0, MAX_ANSWER_LENGTH);
    }
  }
  const missing = APPRAISAL_QUESTIONS.filter((q) => answers[q.id] === undefined).map((q) => q.id);
  return { answers, missing };
}
