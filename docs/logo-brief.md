# Capacity Connect — Logo design brief (prompt for Claude)

Copy everything inside the block below into Claude, and attach the draft logo image.

````text
You are a senior brand identity designer and vector illustrator. Design a complete logo system for "Capacity Connect", a workplace learning management system (LMS). An early draft logo is attached — analyse it critically, then either evolve it or replace it with something stronger.

## 1. Company context

Capacity Connect is a 3-role learning platform used by organisations to train their staff:

- Trainee portal — enrols in courses, watches video lessons, reads material, takes module quizzes and a final assessment, tracks progress and results.
- Trainer portal — manages courses and modules, sets due dates, reviews learner progress and quiz results.
- Admin portal — manages users, courses, reports and organisation settings.

Typical course content is workplace capability: communication, email and professional messaging, teamwork and collaboration, professional etiquette. The audience is working adults in public service / corporate environments, not children or universities.

Positioning: warm, human, professional, trustworthy, quietly premium. It should feel like an established institution's learning platform, not a gamified consumer app or a Silicon Valley startup.

## 2. Brand foundation (exact values — do not invent a new palette)

Colour tokens from the live product:

| Role | Name | Hex |
| --- | --- | --- |
| Primary brand | burgundy-600 | #8F1623 |
| Deep brand | burgundy-800 | #54101C |
| Darkest | burgundy-900 | #3F0C16 |
| Accent | crimson-600 | #C62C3B |
| Accent hover | crimson-500 | #D63A4A |
| Soft brand tint | burgundy-100 | #F6E3E6 |
| Canvas / ivory | ivory-100 | #FFF7F6 |
| Surface | white | #FFFFFF |
| Primary text | ink-800 | #34191E |
| Muted text | ink-500 | #8C6B72 |
| Hairline | line-200 | #F0DDE0 |
| Light pink (on dark) | pink-300 | #FFD0D5 |
| Success | green-600 | #2F8F5B |

Visual theme: deep burgundy and crimson against warm ivory, near-black ink text, soft pink hairlines. Editorial and calm. The UI uses generous white space, fine 1px borders, small radii (about 10px on the app mark), no decorative gradients, and no stock photography in the core surfaces.

Typography: Inter (or a very close geometric-humanist sans). Headings are bold with tight negative tracking. Small labels are uppercase with wide tracking (about 1.2px). The wordmark should feel at home next to Inter.

Tone of voice: clear, encouraging, professional, plain English. Never gimmicky.

## 3. What exists today in the product

- The temporary logo is a text monogram: the letters "CC" inside a small rounded square, with the words "CAPACITY" and "CONNECT" stacked beside it.
- It appears at 38x38 px in the dark sidebar, at 34x34 px on the auth/brand panel, and as a 28x28 px compact version on mobile.
- The current favicon is an unrelated purple placeholder icon. It must be replaced.
- The logo must live on both #54101C (dark burgundy) and #FFF7F6 / #FFFFFF (light) backgrounds, and in a deep-red-on-ivory lockup.

## 4. The attached draft — analyse it first

File: `CC LOGO.jpeg`, 1254 x 1254 square.

