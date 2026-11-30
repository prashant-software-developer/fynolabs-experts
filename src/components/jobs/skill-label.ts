// How a skill reads on the public job pages. Skills are stored in lower case (src/lib/match/dictionary.ts),
// and CSS capitalize turned them into "Latex", "Llms" or "Sql". Known names get their usual spelling;
// anything else starts with a capital letter, and text someone typed with capitals stays as it is.
const SPELLING: Record<string, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  php: "PHP",
  sql: "SQL",
  matlab: "MATLAB",
  "c#": "C#",
  "c++": "C++",
  "node.js": "Node.js",
  "next.js": "Next.js",
  fastapi: "FastAPI",
  "html/css": "HTML/CSS",
  graphql: "GraphQL",
  "rest apis": "REST APIs",
  aws: "AWS",
  gcp: "GCP",
  "ci/cd": "CI/CD",
  postgresql: "PostgreSQL",
  mongodb: "MongoDB",
  "power bi": "Power BI",
  pytorch: "PyTorch",
  tensorflow: "TensorFlow",
  jax: "JAX",
  "scikit-learn": "scikit-learn",
  numpy: "NumPy",
  scipy: "SciPy",
  nlp: "NLP",
  llms: "LLMs",
  rag: "RAG",
  rlhf: "RLHF",
  latex: "LaTeX",
};

export function skillLabel(skill: string): string {
  const s = skill.trim();
  const known = SPELLING[s.toLowerCase()];
  if (known) return known;
  if (/[A-Z]/.test(s)) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
