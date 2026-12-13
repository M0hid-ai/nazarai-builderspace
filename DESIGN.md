# NazarAI design system: "Aperture"

NazarAI is an AI screening tool for diabetic eye disease, used in clinics in Pakistan by health workers, eye
specialists and patients. The interface is a quiet, near-black instrument. The retina photo is the hero, and colour
appears only where it carries meaning: the triage decision.

## Principles

- Near-black ground, off-white type. No brand colour.
- Colour means something. Green, amber and red appear only for the screening decision (routine / refer / urgent).
  When a decision is shown, its colour floods the whole decision card.
- Calm and clinical: generous spacing, few borders, one clear next step per screen.
- Bilingual: every patient-facing message exists in English and Urdu. Urdu is right to left.
- Safety wording: "screening", never "diagnosis". Every result carries the disclaimer.

## Colour

| Token | Hex | Use |
|---|---|---|
| background | #060708 | Page background |
| surface / card | #0c0e11 | Cards and panels |
| popover | #121418 | Menus, quiet warning cards |
| secondary / muted | #16191e | Secondary buttons, muted fills |
| foreground | #f4f3ef | Primary text, primary button fill |
| muted-foreground | #9ba1a9 | Secondary text, captions |
| border | rgba(255,255,255,0.09) | Hairline borders |
| bone | #d6d1c6 (ink #14110d) | The single light band on the landing page only |

Triage (the only colours in the product):

| Decision | Text on dark | Soft fill | Flood (card background) | Text on flood |
|---|---|---|---|---|
| Routine: rescreen in 12 months | #3ddc97 | #0e2219 | #3ddc97 | #04140d |
| Refer to an eye specialist | #ffb547 | #2a1e0c | #ffb547 | #1f1300 |
| Refer urgently | #ff6b5e | #2e1110 | #e5484d | #ffffff |

## Typography

- **Archivo** for everything Latin: weight 500 for headlines and UI, 400 for body. Headlines use tight negative
  tracking (about -0.035em). Large, confident headline sizes on decision cards.
- **IBM Plex Mono** only for record numbers (for example "MR DEMO-1001").
- **Noto Nastaliq Urdu** for Urdu: generous line height (about 2), no letter spacing, always right to left.
- Sentence case everywhere. No uppercase letter-spaced labels. No full stops on headlines.
- Small section labels ("eyebrows") are sentence case, led by a short horizontal rule.

## Shape and spacing

