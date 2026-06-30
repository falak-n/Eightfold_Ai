const SKILL_ALIASES: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  node: "Node.js",
  "node.js": "Node.js",
  nodejs: "Node.js",
  python: "Python",
  py: "Python",
  java: "Java",
  golang: "Go",
  go: "Go",
  react: "React",
  "react.js": "React",
  reactjs: "React",
  aws: "AWS",
  docker: "Docker",
  kubernetes: "Kubernetes",
  k8s: "Kubernetes",
  sql: "SQL",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  mongodb: "MongoDB",
  mongo: "MongoDB",
  html: "HTML",
  css: "CSS",
  "c++": "C++",
  cpp: "C++",
  "c#": "C#",
  csharp: "C#",
  rust: "Rust",
  ruby: "Ruby",
  rails: "Ruby on Rails",
  "ruby on rails": "Ruby on Rails",
  ml: "Machine Learning",
  "machine learning": "Machine Learning",
  ai: "Artificial Intelligence",
  "artificial intelligence": "Artificial Intelligence",
};

export function canonicalizeSkill(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const key = trimmed.toLowerCase();
  if (SKILL_ALIASES[key]) return SKILL_ALIASES[key];
  // Title-case unknown skills rather than inventing mappings
  return trimmed
    .split(/[\s-/]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function extractSkillsFromText(text: string): string[] {
  const found = new Set<string>();
  const lower = text.toLowerCase();

  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    const pattern = alias.length <= 3 ? new RegExp(`\\b${escapeRegex(alias)}\\b`, "i") : new RegExp(`\\b${escapeRegex(alias)}\\b`, "i");
    if (pattern.test(lower)) found.add(canonical);
  }

  return [...found].sort();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
