# BuilderSpace sprint: Stitch → Antigravity, with AI Studio

The BuilderSpace submission asks for a Google Stitch design and evidence of Google Antigravity and/or Google AI Studio.
We use all three on one sprint feature, and keep the evidence in `evidence/`.

**Feature: the patient's phone.** The patient's "My results" page (`/my`) shows the result and the appointment. A
referral only helps if the patient reaches a hospital, and many patients cannot read their report. So the page gets
the two things the health worker already has: the nearest eye hospitals by drive time (Google Maps) and "Listen to
this report" in Urdu (Gemini Live). Both APIs already accept the patient: they use the signed-in user's
row-level-security client, and a patient can read their own screenings.

| Step | Tool | Output | Evidence to save in `evidence/` |
|---|---|---|---|
| 1 | Google Stitch | Mobile design of the patient screen | `stitch-design.png`, share link in `links.md` |
| 2 | Google AI Studio | Check of the Urdu report wording the patient will hear | `aistudio-chat.png`, `aistudio-get-code.png`, share link |
| 3 | Google Antigravity + Stitch MCP | `/my` implemented from the Stitch project, verified in its browser | `antigravity-plan.png`, `antigravity-walkthrough.png`, `antigravity-diff.png` |

## 1 · Stitch prompt

At https://stitch.withgoogle.com, first seed the design system (paste `DESIGN.md` from the repo root into "Start with your design" and upload the images in `stitch-upload/`), then start a new **Mobile** design (choose the Gemini Pro / "Gemini 3" model if offered),
paste this, then name the project **NazarAI Patient**.

```
Design a mobile screen (390 px wide) for NazarAI, an AI diabetic eye screening app used in Pakistan.
This is what a PATIENT sees on their own phone after a health worker screened their eye at a clinic.

Style ("Aperture"): near-black background #060708, cards #0c0e11 with a hairline border and 20 px radius,
off-white text #f4f3ef, muted text #9ba1a9. Font: Archivo, weight 500 for headings, tight letter spacing.
No brand colour: colour appears only where it means something. The referral decision card is flooded
amber #ffb547 with dark text #1f1300 (routine would be green #3ddc97, urgent red #e5484d). Pill-shaped buttons.
No emoji, no gradients, no glows, no uppercase letter-spaced labels, no three equal columns.
Urdu text uses Noto Nastaliq Urdu, right to left.

Content, top to bottom:
1. Small header: "My results", the clinic name "NazarAI Demo Clinic", and a toggle English / اردو.
2. Decision card (amber flood): "Refer to an eye specialist", under it the Urdu line
   "معائنے کے لیے آنکھوں کے ماہر کے پاس جائیں۔", and a small line "Screened 12 Dec 2026 · Photo quality passed".
3. A quiet note card: "A second AI reader (Google MedSigLIP) flagged this photo, so you were referred to be safe."
4. "Your appointment": "Mon 14 Dec, 10:00 AM" with an "Add to calendar" pill button.
5. "Nearest eye care": 3 eye hospitals, each with name, area, "6 min drive · 4.9 km" and a "Directions" pill button.
6. A large "Listen to this report" card with a speaker icon and the Urdu title "یہ رپورٹ سنیں",
   one line "It explains your result out loud and answers questions. It cannot change the result.",
   and a primary pill button "Start listening".
7. "Download referral slip (PDF)" secondary pill button.
8. Footer disclaimer, small and muted: "This is an AI screening result, not a medical diagnosis.
   Please consult an eye specialist for confirmation and treatment."
```

## 2 · AI Studio inputs

In `aistudio/`:
- `system-instruction.txt`: the exact system prompt the app sends (copied from `frontend/lib/server/report.ts`).
- `case1-urdu-second-reader.txt`: Sample 7 (main model grade 0, escalated by MedSigLIP), Urdu.
- `case2-english-urgent.txt`: a severe, urgent case in English.

Paste the system instruction into **System instructions**, then each case as a user message. Check: at most 110
words, no "diagnosis", no new medical claims, and the Urdu case says why the second reader referred.

## 3 · Antigravity prompts (in order)

Workspace: this repository. First install **Stitch** from the MCP store (Agent Manager → MCP Servers, or the `...`
menu in the agent pane) and paste the Stitch API key (Stitch → profile picture → Stitch settings → API key →
Create key). Then send these prompts one at a time and review each artifact.

**3a. Check the connection**
```
List my Stitch projects.
```

**3b. Design context**
```
Use the Stitch MCP to fetch the "NazarAI Patient" project. Compare its colours, typography, spacing and
component layout with DESIGN.md in the repository root (our design system, which the Stitch project was
seeded with). Add a "Patient results screen" section to DESIGN.md describing this screen's layout, and map
every colour to the existing tokens in frontend/app/globals.css (--background, --card, --foreground,
--muted-foreground, --border, --refer, --refer-ink, --routine, --urgent-flood); do not invent new colours.
```

**3c. Build**
```
Implement the "NazarAI Patient" Stitch design for the patient's "My results" page,
frontend/app/my/page.tsx, mobile first. This is an existing Next.js 16 + Tailwind + shadcn/ui app:
do not scaffold a new project or add dependencies.

Keep:
- Data access as it is: Supabase with row-level security via the user-scoped server client.
  No new tables, migrations or service-role queries.
- The design system in frontend/app/globals.css and DESIGN.md.
- Reuse existing components: components/results/nearest-eye-care.tsx (NearestEyeCare, only for referred
  results), components/results/voice-counsellor.tsx (VoiceCounsellor, "Listen to this report"),
  components/clinical/notices.tsx (SafetyDisclaimer), components/clinical/referral-badge.tsx.
- Show the second-reader note only when the screening was escalated by the second reader.
- Wording: "screening", never "diagnosis"; no full stops on headings; no emoji.

Then run `npm run build` in frontend/ and fix any errors. Do not commit.
```

**3d. Verify in the browser**
```
Start the dev server (npm run dev in frontend/), sign in as the seeded demo patient
(patient@demo.nazarai.app, see frontend/scripts/seed_demo.mjs; the password is DEMO_PASSWORD in
frontend/.env.local, do not print it), open /my at 390 px width and compare it with the Stitch design.
Fix differences, then give me a walkthrough with screenshots.
```

After review: `git pull --rebase`, `npm run build`, commit to `main` (no co-author trailers), push. Vercel deploys.
