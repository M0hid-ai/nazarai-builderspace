# Antigravity task: design the rest of the clinic flow in Stitch (run 4)

```
Use the Stitch MCP server. Our first Stitch project, "NazarAI Patient" (projects/7352272146037605149), was made in the Stitch web app and its screens cannot be generated through MCP ("Precondition check failed"), so make a second project for the clinic side:
- create_project with title "NazarAI Clinic", then update_project to set its visibility to PUBLIC.
- Read DESIGN.md at the repo root and turn it into the project's design system with upload_design_md or create_design_system_from_design_md. Its rules: near-black background #060708, surfaces #0c0e11, off-white text #f4f3ef, muted #9ba1a9; colour only where it carries meaning (routine green #3ddc97, refer amber #ffb547, urgent red #e5484d); Archivo weight 500 for headings, IBM Plex Mono only for record numbers, Noto Nastaliq Urdu for Urdu; pill buttons; 20px card radius with hairline borders. Never emoji, gradients, glows, uppercase tracked labels or three equal columns. Use the app name NazarAI and the clinic "NazarAI Demo Diabetes Clinic" in every screen; never invent another brand.

Generate these screens with generate_screen_from_text, one call each, pass the design system id from list_design_systems in every call, and apply it with apply_design_system if a screen does not use it:

1. "Health worker: screening result" (TABLET). The health worker has just screened Nasreen Bibi (MR DEMO-1002, 54 y, type 2 diabetes 11 y). Top: patient line and record number. Main: the retina photo and its Grad-CAM heatmap side by side with an opacity slider. Right: a decision card flooded in urgent red "Refer urgently", grade 3 of 4 "Severe NPDR", the Urdu line "فوری طور پر آنکھوں کے ماہر کو دکھائیں", a second-reader note "MedSigLIP second reader agrees", and actions "Print referral slip (Urdu)", "Book appointment", "Screen next patient". Footer: "AI screening result, not a medical diagnosis."

2. "Eye specialist: referral worklist" (MOBILE). Title "Referrals". Counters: 3 urgent, 2 refer, 7 routine today. A list sorted urgent first; each row: patient name, record number in mono, time screened, a small urgency chip, appointment status (Not booked / Booked Tue 10:30). One row shows "Escalated by second reader". Bottom navigation: Today, Patients, Referrals, Screen.

3. "Health worker: photo quality check" (MOBILE). Camera capture of a retina photo that the quality gate rejected: "Photo too blurry, please retake" with Urdu "تصویر دھندلی ہے، دوبارہ لیں", three short retake tips, and a primary pill button "Retake photo". Calm, not alarming: muted card, colour only on the icon and title.

4. "Patient: my result in Urdu" (MOBILE). The patient Nasreen Bibi sees her result Urdu-first, right to left: an urgent red card "فوری ریفرل" with "شدید ذیابیطس ریٹینوپیتھی", one short Urdu paragraph, a pill button "رپورٹ سنیں" (listen to this report), the three nearest eye hospitals with drive times (Al-Shifa Trust Eye Hospital 18 min, Pakistan Institute of Medical Sciences 22 min, LRBT Free Eye Hospital 35 min), and English as the smaller secondary line under each heading.

Then call generate_variants on screen 2 to make one variant with larger type for older specialists.

Finally, call list_screens and write docs/builderspace/evidence/stitch-screens.md: a short intro naming both Stitch projects with their links (https://stitch.google.com/projects/<id>), then one table row per screen in the new project (screen title, screen id, device, what it is for, and which existing NazarAI page it maps to: /screenings/[id], /queue, /screen, /my). Plain sentences, sentence case, no emoji. Do not edit any other file. Do not print secrets. Finish with a short summary of every Stitch tool call you made.
```