What is actually in it (verified by pixel sampling and OCR):
- Dominant colours are black, near-black and dark navy (#011039), with white linework. There are a few warm sepia tones in the central imagery. It uses none of the burgundy/ivory palette.
- A large circular crest / rosette border made of fine white radial linework fills almost the whole frame.
- Inside the circle is the quotation “Education and research are the pillars of progress.” attributed to Dr. Satish Dhawan, plus the words “Learn”, “Grow” and “Access” along the lower arc.
- The centre contains dense, detailed imagery (it reads like a portrait/photo rather than flat vector shapes).

So the draft behaves like a motivational poster or institutional seal, not a product logo. Judge it on app-logo criteria: would it survive at 16 px, 38 px and 120 px? Would it work as a favicon? Could it be printed one-colour?

Before designing anything, give a short, honest critique of the draft:
- What is the core idea, and is that idea legible without explanation?
- Does it read at 16 px and at 38 px, or does the fine linework disappear?
- Does the portrait/quotation survive reduction, or does it become noise?
- Does it work in one colour, reversed on dark, and embroidered/stamped?
- Is it distinctive and ownable, or does it look like a generic education crest?
- Does it fit the warm burgundy/ivory product brand, or fight it?
- Verdict: evolve it, or replace it. Say which and why. If any part is worth keeping (for example the circular “learning crest” idea, or the Learn/Grow/Access rhythm), name exactly which part and why.

Do not simply polish the draft out of politeness. If it is weak, say so plainly and propose better. It is acceptable — and likely correct — to conclude that the crest is a good secondary emblem but a poor primary app logo.

## 5. The brief — what the mark must communicate

Name meaning: "Capacity" = room to grow, potential, capability being filled; "Connect" = people, teams and knowledge joining together. The mark should hint at growth, capability, connection or learning — but subtly. One clear idea, not three mashed together.

It must:
- Feel calm, human, professional and premium — an institution people trust with staff development.
- Be simple enough to survive at 16 px and to be drawn from memory.
- Work as a pure geometric icon (no tiny text inside the icon).
- Pair naturally with the "CAPACITY CONNECT" wordmark in Inter.
- Feel at home in a burgundy/ivory palette, while also working in a single ink colour.
- Be original and avoid clichés: no graduation caps, open books, pencils, play buttons, lightbulbs, globes, puzzle pieces, generic "people in a circle", or two plain letters in a box.

## 6. Technical and usage constraints

- Primary lockup: horizontal (icon + wordmark), for headers and documents.
- Secondary lockup: stacked (icon above stacked wordmark), for square/social use.
- Icon only: app icon and favicon.
- Wordmark only: for tight horizontal spaces.
- Monochrome positive and negative versions; one-colour version for stamps/embroidery.
- Minimum sizes: full lockup at least 120 px wide; icon legible at 16 px.
- Clear space: at least the height of the icon's counter on all sides.
- Contrast: meet WCAG AA for any text; never rely on colour alone.
- No gradients, bevels, drop shadows, 3D, thin hairlines that vanish when small, or photographic textures.
- The icon must keep its shape when flattened to one colour and when reversed on #54101C.

## 7. Deliverables

1. A short written rationale for the chosen concept (2–3 sentences a non-designer can repeat).
2. Three genuinely distinct directions, each with a one-line idea and a quick sketch/description. Do not give three variations of the same shape.
3. A recommendation: pick one direction and explain why it beats the other two and the draft.
4. The final logo as clean, hand-authored SVG code (not auto-traced, not a raster embedded in SVG):
   - icon-only SVG
   - horizontal lockup SVG
   - stacked lockup SVG
   - monochrome versions
   Use exact brand hex values, sensible viewBoxes, no external fonts (convert the wordmark to outlines or specify Inter and provide a separate text version).
5. Export-ready guidance: PNG sizes 1024, 512, 256, 128, 64, 32, 16; favicon.ico; transparent and solid variants; light and dark variants.
6. A short usage sheet: clear space, minimum sizes, approved backgrounds, do/don't examples.
7. A 16 px legibility check: describe what the mark looks like when very small and adjust until it still reads.
8. Optional but preferred: if the draft's circular "learning crest" idea has equity, keep it as a simplified secondary emblem (for certificates, course covers and social avatars) with no quotation text and no fine linework. The primary app logo must still be a simple icon + wordmark.

## 8. Evaluation checklist (use this to judge your own work)

- Is there one clear idea?
- Is it recognisable at 16 px and at 200 px?
- Does it work in one colour, reversed, and on both brand backgrounds?
- Does it feel warm and institutional rather than generic tech?
- Does it avoid the clichés listed above?
- Will it still look right in five years?
- Does the wordmark spacing and weight feel intentional next to Inter?

## 9. Output format

Start with the critique of the attached draft. Then the three directions. Then the recommendation. Then the final SVG code and the usage sheet. Be decisive — give one recommendation, not a menu of maybes. If you believe the draft should be kept, defend it with specifics; otherwise say plainly that it should be replaced.
````
