// A job's field, one of eight (14 Dec 2026, Prashant chose a landing page plus a jobs page): the landing's
// "Fields we hire for" tiles, the board's field chips and its groups all use these, in this order. The
// field comes from the title first (narrow words before broad ones: "Financial Analyst" is finance, "Data
// Analyst" is data), then from the job's own fields, else Generalist. 11 live roles say only "Other", so
// the title decides most of them. Icons are 24×24 line paths centred on 0,0, in the site's line style.
import type { PublicJob } from "@/lib/jobs-public";

export type JobAreaKey = "software" | "science" | "medicine" | "law" | "finance" | "languages" | "design" | "general";
export type JobArea = { key: JobAreaKey; label: string; /** The chip's name, so the eight fit on one line. */ short: string; icon: string };

export const JOB_AREAS: JobArea[] = [
  { key: "software", label: "Software & data", short: "Software", icon: "M-8 -6l-6 6 6 6M8 -6l6 6-6 6M3 -9l-6 18" },
  { key: "science", label: "Science & maths", short: "Science", icon: "M-6 -11h12M-4 -11v8l-8 13h24l-8-13v-8M-9 5h18" },
  { key: "medicine", label: "Medicine & health", short: "Medicine", icon: "M0 -10v20M-10 0h20" },
  { key: "law", label: "Law & policy", short: "Law", icon: "M0 -11v20M-11 -6h22M-6 9h12M-11 -6l-4 9M-11 -6l4 9M-15 3h8M11 -6l-4 9M11 -6l4 9M7 3h8" },
  { key: "finance", label: "Finance & business", short: "Finance", icon: "M-11 8l7-8 6 4 9-11M5 -7h6v6" },
  { key: "languages", label: "Languages & voice", short: "Languages", icon: "M-12 -9h24v15h-12l-7 5v-5h-5zM-7 -3h14M-7 1h8" },
  { key: "design", label: "Design & media", short: "Design", icon: "M-11 -8h22v16h-22zM-11 4l7-6 6 5 3-3 6 5M3 -5h3v3h-3z" },
  { key: "general", label: "Generalist & AI data", short: "Generalist", icon: "M-10 -10h20v20h-20zM-5 -3l3 3 6-7M-5 5h10" },
];

const BY_KEY = Object.fromEntries(JOB_AREAS.map((a) => [a.key, a])) as Record<JobAreaKey, JobArea>;

export const isAreaKey = (s: string): s is JobAreaKey => Object.prototype.hasOwnProperty.call(BY_KEY, s);
export const areaByKey = (key: JobAreaKey): JobArea => BY_KEY[key];

// The title, first match wins. Data comes before finance and software (analytics is data work, a financial
// analyst is finance); design before software (CAD software is design work); "designer", not "design",
// so a rubric design role stays with the generalists.
const TITLE_RULES: [JobAreaKey, RegExp][] = [
  ["languages", /\b(language|linguist|translat|locali[sz]|interpret|transcri|voice|audio|speech|accent|customer service|english|gujarati|hindi|bengali|tamil|telugu|marathi|urdu|punjabi|kannada|malayalam|spanish|french|german|italian|portuguese|dutch|japanese|korean|chinese|mandarin|arabic)/i],
  ["medicine", /\b(medic|doctor|physician|nurs|clinic|health|pharma|dental|dentist|radiolog|surgeon|patholog|psychiatr|veterinar)/i],
  ["law", /\b(law|lawyer|legal|attorney|paralegal|compliance|regulat\w*|policy|government)\b/i],
  ["software", /\b(data scien\w*|data analy\w*|analytics|machine learning)\b/i],
  ["finance", /\b(financ\w*|invest\w*|account\w*|tax|audit\w*|insur\w*|econom\w*|actuar\w*|bank\w*|consult\w*|business|marketing|sales|communications|product manag\w*)\b/i],
  ["design", /\b(designers?|art direct\w*|graphic|illustrat\w*|animat\w*|video|film|motion|photograph\w*|cad|3d|ux|ui|creative)\b/i],
  ["software", /\b(software|developers?|programm\w*|coding|coders?|code|firmware|embedded|full[- ]?stack|front[- ]?end|back[- ]?end|devops|terminal|benchmark|python|javascript|typescript|java|rust|golang|sql)\b/i],
  ["science", /\b(math\w*|physic\w*|chemi\w*|biolog\w*|stem|scien\w*|engineering|mechanical|civil|electrical|aerospace|geolog\w*|astronom\w*|statistic\w*)\b/i],
];

// The job's own fields ("Other" says nothing), when the title names none.
const DOMAIN_RULES: [JobAreaKey, RegExp][] = [
  ["software", /^(software|engineering|coding|computer science|data science|data|machine learning)$/i],
  ["science", /^(stem|science|mathematics|maths?|physics|chemistry|biology)$/i],
  ["medicine", /^(medicine|medical|health|healthcare)$/i],
  ["law", /^(law|legal|policy)$/i],
  ["finance", /^(finance|accounting|economics|consulting|business)$/i],
  ["languages", /^(languages?|linguistics|translation|voice)$/i],
  ["design", /^(design|media|creative)$/i],
];

/** The field a raw job field ("Mathematics", "Data science") belongs to, or null ("Other"). */
export function areaOfDomain(domain: string): JobAreaKey | null {
  const d = domain.trim();
  return DOMAIN_RULES.find(([, re]) => re.test(d))?.[0] ?? null;
}

export function jobArea(job: Pick<PublicJob, "title" | "domains">): JobArea {
  const byTitle = TITLE_RULES.find(([, re]) => re.test(job.title));
  if (byTitle) return BY_KEY[byTitle[0]];
  for (const d of job.domains) {
    const k = areaOfDomain(d);
    if (k) return BY_KEY[k];
  }
  return BY_KEY.general;
}
