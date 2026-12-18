# Clearfit

### Your experience is the story. Make it land.

**Clearfit is an AI resume analyzer and voice mock interviewer that helps you turn a job description into a clear, confident next move.** See how your resume matches the role, get practical ATS insights, sharpen your achievement bullets, and rehearse with structured STAR feedback.

<p align="center">
  <a href="https://clearfit-resume-analyzer.vercel.app"><strong>↗ Open the live demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://www.loom.com/"><strong>Watch the 2-minute product tour</strong></a>
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fanushkaaa26%2Fclearfit-resume-analyzer"><img src="https://vercel.com/button" alt="Deploy with Vercel"></a>
  &nbsp;
  <a href="https://github.com/anushkaaa26/clearfit-resume-analyzer"><strong>View on GitHub ↗</strong></a>
</p>

> **Live app:** [clearfit-resume-analyzer.vercel.app](https://clearfit-resume-analyzer.vercel.app)
> **Product tour:** Add the Loom recording URL when it’s ready.

<p align="center">
  <strong>AI resume matching</strong> &nbsp;·&nbsp;
  <strong>Transparent ATS scoring</strong> &nbsp;·&nbsp;
  <strong>Voice interview practice</strong> &nbsp;·&nbsp;
  <strong>STAR feedback</strong>
</p>

## A thoughtful interview-prep workspace

| Find your fit | Make your experience clear | Practice out loud | Leave with a plan |
| --- | --- | --- | --- |
| Compare your resume with a job description using semantic matching and skill coverage. | See matched and missing hard skills, plus truthful before-and-after achievement bullet suggestions. | Answer tailored technical, system-design, and behavioral questions with browser voice dictation or text. | Get STAR-method feedback, an average interview score, strengths, practice priorities, and a downloadable Markdown report. |

**No-login interactive demo:** Launch a realistic AI / software engineer resume and job description instantly. No OpenAI key is needed to explore the deterministic demo flow.

### Built for

Job seekers, software engineers, AI and machine-learning candidates, career coaches, and recruiters looking for a practical **resume-to-job-description match**, **ATS resume checker**, or **AI interview practice** tool.

**Search topics:** AI resume analyzer · ATS resume checker · resume keyword match · resume-to-job-description comparison · AI interview coach · voice mock interview · STAR interview feedback · software engineer interview prep · Vercel · Next.js

## Architecture

```mermaid
flowchart LR
  Browser["Next.js workspace"] --> PDF["/api/parse-pdf"]
  Browser --> ATS["/api/analyze"]
  Browser --> Interview["/api/interview"]
  Browser --> Auth["/api/auth"]
  PDF --> Parser["pdf-parse · Node.js runtime"]
  ATS --> Embeddings["OpenAI text-embedding-3-small"]
  ATS --> LLM["OpenAI gpt-4o-mini"]
  Interview --> LLM
  Auth --> Hash["bcryptjs password hashes"]
  Auth --> DB[("Supabase Postgres")]
  Auth --> JWT["HTTP-only JWT cookie"]
  ATS -. "missing key / provider error" .-> Fallback["Deterministic scoring"]
  Interview -. "missing key / provider error" .-> Fallback
```

## Transparent hybrid ATS score

The overall score is calculated in the API, rather than accepted from a language model:

```text
ATS score = 0.50 × semantic match
          + 0.30 × hard-skill coverage
          + 0.20 × impact & clarity rubric
```

- **Semantic match (50%)** compares resume and role embeddings with cosine similarity using `text-embedding-3-small`.
- **Skills & keywords (30%)** compares normalized terms from a shared skills vocabulary and returns matched and missing terms.
- **Impact & clarity (20%)** uses `gpt-4o-mini` to evaluate quantified impact, action verbs, and role alignment, and suggest truthful bullet rewrites. The model does not set the ATS score.

When OpenAI is unavailable or no API key is configured, the app returns a clearly labeled deterministic estimate and STAR rubric. AI provider failures are logged server-side; candidate workflows remain usable.

## Local setup

Requires Node.js 20.9+ and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Configure these values in `.env.local`:

| Variable | Required for | Notes |
| --- | --- | --- |
| `OPENAI_API_KEY` | AI embeddings and feedback | Without it, deterministic fallback mode is available. |
| `JWT_SECRET` | Account sessions | Use a long, random secret of at least 32 characters. |
| `DATABASE_URL` | Durable signup and login | Supabase Postgres connection string. Use the pooler URL for serverless deployments. |

Open [http://localhost:3000](http://localhost:3000). **Try Interactive Demo (No Login)** loads a realistic AI engineer resume and role without contacting the auth or database routes. To enable account sign-in, create a Supabase project and set its PostgreSQL connection string; the auth route creates its small user table on first use.

## Vercel deployment

1. [Open the live app](https://clearfit-resume-analyzer.vercel.app), or use the **Deploy with Vercel** button above to create your own instance from the [public GitHub repository](https://github.com/anushkaaa26/clearfit-resume-analyzer).
2. In Vercel project settings, add `JWT_SECRET` and `DATABASE_URL`. Add `OPENAI_API_KEY` to enable AI-backed results; the demo and fallback continue to work without it.
3. Use a Supabase pooled Postgres connection string with SSL enabled. No manual schema migration is required.
4. Deploy. Vercel runs the standard `next build` command; PDF parsing is kept as a Node server external package.

For local production verification:

```bash
npm run typecheck
npm run build
```

## Product notes

- PDF uploads are limited to 10 MB and parsed in a Node.js route. Scanned/image-only PDFs should be pasted manually or OCR-processed before upload.
- Voice dictation uses the browser Web Speech API when available. Typing remains available in all browsers.
- Account passwords are bcrypt-hashed in Postgres. Session tokens are signed JWTs in HTTP-only, SameSite=Lax cookies.
- Resume and job text are submitted only to the analysis endpoint and are not persisted by the application.
