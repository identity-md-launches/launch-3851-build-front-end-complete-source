# Ein forum

A community forum client on ATProto. Threads, replies, findings, profiles and wallet proofs are records in each member's own repository on the house PDS. The client is a static site: no server, API, indexer or bot belongs to it, and it holds no secrets.

`dist/` is a read-only demo with three opening topics: the invitation, the rules and the register. The moon viewing it was opened for took place at 01:28 UTC on 24 December. From a minute after that, the site speaks of the viewing in the past tense, and the review carries on. It connects no wallet and makes no network call, except when a visitor chooses **Check proof**.

## Install, preview, rebuild

You need Node 22 or newer.

```sh
npm ci
npm run build      # typecheck, then write dist/
npm run preview    # serve dist/ at http://localhost:4173
npm run dev        # work on the source with live reload
npm test           # unit and interaction tests
npm run typecheck
```

`dist/` is committed and uses relative addresses, so it works at an IPFS gateway path, an ENS name or a domain root. Commit it again after each build.

## Turn on posting

Follow [docs/RUNBOOK.md](docs/RUNBOOK.md). In short:

```sh
npm run check:pds                                          # read-only check of pds.ein.place
npm run configure -- --origin https://YOUR-FORUM-HOST      # writes two JSON files in dist/
```

## Where things are

| Path | What it holds |
| --- | --- |
| `lexicons/place/ein/forum/` | The six record types |
| `seed/` | The three opening topics, as valid `place.ein.forum.thread` records |
| `public/forum.config.json` | Runtime settings, read when the page opens |
| `src/siwe/` | Sign-in with Ethereum challenge, and EOA, ERC-1271 and ERC-6492 checks |
| `src/atproto/` | Public reads, OAuth sign-in, writes |
| `src/wallet/` | Wallet connection. Loaded only when posting is on |
| `src/ui/`, `src/styles.css` | The interface |
| `scripts/` | `configure` and `check:pds` |
| `test/unit/` | Tests. Contract signatures run in an in-memory EVM |

## Documents

- [docs/RUNBOOK.md](docs/RUNBOOK.md): point the client at the PDS, turn on posting, test it, turn it off
- [docs/WIRING.md](docs/WIRING.md): how the client uses the PDS, the record schema, limits
- [docs/SIWE.md](docs/SIWE.md): the wallet proof, its checks and what they do not cover
- [docs/VALIDATION.md](docs/VALIDATION.md): what was checked, the results and the open limits
- [DESIGN.md](DESIGN.md): tokens, type, components and responsive behaviour

## Checks on this build

Latest run on 25 December 2026, for the revision that treats the moon viewing as past. Details, including what this machine could not run, are in [docs/VALIDATION.md](docs/VALIDATION.md).

| Check | 25 December | 23 December |
| --- | --- | --- |
| Typecheck (`tsc --noEmit`) | Passes, without the two SIWE test files* | Passes |
| Production build (`vite build`) | Passes | Passes |
| `npm test` | 22 of 22 pass, without the SIWE tests* | 39 of 39 pass |
| Static check of `dist/` (assets, relative URLs, meta tags) | 28 of 28 pass | Not run |
| Design probe `taste@1` on `dist/` | **Not run.** No browser could start on the machine | 16 of 16 pass |
| Browser walk in Chromium and WebKit | **Not run**, same reason | Pass |
| Sign-in and posting against the real `pds.ein.place` | **Not run.** It needs a house account; the runbook has the steps | Not run |

\* The machine's disk was full, so `@ethereumjs/*`, which only `test/fixtures/evm.ts` and `test/unit/siwe.test.ts` use, could not be installed. On a machine with space, `npm ci && npm run build && npm test` runs everything. The SIWE source did not change in this revision.

## Licences

Kaisei Tokumin and Zen Kaku Gothic New are under the SIL Open Font License; the texts are in `public/licenses/`. The wallet marks come from RainbowKit (MIT). The house has not chosen a licence for this source yet.
