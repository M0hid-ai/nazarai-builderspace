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
