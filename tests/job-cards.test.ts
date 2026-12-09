// The job card's words (9 Dec 2026: one card for every job list): posted, new, closing, field, skills,
// and the field filters' counts.
import { describe, expect, it } from "vitest";
import { cardField, cardSkills, closingLabel, fieldCounts, inField, isNewJob, postedLabel, yearsLabel } from "@/components/jobs/job-card-info";

const NOW = Date.parse("2026-12-09T06:00:00Z");
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

describe("job cards", () => {
  it("says when a role was posted", () => {
    expect(postedLabel(daysAgo(0), NOW)).toBe("Posted today");
    expect(postedLabel(daysAgo(1), NOW)).toBe("Posted yesterday");
    expect(postedLabel(daysAgo(5), NOW)).toBe("Posted 5 days ago");
    expect(postedLabel("2026-10-01T00:00:00Z", NOW)).toBe("Posted 1 Oct");
    expect(postedLabel("not a date", NOW)).toBe("");
    // A date a little in the future (clock skew) is today, never "-1 days ago".
    expect(postedLabel(new Date(NOW + 60_000).toISOString(), NOW)).toBe("Posted today");
  });

  it("marks a role New for three days only", () => {
    expect(isNewJob(daysAgo(0), NOW)).toBe(true);
    expect(isNewJob(daysAgo(2.9), NOW)).toBe(true);
    expect(isNewJob(daysAgo(3), NOW)).toBe(false);
    expect(isNewJob(daysAgo(5), NOW)).toBe(false);
  });

  it("says a role closes soon only in its last two weeks", () => {
    expect(closingLabel(null, "2026-12-09")).toBeNull();
    expect(closingLabel("2026-12-09", "2026-12-09")).toBe("Closes today");
    expect(closingLabel("2026-12-10", "2026-12-09")).toBe("Closes tomorrow");
    expect(closingLabel("2026-12-14", "2026-12-09")).toBe("Closes in 5 days");
    expect(closingLabel("2026-12-30", "2026-12-09")).toBeNull();
    expect(closingLabel("2026-12-06", "2026-12-09")).toBeNull();
  });

  it("names a real field, never Other", () => {
    expect(cardField(["Other"])).toBeNull();
    expect(cardField(["Other", "Finance"])).toBe("Finance");
    expect(cardField(["Mathematics", "Physics"])).toBe("Mathematics");
    expect(cardField([])).toBeNull();
  });

  it("asks for experience only when the role does", () => {
    expect(yearsLabel(null)).toBeNull();
    expect(yearsLabel(0)).toBeNull();
    expect(yearsLabel(1)).toBe("1+ year");
    expect(yearsLabel(3)).toBe("3+ years");
  });

  it("shows four skills and how many more, without repeats", () => {
    expect(cardSkills(["Python", "SQL", "R", "Statistics", "Pandas", "python"])).toEqual({ shown: ["Python", "SQL", "R", "Statistics"], more: 1 });
    expect(cardSkills([])).toEqual({ shown: [], more: 0 });
  });

  it("counts roles per field, most first and Other last, and filters by field", () => {
    const jobs = [{ domains: ["Finance"] }, { domains: ["Finance", "Other"] }, { domains: ["Other"] }, { domains: ["Software"] }, { domains: ["Other"] }, { domains: ["Other"] }];
    expect(fieldCounts(jobs)).toEqual([
      { field: "Finance", n: 2 },
      { field: "Software", n: 1 },
      { field: "Other", n: 4 },
    ]);
    expect(inField(jobs, "finance")).toHaveLength(2);
    expect(inField(jobs, "")).toHaveLength(6);
  });
});
