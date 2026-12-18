export type QuestionCategory = "Technical" | "System Design" | "Behavioral";

export type InterviewQuestion = {
  question: string;
  category: QuestionCategory;
};

export type Rewrite = {
  original: string;
  improved: string;
  reason: string;
};

export type AnalysisResult = {
  atsScore: number;
  breakdown: {
    semantic: number;
    keywords: number;
    impact: number;
  };
  matchedSkills: string[];
  missingSkills: string[];
  beforeAfterRewrites: Rewrite[];
  interviewQuestions: InterviewQuestion[];
  fallback: boolean;
};

export const SKILL_TERMS = [
  "Python", "TypeScript", "JavaScript", "Go", "Java", "C++", "React",
  "Next.js", "Node.js", "FastAPI", "REST APIs", "GraphQL", "PostgreSQL",
  "SQL", "Redis", "MongoDB", "AWS", "Azure", "GCP", "Docker",
  "Kubernetes", "CI/CD", "distributed systems", "system design",
  "machine learning", "LLM", "RAG", "embeddings", "vector databases",
  "prompt engineering", "model evaluation", "LangChain", "PyTorch",
  "TensorFlow", "data pipelines", "observability",
];

export const DEFAULT_QUESTIONS: InterviewQuestion[] = [
  { question: "How have you designed and evaluated a retrieval-augmented generation system for a real production use case?", category: "Technical" },
  { question: "Walk me through how you would design a reliable, low-latency LLM service that can support a large increase in traffic.", category: "System Design" },
  { question: "Tell me about a time you improved the reliability or performance of a production service. What did you measure?", category: "Behavioral" },
  { question: "How do you decide whether a problem should be solved with an LLM, and how do you evaluate the result?", category: "Technical" },
  { question: "Describe a time you aligned product and engineering stakeholders around a difficult technical trade-off.", category: "Behavioral" },
];

export function normalizeSkill(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim().replace(/\s+/g, " ");
}

export function findSkills(resume: string, jobDescription: string) {
  const resumeNormalized = ` ${normalizeSkill(resume)} `;
  const jobNormalized = ` ${normalizeSkill(jobDescription)} `;
  const contains = (text: string, skill: string) => text.includes(` ${normalizeSkill(skill)} `);
  const relevantSkills = SKILL_TERMS.filter((skill) => contains(jobNormalized, skill));
  const matchedSkills = relevantSkills.filter((skill) => contains(resumeNormalized, skill));
  const missingSkills = relevantSkills.filter((skill) => !contains(resumeNormalized, skill));
  return { matchedSkills, missingSkills };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function deterministicAnalysis(resume: string, jobDescription: string): AnalysisResult {
  const { matchedSkills, missingSkills } = findSkills(resume, jobDescription);
  const keywordScore = matchedSkills.length + missingSkills.length
    ? (matchedSkills.length / (matchedSkills.length + missingSkills.length)) * 100
    : 50;
  const hasMetrics = /\b\d+(?:[.,]\d+)?%?\b/.test(resume);
  const actionVerbs = /\b(built|led|designed|improved|launched|reduced|increased|created|delivered|owned|developed|implemented)\b/i;
  const impactScore = (hasMetrics ? 55 : 35) + (actionVerbs.test(resume) ? 30 : 10) + (resume.length > 900 ? 15 : 5);
  const semanticScore = clampScore(Math.min(88, 42 + Math.min(resume.length, jobDescription.length) / 100 + matchedSkills.length * 2));
  const role = jobDescription.split(/\n/).map((line) => line.trim()).find((line) => line && line.length < 80 && !/^[•*-]/.test(line)) || "this role";
  const technicalSkill = matchedSkills[0] || "your technical strengths";
  const growthSkill = missingSkills[0] || "the role's core technical skills";
  const breakdown = {
    semantic: semanticScore,
    keywords: clampScore(keywordScore),
    impact: clampScore(impactScore),
  };
  const rewrites = resume.split(/\n/).map((line) => line.trim()).filter((line) => /^[•*-]\s+/.test(line)).slice(0, 3).map((line) => {
    const original = line.replace(/^[•*-]\s+/, "");
    return {
      original,
      improved: `${original.replace(/[.!?]+$/, "")} [Add verified scope or outcome detail if accurate.]`,
      reason: "Replace the bracketed prompt with a real measure or scope; remove it if it is not relevant.",
    };
  });
  return {
    atsScore: clampScore(breakdown.semantic * 0.5 + breakdown.keywords * 0.3 + breakdown.impact * 0.2),
    breakdown,
    matchedSkills,
    missingSkills,
    beforeAfterRewrites: rewrites,
    interviewQuestions: [
      { question: `Tell me about a project where you used ${technicalSkill} to solve a problem relevant to the ${role} role.`, category: "Technical" },
      { question: `How would you design a reliable production system for a ${role} use case, and what trade-offs would you consider?`, category: "System Design" },
      { question: "Describe a time you improved a production system. What did you change, and how did you measure the result?", category: "Behavioral" },
      { question: `This role emphasizes ${growthSkill}. How have you approached a similar challenge, or how would you build that capability?`, category: "Technical" },
      { question: "Tell me about a time you worked across teams to deliver a technically complex project.", category: "Behavioral" },
    ],
    fallback: true,
  };
}
