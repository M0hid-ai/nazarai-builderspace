# Built with Google Stitch, Google Antigravity and Google AI Studio

Evidence from the BuilderSpace sprint (12 and 13 Dec 2026). Everything here comes from real use: the Stitch projects are
public, and the Antigravity logs are exported from the agent's own conversation store.

| | |
|---|---|
| Stitch project 1: **NazarAI Patient** | https://stitch.google.com/projects/7352272146037605149 (designed in the Stitch web app) |
| Stitch project 2: **NazarAI Clinic** | https://stitch.google.com/projects/14260154251939345455 (created and designed by Antigravity through the Stitch MCP server) |
| Stitch screens | 6: patient results, patient results in Urdu, health worker result (tablet), photo quality check, specialist worklist and its large-type variant |
| Features shipped from Stitch designs | 2: the patient's results page (`/my`) and the specialist's mobile worklist (`/queue`) |
| Antigravity runs | 7 logged, with every prompt and tool call, including 61 Stitch MCP calls |

## The workflow

1. **Design system first.** Our design rules live in [`DESIGN.md`](../../../DESIGN.md) (colour only where it means
   something, Archivo, Noto Nastaliq Urdu, pill buttons). Stitch turned that file into its design system.
2. **Stitch designs the screen.** Day 1 in the Stitch web app; day 2 driven by Antigravity over MCP
   (`create_project`, `upload_design_md`, `create_design_system_from_design_md`, `generate_screen_from_text`,
   `generate_variants`).
3. **Antigravity builds it.** It fetches the design over the Stitch MCP server (`list_screens`, `get_screen`,
   `download_file`), maps it onto our existing components and tokens, writes the code and records the mapping in
   `DESIGN.md`.
4. **We review, build, test and deploy.** `npm run build`, end-to-end tests, then Google Cloud Run and Vercel.

## Feature 1: the patient's results page (day 1)

Designed in Stitch, built by Antigravity, live at `/my`.

| Stitch design | Live page, English | Live page, Urdu |
|---|---|---|
| ![Stitch screen](stitch-screen-detail.jpeg) | ![Live /my in English](my-en.png) | ![Live /my in Urdu](my-ur.png) |

- Prompt in Stitch and its reply: [stitch-workspace-prompt.jpeg](stitch-workspace-prompt.jpeg); project overview:
  [stitch-workspace-overview.jpeg](stitch-workspace-overview.jpeg); decision card: [stitch-screen-menu.jpeg](stitch-screen-menu.jpeg)
- Antigravity's task: [agy-task-build.md](agy-task-build.md); its walkthrough: [antigravity-walkthrough.md](antigravity-walkthrough.md)
- Antigravity fetching the design over the Stitch MCP and mapping it in `DESIGN.md`:
  [agy-task-stitch.md](agy-task-stitch.md), [antigravity-stitch-mcp.md](antigravity-stitch-mcp.md)
- Code: `frontend/app/my/page.tsx`, `frontend/app/my/patient-results.tsx`

## Stitch project 2: the clinic flow (day 2)

Antigravity created the "NazarAI Clinic" project, uploaded `DESIGN.md` as its design system and generated the rest of
the journey: health worker → quality gate → result → specialist → patient.

![All five screens of the NazarAI Clinic Stitch project](stitch-clinic/all-screens.jpg)

| Screen | Image | Maps to |
|---|---|---|
| Health worker: screening result (tablet) | [result-tablet.jpg](stitch-clinic/result-tablet.jpg) | `/screenings/[id]` |
| Eye specialist: referral worklist | [worklist.jpg](stitch-clinic/worklist.jpg) | `/queue` |
| Eye specialist: referral worklist, large type (variant) | [worklist-large.jpg](stitch-clinic/worklist-large.jpg) | `/queue` |
| Health worker: photo quality check | [quality.jpg](stitch-clinic/quality.jpg) | `/screen` |
| Patient: my result in Urdu | [patient-urdu.jpg](stitch-clinic/patient-urdu.jpg) | `/my` |

The same project in the Stitch web app: the agent's request in the side panel, the DESIGN.md design system node on
the left of the canvas, then the five screens.

![NazarAI Clinic in the Stitch web app](stitch-clinic/ui-workspace.png)

More from the Stitch web app: [canvas](stitch-clinic/ui-canvas.png),
[canvas close-up](stitch-clinic/ui-canvas-closeup.png),
[quality check and Urdu screens](stitch-clinic/ui-quality-and-urdu.png),
[Urdu patient screen at 390 × 1032](stitch-clinic/ui-urdu-screen.png),
[health worker result screen](stitch-clinic/ui-result-screen.png).

Screen ids and notes: [stitch-screens.md](stitch-screens.md). Antigravity's task: [agy-task-stitch-screens.md](agy-task-stitch-screens.md).

What did not work first time, kept in the log: the first two attempts generated nothing, because Stitch refuses MCP
generation into a project that was made in the web app ("Precondition check failed"). A new project created over MCP
fixed it.

## Feature 2: the specialist's worklist on a phone (day 2)

Problem: on a phone the referral worklist was a six-column table in a horizontal scroller, so names and grades were cut
off. Antigravity fetched the Stitch worklist design over MCP and implemented a card list for small screens in
`frontend/components/queue/clinic-queue.tsx`; the desktop table is unchanged.

| Before | Stitch design | After (live) |
|---|---|---|
| ![Before: the table overflows](queue-mobile-before.png) | ![Stitch worklist](stitch-clinic/worklist.jpg) | ![After: card list](queue-mobile-after.png) |

Antigravity's task: [agy-task-worklist.md](agy-task-worklist.md). The mapping and deliberate differences are in the
"Specialist worklist on mobile (from Stitch)" section of [`DESIGN.md`](../../../DESIGN.md).

## Google AI Studio: prototyping the patient report prompt

We ran the app's real Gemini report setup in AI Studio: the system instructions from `frontend/lib/server/report.ts`,
structured output on, and the exact input the app sends for an urgent grade 3 result in Urdu. Gemini returned a plain
Urdu explanation that keeps the given stage and urgency and adds no new findings, which is the behaviour the app's
validator (`validateExplanation`) checks for in production.

![AI Studio run: Urdu patient explanation with structured output](aistudio-urdu.png)

We then ran Gemini's answer through the app's own validator (`validateExplanation`): accepted as an Urdu report, 73 words, 0 Latin letters, same grade and urgency. Full write-up: [aistudio.md](aistudio.md). Setup: [aistudio-test.md](aistudio-test.md).

## Antigravity prompt logs

Every prompt we gave Antigravity and every tool call it made, exported from its conversation store
(`~/.gemini/antigravity-cli/conversations`):

- Day 1: [antigravity-prompt-log.md](antigravity-prompt-log.md): building `/my`, connecting the Stitch MCP, fetching the design
- Day 2: [antigravity-prompt-log-day2.md](antigravity-prompt-log-day2.md): the new Stitch project, 4 screens and a variant, and the mobile worklist

Antigravity ran headless (`agy -p ... --mode accept-edits`) with an allow list of file tools and the Stitch MCP server
only. It could not run shell commands, so every build, test and deploy was ours.
