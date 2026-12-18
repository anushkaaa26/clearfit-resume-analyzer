"use client";

import {
  ArrowDownToLine, ArrowLeft, ArrowRight, AudioLines, BadgeCheck, BriefcaseBusiness,
  Check, CheckCircle2, ChevronRight, CircleHelp, Clipboard, FileText, Gauge,
  LoaderCircle, LogOut, Mic, MicOff, Sparkles, Target, Upload, Volume2, X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SAMPLE_JOB, SAMPLE_RESUME } from "@/lib/demo-data";
import type { AnalysisResult, InterviewQuestion } from "@/lib/analysis";

type User = { email: string };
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
type AnswerRecord = { question: InterviewQuestion; answer: string; evaluation: Evaluation };
type SpeechRecognitionResultEvent = Event & { results: SpeechRecognitionResultList };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const STEPS = ["Upload & Match", "ATS Diagnostics", "Voice Mock Interview", "Final Scorecard"];
const CATEGORIES: Record<string, string> = {
  Technical: "badge-blue",
  "System Design": "badge-violet",
  Behavioral: "badge-amber",
};

async function postJson<T>(url: string, data: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
  return result as T;
}

function ScoreRing({ score }: { score: number }) {
  const circumference = 2 * Math.PI * 53;
  return (
    <div className="score-ring">
      <svg viewBox="0 0 124 124" aria-label={`ATS score ${score} out of 100`}>
        <circle className="ring-track" cx="62" cy="62" r="53" />
        <circle
          className="ring-progress"
          cx="62"
          cy="62"
          r="53"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
        />
      </svg>
      <div className="ring-value">
        <strong className="tabular">{score}</strong>
        <span>out of 100</span>
      </div>
    </div>
  );
}

