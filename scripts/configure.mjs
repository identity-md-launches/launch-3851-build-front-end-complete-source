#!/usr/bin/env node
// Writes forum.config.json and client-metadata.json for one origin. Holds no secrets: the client is a public OAuth client.
//   npm run configure -- --origin https://forum.example [--dir dist] [--pds https://pds.ein.place]
//     [--house did:plc:...,did:plc:...] [--pinned at://...,at://...] [--register at://...]
//     [--claims URL] [--blueprint URL] [--reports URL] [--source URL] [--no-seeds] [--read-only]
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: a } = parseArgs({
  options: {
    origin: { type: "string" }, dir: { type: "string", default: "dist" }, pds: { type: "string" }, house: { type: "string" }, pinned: { type: "string" }, register: { type: "string" },
    claims: { type: "string" }, blueprint: { type: "string" }, reports: { type: "string" }, source: { type: "string" }, "no-seeds": { type: "boolean" }, "read-only": { type: "boolean" },
  },
});
const stop = (text) => { console.error(text); process.exit(1); };
const url = (name, v) => { try { const u = new URL(v); if (u.protocol === "https:") return u; } catch {} return stop(`--${name} must be an https URL.`); };

if (!a.origin) stop("Give the address the forum will run at: --origin https://forum.example");
const origin = url("origin", a.origin);
if (origin.origin !== a.origin.replace(/\/$/, "")) stop("--origin takes a scheme and host only, such as https://forum.example. OAuth needs the forum at the root of its host.");

const root = fileURLToPath(new URL("..", import.meta.url));
const dir = resolve(root, a.dir);
const file = join(dir, "forum.config.json");
const config = JSON.parse(await readFile(file, "utf8"));
const list = (v) => v.split(",").map((s) => s.trim()).filter(Boolean);
const live = !a["read-only"];
const clientId = `${origin.origin}/client-metadata.json`;

config.posting = live;
config.readFromPds = true;
config.oauth = { clientId: live ? clientId : null };
config.siwe = { ...config.siwe, domains: [origin.host] };
if (a.pds) config.pds = url("pds", a.pds).origin;
if (a.house) config.houseDids = list(a.house);
if (a.pinned) config.pinned = list(a.pinned);
if (a.register) config.registerThread = a.register;
if (a["no-seeds"]) config.seeds = false;
for (const k of ["claims", "blueprint", "reports", "source"]) if (a[k]) config.links[k] = url(k, a[k]).href;
await writeFile(file, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Wrote ${file}`);

if (live) {
  // The scope is one permission per record type in lexicons/, so the two cannot drift apart.
  const names = (await readdir(join(root, "lexicons/place/ein/forum"))).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
  const metadata = {
    client_id: clientId,
    client_name: config.siteName,
    client_uri: origin.origin,
    redirect_uris: [`${origin.origin}/`],
    scope: ["atproto", ...names.map((n) => `repo:place.ein.forum.${n}`)].join(" "),
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    application_type: "web",
    dpop_bound_access_tokens: true,
  };
  await writeFile(join(dir, "client-metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`);
  console.log(`Wrote ${join(dir, "client-metadata.json")}`);
}
