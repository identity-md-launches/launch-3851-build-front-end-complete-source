# Validation

This is the builder's own record, not an independent certification. The newest revision comes first. The record of the first build (23 December), with its browser evidence, follows it unchanged.

## Revision of 25 December 2026: after the viewing (`pst-aperiodic`)

### Scope and assumptions

- **What the brief asked.** The brief for this job is the label `pst-aperiodic` plus the acceptance criteria. No document by that name exists in the project or on the web. It is read as "post": the moon viewing that the site was built around (01:28 UTC, 24 December) is now over. The site has to stop presenting the viewing as upcoming, while the review itself keeps going and no longer depends on the moon's schedule. No new feature, page, dependency or setting was added.
- **Changed surfaces:** the home lead, the viewing block in the rail (`MoonTime`), the house profile bio, and the page description and share title in `index.html`. The three seed topics are the house's own words, dated 23 December, and were left exactly as they were.
- **No closing date is claimed.** The new copy says the full moon opened the review. It does not say when, or whether, the review closes, because the brief does not say.
- The phase in words ("Now about 96% lit, waning") comes from the same mean-cycle calculation that already draws the rail moon. It is rounded and says "about", because it can be off by a few percent.

### What changed

| Where | Before | Now |
| --- | --- | --- |
| `src/ui/Threads.tsx:36-37` | "Full moon, open review" | "The blueprint is open for review", with "The forum for the house blueprint, opened at the full moon on 24 December. You can read, review and report without a wallet." |
| `src/ui/Moon.tsx:54-70` | "Full moon at 01:28 UTC, 24 Dec" and "… your time, 1 d 12 h ago" | Before the viewing, unchanged. From one minute after it: "The viewing was at 01:28 UTC, 24 Dec" and the moon drawn above it in words |
| `src/moon.ts:20-30` | none | `isPast` and `phaseWords` |
| `src/forum.ts:19` | "Hosts the moon viewing and the open review." | "Hosted the moon viewing on 24 December. Runs the open review." |
| `index.html:7, 12, 13` | Description and share text about the coming full moon | Description and share text about the open review |
| `test/unit/forum.test.ts`, `test/unit/interface.test.tsx:27` | none | Tests for the switch at one minute after the viewing, the phase in words, and the home page before and after |

### Machine limits during this run

These come from the machine, not the project. Record them before reading the results.

- **The disk was full** (0 bytes free on the shared volume). `npm ci` failed with `ENOSPC`. The locked packages were installed by a scratch script instead: every tarball was checked against its `integrity` in `package-lock.json`, and files no build reads were skipped (source maps, CommonJS copies, `src/` mirrors, changelogs). Every remaining file was then checked against its tarball listing: 152 packages, 0 mismatches. The first install had cut 86 viem files short, and they were repaired before anything ran. With this install, the unchanged source rebuilt to the same hashed file names as the committed `dist/`.
- **`@ethereumjs/evm` and `@ethereumjs/util` were left out** to make room. Only `test/fixtures/evm.ts` and `test/unit/siwe.test.ts` use them. So `npm run build`, whose first step runs `tsc` over the test fixtures, stops on those two imports here. The typecheck ran on everything else (below), and `vite build` ran on its own. The SIWE source and its tests did not change in this revision.
- **No browser could run.** Chromium 1255 is on the machine, but it needs system libraries that are not installed (`libglib-2.0`, `libnss3`, `libX11`, `libgbm` and others). Unpacking them without root was tried and stopped: `/dev/shm` is mounted `noexec`, and the disk had no room for the libraries.

### Commands and results

| Command | Result |
| --- | --- |
| `tsc --noEmit -p` scratch config that extends `tsconfig.json` and leaves out only `test/fixtures/evm.ts` and `test/unit/siwe.test.ts` | Exit 0, no type errors |
| `npm run build` | Stops at `tsc` on the two missing `@ethereumjs` imports, as explained above. No error in project source |
| `vite build` | Exit 0. `dist/index.html` and `dist/assets/index-Cy-gvfi9.js` changed. CSS, fonts and every other chunk are unchanged |
| `vitest run --exclude test/unit/siwe.test.ts` | 3 files, 22 of 22 tests pass. That is 20 from before plus 2 new |
| Static check of `dist/` (scratch script) | 28 of 28 pass: every `./` reference in `index.html` and every `url()` in the CSS exists, no root-absolute URLs, title, favicon, description, `og:title`, `og:image` and viewport present, and the new copy is in the bundle |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | **Did not run.** Its `render` check failed at browser launch: `libglib-2.0.so.0: cannot open shared object file` |

