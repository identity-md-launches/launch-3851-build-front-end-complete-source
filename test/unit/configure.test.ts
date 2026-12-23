import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { parseConfig } from "../../src/config";
import { OAUTH_SCOPE } from "../../src/lexicon";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "forum-")); copyFileSync("public/forum.config.json", join(dir, "forum.config.json")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const run = (...args: string[]) => execFileSync("node", ["scripts/configure.mjs", "--dir", dir, ...args], { stdio: "pipe" }).toString();
const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8"));

it("writes a posting config the client accepts, and matching OAuth metadata", () => {
  const thread = "at://did:plc:ewvi7nxzyoun6zhxrhs64oiz/place.ein.forum.thread/3lregister22a";
  run("--origin", "https://forum.example", "--house", "did:plc:ewvi7nxzyoun6zhxrhs64oiz", "--pinned", thread, "--register", thread, "--claims", "https://claims.example/", "--no-seeds");
  const { config, problems } = parseConfig(read("forum.config.json"));
  expect(problems).toEqual([]);
  expect(config).toMatchObject({ posting: true, readFromPds: true, seeds: false, registerThread: thread, siwe: { domains: ["forum.example"], termDays: 180 }, links: { claims: "https://claims.example/" } });
  const meta = read("client-metadata.json");
  expect(meta).toMatchObject({ client_id: config.oauth.clientId, redirect_uris: ["https://forum.example/"], token_endpoint_auth_method: "none", dpop_bound_access_tokens: true });
  expect(new Set(meta.scope.split(" "))).toEqual(new Set(OAUTH_SCOPE.split(" ")));
});
it("can go back to reading only, and refuses an address with a path", () => {
  run("--origin", "https://forum.example");
  run("--origin", "https://forum.example", "--read-only");
  expect(parseConfig(read("forum.config.json"))).toMatchObject({ problems: [], config: { posting: false, readFromPds: true, oauth: { clientId: null } } });
  expect(() => run("--origin", "https://forum.example/forum")).toThrow();
});
