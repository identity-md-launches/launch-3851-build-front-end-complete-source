# Validation

Checked on 23 December 2026 on the production export in `dist/`, after the last source change. This is the builder's own record, not an independent certification.

## Scope and assumptions

- Reviewed: home, the three topics, report form and its result, members, proof check, house profile, missing page, and in posting mode sign-in, thread, reply, finding, decision, wallet link, profile edit, deletion and sign-out.
- **01:28 is read as UTC.** The brief gives no time zone. A calculation of the full moon (Meeus, chapter 49) gives 01:28:36 UTC on 24 December 2026.
- **The rules are written from the brief** plus common sense: no secrets, one finding at a time, no personal details, review the work. The house should read them before it posts them.
- **Not given in the brief:** the canonical claims page, the blueprint address, a place to send reports, the house DID, and the forum's live address. Each is a setting. The site shows no link until it is set, and invents none.
- The demo has no connect button, because the brief says it is read-only and needs no wallet. Posting mode has one, on the member's own profile.
- Deployment to IPFS and `.imd.site`, and the GitHub repository, happen after this work. Nothing here was deployed or published.

## Commands and results

| Command | Result |
| --- | --- |
| `npm run build` (`tsc --noEmit`, then `vite build`) | Exit 0, no type errors |
| `npm test` | 4 files, 39 tests, all pass |
| `npm run check:pds` at 15:11 UTC | 9 of 9 checks pass, with a note: the server reports `0.4.5037`, not `tranquil 0.7.0` |
| `taste@1` on `dist/` at 320, 390 and 1440 | 16 of 16 pass |

The probe could not read contrast for 52 text boxes, so contrast was measured separately (below).

## Browser checks

Headless Chromium through Playwright, export served from a subpath (`/ipfs/x/`):

- Seven pages at 390, 800 and 1440 wide, and nine at 320: no sideways scroll, no console errors, no failed requests. Screenshots at 390 and 1440 were viewed.
- One `h1` on each page, no skipped heading level, every control has a name.
- Contrast from rendered colours: lowest text pair 6.58 (error on page), lowest field border 3.63. The full list is in `DESIGN.md`.
- Tab order on the home page follows reading order, with a 2px ring at each stop. Focus moves to the new page's heading after navigation.
- Root text at 200%: no sideways scroll on Members and Report.

Posting mode, Chromium, 24 of 24 steps. The client code is real, including the OAuth library. The PDS, OAuth server, account directory, Ethereum node and wallet are mocks. It covers sign-in and return to the same page, the requested scope, a house decision, an empty form, a failed post that keeps its text, posting and deleting, a finding, the wallet sheet with Escape and focus return, a refused then accepted signature, unlinking, a session that survives a reload, sign-out, DPoP on every write, markup in posts shown as text, and no sideways scroll at 390.

WebKit through Playwright, iPhone 14 profile, Tokyo time zone: open a thread, submit an empty report, prepare a report, download it. No page errors.

## Better Interface review

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Names, labels, headings, tab order, focus rings, dialog focus return, live regions, reduced motion in CSS |
| Layout | Checked | 320 to 1440, 200% text, long links and addresses |
| Writing | Checked | Every label and error read against what it does |
| Typography | Checked | Loaded faces, scale, measure, wrapping |
| Colors | Checked | Tokens by role, measured contrast. One theme, by choice |
| UI | Checked | Hover, focus, busy, disabled, empty, error states; flat surfaces; one transition |

### Findings, all fixed and rechecked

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

## Not checked

- **Sign-in and posting on the real PDS.** This needs an account there, and the work order rules out touching the house side. The runbook has the steps. Until they pass, treat posting as untested against the real server, including whether it accepts the `repo:` scopes.
- Real wallets, real contract wallets on a live chain, and the "Open in" phone links.
- A screen reader, physical devices, native browser zoom, forced colours, and right-to-left text.

## Open limits

- `npm audit` reports 15 high entries with one cause: `zod` below 4.6.6 can use too much memory on oversized input (GHSA-mrhx-c7xc-m3w5). It comes with the ATProto libraries, and there was no fixed version to move to. The risk is a slow or crashed tab, not a leak. Update when `@atproto/*` does.
- `og:image` is a relative path, because the site's address is not known yet. Some services need a full one. Put it in `index.html` once the address is fixed.
- The content security policy is a `meta` tag, which cannot stop other sites from framing the page. Set `frame-ancestors 'none'` as a header where the live forum is hosted.
