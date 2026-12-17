import { describe, expect, it } from "vitest";
import { appraisalMonthFor, firstAppraisal, isAppraisalDue } from "./appraisal-rules";
import { APPRAISAL_QUESTIONS, cleanAnswers } from "./appraisal-questions";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("appraisal month", () => {
  it("is the joining month for the 1st to 15th, the next month after", () => {
    expect(appraisalMonthFor(utc("2026-12-03"))).toBe(12);
    expect(appraisalMonthFor(utc("2026-12-15"))).toBe(12);
    expect(appraisalMonthFor(utc("2026-12-16"))).toBe(1);
    expect(appraisalMonthFor(utc("2026-05-23"))).toBe(6);
  });

  it("puts the first appraisal about a year after joining", () => {
    expect(firstAppraisal(utc("2026-12-03"))).toEqual({ year: 2027, month: 12 });
    expect(firstAppraisal(utc("2026-12-23"))).toEqual({ year: 2028, month: 1 });
    expect(firstAppraisal(utc("2026-05-23"))).toEqual({ year: 2027, month: 6 });
  });

  it("is due every year in the appraisal month from the first one, starting 2027", () => {
    const person = { joinDate: utc("2024-03-10"), appraisalMonth: 3 };
    expect(isAppraisalDue(person, 2027, 3)).toBe(true);
    expect(isAppraisalDue(person, 2027, 4)).toBe(false);
    expect(isAppraisalDue(person, 2026, 3)).toBe(false);
    const recent = { joinDate: utc("2026-12-23"), appraisalMonth: 1 };
    expect(isAppraisalDue(recent, 2027, 1)).toBe(false);
    expect(isAppraisalDue(recent, 2028, 1)).toBe(true);
  });
});

describe("appraisal answers", () => {
  it("keeps valid answers and lists the missing ones", () => {
    const { answers, missing } = cleanAnswers({ achievements: "  Shipped HRMS ", self_technical: 4, junk: "x", self_communication: 9 });
    expect(answers).toEqual({ achievements: "Shipped HRMS", self_technical: 4 });
    expect(missing.length).toBe(APPRAISAL_QUESTIONS.length - 2);
    expect(missing).toContain("self_communication");
  });

  it("has unique question ids", () => {
    const ids = APPRAISAL_QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
