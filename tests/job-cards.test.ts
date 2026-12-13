// What a job row says (9 Dec 2026: one layout for every job list; 14 Dec 2026: rows, grouped by field on the
// jobs page): posted, new, closing, the list title, where it is open, and how roles sort into fields.
import { describe, expect, it } from "vitest";
import { areaCounts, areaExamples, closingLabel, displayTitle, groupByArea, inArea, isNewJob, openNow, postedLabel, whereLabel } from "@/components/jobs/job-card-info";

const NOW = Date.parse("2026-12-09T06:00:00Z");
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const role = (title: string, domains: string[] = ["Other"], extra: Partial<{ slug: string; featured: boolean; location: string | null }> = {}) => ({
  slug: extra.slug ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  title,
  domains,
  featured: extra.featured ?? false,
  location: extra.location ?? "Remote",
});

describe("job rows", () => {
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

  it("drops the repeated (AI Training) from list titles and keeps the rest", () => {
    expect(displayTitle("Economist (AI Training)")).toBe("Economist");
    expect(displayTitle("Embedded & Firmware Engineer (AI Evaluation)")).toBe("Embedded & Firmware Engineer");
    expect(displayTitle("Language Expert (AI Training, many languages)")).toBe("Language Expert (many languages)");
    expect(displayTitle("AI Trainer (Task & Prompt Creation)")).toBe("AI Trainer (Task & Prompt Creation)");
    expect(displayTitle("Generalist AI Trainer")).toBe("Generalist AI Trainer");
  });

  it("names where a role is open only when it is not open everywhere", () => {
    expect(whereLabel("Remote")).toBeNull();
    expect(whereLabel(null)).toBeNull();
    expect(whereLabel("Remote (India)")).toBe("India");
    expect(whereLabel("Remote (US, UK, Canada, Australia, New Zealand, Ireland)")).toBe("US, UK, Canada +3");
    expect(whereLabel("Bengaluru")).toBe("Bengaluru");
  });

  it("counts and groups roles by field, in the fields' order, and filters by one", () => {
    const jobs = [role("Economist (AI Training)", ["Finance"]), role("Software Developer (AI Training)", ["Software"]), role("Legal Expert (AI Training)", ["Law"]), role("Insurance Expert (AI Training)", ["Finance"])];
    expect(areaCounts(jobs).map((c) => [c.area.key, c.n])).toEqual([
      ["software", 1],
      ["law", 1],
      ["finance", 2],
    ]);
    expect(groupByArea(jobs).map((g) => [g.area.label, g.jobs.length])).toEqual([
      ["Software & data", 1],
      ["Law & policy", 1],
      ["Finance & business", 2],
    ]);
    expect(inArea(jobs, "finance")).toHaveLength(2);
    expect(inArea(jobs, "")).toHaveLength(4);
  });

  it("picks Open now: featured first, then the broadest role of each field", () => {
    const jobs = [
      role("Software Engineering Team Lead (AI Training)", ["Software"]),
      role("Software Developer (AI Training)", ["Software"]),
      role("Gujarati Language Expert (AI Training)", ["Languages"], { location: "Remote (India)" }),
      role("Voice & Audio Recording Talent", ["Languages"]),
      role("PDF Annotation QA Reviewer", ["Other"], { featured: true }),
    ];
    expect(openNow(jobs, 3).map((j) => j.title)).toEqual(["PDF Annotation QA Reviewer", "Software Developer (AI Training)", "Voice & Audio Recording Talent"]);
    expect(openNow(jobs, 10)).toHaveLength(5);
  });

  it("names a few roles under a field, shortest first", () => {
    expect(areaExamples([{ title: "Insurance Expert (AI Training)" }, { title: "Economist (AI Training)" }, { title: "Accounting, Tax & Audit Expert (AI Training)" }], 2)).toEqual({ names: ["Economist", "Insurance Expert"], more: 1 });
  });
});
