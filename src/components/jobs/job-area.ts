// A job's field (software, medicine, law, finance, STEM, languages, or AI data) and what kind of
// work it is, for the public board's rows and drawing. Same fields and line icons as the FynoLabs
// website's /jobs page (Main Website - FyonLabs: src/lib/jobAreas.ts). Icons are 24×24 line paths
// centred on 0,0. The field comes from the job's own field when it names one, else from the title.
import type { PublicJob } from "@/lib/jobs-public";

export type JobAreaKey = "software" | "medicine" | "law" | "finance" | "stem" | "languages" | "general";
export type JobArea = { key: JobAreaKey; label: string; icon: string };

export const JOB_AREAS: JobArea[] = [
  { key: "software", label: "Software", icon: "M-8 -6l-6 6 6 6M8 -6l6 6-6 6M3 -9l-6 18" },
  { key: "medicine", label: "Medicine", icon: "M0 -10v20M-10 0h20" },
  { key: "law", label: "Law", icon: "M0 -11v20M-11 -6h22M-6 9h12M-11 -6l-4 9M-11 -6l4 9M-15 3h8M11 -6l-4 9M11 -6l4 9M7 3h8" },
  { key: "finance", label: "Finance", icon: "M-11 8l7-8 6 4 9-11M5 -7h6v6" },
  { key: "stem", label: "STEM", icon: "M-6 -11h12M-4 -11v8l-8 13h24l-8-13v-8M-9 5h18" },
  { key: "languages", label: "Languages", icon: "M-12 -9h24v15h-12l-7 5v-5h-5zM-7 -3h14M-7 1h8" },
  { key: "general", label: "AI data", icon: "M-10 -10h20v20h-20zM-5 -3l3 3 6-7M-5 5h10" },
];

const BY_KEY = Object.fromEntries(JOB_AREAS.map((a) => [a.key, a])) as Record<JobAreaKey, JobArea>;

// A job's own field first ("Other" says nothing), then the title. First match wins, narrow fields first.
const FIELD_NAMES: [JobAreaKey, RegExp][] = [
  ["software", /^(software|engineering|coding|computer science)$/i],
  ["medicine", /^(medicine|medical|health|healthcare)$/i],
  ["law", /^(law|legal)$/i],
  ["finance", /^(finance|accounting|economics|consulting)$/i],
  ["stem", /^(stem|science|mathematics|math|physics|chemistry|biology)$/i],
  ["languages", /^(languages?|linguistics|translation)$/i],
];
const TITLE_RULES: [JobAreaKey, RegExp][] = [
  ["languages", /\b(language|linguist|translat|locali[sz]|english|gujarati|hindi|bengali|tamil|telugu|marathi|urdu|punjabi|spanish|french|german|japanese|arabic)/i],
  ["medicine", /\b(medic|doctor|physician|nurs|clinic|health|pharma|dental|radiolog)/i],
  ["law", /\b(law|legal|lawyer|attorney|paralegal|compliance)\b/i],
  ["finance", /\b(financ|consult|account|banking|investment|econom|actuar|tax)/i],
  ["stem", /\b(chemi|physic|math|biolog|stem|science|scientist)/i],
  ["software", /\b(software|engineer|developer|code|coding|programm|python|javascript|typescript|java|data\s+scien)/i],
];

export function jobArea(job: Pick<PublicJob, "title" | "domains">): JobArea {
  for (const d of job.domains) {
    const hit = FIELD_NAMES.find(([, re]) => re.test(d.trim()));
    if (hit) return BY_KEY[hit[0]];
  }
  const hit = TITLE_RULES.find(([, re]) => re.test(job.title));
  return BY_KEY[hit ? hit[0] : "general"];
}

// What kind of work, read from the title: the second half of the row's label ("Finance · AI training").
const KINDS: [RegExp, string][] = [
  [/\bai training\b/i, "AI training"],
  [/\bevaluat/i, "Evaluation"],
  [/\bqa\b|quality|review/i, "QA review"],
  [/\bannotat/i, "Annotation"],
  [/\bproject lead|\blead\b|manager/i, "Leadership"],
  [/\bintern/i, "Internship"],
  [/\bvoice\b|customer service/i, "Voice"],
  [/\bengineer|developer/i, "Engineering"],
];

export function jobKind(title: string): string | null {
  const hit = KINDS.find(([re]) => re.test(title));
  return hit ? hit[1] : null;
}
