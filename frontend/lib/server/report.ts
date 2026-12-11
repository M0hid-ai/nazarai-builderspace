import "server-only";

import { BORDERLINE_NOTE, GRADES, SECOND_READER_LABEL, SECOND_READER_NOTE, URGENCY_INFO } from "@/lib/clinical";
import type { Language, ScreeningRecord } from "@/lib/types";

import { env } from "./env";

/**
 * Patient-friendly explanation of an EXISTING model result.
 *
 * Writer: Gemini on Vertex AI with structured output (a JSON list of paragraphs).
 *
 * Safety design: the LLM writes only the explanatory paragraph. The grade, referral action
 * and disclaimer shown to the patient are always rendered from the stored ML result and fixed
 * templates (UI + PDF), so the LLM cannot change the medical decision. Output that fails
 * validation is discarded in favour of the fixed template.
 */

export interface GeneratedReport {
  body: string;
  generator: "gemini" | "claude" | "template";  // "claude" only on rows written before BuilderSpace
  llm_model: string | null;
}

export function templateReport(s: ScreeningRecord, lang: Language): string {
  const g = GRADES[s.grade ?? 0];
  const urgency = s.urgency ?? "refer";
  const label = s.second_read_escalated ? SECOND_READER_LABEL : g.label;
  const parts = [
    lang === "en"
      ? `Your retina photo was checked by an AI screening tool. It suggests: ${label.en}.`
      : `آپ کی آنکھ کے پردے (ریٹینا) کی تصویر کو اے آئی اسکریننگ ٹول نے جانچا۔ نتیجہ: ${label.ur}۔`,
    s.second_read_escalated ? SECOND_READER_NOTE[lang] : g.explanation[lang],
    (lang === "en" ? "What to do next: " : "آگے کیا کریں: ") + URGENCY_INFO[urgency].action[lang],
  ];
  if (s.borderline) parts.push(BORDERLINE_NOTE[lang]);
  parts.push(
    lang === "en"
      ? "Keeping blood sugar under control and having a retina check every year helps protect your sight."
      : "شوگر کو قابو میں رکھنا اور ہر سال ریٹینا کا معائنہ کروانا آپ کی نظر کی حفاظت میں مدد دیتا ہے۔",
  );
  return parts.join("\n\n");
}

const SYSTEM_PROMPT = `You write short, kind, plain-language explanations of diabetic retinopathy SCREENING results for patients in Pakistan, many of whom have limited formal education.

You are given a screening result that has ALREADY been produced by a validated AI grading model, plus clinician-approved wording for that stage. Your only job is to explain that existing result clearly.

Hard rules:
- Never state, suggest or imply a different grade, stage, referral decision or urgency than the one given.
- Never add medical findings, causes, test results, treatments, medicines or timelines that are not in the approved wording.
- Never call the result a diagnosis; it is a screening result.
- Do not mention model scores, thresholds or percentages.
- Do not include headings, bullet points, markdown, greetings or sign-offs.
- Do not write the disclaimer or the referral instruction; the app adds those itself.
- Write 2 short paragraphs, at most 110 words in total, in the requested language only.
- For Urdu: use simple everyday Urdu in Urdu script (you may keep the word "ریٹینا"), no English words.`;

export function factsFor(s: ScreeningRecord, lang: Language) {
  const g = GRADES[s.grade ?? 0];
  const urgency = s.urgency ?? "refer";
  return {
    language: lang === "en" ? "English" : "Urdu",
    screening_result: {
      stage: g.label[lang],
      referable_diabetic_retinopathy: s.referable,
      referral_decision: URGENCY_INFO[urgency].title[lang],
      referred_as_safety_precaution_because_borderline: Boolean(s.borderline),
      referred_because_a_second_ai_reader_flagged_it: Boolean(s.second_read_escalated),
    },
    approved_stage_explanation: s.second_read_escalated ? SECOND_READER_NOTE[lang] : g.explanation[lang],
    approved_next_step: URGENCY_INFO[urgency].action[lang],
    patient_context: {
      age: s.age,
      years_with_diabetes: s.diabetes_duration_years,
    },
  };
}