- Cards: 20 px radius, hairline border, surface #0c0e11. No drop shadows on dark.
- Base radius 12 px for inputs and small elements.
- Buttons are pills (fully rounded). Primary = solid off-white (#f4f3ef) with near-black text. Secondary = dark
  glass/outline with off-white text. Pressed state scales to 0.98.
- Primary call to action: label plus a small round arrow chip at the end.
- 8 px spacing grid; 20–24 px padding inside cards; 16 px between cards on mobile.

## Components

- **Decision card:** full-colour flood (see triage table), headline such as "Refer to an eye specialist", the Urdu
  line under it in Nastaliq, and a small meta line ("Grade 0 · No DR · Photo quality passed").
- **Note / warning card:** quiet #121418 card; colour only on the icon and title, never a tinted box.
- **List rows** (hospitals, patients): name in off-white, details in muted grey, an action pill on the right.
- **Language toggle:** segmented pill "English | اردو".
- **Disclaimer:** small muted text at the bottom: "This is an AI screening result, not a medical diagnosis. Please
  consult an eye specialist for confirmation and treatment."
- **Logo:** aperture ring with a pupil and an off-centre optic disc, cut by a horizontal scan line.

## Motion

One easing curve, cubic-bezier(0.22, 1, 0.36, 1). Animate only colour, opacity and transform. A thin horizontal
scan line sweeps the retina photo while a screening runs.

## Never

Emoji, gradients, glows, gradient text, neon, glassmorphism on content cards, purple or blue brand accents, serif
headlines, uppercase tracked labels, three equal-width columns of cards, stock illustrations, the fonts Inter,
Space Grotesk or Bricolage.

## Patient results screen (from Stitch)

Fetched from the Stitch project **NazarAI Patient** (`projects/7352272146037605149`), screen **My Results — NazarAI** (`projects/7352272146037605149/screens/node_9602864701459138046`, 390 px mobile layout) and its **Aperture — NazarAI Design System** theme (`assets/canvas_node_node_12355415361588804047`).

### Screen layout top to bottom

1. **Header:** page title "My results" and clinic name on the left, segmented "English | اردو" language toggle pill on the right.
2. **Decision card:** full-colour flood card with the English decision headline, the Urdu line right-aligned underneath in Nastaliq, and a hairline-separated footer showing the screening date and photo quality check.
3. **Second-reader note card:** quiet `#121418` outlined card with an amber eye icon and muted explanation when a second AI reader flagged the photo.
4. **Your appointment:** section heading over a single surface card with a calendar icon, date and time, and a secondary "Add to calendar" pill.
5. **Nearest eye care:** section heading over a vertical list of hospital cards, each with a location pin, facility name, short area address, drive time and distance, and a trailing "Directions" pill.
6. **Listen to this report:** surface card with a speaker icon, English title and Urdu title ("یہ رپورٹ سنیں") on the top row, short explanation, and a primary "Start listening" pill with a round arrow chip.
7. **Referral slip action:** full-width secondary pill button to download the referral slip PDF.
8. **Footer disclaimer:** muted screening disclaimer at the bottom of the screen.

### Colour mapping

Every colour used on the Stitch screen and its Aperture theme maps to our existing tokens in `frontend/app/globals.css`, without adding new colours:

| Stitch token / class | Stitch hex | Existing CSS token | Existing value | Use on screen |
|---|---|---|---|---|
| `background`, `on-primary` | `#060708` | `--background`, `--primary-foreground` | `#060708` | Page background, primary pill text and arrow chip fill |
| `surface` | `#0c0e11` | `--card`, `--surface` | `#0c0e11` | Appointment, hospital, voice counsellor and language toggle surfaces |
| `popover` | `#121418` | `--popover` | `#121418` | Second-reader note card and secondary hover state |
| `secondary`, `muted` | `#16191e` | `--secondary`, `--muted` | `#16191e` | Active language pill, "Add to calendar", "Directions" and PDF pills |
| `foreground`, `on-background`, `on-surface`, `on-secondary`, `primary` | `#f4f3ef` | `--foreground`, `--card-foreground`, `--secondary-foreground`, `--primary` | `#f4f3ef` | Primary text, headings, primary "Start listening" pill fill |
| `muted-foreground` | `#9ba1a9` | `--muted-foreground` | `#9ba1a9` | Clinic subtitle, note copy, hospital addresses, inactive Urdu tab, disclaimer |
| `border`, `border-strong` | `#1c1e22`, `#2a2d33` | `--border`, `--input` | `rgb(255 255 255 / 0.09)`, `rgb(255 255 255 / 0.16)` | Card and pill hairline borders |
| `refer`, `refer-flood` | `#ffb547` | `--refer` | `#ffb547` | Refer decision card flood fill, second-reader icon |
| `on-refer-flood` | `#1f1300` | `--refer-ink` | `#1f1300` | Text and divider on the refer flood card |
| `routine`, `routine-flood`, `routine-soft`, `on-routine-flood` | `#3ddc97`, `#0e2219`, `#04140d` | `--routine`, `--routine-soft`, `--routine-ink` | `#3ddc97`, `#0e2219`, `#04140d` | Routine decision flood card, linked-record alert and routine badge |
| `refer-soft` | `#2a1e0c` | `--refer-soft` | `#2a1e0c` | Refer status chip |
| `urgent`, `urgent-soft`, `urgent-flood` | `#ff6b5e`, `#2e1110`, `#e5484d` | `--urgent`, `--urgent-soft`, `--urgent-flood` | `#ff6b5e`, `#2e1110`, `#e5484d` | Urgent badge and urgent decision flood card |
| `on-urgent-flood` | `#181818` | `--urgent-ink` | `#ffffff` | Text on the urgent flood card (see deliberate differences) |

### Implementation

- **Page shell, data loading and empty states:** `MyPage` and `MyResults` in `frontend/app/my/page.tsx` load the patient's screenings, show the linked-record confirmation banner (`?linked=`), handle unlinked or empty states, and wrap the page in `PageContainer`.
- **Header, language toggle, decision flood card, notes, appointment and slip card:** `PatientResults` in `frontend/app/my/patient-results.tsx` renders the header, `"English | اردو"` toggle, `URGENCY_STYLE` flood card (from `frontend/components/clinical/referral-badge.tsx`), second-reader `bg-popover` note, optional specialist note, scheduled appointment card with `.ics` export, and slip card with primary-language PDF, alternate-language PDF and `"Read full report"` links.
- **Nearest eye care:** `NearestEyeCare` in `frontend/components/results/nearest-eye-care.tsx` fetches real nearby eye-care hospitals and drive times from Google Places and Routes (only when `latest.referable` is true) and links each row to Google Maps directions.
- **Listen to this report:** `VoiceCounsellor` in `frontend/components/results/voice-counsellor.tsx` runs the Gemini Live voice and text counselling session in English or Urdu.
- **Earlier results:** `PatientResults` in `frontend/app/my/patient-results.tsx` renders past screenings with `ReferralBadge` from `frontend/components/clinical/referral-badge.tsx`, followed by a link to add another clinic access code.
- **Disclaimer:** `SafetyDisclaimer` in `frontend/components/clinical/notices.tsx` renders the bilingual screening disclaimer at the bottom of `frontend/app/my/page.tsx`.

### Deliberate differences

- **Live Google Maps hospitals instead of placeholders:** `NearestEyeCare` uses real facilities, drive times, distances and directions links from Google Maps (with optional clinic-location refinement) rather than Stitch's three static Islamabad placeholder rows, and hides the section for routine results.
- **Conditional appointment card:** `PatientResults` renders "Your appointment" only when a screening has `referral_status === "scheduled"` and an `appointment_at` timestamp, and generates a downloadable `.ics` calendar file.
- **Urgent card text contrast:** Stitch's Aperture theme suggests near-black text (`#181818`) on `#e5484d` for the urgent flood card; our implementation keeps `--urgent-ink: #ffffff` in `frontend/app/globals.css`.
- **Full bilingual toggle, history and specialist note:** Our screen switches all copy and layout direction (LTR / RTL) when toggling Urdu, renders `SafetyDisclaimer` in both languages, shows a `specialist_note` card when present, expands the single PDF button into a slip card with alternate-language PDF and full report links, and includes "Earlier results" plus "Link another record".
- **Translucent hairline borders:** Stitch expresses `--border` (`#1c1e22`) and `--border-strong` (`#2a2d33`) as solid hex values, while `frontend/app/globals.css` keeps translucent white hairlines (`rgb(255 255 255 / 0.09)` and `rgb(255 255 255 / 0.16)`).

## Specialist worklist on mobile (from Stitch)

Fetched from the Stitch project **NazarAI Clinic** (`projects/14260154251939345455`), screen **Eye specialist: referral worklist** (`projects/14260154251939345455/screens/d89876d0c98343548b7247bf297bc353`, mobile layout).

### Implementation

- **Responsive split in `frontend/components/queue/clinic-queue.tsx`:** Below the `sm` breakpoint, screenings render as an `sm:hidden` vertical list of cards; from `sm` up, the existing six-column table stays intact inside `hidden sm:block`.
- **Card layout:** Each card is a single `<Link>` to `/screenings/{id}` styled with `bg-card`, hairline `border-border`, and `rounded-2xl`, keeping the existing `flash === r.id` highlight, refresh opacity dimming, loading skeleton, empty state, and accessible link label.
- **Card contents:** Top row shows the patient's full name (or `demo_patient_code`, plus `dev model` badge when untrained), `MR {mrn}` in `font-mono`, and the screened time (`formatTime` for `today`, `formatDateTime` otherwise) alongside `ReferralBadge` (or the existing `"Retake photo"` chip when `quality_ok` is false). A hairline-separated bottom row shows the AI grade (`"{grade} · {short}"` or `"Not graded"`) and `ReferralStatusBadge` when applicable (or the confidence label for routine graded screenings).

### Deliberate differences from the Stitch mock

- **Live queue data and existing controls above the list:** Keeps the existing `"Open referrals"` / `"Today (PKT)"` / `"All screenings"` filter pills, live status indicator, refresh button, and urgency summary line above the list instead of Stitch's static header, inline summary pills, filter icon button, and fixed bottom navigation bar.
- **Colour and border restraint (`DESIGN.md`):** Cards use near-black `bg-card` (`#0c0e11`) and translucent hairline `border-border`, and urgency/follow-up colours come only from the existing `ReferralBadge` and `ReferralStatusBadge` components rather than Stitch's tinted pill backgrounds, `#3c4a41` borders, or urgent-coloured `"Not booked"` text.
- **Live clinical fields:** Displays the real AI grade and follow-up/confidence state rather than Stitch's mock captions (`"Escalated by second reader"`, `"Booked Tue 10:30"`).
