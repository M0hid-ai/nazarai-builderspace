# Google AI Studio: prototyping the patient report

The patient's explanation in NazarAI is written by Gemini, but Gemini is never allowed to decide anything: it rewords
a result the grading model already produced, and the app throws its answer away if it breaks the rules. We used
Google AI Studio to try the production prompt by hand before trusting it in the app.

## What we ran in AI Studio

| AI Studio setting | Value | Same thing in the app |
|---|---|---|
| Model | Gemini, low thinking | `GEMINI_MODEL` on Vertex AI (`frontend/lib/server/env.ts`) |
| System instructions | The full rules: never change the grade or urgency, never call it a diagnosis, no scores, 2 short paragraphs, at most 110 words, simple Urdu | `SYSTEM_PROMPT` in `frontend/lib/server/report.ts` |
| Structured outputs | On | `responseMimeType: application/json` + `RESPONSE_SCHEMA` in `report.ts` |
| Message | The exact facts object the app sends: urgent referral, severe NPDR (grade 3), approved Urdu wording, age 54, 11 years of diabetes | `factsFor()` in `report.ts` |

Input and full setup: [aistudio-test.md](aistudio-test.md). Screenshot: [aistudio-urdu.png](aistudio-urdu.png).

## What Gemini answered

> آپ کی آنکھوں کی اسکریننگ کا نتیجہ شدید ذیابیطس ریٹینوپیتھی ظاہر کرتا ہے۔ اس مرحلے میں آنکھ کے پردے یعنی ریٹینا کے کئی حصے خون بہنے اور خون کی کم فراہمی سے متاثر ہو سکتے ہیں۔ اس حالت میں بیماری بڑھنے اور نظر کو خطرہ ہونے کا زیادہ امکان ہوتا ہے۔ اس لیے نظر کو بچانے کے لیے جلد از جلد آنکھوں کے ماہر ڈاکٹر سے معائنہ اور علاج کرانا بہت ضروری ہے۔

In English: the screening shows severe diabetic retinopathy; many parts of the retina ("the eye's curtain") may be
affected by bleeding and poor blood supply; the disease is likely to progress and threaten sight; so seeing an eye
specialist as soon as possible is very important.

## Checked with the app's own validator

We ran that exact answer through `validateExplanation()` from `frontend/lib/server/report.ts`, the function that
decides in production whether a Gemini answer is shown or replaced by the fixed template.

| Check | Result |
|---|---|
| Length | 341 characters, 73 words (limit 110 words) |
| Script | 269 Urdu letters, 0 Latin letters |
| Grade and urgency | Same as given: severe, urgent; no other grade mentioned |
| Validator, as an Urdu report | **Accepted** |
| Validator, the same text as an English report | Rejected (wrong language), as it should be |

## What we learned

- The rules hold: Gemini kept the stage and urgency, added no medicines, causes or timelines, and did not call the
  result a diagnosis.
- It explained "retina" in plain words (آنکھ کے پردے, "the eye's curtain"), which is what we want for patients with
  little formal education.
- AI Studio's default schema returned one `response` string. The app's `RESPONSE_SCHEMA` asks for a list of
  `paragraphs` instead, so the page can lay out the two short paragraphs the rules ask for.
