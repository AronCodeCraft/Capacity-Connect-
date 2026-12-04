# CAPACITY CONNECT — Design Tokens

Extracted from the Figma file [`j7JlqBmtuDxsZVlp3hrc6a`](https://www.figma.com/design/j7JlqBmtuDxsZVlp3hrc6a), primarily the **Design System** page (`0:1`), and verified against the Authentication, Admin, Trainer, Trainee and Mobile screens.

The Figma design is the source of truth. The old prototype is not a reference.

---

## 1. Colour

### Primitives

| Figma token | Hex | Tailwind |
| --- | --- | --- |
| `burgundy/900` | `#3F0C16` | `burgundy-900` |
| `burgundy/800` | `#54101C` | `burgundy-800` |
| `burgundy/700` | `#6B1320` | `burgundy-700` |
| `burgundy/600` | `#8F1623` | `burgundy-600` |
| `burgundy/500` | `#A81D2C` | `burgundy-500` |
| `burgundy/100` | `#F6E3E6` | `burgundy-100` |
| `crimson/600` | `#C62C3B` | `crimson-600` |
| `crimson/500` | `#D63A4A` | `crimson-500` |
| `crimson/100` | `#FBE7E9` | `crimson-100` |
| `ivory/50` | `#FFFBF8` | `ivory-50` |
| `ivory/100` | `#FFF7F6` | `ivory-100` |
| `ivory/200` | `#FAEFEA` | `ivory-200` |
| `pink/100` | `#F9E6E8` | `pink-100` |
| `pink/200` | `#F9DDE0` | `pink-200` |
| `pink/300` | `#FFD0D5` | `pink-300` |
| `ink/900` | `#241015` | `ink-900` |
| `ink/800` | `#34191E` | `ink-800` |
| `ink/600` | `#5E454B` | `ink-600` |
| `ink/500` | `#8C6B72` | `ink-500` |
| `ink/400` | `#A58F94` | `ink-400` |
| `line/200` | `#F0DDE0` | `line-200` |
| `line/300` | `#E3CBCF` | `line-300` |
| `white` | `#FFFFFF` | `white` |
| `green/600` | `#2F8F5B` | `green-600` |
| `green/100` | `#E6F4EC` | `green-100` |
| `amber/500` | `#F2B54A` | `amber-500` |
| `amber/600` | `#BF5A2A` | `amber-600` |
| `amber/100` | `#FDEBDD` | `amber-100` |
| `red/600` | `#B3261E` | `red-600` |
| `red/100` | `#FBE9E7` | `red-100` |
| `blue/600` | `#2563A8` | `blue-600` |
| `blue/100` | `#E7F0FA` | `blue-100` |

### Semantic aliases

Use these in application code; avoid raw primitives except in gradients/illustrations (the design uses none).

| Figma token | Value | Tailwind classes |
| --- | --- | --- |
| `bg/canvas` | `#FFF7F6` | `bg-canvas` |
| `bg/surface` | `#FFFFFF` | `bg-surface` |
| `bg/subtle` | `#FAEFEA` | `bg-subtle` |
| `bg/brand` | `#8F1623` | `bg-brand` |
| `bg/brandDeep` | `#54101C` | `bg-brand-deep` |
| `bg/brandSoft` | `#F6E3E6` | `bg-brand-soft` |
| `text/primary` | `#34191E` | `text-ink` |
| `text/secondary` | `#8C6B72` | `text-muted` |
| `text/tertiary` | `#A58F94` | `text-faint` |
| `text/inverse` | `#FFFFFF` | `text-inverse` |
| `text/brand` | `#C62C3B` | `text-accent` |
| `border/default` | `#F0DDE0` | `border-line` |
| `border/strong` | `#E3CBCF` | `border-line-strong` |
| `accent/default` | `#C62C3B` | `bg-accent`, `text-accent` |
| `accent/hover` | `#D63A4A` | `bg-accent-hover` |
| `accent/soft` | `#F9E6E8` | `bg-accent-soft` |
| `status/success` | `#2F8F5B` | `text-success`, `bg-success` |
| `status/successSoft` | `#E6F4EC` | `bg-success-soft` |
| `status/warning` | `#BF5A2A` | `text-warning`, `bg-warning` |
| `status/warningSoft` | `#FDEBDD` | `bg-warning-soft` |
| `status/danger` | `#B3261E` | `text-danger`, `bg-danger` |
| `status/dangerSoft` | `#FBE9E7` | `bg-danger-soft` |
| `status/info` | `#2563A8` | `text-info`, `bg-info` |
| `status/infoSoft` | `#E7F0FA` | `bg-info-soft` |

---

## 2. Typography

Font family: **Inter** (400 Regular, 500 Medium, 600 Semi Bold, 700 Bold). No other families.

| Figma style | Size / line | Tracking | Weight | Tailwind |
| --- | --- | --- | --- | --- |
| `Display/XL` | 40 / 48 | -0.8 px | 700 | `text-display-xl` |
| `Display/L` | 32 / 40 | -0.5 px | 700 | `text-display-l` |
| `Heading/H1` | 28 / 36 | -0.4 px | 700 | `text-h1` |
| `Heading/H2` | 22 / 30 | -0.2 px | 700 | `text-h2` |
| `Heading/H3` | 18 / 26 | 0 | 600 | `text-h3` |
| `Body/L` | 16 / 24 | 0 | 400 | `text-body-l` |
| `Body/M` | 15 / 22 | 0 | 400 | `text-body-m` |
| `Body/S` | 13 / 20 | 0 | 400 | `text-body-s` |
| `Label/M` | 14 / 20 | 0 | 600 | `text-label-m` |
| `Label/S` | 12 / 16 | 0 | 600 | `text-label-s` |
| `Eyebrow` | 11 / 14 | 1.2 px + uppercase | 600 | `text-eyebrow uppercase` |
| `Caption` | 12 / 16 | 0 | 400 | `text-caption` |

`Body/M` is the default document text size.

---

## 3. Spacing, radius and elevation

Spacing follows a **4 px rhythm**, matching the Figma `Spacing` collection:

`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`

These map to Tailwind's default spacing utilities by pixel value (for example `gap-6` = 24 px, `p-8` = 32 px, `p-10` = 40 px, `p-16` = 64 px, `p-20` = 80 px). Figma's numeric names do not map 1:1 after `space/6`, so always use the pixel value.

| Figma token | Value | Tailwind |
| --- | --- | --- |
| `radius/xs` | 4 px | `rounded-xs` |
| `radius/sm` | 8 px | `rounded-sm` |
| `radius/md` | 12 px | `rounded-md` |
| `radius/lg` | 16 px | `rounded-lg` |
| `radius/xl` | 20 px | `rounded-xl` |
| `radius/pill` | 999 px | `rounded-pill` |

**Elevation:** none. The system uses 1 px borders (`border-line` / `border-line-strong`) instead of shadows, and no gradients.

---

## 4. Layout tokens

| Area | Measurement | Tailwind |
| --- | --- | --- |
| Desktop shell | 1440 × 1024 | `max-w-shell` |
| Sidebar rail | 264 px wide | `w-rail` |
| App header | 76 px tall | `h-header` |
| Desktop gutter | 32 px | `p-gutter` |
| Desktop content | 1112 px inner, 28 px top, 24 px bottom | `max-w-content` |
| Desktop section gap | 16 px (Trainer/Trainee), 20 px (Admin) | `gap-4` / `gap-5` |
| Auth brand panel | 560 px | `max-w-auth-panel` |
| Auth stage | 880 px | `max-w-auth-stage` |
| Auth card | 420 px (36 px padding, 346 px inner) | `max-w-auth-card` |
| Mobile screen | 390 × 844 | `w-mobile` |
| Mobile status bar | 44 px | — |
| Mobile header | 56 px | — |
| Mobile content | 660 px | — |
| Mobile tab bar | 84 px | — |
| Mobile gutter | 16 px | `p-4` |

Responsive behaviour uses Tailwind's default breakpoints; desktop layouts target ≥1280 px and mobile layouts target 390–767 px.

---

## 5. Component inventory (Figma)

| Component set | Variants |
| --- | --- |
| Button | Primary / Secondary / Ghost / Danger × MD / SM × Default / Disabled (16) |
| Input | Default / Focus / Error (3) |
| Badge | Neutral / Brand / Success / Warning / Danger (5) |
| Card | Default / Brand / Subtle (3) |
| Navigation Item | Default / Active (2) |
| Sidebar | Admin / Trainer / Trainee (3) |
| Mobile Tab Bar | Admin / Trainer / Trainee (3) |

Standalone components: Avatar, App Header, Stat Card, Course Card, and 21 icons (`home`, `book`, `chart`, `user`, `users`, `sliders`, `search`, `bell`, `plus`, `download`, `chevronRight`, `arrowRight`, `logout`, `clock`, `calendar`, `check`, `play`, `file`, `video`, `pencil`, `award`).

---

## 6. Usage rules

- Use semantic colour utilities everywhere; do not hard-code hex values in components.
- Only 1 px borders; never add drop shadows or gradients.
- Buttons: MD = 44 px tall, SM = 32 px (Secondary MD renders 52 px in Figma because of its icon slot; the implemented button should use a consistent 44 px control height unless a specific screen shows otherwise).
- Cards: `bg-surface`, `border-line`, `rounded-lg`.
- Body copy wraps; headings wrap rather than truncate unless the screen explicitly truncates.
- Every text node uses one of the 12 text styles above.
