# NazarAI Stitch screens

This project uses two public Stitch workspaces under the Aperture design system (`assets/fb4ccb51b31042049310f7b92f08e59e`, created from the uploaded `DESIGN.md` document `4824084224583691662`):

- **NazarAI Patient** (`projects/7352272146037605149`): [https://stitch.google.com/projects/7352272146037605149](https://stitch.google.com/projects/7352272146037605149) holds the existing patient results screen (`node_9602864701459138046`).
- **NazarAI Clinic** (`projects/14260154251939345455`): [https://stitch.google.com/projects/14260154251939345455](https://stitch.google.com/projects/14260154251939345455) holds the clinic workflow screens and Urdu-first patient result screen generated via Stitch MCP.

| Screen title | Screen id | Device | What it is for | NazarAI page |
|---|---|---|---|---|
| Health worker: screening result | `4cd2914b1c0c43e0a1891956f870567e` | Tablet (`DESKTOP` 2560x2048) | Displays Nasreen Bibi's retina photo and Grad-CAM heatmap side by side with an opacity slider, urgent referral card, MedSigLIP second-reader note, and referral actions. | `/screenings/[id]` |
| Eye specialist: referral worklist | `d89876d0c98343548b7247bf297bc353` | Mobile | Lists today's referrals sorted urgent first with triage counters, mono record numbers, appointment statuses, second-reader escalation notes, and bottom navigation. | `/queue` |
| Eye specialist: referral worklist (Large Type) | `0e494df9a73442c09a0c062904f92166` | Mobile | Provides a larger-type variant of the referral worklist with extra spacing for older eye specialists. | `/queue` |
| Health worker: photo quality check | `37dd1655a184401f9b87cdae2a8b8b2b` | Mobile | Shows a blurry retina photo rejected by the quality gate alongside bilingual English and Urdu guidance, three retake tips, and a primary retake button. | `/screen` |
| Patient: my result in Urdu | `45d7072f48504ea58d7feeedcb21c6c1` | Mobile | Presents Nasreen Bibi's urgent referral result Urdu-first right to left with English secondary headings, voice report playback, and the three nearest eye hospitals with drive times. | `/my` |
