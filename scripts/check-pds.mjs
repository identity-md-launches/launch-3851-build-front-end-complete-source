#!/usr/bin/env node
// Read-only check of the PDS this forum points at. Sends no credentials and writes nothing.
//   npm run check:pds [-- https://pds.ein.place]
import { readFile } from "node:fs/promises";

const config = JSON.parse(await readFile(new URL("../public/forum.config.json", import.meta.url), "utf8"));
const pds = process.argv[2] ?? config.pds;
let failed = 0;
const line = (ok, text) => { if (ok === false) failed++; console.log(`${ok === null ? "NOTE" : ok ? "PASS" : "FAIL"}  ${text}`); };
const get = async (path) => {
  try {
    const res = await fetch(new URL(path, pds), { headers: { origin: "https://forum.example" }, signal: AbortSignal.timeout(15_000) });
    return { ok: res.ok, status: res.status, cors: res.headers.get("access-control-allow-origin"), body: await res.json().catch(() => null) };
  } catch (e) { return { ok: false, status: 0, cors: null, body: null, error: String(e) }; }
};

console.log(`${pds}, ${new Date().toISOString()}`);
const [health, server, repos, auth, resource] = await Promise.all(["/xrpc/_health", "/xrpc/com.atproto.server.describeServer", "/xrpc/com.atproto.sync.listRepos?limit=1", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource"].map(get));
line(health.ok, `PDS answers (status ${health.status}), version "${health.body?.version ?? "not given"}"`);
if (!/^tranquil 0\.7\.0\b/.test(health.body?.version ?? "")) line(null, 'Expected version "tranquil 0.7.0". The forum uses only standard calls, but the server settings in docs/RUNBOOK.md are for tranquil-pds.');
line(server.ok && server.body?.inviteCodeRequired !== true, "Sign-up is open (inviteCodeRequired is not true)");
line(server.ok && server.body?.availableUserDomains?.some((d) => d.replace(/^\./, "") === config.handleDomain.replace(/^\./, "")) === true, `Handles under ${config.handleDomain} are offered`);
line(repos.ok && Array.isArray(repos.body?.repos), "Accounts can be listed without signing in");
line([server, repos].every((r) => r.cors === "*" || r.cors === "https://forum.example"), "A browser on another origin can read the answers (CORS)");
line(auth.ok && auth.body?.issuer === pds, `OAuth issuer is ${pds}`);
line(auth.body?.require_pushed_authorization_requests === true && auth.body?.dpop_signing_alg_values_supported?.includes("ES256") === true, "OAuth offers pushed requests and DPoP with ES256");
line(auth.body?.prompt_values_supported?.includes("create") === true, "OAuth offers account creation (prompt=create)");
line(resource.ok && resource.body?.authorization_servers?.includes(pds) === true, "The PDS names itself as its authorization server");
console.log(failed === 0 ? "All checks passed." : `${failed} checks failed.`);
process.exit(failed === 0 ? 0 : 1);
