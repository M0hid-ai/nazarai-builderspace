# Antigravity task: build the specialist's mobile worklist from Stitch (run 5)

```
Problem: on a phone the eye specialist's referral worklist (/queue) is a six-column table inside a horizontal scroller, so the patient name and AI grade are cut off. Specialists triage on their phones.

1. Use the Stitch MCP server: in the Stitch project "NazarAI Clinic" (find it with list_projects) call list_screens, find the "Eye specialist: referral worklist" mobile screen, and fetch it with get_screen (and its HTML with download_file if available). Use it as the design for the mobile layout.
2. Implement it in frontend/components/queue/clinic-queue.tsx only. Below the sm breakpoint, render the items as a list of cards instead of the table (the table stays exactly as it is from sm up: wrap it in "hidden sm:block" and add an "sm:hidden" list). Each card is one link to /screenings/{id} and shows: the ReferralBadge (or the existing "Retake photo" chip when quality_ok is false), the patient's full name, "MR {mrn}" in font-mono, the AI grade line ("3 · Severe NPDR" or "Not graded"), the ReferralStatusBadge when the existing table would show it, and the screened time using the same formatTime/formatDateTime rule as the table. Keep the same loading skeleton, empty state and flash highlight (flash === r.id) behaviour, and the same accessible label for the link. Reuse the existing helpers and components in the file; do not add dependencies, new colours or new files.
3. Follow DESIGN.md: near-black cards (bg-card, hairline border-border, rounded-2xl), colour only through ReferralBadge, no emoji, no uppercase tracked labels, sentence case.
4. Append a short section "## Specialist worklist on mobile (from Stitch)" to the end of DESIGN.md: the Stitch screen used (title and id), what was implemented, and deliberate differences from the Stitch mock (for example live data and counters already shown above the list).

Do not run shell commands. Do not edit any other file. Do not print secrets. Finish with a summary of the Stitch calls you made and the code you changed.
```