const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;
const LATIN = /[A-Za-z]/g;

/** Reject output that could misstate the result or is in the wrong language/format. */
export function validateExplanation(text: string, s: ScreeningRecord, lang: Language): string | null {
  const t = text.replace(/\r/g, "").replace(/[*#_`>]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (t.length < 60 || t.length > 1400) return null;
  const arabic = (t.match(ARABIC_SCRIPT) ?? []).length;
  const latin = (t.match(LATIN) ?? []).length;
  if (lang === "ur" && arabic < latin * 4) return null;
  if (lang === "en" && arabic > 0) return null;
  // Any explicit "grade N" / "stage N" must match the stored grade.
  for (const m of t.matchAll(/\b(?:grade|stage)\s*([0-4])\b/gi)) {
    if (Number(m[1]) !== s.grade) return null;
  }
  // A non-referable result must not be described as needing referral, and vice versa (EN heuristics).
  if (lang === "en") {
    const lower = t.toLowerCase();
    if (!s.referable && /\b(urgent|urgently|emergency)\b/.test(lower)) return null;
    if (s.referable && /\b(no need to see|do not need to see|don't need to see|nothing to worry)\b/.test(lower)) return null;
    if (/\bdiagnos(is|ed|e)\b/.test(lower) && !/\bnot (a )?(medical )?diagnosis\b/.test(lower)) return null;
  }
  return t;
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    paragraphs: { type: "ARRAY", items: { type: "STRING" }, minItems: 1, maxItems: 3 },
  },
  required: ["paragraphs"],
};

class GeminiError extends Error {
  constructor(message: string, public retryable: boolean) {
    super(message);
  }
}

/** One structured generateContent call on Vertex AI. Throws GeminiError; never hangs past the timeout. */
async function callGemini(model: string, facts: object): Promise<string> {
  const url =
    `https://aiplatform.googleapis.com/v1/projects/${env.vertexProject()}/locations/${env.vertexLocation()}` +
    `/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.vertexApiKey() },
      signal: AbortSignal.timeout(env.geminiTimeoutMs()),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [{ text: `Explain this existing screening result to the patient.\n\n${JSON.stringify(facts, null, 2)}` }],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });
  } catch (err) {
    throw new GeminiError(err instanceof Error ? err.message : String(err), true);
  }
  if (!res.ok) {
    throw new GeminiError(`HTTP ${res.status}`, res.status === 429 || res.status >= 500);
  }
  const data = (await res.json()) as {
    candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
  };
  const cand = data.candidates?.[0];
  if (!cand || cand.finishReason !== "STOP") throw new GeminiError(`finishReason=${cand?.finishReason ?? "none"}`, false);
  const raw = (cand.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const parsed = JSON.parse(raw) as { paragraphs?: unknown };
  if (!Array.isArray(parsed.paragraphs)) throw new GeminiError("no paragraphs in structured output", false);
  return parsed.paragraphs.filter((p): p is string => typeof p === "string").join("\n\n");
}

export async function generateExplanation(s: ScreeningRecord, lang: Language): Promise<GeneratedReport> {
  const template = (): GeneratedReport => ({ body: templateReport(s, lang), generator: "template", llm_model: null });
  if (!env.geminiConfigured()) return template();

  const facts = factsFor(s, lang);
  // Primary model, then the fallback model only for overload / rate limit / timeout.
  const models = [env.geminiModel(), env.geminiFallbackModel()].filter((m, i, a): m is string => !!m && a.indexOf(m) === i);
  for (const model of models) {
    try {
      const valid = validateExplanation(await callGemini(model, facts), s, lang);
      if (!valid) {
        console.warn(`[report] Gemini (${model}) output failed validation; using template`);
        return template();
      }
      return { body: valid, generator: "gemini", llm_model: model };
    } catch (err) {
      const e = err instanceof GeminiError ? err : new GeminiError(err instanceof Error ? err.message : String(err), false);
      console.warn(`[report] Gemini (${model}) failed: ${e.message}`);
      if (!e.retryable) break;
    }
  }
  return template();
}
