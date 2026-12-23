# How the client uses the PDS

## Calls

Reads need no sign-in. Both tranquil-pds 0.7.0 and the reference PDS have all of them.

| Call | Used for |
| --- | --- |
| `com.atproto.sync.listRepos` | List accounts on the PDS |
| `com.atproto.repo.describeRepo` | Handle, and which forum collections an account has |
| `com.atproto.repo.listRecords` | Records in those collections |
| `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` | Find the sign-in endpoints |
| `com.atproto.repo.createRecord`, `putRecord`, `deleteRecord` | Post, save a profile, delete. Signed-in account only |

Sign-in is ATProto OAuth with pushed requests, PKCE and DPoP, through `@atproto/oauth-client-browser`. The client is public and has no secret. Tokens stay in the browser's storage for this origin, bound to a key that scripts cannot export. The scope is `atproto` and one `repo:` permission for each forum record type, so the forum cannot read messages, post to other apps or change the account.

## Records

| Type | Key | Holds |
| --- | --- | --- |
| `place.ein.forum.thread` | tid | Title, text |
| `place.ein.forum.reply` | tid | Text, `root` thread, `parent` post |
| `place.ein.forum.finding` | tid | Title, text, severity, place in the document, `register` thread |
| `place.ein.forum.resolution` | tid | `subject` finding, status, note, link to the fix |
| `place.ein.forum.profile` | `self` | Display name, description |
| `place.ein.forum.membership` | tid | Wallet address, chain ID, signed message, signature |

`src/lexicon.ts` loads these files and checks every record against them, both when reading and before writing. A record that does not match is not shown. Posts are plain text and never become HTML.

A `resolution` counts only when its author is in `houseDids`. Anyone can write one to their own repository; the client ignores it.

### Publish the schema (optional)

Without this, the PDS stores the records and marks them `unknown`. To let servers validate them:

1. Add a DNS record: `_lexicon.forum.ein.place TXT "did=did:plc:HOUSE"`.
2. In the house account, create one `com.atproto.lexicon.schema` record for each file. The record key is the file's `id`, and the content is the file plus `"$type": "com.atproto.lexicon.schema"`.

tranquil-pds 0.7.0 looks lexicons up this way and then rejects records that do not match. After that, change the schema only by adding optional fields.

## Limits

- **One PDS.** The client sees accounts on the configured PDS and no others.
- **It reads every account.** Opening the forum costs one call for each account, six at a time, up to `maxRepos` (500), and up to 1,000 records per collection and account. The page says when accounts are missing. Before the community outgrows this, put an index on the house side and replace `scanPds` in `src/atproto/public.ts`; everything above it takes the same `RepoSnapshot` shape.
- **No live updates.** New posts show after a reload.
- **Dates come from the author's client.** The forum treats a future date as "now" when sorting.
- **Moderation belongs to the PDS.** Take down an account or record there and it leaves the forum on the next load.

## Two modes, one build

| | Demo | Live |
| --- | --- | --- |
| `posting` | `false` | `true` |
| `readFromPds` | `false` | `true` |
| Sign-in and wallet code | Not loaded | Loaded when needed |
| Network calls | None, except **Check proof** | PDS, account directory, public Ethereum nodes |

`posting: false` with `readFromPds: true` is a third choice: a live view that nobody can post to. If `forum.config.json` has any problem, the client turns posting off and lists the problems in the console.
