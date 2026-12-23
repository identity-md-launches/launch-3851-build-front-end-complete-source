# Ein forum

A community forum client on ATProto. Threads, replies, findings, profiles and wallet proofs are records in each member's own repository on the house PDS. The client is a static site: no server, API, indexer or bot belongs to it, and it holds no secrets.

`dist/` is a read-only demo with three opening topics: the invitation, the rules and the register. It connects no wallet and makes no network call, except when a visitor chooses **Check proof**.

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

Run on 23 December 2026. Details are in [docs/VALIDATION.md](docs/VALIDATION.md).

| Check | Result |
| --- | --- |
| `npm run build` (typecheck and production build) | Passes |
| `npm test` | 39 of 39 pass |
| Design probe `taste@1` on `dist/` | 16 of 16 pass |
| Posting mode in Chromium, against a mocked PDS, OAuth server and wallet | 24 of 24 steps pass |
| Demo in WebKit, iPhone profile | Passes |
| Sign-in and posting against the real `pds.ein.place` | **Not run.** It needs a house account; the runbook has the steps |

## Licences

Kaisei Tokumin and Zen Kaku Gothic New are under the SIL Open Font License; the texts are in `public/licenses/`. The wallet marks come from RainbowKit (MIT). The house has not chosen a licence for this source yet.
