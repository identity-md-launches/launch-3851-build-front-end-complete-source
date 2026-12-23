# Runbook: connect the forum to pds.ein.place and turn on posting

The house does every step here. Nothing needs a key or a secret in this repository.

## 0. Before you start

**The PDS version does not match the brief.** On 23 December 2026 at 15:11 UTC, `https://pds.ein.place/xrpc/_health` answered `{"version":"0.4.5037"}` with an `x-powered-by: Express` header. That is what Bluesky's reference PDS looks like. tranquil-pds 0.7.0 answers `tranquil 0.7.0`. The forum uses only calls that both servers have, so it can work with either. Decide which one you are running before you open sign-up, because the server settings in step 1 are for tranquil-pds.

You need:

| What | Why |
| --- | --- |
| An https address for the forum, at the root of its host | OAuth needs `https://HOST/client-metadata.json` at a fixed address |
| A house account on the PDS | It posts the opening topics and decides on findings |
| The addresses of the canonical claims page and the blueprint | The brief does not give them. The site says "the canonical page" without a link until you set one |

## 1. Server settings (tranquil-pds 0.7.0)

In the server's TOML config:

```toml
[server]
hostname = "pds.ein.place"
user_handle_domains = ["ein.place"]
invite_code_required = false   # the 0.7.0 default is true, which closes sign-up

[frontend]
enabled = true                 # serves the sign-in, consent and sign-up pages
```

- **Email or another contact channel must work.** With the default `disable_account_verification_gate = false`, 0.7.0 refuses record writes until an account has verified a channel. Configure `[email]` and keep the gate on, because sign-up is open.
- **Handles need DNS and TLS.** `*.ein.place` must reach the PDS over https, or new handles do not resolve.
- 0.7.0 allows 10 new accounts an hour for one client address. People behind a shared address can hit this at the viewing.

Restart the PDS, then check it from this repository:

```sh
npm run check:pds
```

Every line must say `PASS`. A `NOTE` about the version means step 0 is still open.

## 2. Build and configure the client

Replace the address with yours. It takes no path.

```sh
npm ci
npm run build
npm run configure -- --origin https://forum.ein.place
```

`forum.ein.place` is an example. The command writes two files.

`dist/forum.config.json`:

```json
{
  "siteName": "Ein forum",
  "posting": true,
  "pds": "https://pds.ein.place",
  "readFromPds": true,
  "handleDomain": ".ein.place",
  "seeds": true,
  "maxRepos": 500,
  "houseDids": [],
  "pinned": [],
  "registerThread": null,
  "oauth": { "clientId": "https://forum.ein.place/client-metadata.json" },
  "siwe": { "domains": ["forum.ein.place"], "termDays": 180 },
  "chains": [
    { "id": 1, "name": "Ethereum", "rpc": ["https://ethereum-rpc.publicnode.com"] },
    { "id": 8453, "name": "Base", "rpc": ["https://base-rpc.publicnode.com", "https://mainnet.base.org"] }
  ],
  "links": { "claims": null, "blueprint": null, "reports": null, "source": null }
}
```

`dist/client-metadata.json`:

```json
{
  "client_id": "https://forum.ein.place/client-metadata.json",
  "client_name": "Ein forum",
  "client_uri": "https://forum.ein.place",
  "redirect_uris": ["https://forum.ein.place/"],
  "scope": "atproto repo:place.ein.forum.finding repo:place.ein.forum.membership repo:place.ein.forum.profile repo:place.ein.forum.reply repo:place.ein.forum.resolution repo:place.ein.forum.thread",
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none",
  "application_type": "web",
  "dpop_bound_access_tokens": true
}
```

`npm run build` writes the read-only file again, so run `configure` after every build.

Upload `dist/` to your static host. The host must:

- serve `client-metadata.json` as `application/json`, with status 200 and no redirect
- not cache `forum.config.json` for long
- use https

## 3. Post the opening topics

1. Open the forum and select **Sign in**. Use the house account.
2. Select **Start a thread**. Copy the title and text from `seed/invitation.json`. In the JSON, `\n` is a line break. The demo shows the same text ready to copy.
3. Do the same with `seed/rules.json` and `seed/register.json`.
4. Note each thread's page address. `#/t/did:plc:abc/3xyz` means the record `at://did:plc:abc/place.ein.forum.thread/3xyz`.
5. Note the house DID. It is on the house profile page.

Run `configure` again with those values, then upload `dist/forum.config.json`:

```sh
npm run configure -- --origin https://forum.ein.place \
  --house did:plc:HOUSE \
  --pinned at://did:plc:HOUSE/place.ein.forum.thread/INVITATION,at://did:plc:HOUSE/place.ein.forum.thread/RULES,at://did:plc:HOUSE/place.ein.forum.thread/REGISTER \
  --register at://did:plc:HOUSE/place.ein.forum.thread/REGISTER \
  --claims https://CANONICAL-CLAIMS-PAGE \
  --blueprint https://BLUEPRINT \
  --no-seeds
```

`houseDids` is public and gives no access to anything. It tells the client whose decisions to show on findings. Those records still need the house account's own sign-in.

## 4. Test

Use a new account that is not the house, on a phone and on a desktop.

| Step | Expected result |
| --- | --- |
| Open the forum in a private window | The three topics show. Nothing asks for a wallet |
| Select a thread, then **Create account** | The PDS page opens. The new handle ends in `.ein.place` |
| Verify the email, then sign in | You return to the same thread. **Sign out** shows |
| Read the consent screen | It lists only `place.ein.forum` records |
| Post a reply | It shows under the thread, and is still there after a reload |
| Select **Report a finding** and post one | It shows in the register as **Reported** |
| Sign in as the house, open the register, select **Publish a decision** | The moon and the word change to the new status |
| Sign in as the new account and look for **Publish a decision** | It does not show |
| On your profile, link a browser wallet | The page says "signed by the wallet's key" |
| Link a contract wallet, such as a Safe or a Coinbase Smart Wallet, on its own network | The page says "accepted by the wallet contract" |
| Refuse the signature in the wallet | The page says how to try again. Nothing is saved |
| Delete the test posts | They are gone after a reload |

To test on your own computer first, copy the live `forum.config.json` to `public/`, add `"127.0.0.1:5173"` to `siwe.domains`, and run `npm run dev -- --host 127.0.0.1`. Open `http://127.0.0.1:5173`, not `localhost`. The client then uses ATProto's loopback client, which needs no metadata file. Put the read-only file back before you commit.

## 5. Turn posting off

```sh
npm run configure -- --origin https://forum.ein.place --read-only
```

Upload `dist/forum.config.json`. The forum still shows posts but takes no new ones. This changes the page only. To stop writes at the source, or to remove an account or a record, use the PDS's own admin tools.

## When something fails

| What you see | Cause and fix |
| --- | --- |
| "Read-only demo" shows after you configured posting | `forum.config.json` has a problem. The browser console lists each one |
| "Unable to sign in" or "Unable to open the sign-in page" | Open `client_id` in a browser. It must return the JSON above without a redirect, and `client_id` inside must equal its address |
| Sign-in works, posting fails with a verification message | The account has not verified its email. See step 1 |
| "Sign in with an account on pds.ein.place" | The account lives on another PDS. The forum reads only the house PDS |
| A wallet proof says "Not checked" | The Ethereum node did not answer. Add another https address to `chains[].rpc` |
| A wallet proof says "signed for a different site" | The forum moved. Keep the old host in `siwe.domains` beside the new one |
