# NazarAI: technical product document

GDG BuilderSpace Challenge 2026 · Healthcare, Diagnostics and Patient Support · Team Initial Commit
(Mohid Fida, Hassan, Maavia Khalid, Qurat Ul Ain)

| | |
|---|---|
| Live app (Google Cloud Run) | https://nazarai-web-1071799619266.asia-southeast1.run.app |
| Live app (Vercel mirror) | https://nazarai-builderspace.vercel.app |
| Code | https://github.com/M0hid-ai/nazarai-builderspace |
| Demo video | https://youtu.be/lGTurHK77cs |
| Architecture diagram | [docs/architecture.svg](architecture.svg) (details in [ARCHITECTURE.md](ARCHITECTURE.md)) |
| Try it | [Open the demo as the health worker](https://nazarai-builderspace.vercel.app/auth/demo?as=health-worker): one click, no sign-up |

NazarAI is screening and triage support, **not a medical diagnosis**. Every referral is confirmed by an eye specialist.

## 1. Problem

Diabetic retinopathy (DR) damages the retina's blood vessels. It has no symptoms until vision is already going, and
the lost sight usually cannot be restored. Laser or injection treatment prevents that loss when DR is found early, so
every person with diabetes needs a retina check about once a year.

| Fact | Source |
|---|---|
| Pakistan has the highest diabetes prevalence in the world: 31.4% of adults aged 20–79 | IDF Diabetes Atlas, 11th ed. (2025) |
| 34.5 million adults with diabetes in 2024, projected to reach 70.2 million by 2050 | [IDF Diabetes Atlas](https://diabetesatlas.org/data-by-location/country/pakistan) |
| 15 ophthalmologists per million people | [Express Tribune, Aug 2026](https://tribune.com.pk/story/2622323/eyesight-crisis-deepens-across-pakistan) |
| People with diabetes in Pakistan are not routinely screened for DR; about 27% of diabetics worldwide have some DR | [PMC9940560](https://pmc.ncbi.nlm.nih.gov/articles/PMC9940560) |

Our own rough estimate: 27% × 34.5 million ≈ 9 million Pakistanis may have some DR. Grading a retina photo needs a
specialist, and there are far too few of them to grade tens of millions of photos a year. That is the bottleneck
NazarAI removes.

## 2. Users and what each one gets

| User | What NazarAI does for them |
|---|---|
| Health worker at a diabetes clinic or Basic Health Unit | Takes one retina photo; gets a quality check, a grade and a referral decision in seconds |
| Eye specialist | Sees only referred patients, urgent first, in a live worklist; books appointments and adds clinical notes |
| Patient | Sees the result in Urdu or English on their phone, can listen to it, and gets the three nearest eye hospitals by drive time |
| Clinic admin | Manages staff accounts; deliberately cannot open patient records |

## 3. Features

1. **Quality gate.** Blurry, dark, over-exposed or non-retina photos are rejected with retake advice in Urdu and
   English. They are never graded.
2. **Grading.** EfficientNet-B3 ordinal regression gives a grade from 0 to 4 on the International Clinical DR scale,
   averaged over 4 flipped views.
3. **Referral decision.** Grade 0–1: rescreen in 12 months. Grade 2: refer. Grade 3–4: refer urgently. The threshold
   favours sensitivity, and borderline results are referred.
4. **Second reader.** Google's MedSigLIP reads every graded photo again and can only escalate a case to "refer".
5. **Explainability.** Grad-CAM heatmap with an opacity slider. On the public sample photos the dataset's expert grade
   is shown next to the result, so anyone can check the model.
6. **Patient report.** Gemini on Vertex AI words the explanation in plain Urdu (Nastaliq, right to left) or English,
   from the stored result only. A PDF referral slip comes in both languages.
7. **Voice counsellor.** Gemini Live explains the result out loud in Urdu or English and answers spoken or typed
   questions, for patients who cannot read.
8. **Nearest eye care.** Google Maps (Places + Routes) shows every referred patient the 3 nearest eye hospitals by
   drive time, with directions.
9. **Referral worklist.** Urgent first, live updates, appointment booking and outcome tracking.
10. **Patient records, roles and audit.** Four roles, clinic isolation enforced in the database, and an append-only
    audit log of every record access and change.
11. **Patient portal** (`/my`) and the **specialist's mobile worklist** (`/queue` on a phone). Both designed in
    Google Stitch and built with Google Antigravity during the event.
12. **Model performance page.** Real validation and external-test metrics next to the IDx-DR benchmark.

## 4. Architecture

![NazarAI architecture](architecture.svg)

| Component | Technology | Owns | Never does |
|---|---|---|---|
| Web app and API gateway | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 | Pages, input validation, rate limits, every secret, calls to all services | Run ML, keep images |
| ML service | FastAPI, ONNX Runtime, PyTorch (Grad-CAM), OpenCV, ReportLab on **Google Cloud Run** (`nazarai-ml`, asia-southeast1, min 0 / max 1) | Quality gate, preprocessing, grading, decision rule, heatmap, PDF slip, MedSigLIP second read | Talk to the database, keep images |
| Report wording | **Gemini on Vertex AI**, structured output | Plain-language explanation in Urdu or English | Decide or change the grade or referral |
| Voice counsellor | **Gemini Live on Vertex AI** through a WebSocket relay on **Cloud Run** (`nazarai-live`, us-central1) | Spoken explanation and questions, grounded in the stored result | Change the result |
| Referral follow-up | **Google Maps Platform**: Places API (New), Routes API | Nearest eye hospitals and drive times | |
| Data | Supabase: PostgreSQL with Row Level Security, Auth, private Storage, Realtime | Records, results, audit log, temporary photo storage, worklist refresh | Expose rows to anonymous users |
| Build and operations | **Cloud Build**, **Artifact Registry**, **Secret Manager**, **Cloud Scheduler** | Container builds, private images, secrets, keeping the ML service warm | |
| Training | Kaggle GPUs, PyTorch, timm, albumentations | Model training and evaluation | |

### One screening, step by step

1. The health worker signs in and picks a patient.
2. The browser asks the gateway for a short-lived signed URL and uploads the photo straight to the private Supabase
   bucket. No image bytes pass through the web server.
3. `POST /api/screen`: the gateway downloads the photo with the service-role key and sends it to the ML service
   (server to server, `X-API-Key`).
4. The ML service runs the quality gate, then grading over 4 views, the decision rule and Grad-CAM. A rejected photo
   stops at the gate.
5. The gateway deletes the photo whatever happened, then stores only the result. Database constraints enforce the
   safety rules (a rejected photo has no grade; grade 3–4 must be urgent; grade 2 and above must be referable).
6. A Realtime broadcast, carrying no patient data, tells open worklists to refetch.
7. MedSigLIP reads the photo a second time on Cloud Run, right after the result is shown. If it flags a case the main
   model did not refer, the decision becomes Refer and the specialist is notified. The database only lets it escalate.
8. The patient report is worded by Gemini (or the fixed template if Gemini fails validation or times out), Gemini
   Live can explain it out loud, and Maps finds the nearest eye care.

API contracts: [API_DOCUMENTATION.md](API_DOCUMENTATION.md). Tables and constraints:
[DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## 5. Why each Google technology is there

Each one does core work on the path from photo to specialist visit.

| Problem it solves | Google technology |
|---|---|
| Inference has to run for free when idle and fast when used | Cloud Run scales the ML service to zero; Cloud Scheduler keeps it warm before demos; Cloud Build and Artifact Registry build private images with the weights inside |
| A single model will miss some referable cases | MedSigLIP (Health AI Developer Foundations) as a second reader that can only escalate. Validated before shipping on Messidor-2 (1,744 images neither model had seen): it caught 11 of the 28 referable cases the main model missed, raising sensitivity from 93.9% to 96.3% for a 3.4-point specificity cost |
| Patients need to understand the result in their own language | Gemini on Vertex AI writes the Urdu or English explanation from the stored result, with structured output and a template fallback |
| Many patients cannot read | Gemini Live speaks the explanation and answers questions |
| A referral is useless if the patient never reaches a specialist | Google Maps Platform shows the nearest eye hospitals and the drive time |
| New screens had to be designed and built during the event | Google Stitch designed 6 screens from our design system; Google Antigravity created a Stitch project over the Stitch MCP server, generated screens, fetched the designs and implemented two of them (`/my` and the mobile worklist). Evidence: [builderspace/evidence](builderspace/evidence) |

## 6. Model and results

Model `efficientnet_b3-384-202611251638`: EfficientNet-B3 at 384 px, trained on 33,229 APTOS 2019 and EyePACS images.
Numbers come from `ml/reports/metrics.json`, measured with the served ONNX model and the deployed referral rule.

| Referable DR (grade ≥ 2) | Validation (n 5,541) | IDRiD external test (n 516) | Messidor-2 external test (n 1,744) | IDx-DR (reported) |
|---|---|---|---|---|
| Sensitivity | 90.1% | 99.4% (321/323) | 93.9% (429/457) | 87% |
| Specificity | 86.0% | 61.7% (119/193) | 74.2% | 90% |
| AUC-ROC | 0.949 | 0.984 | 0.948 | not reported |
| QWK (5 grades) | 0.842 | 0.856 | not computed | n/a |

- IDRiD and Messidor-2 played no part in training, thresholds or model selection.
- Specificity drops on IDRiD because the cut-off was fixed on validation data and scores shift between cameras. Each
  new site needs threshold calibration, the first step of the planned pilot.
- IDx-DR's figures come from a different population and reference standard, so they are a reference point, not a
  head-to-head comparison.
- Mean CPU inference: 0.45 s per image without Grad-CAM; 1.6–2.1 s for the full warm request on Cloud Run.

## 7. Safety, security and privacy

- Screening wording only. Every result and report carries the disclaimer in English and Urdu.
- Low-quality photos are rejected, never graded. Uncertain results are referred.
- Gemini and Gemini Live only explain. They cannot change the grade or the referral, and decision text is never
  generated by a language model.
- Access control lives in Postgres Row Level Security: clinics are isolated, admins cannot open patient records, AI
  results are read-only, and the audit log is append-only. See [SECURITY.md](SECURITY.md).
- Retina photos are deleted right after inference. Only results are stored.
- Secrets live only in server environment variables and Secret Manager. The browser never holds a privileged key.
- The demo clinic holds synthetic patients only; photos come from public datasets.

## 8. Deployment

| Part | Where |
|---|---|
| Web app | Google Cloud Run `nazarai-web`, asia-southeast1, 1 vCPU / 1 GiB, min 0 / max 1, built by Cloud Build from `frontend/Dockerfile`. The same code also deploys to Vercel from `main` (Singapore) as a mirror |
| ML service | Cloud Run `nazarai-ml`, asia-southeast1, 2 vCPU / 4 GiB, min 0 / max 1 (`scripts/deploy_cloud_run.sh`) |
| Voice relay | Cloud Run `nazarai-live`, us-central1 (`scripts/deploy_live_relay.sh`) |
| Database | Supabase, Singapore; migrations in `supabase/migrations/` |

Cost controls: Cloud Run maximum 1 instance, daily API quotas as hard caps, model IDs from environment variables.
Setup and local development: [DEPLOYMENT.md](DEPLOYMENT.md).

## 9. Limits and next steps

- Not yet validated on Pakistani clinical data or local cameras. Next: a pilot with a local eye hospital, starting
  with threshold calibration.
- No macular oedema grading yet. The quality gate is heuristic, and confidence is not calibrated.
- No regulatory compliance is claimed; real patient use needs a privacy and legal review first.
- Roadmap: on-device screening for clinics without internet, smartphone fundus adapters, referral reminders.
