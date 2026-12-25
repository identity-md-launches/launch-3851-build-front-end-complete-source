# Design

Taken from the source of this build. Tokens and styles live in `src/styles.css`; components in `src/ui/`.

## Overview

A forum for people who review a document together, opened on the night of a full moon. It is a reading tool first: a night-blue rail holds the name, navigation and the moon, and everything to read or fill in sits on a pale page beside it.

One idea carries the look: **the moon shows state**. In the rail it is drawn as it is lit now, and after the viewing the same phase is also given in words. On a finding it is the status, and it fills up as the finding moves from reported to confirmed to fixed. No other ornament competes with it.

System-wide: the night rail and pale page, one reading column aligned to its leading edge, space and hairlines instead of cards, one filled action for each task. Only the home page has the lead block (`.lead`: the headline "The blueprint is open for review", one plain sentence and the filled "Report a finding" action) and, on small screens, the moon row (`.viewing`).

## Colors

Colors are `oklch()` custom properties on `:root` in `src/styles.css`. Primitives are named by hue (`--night-*`, `--moon-*`, `--blue-600`, `--red-600`). Components use only the semantic tokens.

| Token | Value | Job |
| --- | --- | --- |
| `--color-page` | `oklch(0.972 0.005 262)` | Page background |
| `--color-raised` | `oklch(0.94 0.009 262)` | Notices, decisions, report text, hover |
| `--color-text` | `oklch(0.25 0.045 262)` | Text |
| `--color-text-quiet` | `oklch(0.45 0.045 262)` | Bylines, hints, notes |
| `--color-line` | `oklch(0.885 0.014 262)` | Dividers |
| `--color-field-line` | `oklch(0.6 0.035 262)` | Field and secondary button borders |
| `--color-link`, `--color-focus` | `oklch(0.44 0.14 258)` | Links, text buttons, focus rings on the page |
| `--color-error` | `oklch(0.48 0.17 27)` | Errors, always with text |
| `--color-sky` | `oklch(0.25 0.045 262)` | Rail |
| `--color-sky-text`, `--color-sky-quiet`, `--color-sky-line` | night 100, 300, 600 | Text and borders on the rail |
| `--color-moon`, `--color-moon-sea` | `oklch(0.93 0.055 95)`, `oklch(0.865 0.065 95)` | The moon, the current page mark, focus rings on the rail, selected text |
| `--color-action`, `--color-action-hover`, `--color-action-text` | night 900, night 800, moon 200 | Filled button |

Field backgrounds are white. The sheet backdrop is `oklch(0.175 0.035 262 / 0.6)`. There is no dark theme.

Contrast measured in Chromium on rendered pairs: text on page 14.87, quiet text on page 6.84, link on page 7.32, link on raised 6.64, error on page 6.58, button text on action 13.11, quiet text on rail 9.24, field border on page 3.63.

## Typography

| Role | Family | Size token | Line height |
| --- | --- | --- | --- |
| Page title, `h1` | Title 700, tracking `-0.02em` | `--text-page`, 32 to 48 px at the browser default | 1.12 |
| Section, `h2`; site name on wide screens | Title 700 | `--text-section`, 1.5rem | 1.2 |
| Item title, `h3`; site name on small screens | Title 700 | `--text-lead`, 1.25rem | 1.3 |
| Lead sentence | Body 400 | `--text-lead` | 1.45 |
| Body, fields, buttons (700) | Body 400 and 700 | `--text-body`, 1.0625rem | 1.55 |
| Bylines, hints, status | Body 400 and 700 | `--text-small`, 0.9375rem | 1.55 |

- **Title:** Kaisei Tokumin 700, then Iowan Old Style, Georgia, serif.
- **Body:** Zen Kaku Gothic New 400 and 700, then system-ui.
- **Code:** the system monospace, for DIDs, addresses, signed messages and report text only.

The font files are in `src/fonts/` as `woff2`: Latin for both, Latin Extended for the body face. Load no other weights.

Headings use `text-wrap: balance`. Reading text stops at 38rem inside a 40rem column. Long words, links and addresses wrap (`overflow-wrap: anywhere`); none is cut with an ellipsis by CSS. Times use tabular figures.

## Layout

