import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 20;

type Evaluation = {
  situationScore: number;
  taskScore: number;
  actionScore: number;
  resultScore: number;
  strengths: string[];
  gaps: string[];
  modelAnswer: string;
  overallScore: number;
  fallback: boolean;
};

function fallbackEvaluation(answer: string): Evaluation {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  const contains = (terms: string[]) => terms.some((term) => new RegExp(`\\b${term}\\b`, "i").test(answer));
  const scores = {
    situationScore: contains(["when", "while", "context", "project", "team"]) ? 7 : 4,
    taskScore: contains(["responsible", "goal", "task", "needed", "asked"]) ? 7 : 4,
    actionScore: contains(["I ", "led", "built", "created", "implemented", "decided", "measured"]) ? 7 : 4,
    resultScore: contains(["%", "result", "reduced", "increased", "improved", "delivered", "saved"]) ? 8 : 4,
  };
  const mean = (Object.values(scores).reduce((sum, score) => sum + score, 0) / 4);
  return {
    ...scores,
    strengths: [words.length >= 50 ? "You provided enough detail to establish context." : "You responded directly to the prompt."],
    gaps: [
      contains(["situation", "project", "when"]) ? "Clarify the specific situation and stakes." : "Set the scene with a concise situation and stakes.",
      contains(["%", "result", "reduced", "increased", "improved"]) ? "Make the result and your personal contribution explicit." : "Close with a measurable outcome or what you learned.",
    ],
    modelAnswer: "In [specific situation], the team needed to [clear task]. I was responsible for [your ownership]. I [specific actions and decisions], working with [partners/tools] and tracking [measure]. As a result, [verified outcome with metric]. I learned [relevant reflection].",
    overallScore: Math.round(mean * 10) / 10,
    fallback: true,
  };
}

export async function POST(request: Request) {
  let body: { question?: unknown; answer?: unknown; category?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (typeof body.question !== "string" || typeof body.answer !== "string" || !body.answer.trim()) {
    return NextResponse.json({ error: "A question and candidate answer are required." }, { status: 400 });
  }
  const question = body.question.trim().slice(0, 2_000);
  const answer = body.answer.trim().slice(0, 8_000);
  if (!process.env.OPENAI_API_KEY) return NextResponse.json(fallbackEvaluation(answer));
  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Evaluate this interview answer using the STAR method. Return JSON with situationScore, taskScore, actionScore, resultScore (each 0-10), strengths (2-3 concise strings), gaps (2-3 concise strings), and modelAnswer (a realistic, polished answer that preserves the candidate's facts; use placeholders instead of invented details). Score evidence and clarity, not accent or length. Be constructive and specific.",
        },
        { role: "user", content: `Question (${String(body.category || "Interview")}): ${question}\n\nCandidate answer:\n${answer}` },
      ],
      temperature: 0.25,
    });
    const raw = JSON.parse(response.choices[0]?.message.content || "{}") as Partial<Evaluation>;
    const keys = ["situationScore", "taskScore", "actionScore", "resultScore"] as const;
    const scores = Object.fromEntries(keys.map((key) => [key, Math.max(0, Math.min(10, Number(raw[key]) || 0))])) as Pick<Evaluation, typeof keys[number]>;
    const overallScore = Math.round(Object.values(scores).reduce((sum, score) => sum + score, 0) / 4 * 10) / 10;
    const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, 4) : [];
    return NextResponse.json({
      ...scores,
      strengths: list(raw.strengths),
      gaps: list(raw.gaps),
      modelAnswer: typeof raw.modelAnswer === "string" ? raw.modelAnswer : fallbackEvaluation(answer).modelAnswer,
      overallScore,
      fallback: false,
    } satisfies Evaluation);
  } catch (error) {
    console.error("Interview evaluation unavailable; using deterministic rubric:", error);
    return NextResponse.json(fallbackEvaluation(answer));
  }
}