function AppLogo() {
  return <div className="brand-mark"><Sparkles size={16} strokeWidth={2.2} /><span>clearfit</span></div>;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [resume, setResume] = useState("");
  const [job, setJob] = useState("");
  const [fileName, setFileName] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [answer, setAnswer] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const dictationBaseRef = useRef("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/auth").then((response) => response.json()).then((data: { user: User | null }) => {
      if (data.user) setUser(data.user);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (step !== 2 || evaluation) return;
    const timer = window.setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [step, evaluation, answers.length]);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const questions = analysis?.interviewQuestions || [];
  const currentQuestion = questions[answers.length];
  const loadSample = useCallback(() => {
    setResume(SAMPLE_RESUME);
    setJob(SAMPLE_JOB);
    setAnalysis(null);
    setAnswers([]);
    setEvaluation(null);
    setAnswer("");
    setError("");
    setFileName("Sample resume loaded");
    setStep(0);
  }, []);

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      const result = await postJson<{ user: User }>("/api/auth", { action: authMode, email, password });
      setUser(result.user);
    } catch (issue) {
      setAuthError(issue instanceof Error ? issue.message : "Unable to sign in.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    try {
      await postJson("/api/auth", { action: "logout" });
    } finally {
      setUser(null);
      setResume("");
      setJob("");
      setStep(0);
    }
  }

  async function parseFile(file?: File) {
    if (!file) return;
    setError("");
    setBusy(true);
    setFileName(file.name);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/parse-pdf", { method: "POST", body: formData });
      const result = await response.json() as { text?: string; error?: string };
      if (!response.ok || !result.text) throw new Error(result.error || "Could not extract text from this PDF.");
      setResume(result.text);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "PDF upload failed.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function runAnalysis() {
    setBusy(true);
    setError("");
    try {
      const result = await postJson<AnalysisResult>("/api/analyze", { resumeText: resume, jobDescription: job });
      setAnalysis(result);
      setStep(1);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Analysis failed.");
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setError("Clipboard access is unavailable in this browser.");
    }
  }

  function toggleDictation() {
    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
      return;
    }
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Voice dictation is not supported in this browser. You can type your answer instead.");
      return;
    }
    const recognition = new Recognition();
    dictationBaseRef.current = answer.trim();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0]?.transcript || "").join(" ");
      setAnswer([dictationBaseRef.current, transcript].filter(Boolean).join(" "));
    };
    recognition.onerror = () => {
      setRecording(false);
      setError("Voice capture was interrupted. You can continue by typing your answer.");
    };
    recognition.onend = () => setRecording(false);
    recognitionRef.current = recognition;
    recognition.start();
    setRecording(true);
    setError("");
  }

  function readQuestion() {
    if (!currentQuestion || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(currentQuestion.question));
  }

  async function evaluateAnswer() {
    if (!currentQuestion || !answer.trim()) return;
    recognitionRef.current?.stop();
    setRecording(false);
    setBusy(true);
    setError("");
    try {
      const result = await postJson<Evaluation>("/api/interview", {
        question: currentQuestion.question,
        category: currentQuestion.category,
        answer,
      });
      setEvaluation(result);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not score this answer.");
    } finally {
      setBusy(false);
    }
  }

  function nextQuestion() {
    if (!currentQuestion || !evaluation) return;
    setAnswers((previous) => [...previous, { question: currentQuestion, answer, evaluation }]);
    setEvaluation(null);
    setAnswer("");
    setElapsed(0);
    if (answers.length + 1 >= questions.length) setStep(3);
  }

  function downloadReport() {
    const average = answers.length ? answers.reduce((sum, item) => sum + item.evaluation.overallScore, 0) / answers.length : 0;
    const strengths = Array.from(new Set(answers.flatMap((item) => item.evaluation.strengths)));
    const gaps = Array.from(new Set(answers.flatMap((item) => item.evaluation.gaps)));
    const lines = [
      "# Clearfit · Interview scorecard", "",
      `**Candidate:** ${user?.email || "Interactive demo"}`,
      `**ATS match:** ${analysis?.atsScore ?? "—"}/100`,
      `**Interview average:** ${average.toFixed(1)}/10`,
      `**Questions answered:** ${answers.length}`,
      `**Generated:** ${new Date().toLocaleDateString()}`, "",
      "## ATS skill match", "",
      `**Matched:** ${analysis?.matchedSkills.join(", ") || "None identified"}`,
      `**Practice / add evidence for:** ${analysis?.missingSkills.join(", ") || "No gaps identified"}`, "",
      "## Interview strengths", "",
      ...(strengths.length ? strengths.map((item) => `- ${item}`) : ["- No answers scored yet."]), "",
      "## Priority areas to practice", "",
      ...(gaps.length ? gaps.map((item) => `- ${item}`) : ["- Add interview answers to see focused feedback."]), "",
      "## Answer-by-answer notes", "",
      ...answers.flatMap((item, index) => [
        `### ${index + 1}. ${item.question.question}`,
        `**${item.question.category} · ${item.evaluation.overallScore}/10**`,
        "", item.answer, "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clearfit-interview-report.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!user && step === 0 && !resume && !job) {
    return (
      <main className="auth-page">
        <div className="auth-top"><AppLogo /><span className="auth-top-note">A clearer path to your next role</span></div>
        <div className="auth-layout">
          <section className="auth-story">
            <div className="eyebrow"><span className="eyebrow-dot" /> YOUR CAREER, IN FOCUS</div>
            <h1>Make your next<br />move <em>count.</em></h1>
            <p>Get a clear read on your resume, sharpen your story, and walk into every interview ready.</p>
            <div className="story-foot">
              <div className="avatar-stack"><i>MC</i><i>JL</i><i>AK</i></div>
              <span>Built for thoughtful, ambitious people.</span>
            </div>
            <div className="auth-grid-note">
              <div><span>01</span><strong>Understand your fit</strong><small>See the signal in your resume.</small></div>
              <div><span>02</span><strong>Practice with purpose</strong><small>Feedback grounded in STAR.</small></div>
            </div>
          </section>
          <section className="auth-card">
            <div className="auth-card-heading">
              <span className="auth-icon"><BriefcaseBusiness size={19} /></span>
              <span className="micro-label">YOUR WORKSPACE</span>
            </div>
            <h2>{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
            <p className="auth-subtitle">A little preparation changes everything.</p>
            <form onSubmit={submitAuth} className="auth-form">
              <label htmlFor="email">Email address</label>
              <input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <label htmlFor="password">Password <span>8+ characters</span></label>
              <input id="password" type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
              {authError && <p className="form-error">{authError}</p>}
              <button className="button button-dark auth-submit" type="submit" disabled={authBusy}>
                {authBusy ? <LoaderCircle className="spin" size={16} /> : null}
                {authMode === "login" ? "Sign in" : "Create account"} <ArrowRight size={16} />
              </button>
            </form>
            <div className="auth-switch">
              {authMode === "login" ? "New here?" : "Already have an account?"}
              <button onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setAuthError(""); }}>
                {authMode === "login" ? "Create an account" : "Sign in"}
              </button>
            </div>
            <div className="or-divider"><span>OR</span></div>
            <button className="button button-demo" onClick={() => { loadSample(); setUser(null); }}>
              <Sparkles size={16} /> Try Interactive Demo (No Login)
            </button>
            <p className="demo-caption">Explore a complete sample with a realistic AI engineer profile.</p>
            <div className="secure-note"><BadgeCheck size={14} /> Private by design <span>·</span> Your data stays yours</div>
          </section>
        </div>
        <div className="auth-bottom"><span>© 2026 Clearfit</span><span>Clarity, confidence, and a little practice.</span></div>
      </main>
    );
  }

  const answeredAverage = answers.length
    ? answers.reduce((sum, item) => sum + item.evaluation.overallScore, 0) / answers.length
    : 0;
  const reportStrengths = Array.from(new Set(answers.flatMap((item) => item.evaluation.strengths))).slice(0, 5);
  const reportGaps = Array.from(new Set(answers.flatMap((item) => item.evaluation.gaps))).slice(0, 5);

  return (
    <main className="app-shell">
      <header className="workspace-header">
        <div className="header-brand"><AppLogo /><span className="brand-divider" /><span className="workspace-name">Career workspace</span></div>
        <div className="header-actions">
          <button className="button button-sample" onClick={loadSample}><Sparkles size={14} /> Load Sample Resume + JD</button>
          {user ? <div className="user-chip"><span className="user-avatar">{user.email.slice(0, 1).toUpperCase()}</span><span>{user.email}</span><button aria-label="Sign out" onClick={logout}><LogOut size={14} /></button></div> : <span className="demo-chip"><span /> Interactive demo</span>}
        </div>
      </header>

      <div className="workspace">
        <div className="workspace-intro">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> YOUR CAREER, IN FOCUS</div>
            <h1>Prepare with <em>clarity.</em></h1>
            <p>Make your experience make sense for the opportunity ahead.</p>
          </div>
          <div className="step-count">STEP <strong>0{Math.min(step + 1, 4)}</strong> <span>/ 04</span></div>
        </div>

        <nav className="stepper" aria-label="Preparation steps">
          {STEPS.map((title, index) => (
            <button key={title} className={`stepper-item ${step === index ? "active" : ""} ${step > index ? "complete" : ""}`} onClick={() => {
              if (index <= 1 || (analysis && index === 2) || (answers.length > 0 && index === 3)) setStep(index);
            }}>
              <span className="stepper-number">{step > index ? <Check size={13} /> : `0${index + 1}`}</span>
              <span className="stepper-title">{title}</span>
              {index < STEPS.length - 1 && <ChevronRight className="stepper-chevron" size={14} />}
            </button>
          ))}
        </nav>

        {error && <div className="alert-error" role="alert"><CircleHelp size={16} /><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}

        {step === 0 && (
          <section className="input-step">
            <div className="section-heading">
              <div><span className="section-kicker">01 / START HERE</span><h2>Bring your experience into focus.</h2><p>Share your resume and the role you have in mind. We’ll take it from there.</p></div>
              <div className="privacy-note"><BadgeCheck size={15} /> Your information is private</div>
            </div>
            <div className="input-grid">
              <div className="input-panel">
                <div className="panel-title-row"><div><span className="panel-number">A</span><h3>Your resume</h3></div><span className="optional-note">PDF or plain text</span></div>
                <div className="dropzone" onClick={() => fileInputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void parseFile(event.dataTransfer.files[0]); }}>
                  <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" onChange={(event) => void parseFile(event.target.files?.[0])} hidden />
                  <span className="upload-icon">{busy && !analysis ? <LoaderCircle className="spin" size={19} /> : <Upload size={19} />}</span>
                  <span className="drop-title">{fileName || "Drop your resume here"}</span>
                  <span className="drop-hint">or <u>browse files</u> · PDF up to 10 MB</span>
                </div>
                <div className="or-text"><span /> OR PASTE YOUR RESUME <span /></div>
                <textarea className="resume-textarea" value={resume} onChange={(event) => setResume(event.target.value)} placeholder="Paste your resume text here — experience, projects, skills, all of it." aria-label="Resume text" />
                <div className="textarea-meta"><span>Readable text works best</span><span className="tabular">{resume.length.toLocaleString()} characters</span></div>
              </div>
              <div className="input-panel job-panel">
                <div className="panel-title-row"><div><span className="panel-number">B</span><h3>The opportunity</h3></div><span className="optional-note">Job description</span></div>
                <div className="job-label"><Target size={14} /> ROLE YOU’RE EXPLORING</div>
                <textarea className="job-textarea" value={job} onChange={(event) => setJob(event.target.value)} placeholder={"Paste the job description here.\n\nInclude the responsibilities, qualifications, and skills that matter most for this role."} aria-label="Job description" />
                <div className="textarea-meta"><span>We’ll compare the role to your experience</span><span className="tabular">{job.length.toLocaleString()} characters</span></div>
              </div>
            </div>
            <div className="input-footer">
              <span><FileText size={14} /> Your resume is only used to generate your report.</span>
              <button className="button button-dark button-large" onClick={runAnalysis} disabled={busy || !resume.trim() || !job.trim()}>
                {busy ? <><LoaderCircle className="spin" size={16} /> Finding your fit…</> : <>Analyze my fit <ArrowRight size={16} /></>}
              </button>
            </div>
          </section>
        )}

        {step === 1 && analysis && (
          <section className="diagnostics-step">
            <div className="section-heading diagnostics-heading">
              <div><span className="section-kicker">02 / YOUR MATCH REPORT</span><h2>A clearer picture of your fit.</h2><p>Here’s where your experience meets the opportunity — and where you can close the gap.</p></div>
              <button className="text-button" onClick={() => setStep(0)}><ArrowLeft size={15} /> Edit your inputs</button>
            </div>
            {analysis.fallback && <div className="fallback-note"><Sparkles size={14} /> Instant estimate shown. Connect AI for semantic resume analysis and tailored feedback.</div>}
            <div className="score-overview">
              <div className="score-summary">
                <ScoreRing score={analysis.atsScore} />
                <div><span className="section-kicker">YOUR ATS MATCH</span><h3>{analysis.atsScore >= 80 ? "Strong alignment" : analysis.atsScore >= 60 ? "A promising match" : "Room to strengthen"}</h3><p>A useful signal, not the whole story. Your experience deserves context.</p></div>
              </div>
              <div className="breakdown-card">
                <div className="breakdown-heading"><span>Score breakdown</span><span className="weight-label">WEIGHTED FIT</span></div>
                {([
                  ["Semantic match", analysis.breakdown.semantic, "50%", "bar-ink"],
                  ["Skills & keywords", analysis.breakdown.keywords, "30%", "bar-green"],
                  ["Impact & clarity", analysis.breakdown.impact, "20%", "bar-amber"],
                ] as const).map(([label, value, weight, color]) => (
                  <div className="breakdown-row" key={label}>
                    <div className="breakdown-label"><span>{label}</span><span className="tabular">{value}<small>/100</small></span></div>
                    <div className="bar-track"><div className={`bar-fill ${color}`} style={{ width: `${value}%` }} /></div>
                    <span className="weight-caption">{weight} of your match</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="skills-grid">
              <div className="skill-card matched-card"><div className="skill-heading"><span className="skill-icon match-icon"><CheckCircle2 size={16} /></span><div><h3>Already in your corner</h3><p>Skills and strengths the role calls for</p></div><span className="skill-count tabular">{analysis.matchedSkills.length}</span></div>
                <div className="skill-pills">{analysis.matchedSkills.length ? analysis.matchedSkills.map((skill) => <span className="skill-pill matched-pill" key={skill}>{skill}</span>) : <span className="empty-skills">No direct skill matches surfaced yet.</span>}</div>
              </div>
              <div className="skill-card missing-card"><div className="skill-heading"><span className="skill-icon missing-icon"><Target size={16} /></span><div><h3>Worth bringing forward</h3><p>Role keywords to address with evidence</p></div><span className="skill-count tabular">{analysis.missingSkills.length}</span></div>
                <div className="skill-pills">{analysis.missingSkills.length ? analysis.missingSkills.map((skill) => <span className="skill-pill missing-pill" key={skill}>{skill}</span>) : <span className="empty-skills">Nothing obvious missing — great signal.</span>}</div>
              </div>
            </div>

            <div className="rewrite-section">
              <div className="rewrite-heading"><div><span className="section-kicker">MAKE YOUR IMPACT VISIBLE</span><h3>Your experience, with a little more signal.</h3></div><span className="rewrite-explainer">Suggested edits · Always keep it true to you</span></div>
              {analysis.beforeAfterRewrites.length ? <div className="rewrite-grid">{analysis.beforeAfterRewrites.map((rewrite, index) => (
                <article className="rewrite-card" key={`${rewrite.original}-${index}`}>
                  <div className="rewrite-side"><span className="rewrite-label">AS WRITTEN</span><p>{rewrite.original}</p></div>
                  <div className="rewrite-side rewrite-improved"><div className="rewrite-label-row"><span className="rewrite-label">A STRONGER SIGNAL</span><button className="copy-button" onClick={() => void copyText(rewrite.improved, index)}>{copied === index ? <Check size={13} /> : <Clipboard size={13} />}{copied === index ? "Copied" : "Copy"}</button></div><p>{rewrite.improved}</p><small>{rewrite.reason}</small></div>
                </article>
              ))}</div> : <div className="empty-rewrite"><FileText size={17} /> Add a few achievement bullets to get tailored rewrite suggestions.</div>}
            </div>

            <div className="diagnostics-footer"><span><Sparkles size={14} /> Next up: practice telling your story out loud.</span><button className="button button-dark" onClick={() => { setStep(2); setElapsed(0); }}>Practice your interview <ArrowRight size={16} /></button></div>
          </section>
        )}

        {step === 2 && analysis && (
          <section className="interview-step">
            <div className="section-heading interview-heading">
              <div><span className="section-kicker">03 / A MOMENT TO PRACTICE</span><h2>Good interviews feel like conversations.</h2><p>Take a breath, think it through, and tell your story in your own words.</p></div>
              <div className="question-progress"><span className="tabular">{String(Math.min(answers.length + 1, questions.length)).padStart(2, "0")}</span><i>/</i>{String(questions.length).padStart(2, "0")} QUESTIONS</div>
            </div>
            {currentQuestion ? (
              <>
                <div className="interview-layout">
                  <div className="question-column">
                    <div className="question-card">
                      <div className="question-card-top"><span className={`category-badge ${CATEGORIES[currentQuestion.category]}`}>{currentQuestion.category}</span><button className="listen-button" onClick={readQuestion}><Volume2 size={15} /> Read question</button></div>
                      <h3>{currentQuestion.question}</h3>
                      <div className="question-card-bottom"><span>Take a moment. A clear story beats a perfect answer.</span><div className="response-timer"><span className="timer-dot" /><span className="tabular">{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</span></div></div>
                    </div>
                    <div className="answer-card">
                      <div className="answer-card-heading"><div><span className="panel-number">YOUR TURN</span><h3>Talk it through</h3></div><span className="optional-note">Aim for 1–2 minutes</span></div>
                      <div className={`voice-control ${recording ? "is-recording" : ""}`}>
                        <button className="voice-button" onClick={toggleDictation}>{recording ? <MicOff size={17} /> : <Mic size={17} />}{recording ? "Stop speaking" : "Speak your answer"}<span className={recording ? "recording-dot" : ""} /></button>
                        <span>{recording ? "Listening… your words will appear below" : "Dictation is handled by your browser, or just type."}</span>
                      </div>
                      <textarea className="answer-textarea" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Start with the situation. What was happening, and why did it matter?" aria-label="Your interview answer" />
                      <div className="answer-submit"><span className="tabular">{answer.trim() ? answer.trim().split(/\s+/).length : 0} words</span><button className="button button-dark" onClick={evaluateAnswer} disabled={busy || !answer.trim()}>{busy ? <><LoaderCircle className="spin" size={15} /> Listening for STAR…</> : <>Get feedback <ArrowRight size={15} /></>}</button></div>
                    </div>
                  </div>
                  <aside className="star-guide"><span className="section-kicker">A HELPFUL SHAPE</span><h3>The STAR method</h3><p>A simple way to make your experience easy to follow.</p>{[
                    ["S", "Situation", "Set the scene."], ["T", "Task", "What needed to happen?"], ["A", "Action", "What did you do?"], ["R", "Result", "What changed?"],
                  ].map(([letter, title, caption]) => <div className="star-step" key={letter}><span>{letter}</span><div><strong>{title}</strong><small>{caption}</small></div></div>)}<div className="star-foot"><AudioLines size={15} /> Dictation is processed by your browser’s speech service.</div></aside>
                </div>
                {evaluation && <div className="evaluation-panel">
                  <div className="evaluation-heading"><div><span className="section-kicker">YOUR ANSWER, WITH FEEDBACK</span><h3>A strong start. Here’s how to sharpen it.</h3></div><div className="evaluation-score"><strong className="tabular">{evaluation.overallScore.toFixed(1)}</strong><span>/10</span></div></div>
                  {evaluation.fallback && <div className="fallback-note compact"><Sparkles size={13} /> Quick rubric estimate. AI coaching becomes available when configured.</div>}
                  <div className="star-scores">{([
                    ["Situation", evaluation.situationScore], ["Task", evaluation.taskScore], ["Action", evaluation.actionScore], ["Result", evaluation.resultScore],
                  ] as const).map(([label, value]) => <div className="star-score" key={label}><div><span>{label}</span><strong className="tabular">{value}<small>/10</small></strong></div><div className="bar-track"><div className="bar-fill bar-green" style={{ width: `${value * 10}%` }} /></div></div>)}</div>
                  <div className="feedback-columns"><div><h4><CheckCircle2 size={15} /> What’s working</h4>{evaluation.strengths.map((item) => <p key={item}>{item}</p>)}</div><div><h4><Target size={15} /> One place to go further</h4>{evaluation.gaps.map((item) => <p key={item}>{item}</p>)}</div></div>
                  <div className="model-answer"><span className="rewrite-label">A SHAPE TO TRY · NOT A SCRIPT</span><p>{evaluation.modelAnswer}</p></div>
                  <div className="evaluation-footer"><span>Make it yours. Your real experience is the best answer.</span><button className="button button-dark" onClick={nextQuestion}>{answers.length + 1 >= questions.length ? "See my scorecard" : "Next question"} <ArrowRight size={15} /></button></div>
                </div>}
              </>
            ) : <div className="empty-rewrite"><CheckCircle2 size={18} /> You’ve answered all the questions. Your scorecard is ready.<button className="button button-dark" onClick={() => setStep(3)}>View scorecard <ArrowRight size={15} /></button></div>}
          </section>
        )}

        {step === 3 && analysis && (
          <section className="report-step">
            <div className="report-hero">
              <span className="section-kicker">04 / YOUR NEXT CHAPTER</span>
              <h2>You showed up.<br /><em>That matters.</em></h2>
              <p>Here’s what you learned — and where a little more practice can make a difference.</p>
              <button className="button button-dark" onClick={downloadReport}><ArrowDownToLine size={15} /> Download report (.md)</button>
            </div>
            <div className="report-stats">
              <div className="report-stat"><span className="stat-icon"><Gauge size={17} /></span><span className="section-kicker">ATS MATCH</span><strong className="tabular">{analysis.atsScore}<small>/100</small></strong><span className="stat-caption">A starting point for your fit</span></div>
              <div className="report-stat"><span className="stat-icon stat-icon-green"><AudioLines size={17} /></span><span className="section-kicker">INTERVIEW AVERAGE</span><strong className="tabular">{answers.length ? answeredAverage.toFixed(1) : "—"}<small>/10</small></strong><span className="stat-caption">{answers.length} of {questions.length} answers practiced</span></div>
              <div className="report-stat"><span className="stat-icon stat-icon-amber"><Target size={17} /></span><span className="section-kicker">SKILLS TO SURFACE</span><strong className="tabular">{analysis.missingSkills.length}<small> skills</small></strong><span className="stat-caption">Connect these to your real experience</span></div>
            </div>
            <div className="report-insights">
              <div className="report-insight-card"><div className="insight-title"><span className="insight-symbol positive"><Check size={15} /></span><div><h3>Your strengths</h3><p>What came through in your answers</p></div></div>{reportStrengths.length ? reportStrengths.map((item) => <div className="insight-line" key={item}><span />{item}</div>) : <div className="insight-empty">Practice an answer to surface your strengths.</div>}</div>
              <div className="report-insight-card"><div className="insight-title"><span className="insight-symbol practice"><Target size={15} /></span><div><h3>Practice next</h3><p>Small opportunities to make your story stronger</p></div></div>{reportGaps.length ? reportGaps.map((item) => <div className="insight-line" key={item}><span />{item}</div>) : <div className="insight-empty">Your STAR stories are in good shape. Keep practicing.</div>}</div>
            </div>
            <div className="answers-review"><div className="rewrite-heading"><div><span className="section-kicker">THE CONVERSATION</span><h3>Your practice, at a glance.</h3></div><button className="text-button" onClick={() => setStep(2)}><ArrowLeft size={15} /> Back to interview</button></div>
              {answers.length ? answers.map((item, index) => <div className="answer-review-row" key={`${item.question.question}-${index}`}><span className="review-index tabular">0{index + 1}</span><div className="review-question"><span className={`category-badge ${CATEGORIES[item.question.category]}`}>{item.question.category}</span><strong>{item.question.question}</strong></div><strong className="review-score tabular">{item.evaluation.overallScore.toFixed(1)}<small>/10</small></strong></div>) : <div className="empty-rewrite"><CircleHelp size={17} /> Your interview report will grow as you practice answers.<button className="button button-outline" onClick={() => setStep(2)}>Start practicing <ArrowRight size={14} /></button></div>}
            </div>
            <div className="report-end"><span><Sparkles size={14} /> You don’t need to be perfect. Just be prepared.</span><button className="text-button" onClick={() => { loadSample(); setStep(0); }}>Start a new match <ArrowRight size={15} /></button></div>
          </section>
        )}

        <footer className="workspace-footer"><span>Clearfit <i>·</i> Your career, in focus.</span><span>Made for people who care about their next move.</span></footer>
      </div>
    </main>
  );
}
