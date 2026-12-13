// The eight fields (14 Dec 2026) and the jobs page's addresses. The live roles of 14 Dec, by title and own
// fields, each land in the field a person would look in; 11 of them say only "Other".
import { describe, expect, it } from "vitest";
import { areaOfDomain, jobArea } from "@/components/jobs/job-area";
import { boardField, jobsHref, oldBoardRedirect } from "@/lib/board-urls";

const LIVE: [string, string[], string][] = [
  ["Marketing & Communications Expert (AI Training)", ["Other"], "finance"],
  ["Indian Language Expert with Maths Background (AI Training)", ["Languages", "Mathematics"], "languages"],
  ["Language Team Lead & QA Lead (AI Training)", ["Languages"], "languages"],
  ["Voice & Audio Recording Talent", ["Languages"], "languages"],
  ["Software Engineering Team Lead (AI Training)", ["Software"], "software"],
  ["Benchmark Task Creator: Terminal & Software (AI Training)", ["Software"], "software"],
  ["CAD & 3D Software Specialist (AI Training)", ["Other"], "design"],
  ["Embedded & Firmware Engineer (AI Evaluation)", ["Software"], "software"],
  ["Designer & Art Director (AI Training)", ["Other"], "design"],
  ["Video Editor (AI Training)", ["Other"], "design"],
  ["Language Expert (AI Training, many languages)", ["Languages"], "languages"],
  ["Data Scientist & Data Analyst (AI Training)", ["Data science"], "software"],
  ["Financial Analyst & Investment Expert (AI Training)", ["Finance"], "finance"],
  ["Rubric Design Specialist (AI Training)", ["Other"], "general"],
  ["STEM Quality Assurance Lead (AI Training)", ["Mathematics", "Physics", "Chemistry", "Biology"], "science"],
  ["Legal Expert (AI Training)", ["Law"], "law"],
  ["Compliance & Risk Expert (AI Training)", ["Finance"], "law"],
  ["Accounting, Tax & Audit Expert (AI Training)", ["Finance"], "finance"],
  ["Insurance Expert (AI Training)", ["Finance"], "finance"],
  ["Economist (AI Training)", ["Finance"], "finance"],
  ["Public Policy & Government Expert (AI Training)", ["Other"], "law"],
  ["Product & Business Professional (AI Training)", ["Other"], "finance"],
  ["Doctor & Healthcare Expert (AI Training)", ["Medicine"], "medicine"],
  ["Engineering Expert (AI Training)", ["Other"], "science"],
  ["Software Developer (AI Training)", ["Software"], "software"],
  ["Generalist AI Trainer", ["Other"], "general"],
  ["Mathematics Expert (AI Training)", ["Mathematics"], "science"],
  ["Physics Expert (AI Training)", ["Physics"], "science"],
  ["Biology Expert (AI Training)", ["Biology"], "science"],
  ["AI Trainer (Task & Prompt Creation)", ["Software"], "software"],
  ["Product & Growth Analytics Expert (AI Training)", ["Data science"], "software"],
  ["AI Data Task Evaluator (AI Training)", ["Other"], "general"],
  ["Finance, Consulting & Tech Experts (AI Training)", ["Finance"], "finance"],
  ["Chemistry Expert, Master's or PhD (AI Training)", ["Chemistry"], "science"],
  ["Gujarati Language Expert (AI Training)", ["Languages"], "languages"],
  ["PhD Domain Evaluator, Coding", ["Software"], "software"],
  ["Customer Service Agent, US English (Voice)", ["Languages"], "languages"],
  ["PDF Annotation QA Reviewer", ["Other"], "general"],
];

describe("fields", () => {
  it("puts every live role in the field a person would look in", () => {
    for (const [title, domains, key] of LIVE) expect([title, jobArea({ title, domains }).key]).toEqual([title, key]);
    const n = (k: string) => LIVE.filter((r) => jobArea({ title: r[0], domains: r[1] }).key === k).length;
    expect([n("software"), n("science"), n("medicine"), n("law"), n("finance"), n("languages"), n("design"), n("general")]).toEqual([8, 6, 1, 3, 7, 6, 3, 4]);
  });

  it("falls back to the job's own fields, then Generalist", () => {
    expect(jobArea({ title: "Reviewer", domains: ["Medicine"] }).key).toBe("medicine");
    expect(jobArea({ title: "Reviewer", domains: ["Other", "Law"] }).key).toBe("law");
    expect(jobArea({ title: "Reviewer", domains: ["Other"] }).key).toBe("general");
    expect(areaOfDomain("Data science")).toBe("software");
    expect(areaOfDomain("Other")).toBeNull();
  });
});

describe("jobs page addresses", () => {
  it("reads the field, and the old area and domain filters", () => {
    expect(boardField({ field: "law" })).toBe("law");
    expect(boardField({ field: "nonsense" })).toBe("");
    expect(boardField({ area: "stem" })).toBe("science");
    expect(boardField({ area: "finance" })).toBe("finance");
    expect(boardField({ domain: "Mathematics" })).toBe("science");
    expect(boardField({ domain: "Other" })).toBe("general");
    expect(boardField(new URLSearchParams("domain=Finance"))).toBe("finance");
  });

  it("builds links with the search and the field", () => {
    expect(jobsHref("/jobs")).toBe("/jobs");
    expect(jobsHref("/jobs", "rust", "software")).toBe("/jobs?q=rust&field=software");
    expect(jobsHref("/me/jobs", "", "law")).toBe("/me/jobs?field=law");
  });

  it("sends the board's old addresses on / to the same view on /jobs, keeping tracking", () => {
    expect(oldBoardRedirect(new URLSearchParams(""))).toBeNull();
    expect(oldBoardRedirect(new URLSearchParams("utm_source=linkedin"))).toBeNull();
    expect(oldBoardRedirect(new URLSearchParams("q=rust"))).toBe("/jobs?q=rust");
    expect(oldBoardRedirect(new URLSearchParams("area=stem"))).toBe("/jobs?field=science");
    expect(oldBoardRedirect(new URLSearchParams("domain=Finance&utm_source=x"))).toBe("/jobs?utm_source=x&field=finance");
    expect(oldBoardRedirect(new URLSearchParams("q="))).toBe("/jobs");
  });
});
