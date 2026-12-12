# Antigravity task: build the patient page (run 1)

```
Implement the "NazarAI Patient" Google Stitch design for the patient's "My results" page, frontend/app/my/page.tsx, mobile first (390 px), also fine on desktop.

The Stitch design is in these screenshots (open and look at them): docs/builderspace/evidence/stitch-workspace-overview.jpeg, docs/builderspace/evidence/stitch-screen-detail.jpeg, docs/builderspace/evidence/stitch-workspace-prompt.jpeg. The design system is DESIGN.md in the repo root. Layout top to bottom: small header "My results" + clinic name; the latest result as a full-colour decision flood card (refer = amber flood with dark ink, routine = green, urgent = red flood) with headline, Urdu line in Noto Nastaliq right to left, and a small meta line (screened date, photo quality passed); a quiet note card when the second reader escalated it; "Your appointment" card only if an appointment exists; "Nearest eye care"; a large "Listen to this report" card; referral slip download; earlier results; disclaimer at the bottom.

This is an existing Next.js 16 + Tailwind v4 + shadcn/ui app. Do not scaffold anything, do not add dependencies, do not edit DESIGN.md, globals.css tokens, or any file outside frontend/app/my/ unless strictly needed.

Keep:
- Data access exactly as it is: the user-scoped Supabase server client with row-level security. You may add columns to the existing select only if they already exist on the screenings table (check frontend/lib and supabase/migrations). No new tables, migrations or service-role queries.
- Existing colour tokens from frontend/app/globals.css (e.g. bg-refer, text-refer-ink, routine, urgent-flood classes already used in the app; grep for how the specialist result page renders the decision flood and reuse that).
- Reuse existing components: components/results/nearest-eye-care.tsx (NearestEyeCare, only for referred results), components/results/voice-counsellor.tsx (VoiceCounsellor, for "Listen to this report"), components/clinical/notices.tsx (SafetyDisclaimer), components/clinical/referral-badge.tsx. Read their props before using them.
- Show the second-reader note only when the screening was escalated by the second reader.
- Keep every existing feature of the page (linking, PDF download, appointments, specialist notes).
- Wording: "screening", never "diagnosis"; no full stops on headings; no emoji; no uppercase tracked labels; no gradients or glows. Do not fake data.

You cannot run shell commands in this session; a reviewer will run `npm run build` afterwards, so be careful with TypeScript types and imports (check every prop and import path you use). Do not commit. Do not print secrets from .env files. Finish with a short walkthrough of what you changed.
```
