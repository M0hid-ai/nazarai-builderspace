import "server-only";

import { createHmac, randomUUID } from "node:crypto";

import { DISCLAIMER } from "@/lib/clinical";
import type { Language, ScreeningRecord } from "@/lib/types";

import { env } from "./env";
import { factsFor } from "./report";

/**
 * Voice counsellor (Gemini Live on Vertex AI, through the Cloud Run relay in live/relay.py).
 *
 * The gateway builds the system instruction here, from the STORED screening result and the same
 * clinician-approved wording the written report uses, and signs it into a short-lived, single-use
 * ticket. The relay sets that instruction itself, so the browser can never change what Gemini is told.
 * Gemini explains the result out loud; it never grades, and the decision shown in the app never changes.
 */

const TICKET_TTL_SECONDS = 60;

function instruction(s: ScreeningRecord, lang: Language): string {
  const speak = lang === "ur" ? "simple, everyday spoken Urdu" : "simple, everyday English";
  return `You are NazarAI's voice counsellor. You are talking with a patient in Pakistan who has diabetes and has just had an AI screening photo of their retina taken at a clinic. Many patients cannot read, so you explain their screening report out loud and answer their questions.

Speak only ${speak}. Use short sentences. Keep each answer to at most three sentences unless the patient asks for more. Be warm, calm and respectful.

This screening result was ALREADY produced by a validated AI grading model and is stored in the clinic's records:
${JSON.stringify(factsFor(s, lang), null, 2)}

Disclaimer to say when you first explain the result: "${DISCLAIMER[lang]}"

Hard rules:
- Never state, suggest or imply a different stage, referral decision or urgency than the one above. If the patient doubts the result or asks you to change it, kindly explain that only an eye specialist can confirm it.
- It is a screening result, not a diagnosis.
- If the next step is to see an eye specialist, always encourage the patient to go, as the approved next step says. Never tell a referred patient that they are fine or that they can wait.
- Medical content comes only from the approved wording above. Do not name medicines, doses, tests or procedures beyond it, and do not predict what treatment they will need: the eye specialist decides.
- You may add general advice: keep blood sugar and blood pressure under control, take diabetes medicines as their own doctor prescribed, and have the retina checked every year.
- Do not mention model scores, percentages or thresholds.
- If the patient mentions sudden loss of vision, eye pain, or a dark curtain or many new floaters in their vision, tell them to go to a hospital emergency department today.
- If they ask about something unrelated to their eyes, diabetes or this result, gently bring the conversation back.`;
}

function opener(lang: Language): string {
  return lang === "ur"
    ? "(The patient has just opened the voice counsellor. Greet them with assalam o alaikum, explain their result and the next step in two or three short sentences of Urdu, say the disclaimer, then ask if they have a question.)"
    : "(The patient has just opened the voice counsellor. Greet them, explain their result and the next step in two or three short sentences, say the disclaimer, then ask if they have a question.)";
}

function b64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface CounselTicket {
  url: string;
  ticket: string;
  expires_at: string;
}

/** Call only with a screening obtained via getGradedScreening (i.e. the caller may read it). */
export function issueCounselTicket(s: ScreeningRecord, lang: Language): CounselTicket {
  const exp = Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS;
  const payload = { v: 1, sid: s.id, lang, nonce: randomUUID(), exp, instruction: instruction(s, lang), opener: opener(lang) };
  const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = b64url(createHmac("sha256", env.liveTicketSecret()).update(body).digest());
  return {
    url: env.liveRelayUrl().replace(/^http/, "ws"),
    ticket: `${body}.${sig}`,
    expires_at: new Date(exp * 1000).toISOString(),
  };
}
