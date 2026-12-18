import OpenAI from "openai";
import { NextResponse } from "next/server";
import {
  clampScore,
  cosineSimilarity,
  DEFAULT_QUESTIONS,
  deterministicAnalysis,
  findSkills,
  type AnalysisResult,
  type InterviewQuestion,
  type Rewrite,
} from "@/lib/analysis";

export const runtime = "nodejs";
export const maxDuration = 30;

function validText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function readImpact(value: string) {
  const parsed = JSON.parse(value) as {
    score?: number;
    rewrites?: Rewrite[];
    questions?: InterviewQuestion[];
  };
  const rewrites = Array.isArray(parsed.rewrites)
    ? parsed.rewrites.filter((item) => item && typeof item.original === "string" && typeof item.improved === "string" && typeof item.reason === "string").slice(0, 4)
    : [];
  const questions = Array.isArray(parsed.questions)
    ? parsed.questions.filter((item) => item && typeof item.question === "string" && ["Technical", "System Design", "Behavioral"].includes(item.category)).slice(0, 5)
    : [];
  return {
    score: clampScore(Number(parsed.score) || 0),
    rewrites,
    questions: questions.length === 5 ? questions : DEFAULT_QUESTIONS,
  };
}

export async function POST(request: Request) {
  let body: { resumeText?: unknown; jobDescription?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!validText(body.resumeText) || !validText(body.jobDescription)) {
    return NextResponse.json({ error: "Add both your resume and the job description to continue." }, { status: 400 });
  }
  const resume = body.resumeText.trim().slice(0, 24_000);
  const jobDescription = body.jobDescription.trim().slice(0, 16_000);
  const fallback = () => NextResponse.json(deterministicAnalysis(resume, jobDescription));
  if (!process.env.OPENAI_API_KEY) return fallback();

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const [resumeEmbedding, jobEmbedding, impactResponse] = await Promise.all([
      openai.embeddings.create({ model: "text-embedding-3-small", input: resume }),
      openai.embeddings.create({ model: "text-embedding-3-small", input: jobDescription }),
      openai.chat.completions.create({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `Evaluate resume impact and role alignment, not keyword matching. Return JSON with score (0-100), rewrites (up to 4 objects with original, improved, reason), and questions (exactly 5 objects with question and category; category must be Technical, System Design, or Behavioral). Score the resume's quantified impact, action verbs, clarity, and alignment to this job. Preserve facts; never invent metrics. The improved bullets may use [add verified metric] placeholders where useful.`,
          },
          { role: "user", content: `RESUME:\n${resume}\n\nJOB DESCRIPTION:\n${jobDescription}` },
        ],
        temperature: 0.3,
      }),
    ]);
    const semantic = clampScore(Math.max(0, cosineSimilarity(resumeEmbedding.data[0].embedding, jobEmbedding.data[0].embedding)) * 100);
    const { matchedSkills, missingSkills } = findSkills(resume, jobDescription);
    const keywordCoverage = matchedSkills.length + missingSkills.length > 0
      ? matchedSkills.length / (matchedSkills.length + missingSkills.length) * 100
      : 50;
    const impact = readImpact(impactResponse.choices[0]?.message.content || "{}");
    const breakdown = { semantic, keywords: clampScore(keywordCoverage), impact: impact.score };
    const result: AnalysisResult = {
      atsScore: clampScore(semantic * 0.5 + breakdown.keywords * 0.3 + impact.score * 0.2),
      breakdown,
      matchedSkills,
      missingSkills,
      beforeAfterRewrites: impact.rewrites.length ? impact.rewrites : deterministicAnalysis(resume, jobDescription).beforeAfterRewrites,
      interviewQuestions: impact.questions,
      fallback: false,
    };
    return NextResponse.json(result);
  } catch (error) {
    console.error("AI analysis unavailable; using deterministic scoring:", error);
    return fallback();
  }
}