Interactions checked by the tests, in jsdom against the source rather than the export:

- The home page on 25 December shows the new headline, "The viewing was at 01:28 UTC, 24 Dec", a phase in words, no "ago", and "Report a finding" linking to `#/report`.
- On 23 December the same page counts down ("10 h 28 min to go").
- Navigating to a topic moves focus to its heading and sets the title.
- The report form flags empty fields, prepares a report, keeps it while editing, and copies and downloads it.
- The page shows what to do when the PDS does not answer.

### Better Interface review of the changed surfaces

The guide's checks that need no browser were run on the source. **The rendered checks were not performed** in this revision: screenshots, measured contrast, overflow at 320 and 390, focus rings, 200% text and the WebKit pass. The 23 December record below has those for the rest of the site. CSS is unchanged, so the tokens and contrast measured then still describe the stylesheet. They were not measured again on the new strings.

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked, without a browser | Still one `h1`. The rail moon stays `aria-hidden`, and its meaning is now in text beside it. The time stays a `<time datetime>`. No new controls |
| Layout | Checked, without a browser | No new elements or CSS. The longest new rail line ("The viewing was at 01:28 UTC, 24 Dec") sits in the existing `.moon-time` grid, which wraps (`overflow-wrap: anywhere`). Wrapping at 320 not observed |
| Writing | Checked | Headline 6 words. Lead sentence plain, 23 words. "Read, review and report" matches the rules and the invitation. Past tense only for what has happened. No closing date invented |
| Typography | Checked, without a browser | No new sizes, weights or families. Percentages use the `tabular-nums` already set on `.moon-time` |
| Colors | Not applicable to this change | No token or colour changed. Contrast not measured again |
| UI | Checked, without a browser | No new states or motion. The before and after states each have a test |

#### Findings and fixes

| Severity | Where | Finding | Fix | Recheck |
| --- | --- | --- | --- | --- |
| High | `src/ui/Moon.tsx:54` | After the viewing, the rail still said "Full moon at …" with "1 d 12 h ago", and gave a past event in local time. That misleads about what is happening now | Past-tense line, then the current phase in words. The local time is shown only before the viewing | Interface test, both dates |
| Medium | `src/ui/Threads.tsx:36` | Headline "Full moon, open review" described a moment that had passed | "The blueprint is open for review" | Interface test |
| Medium | `index.html:7`, `:12`, `:13` | Description and share text were about the coming full moon | Rewritten around the open review | Static export check |
| Low | `src/forum.ts:19` | House bio in the present tense for a past event | "Hosted the moon viewing on 24 December. Runs the open review." | Build |

#### Open in this revision

- **`public/og.png` still shows "Full moon, open review"** with "01:28 UTC, 24 December". Its text is still true, but it no longer matches `og:title`. A new card needs a renderer, and none could run here. `og:image:alt` describes the image as it is. To replace it, render a 1200×630 card with the new headline and commit it to `public/`.
- The design probe, the browser checks and WebKit did not run for this revision. The first time a browser is available, run `taste.mjs` and look at the home page at 320 and 390.
- The two SIWE test files did not run here, for the reason given above. Their source did not change.

## Earlier record: 23 December 2026

Checked on 23 December 2026 on the production export in `dist/`, after the last source change. This is the builder's own record, not an independent certification.

### Scope and assumptions

- Reviewed: home, the three topics, report form and its result, members, proof check, house profile, missing page, and in posting mode sign-in, thread, reply, finding, decision, wallet link, profile edit, deletion and sign-out.
- **01:28 is read as UTC.** The brief gives no time zone. A calculation of the full moon (Meeus, chapter 49) gives 01:28:36 UTC on 24 December 2026.
- **The rules are written from the brief** plus common sense: no secrets, one finding at a time, no personal details, review the work. The house should read them before it posts them.
- **Not given in the brief:** the canonical claims page, the blueprint address, a place to send reports, the house DID, and the forum's live address. Each is a setting. The site shows no link until it is set, and invents none.
- The demo has no connect button, because the brief says it is read-only and needs no wallet. Posting mode has one, on the member's own profile.
- Deployment to IPFS and `.imd.site`, and the GitHub repository, happen after this work. Nothing here was deployed or published.

### Commands and results

