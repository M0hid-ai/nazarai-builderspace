# Evidence

Evidence from the BuilderSpace sprint (12 Dec 2026). See `../README.md` for the prompts used.

## Google Stitch

The design system was seeded from `DESIGN.md` (repo root) and screenshots of the live app, then Stitch generated the
patient's mobile "My results" screen. Project: **NazarAI Patient**.
Link: https://stitch.google.com/projects/7352272146037605149

| File | Shows |
|---|---|
| `stitch-workspace-prompt.jpeg` | Our prompt in the Stitch chat, Stitch's reply, and the generated screen |
| `stitch-workspace-overview.jpeg` | The project "NazarAI Patient": the reference screenshots and the generated "My Results" screen |
| `stitch-screen-detail.jpeg` | The generated screen: appointment, nearest eye care, "Listen to this report" |
| `stitch-screen-menu.jpeg` | The generated decision card (amber refer flood with Urdu) |

## Google Antigravity

The Stitch design was implemented in `frontend/app/my/page.tsx` with the Antigravity CLI (`agy`), then reviewed,
built and deployed.

| File | Shows |
|---|---|
| `antigravity-walkthrough.md` | The Antigravity agent's own walkthrough of the change |
| `frontend/app/my/page.tsx`, `frontend/app/my/patient-results.tsx` | The code it wrote (see the commit "Patient results page from the Stitch design, built with Antigravity") |
| `my-en.png`, `my-ur.png` | The live page at https://nazarai-builderspace.vercel.app/my (390 px, demo patient), English and Urdu, after deploy |
| `antigravity-stitch-mcp.md` | Antigravity connected to the Stitch MCP: listing our projects, fetching "NazarAI Patient", and the resulting section in `DESIGN.md` |
| `antigravity-prompt-log.md` | The prompts we gave Antigravity and every tool call it made, exported from its own conversation store: reading our code, the Stitch MCP calls (`list_projects`, `get_project`, `get_screen`, `download_file`) and the files it wrote |
| `agy-task-build.md`, `agy-task-stitch.md` | The full task texts the two longer prompts pointed to |