- **Spacing:** `--space-1` to `--space-7` (0.25, 0.5, 0.75, 1, 1.5, 2.25, 3.5rem). Items in a section are 1rem apart, sections 3.5rem.
- **Column:** `main` pads by `--edge`, `clamp(1rem, 4vw, 4rem)`. Its children stop at `--measure`, 40rem, and share one leading edge.
- **Under 60rem:** the rail is a band on top. Name and account share the first row, navigation the second. The home page adds the moon row. Other pages hide it, so reading starts sooner.
- **From 60rem:** two columns. The rail is 20rem wide, sticky and as tall as the window (at least 34rem). The moon runs off its trailing edge on every page.
- **Under 40rem:** the wallet sheet sits at the bottom of the screen, full width.

Fact and key rows (`.facts`, `.key`) keep a 7.5rem label column at every width. Safe-area insets are part of the rail and page padding.

## Elevation & Depth

Flat. There are no shadows. A tonal step (`--color-raised`) sets notices apart, and hairlines separate list rows. The only overlay is the wallet sheet, a native `dialog` with a dim backdrop.

## Shapes

`--radius`, 6px, for buttons, fields and notices. The wallet sheet uses 12px. Focus rings use 2px. The moon and its phases are the only circles.

## Components

| Component | Source | Use |
| --- | --- | --- |
| `Shell` | `src/ui/Shell.tsx` | Skip link, rail, `main`, claims footer. Wraps every page |
| `SignInPrompt` | `src/ui/Shell.tsx` | Takes the place of a form for signed-out visitors when posting is on |
| `Moon`, `MoonTime` | `src/ui/Moon.tsx`, `src/moon.ts` | The moon as lit now, and the time of the viewing. Before the viewing: "Full moon at 01:28 UTC, 24 Dec" over the local time and a countdown. From one minute after it (`isPast`): "The viewing was at 01:28 UTC, 24 Dec" over the moon in words from `phaseWords`, for example "Now about 96% lit, waning". It updates every 30 seconds |
| `Status` | `src/ui/Moon.tsx` | Finding status as phase and word: reported (ring), confirmed (half), fixed (full), declined (struck ring) |
| `ThreadList` | `src/ui/Threads.tsx` | Rows of title, first sentence and byline. The whole row is the link's target |
| `Field`, `readForm` | `src/ui/Field.tsx` | Label, hint, control, error. `readForm` finds empty required fields and moves focus to the first |
| `PostText`, `excerpt`, `When` | `src/ui/Text.tsx` | Plain text to paragraphs, lists and links; first sentence; date |
| `ConnectSheet` | `src/wallet/ConnectSheet.tsx` | Wallet choice. Rows are 48px high |

CSS patterns:

- **`.button`** is outlined and at least 44px high. **`.button.primary`** is filled. States: hover changes the background, press scales to 0.96, disabled fades to 60%, focus shows a 2px ring.
- **`.text-button`** is for small actions beside a post. `.danger` marks deletion, which asks first.
- **`.notice`** holds a state or limit: demo mode, empty list, sign-in, failure with a retry.
- **`.meta`, `.hint`, `.form-note`** are quiet small text. `.form-note` is the polite live region for progress and success.

Each page has one `h1`, which takes focus after navigation. Loading, empty and error states say what happened and offer the next step. Failed posts keep their text. The only motion is a 120 ms button transition, off under reduced motion.

## Do's and Don'ts

- Do use semantic tokens. Add one for a new role instead of borrowing a value.
- Do pair every moon with its word. In the rail that word is the phase (`phaseWords`); on a finding it is the status.
- Do write the viewing in the past tense once `isPast` is true. Do not promise a closing date the house has not given.
- Do keep one filled button for each task on a page.
- Do keep people's text as text, and let it wrap.
- Don't add cards, shadows, gradients or a second accent.
- Don't use moon yellow on the pale page, except as text on a filled button.
- Don't put a wallet control in the rail. Nobody needs a wallet to take part.

**Add a page:** write a component that returns one or more `section` elements, the first with `<h1 tabIndex={-1}>`. Add its route to `Page` in `src/ui/App.tsx`, and to `nav` in `src/ui/Shell.tsx` if it belongs there. Use `ThreadList`, `Field` and `.notice` before you write new CSS.
