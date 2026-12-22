import { describe, expect, it } from "vitest";
import { isChecklistKey, JOINING_CHECKLIST, missingSteps } from "./joining-checklist";

describe("joining checklist", () => {
  const keys = JOINING_CHECKLIST.map((s) => s.key);
  it("has 12 steps with unique keys", () => {
    expect(keys).toHaveLength(12);
    expect(new Set(keys).size).toBe(12);
  });
  it("only lets the laptop step be skipped", () => {
    expect(missingSteps(keys.filter((k) => k !== "laptop"))).toEqual([]);
    expect(missingSteps(keys.filter((k) => k !== "nda")).map((s) => s.key)).toEqual(["nda"]);
    expect(missingSteps([])).toHaveLength(11);
  });
  it("rejects unknown keys", () => {
    expect(isChecklistKey("nda")).toBe(true);
    expect(isChecklistKey("other")).toBe(false);
  });
});