| Command | Result |
| --- | --- |
| `npm run build` (`tsc --noEmit`, then `vite build`) | Exit 0, no type errors |
| `npm test` | 4 files, 39 tests, all pass |
| `npm run check:pds` at 15:11 UTC | 9 of 9 checks pass, with a note: the server reports `0.4.5037`, not `tranquil 0.7.0` |
| `taste@1` on `dist/` at 320, 390 and 1440 | 16 of 16 pass |

The probe could not read contrast for 52 text boxes, so contrast was measured separately (below).

### Browser checks

Headless Chromium through Playwright, export served from a subpath (`/ipfs/x/`):

- Seven pages at 390, 800 and 1440 wide, and nine at 320: no sideways scroll, no console errors, no failed requests. Screenshots at 390 and 1440 were viewed.
- One `h1` on each page, no skipped heading level, every control has a name.
- Contrast from rendered colours: lowest text pair 6.58 (error on page), lowest field border 3.63. The full list is in `DESIGN.md`.
- Tab order on the home page follows reading order, with a 2px ring at each stop. Focus moves to the new page's heading after navigation.
- Root text at 200%: no sideways scroll on Members and Report.

Posting mode, Chromium, 24 of 24 steps. The client code is real, including the OAuth library. The PDS, OAuth server, account directory, Ethereum node and wallet are mocks. It covers sign-in and return to the same page, the requested scope, a house decision, an empty form, a failed post that keeps its text, posting and deleting, a finding, the wallet sheet with Escape and focus return, a refused then accepted signature, unlinking, a session that survives a reload, sign-out, DPoP on every write, markup in posts shown as text, and no sideways scroll at 390.

WebKit through Playwright, iPhone 14 profile, Tokyo time zone: open a thread, submit an empty report, prepare a report, download it. No page errors.

### Better Interface review

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Names, labels, headings, tab order, focus rings, dialog focus return, live regions, reduced motion in CSS |
| Layout | Checked | 320 to 1440, 200% text, long links and addresses |
| Writing | Checked | Every label and error read against what it does |
| Typography | Checked | Loaded faces, scale, measure, wrapping |
| Colors | Checked | Tokens by role, measured contrast. One theme, by choice |
| UI | Checked | Hover, focus, busy, disabled, empty, error states; flat surfaces; one transition |

#### Findings, all fixed and rechecked

| Severity | Where | Finding | Fix |
| --- | --- | --- | --- |
| High | `src/styles.css:77`, `:138` | A long link in a reply made a member's profile scroll sideways at 390 | Text wraps anywhere, and list rows may shrink |
| Medium | `src/styles.css:204` | The time of the viewing ran into the edge of the rail at 1440 | The rail's grid column may shrink |
| Medium | `src/styles.css:187` | The wallet sheet opened at the top of the window | Restored the dialog's own margin |
| Medium | `seed/register.json` | The register promised a house policy the brief does not state | Removed the sentence |
| Medium | `src/ui/Report.tsx:29` | The report page called itself a demo in posting mode too | Reworded for both modes |
| Low | `src/styles.css:46` | The base size was set on `html`, so every rem was 6% larger than its token | Moved it to `body` |
| Low | `src/ui/Members.tsx:135` | Two filled buttons competed on a member's own profile | Save profile is outlined |
| Low | `src/ui/Moon.tsx:51` | Local time repeated the date, and repeated UTC for visitors on UTC | Shows weekday and time, only when it differs |
| Low | `src/styles.css:172` | A fieldset title sat 2px off the column edge | Removed its padding |

### Not checked

- **Sign-in and posting on the real PDS.** This needs an account there, and the work order rules out touching the house side. The runbook has the steps. Until they pass, treat posting as untested against the real server, including whether it accepts the `repo:` scopes.
- Real wallets, real contract wallets on a live chain, and the "Open in" phone links.
- A screen reader, physical devices, native browser zoom, forced colours, and right-to-left text.

### Open limits

- `npm audit` reports 15 high entries with one cause: `zod` below 4.6.6 can use too much memory on oversized input (GHSA-mrhx-c7xc-m3w5). It comes with the ATProto libraries, and there was no fixed version to move to. The risk is a slow or crashed tab, not a leak. Update when `@atproto/*` does.
- `og:image` is a relative path, because the site's address is not known yet. Some services need a full one. Put it in `index.html` once the address is fixed.
- The content security policy is a `meta` tag, which cannot stop other sites from framing the page. Set `frame-ancestors 'none'` as a header where the live forum is hosted.
