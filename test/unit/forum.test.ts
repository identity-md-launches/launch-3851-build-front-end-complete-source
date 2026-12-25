import { describe, expect, it, vi } from "vitest";
import { scanPds, type RepoSnapshot } from "../../src/atproto/public";
import { deleteRecord, loopbackClientId, writeRecord, type Session } from "../../src/atproto/session";
import { DEFAULT_CONFIG, loadConfig, parseConfig } from "../../src/config";
import { buildForum, SEEDS } from "../../src/forum";
import { checkRecord, COLLECTIONS, NSID, OAUTH_SCOPE } from "../../src/lexicon";
import { FULL_MOON, isPast, moonAt, phaseWords, timeToMoon } from "../../src/moon";
import { excerpt } from "../../src/ui/Text";
import shipped from "../../public/forum.config.json";

const HOUSE = "did:plc:ewvi7nxzyoun6zhxrhs64oiz", ANA = "did:plc:z72i7hdynmk6r22z27h6tvur";
const CID = "bafyreifwvmu6jx6m7ft7fu2rybnediwh5btshvpb4asvsx6endq43jvlb4";
const uri = (did: string, c: string, rkey: string) => `at://${did}/${c}/${rkey}`;
const REGISTER = uri(HOUSE, NSID.thread, "3lregister2aa");
const FINDING = uri(ANA, NSID.finding, "3lfinding22aa");
const at = (h: number) => `2026-12-24T0${h}:00:00.000Z`;
const stored = (u: string, record: object) => ({ uri: u, cid: CID, did: u.split("/")[2]!, record });
const thread = { $type: NSID.thread, title: "The register", text: "Findings", createdAt: at(1) };
const finding = { $type: NSID.finding, title: "Step 3 is missing", text: "No step 3.", severity: "medium", register: { uri: REGISTER, cid: CID }, createdAt: at(2) };
const resolution = (status: string, h: number) => ({ $type: NSID.resolution, subject: { uri: FINDING, cid: CID }, status, createdAt: at(h) });
const now = Date.parse(at(9));

describe("lexicons", () => {
  it("accepts the three seeded topics as thread records", () => {
    expect(SEEDS.map((s) => s.id)).toEqual(["invitation", "rules", "register"]);
    for (const s of SEEDS) expect(checkRecord(NSID.thread, s.record)).toMatchObject({ ok: true });
  });
  it("carries what the invitation has to say", () => {
    const text = SEEDS[0]!.record.text;
    for (const part of ["01:28 UTC on 24 December", "blueprint", "do not need a wallet to read, review or report", "only on the canonical page"]) expect(text).toContain(part);
  });
  it("rejects records that do not match", () => {
    expect(checkRecord(NSID.thread, { ...thread, title: "" }).ok).toBe(false);
    expect(checkRecord(NSID.thread, { ...thread, createdAt: "today" }).ok).toBe(false);
    expect(checkRecord(NSID.finding, { ...finding, register: { uri: "https://x.example", cid: CID } }).ok).toBe(false);
    expect(checkRecord(NSID.reply, thread).ok).toBe(false);
  });
  it("asks only for this forum's record types", () => {
    expect(OAUTH_SCOPE.split(" ")).toEqual(["atproto", ...COLLECTIONS.map((c) => `repo:${c}`)]);
    expect(new URL(loopbackClientId({ origin: "http://127.0.0.1:5173", pathname: "/" })).searchParams.get("scope")).toBe(OAUTH_SCOPE);
  });
});

describe("config", () => {
  it("ships read-only and valid", () => {
    expect(parseConfig(shipped)).toEqual({ config: DEFAULT_CONFIG, problems: [] });
    expect(shipped.posting).toBe(false);
  });
  it("lists every problem and never turns posting on with a broken file", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = { posting: true, readFromPds: true, pds: "http://pds.example/x", houseDids: ["me"], admin: true };
    expect(parseConfig(bad).problems).toHaveLength(5);
    expect((await loadConfig(async () => Response.json(bad), "https://x.example/")).posting).toBe(false);
    expect(await loadConfig(async () => new Response("", { status: 404 }), "https://x.example/")).toEqual(DEFAULT_CONFIG);
  });
  it("turns posting on with a complete file", async () => {
    const good = { ...shipped, posting: true, readFromPds: true, oauth: { clientId: "https://f.example/client-metadata.json" }, siwe: { domains: ["f.example"], termDays: 90 } };
    expect((await loadConfig(async () => Response.json(good), "https://f.example/")).posting).toBe(true);
  });
});

describe("forum view", () => {
  const repos = (extra: RepoSnapshot["records"] = {}): RepoSnapshot[] => [
    { did: HOUSE, handle: "house.ein.place", records: { [NSID.thread]: [stored(REGISTER, thread)], [NSID.resolution]: [stored(uri(HOUSE, NSID.resolution, "a"), resolution("fixed", 5)), stored(uri(HOUSE, NSID.resolution, "b"), resolution("confirmed", 4))] } as never },
    { did: ANA, handle: "ana.ein.place", records: { [NSID.finding]: [stored(FINDING, finding)], ...extra } as never },
  ];
  const config = { seeds: false, pinned: [], registerThread: REGISTER, houseDids: [HOUSE] };
  it("shows the newest decision by the house", () => {
    expect(buildForum(repos(), config, now).threads[0]!.findings[0]).toMatchObject({ title: "Step 3 is missing", status: "fixed", decidedAt: at(5) });
  });
  it("ignores decisions by anyone else", () => {
    const own = repos({ [NSID.resolution]: [stored(uri(ANA, NSID.resolution, "c"), resolution("declined", 6))] } as never);
    expect(buildForum(own, config, now).threads[0]!.findings[0]!.status).toBe("fixed");
    expect(buildForum(own, { ...config, houseDids: [] }, now).threads[0]!.findings[0]!.status).toBe("reported");
  });
  it("orders replies by time and keeps a future date from holding a thread on top", () => {
    const other = uri(ANA, NSID.thread, "3lother2222aa");
    const reply = (r: string, h: number) => stored(uri(ANA, NSID.reply, r), { $type: NSID.reply, text: r, root: { uri: REGISTER, cid: CID }, parent: { uri: REGISTER, cid: CID }, createdAt: at(h) });
    const forum = buildForum(repos({ [NSID.thread]: [stored(other, { ...thread, title: "Other", createdAt: "2030-01-01T00:00:00.000Z" })], [NSID.reply]: [reply("late", 8), reply("early", 3)] } as never), config, now);
    expect(forum.threads.find((t) => t.isRegister)!.replies.map((r) => r.text)).toEqual(["early", "late"]);
    expect(forum.threads.find((t) => t.title === "Other")!.lastActivity).toBe(at(9));
    expect(buildForum([], { ...config, seeds: true }, now).threads.map((t) => t.title)).toEqual(["You are invited to the moon viewing", "The rules", "The register"]);
  });
});

describe("PDS calls", () => {
  it("scans accounts, drops records that do not belong or do not match, and counts failures", async () => {
    const broken = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa";
    const seen: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const u = new URL(String(input)); const method = u.pathname.split("/").pop()!; seen.push(method);
      if (method.endsWith("listRepos")) return Response.json(u.searchParams.get("cursor") ? { repos: [{ did: broken, active: true }] } : { cursor: "2", repos: [{ did: ANA, active: true }, { did: HOUSE, active: false }] });
      if (u.searchParams.get("repo") === broken) return Response.json({ error: "InternalServerError" }, { status: 500 });
      if (method.endsWith("describeRepo")) return Response.json({ handle: "ana.ein.place", handleIsCorrect: true, collections: [NSID.thread, "app.bsky.feed.post"] });
      return Response.json({ records: [{ uri: uri(ANA, NSID.thread, "1"), cid: CID, value: thread }, { uri: uri(ANA, NSID.thread, "2"), cid: CID, value: { $type: NSID.thread } }, { uri: uri(HOUSE, NSID.thread, "3"), cid: CID, value: thread }] });
    });
    const scan = await scanPds({ pds: "https://pds.example", maxRepos: 10 });
    expect(scan).toMatchObject({ failed: 1, truncated: false });
    expect(scan.repos).toHaveLength(1);
    expect(scan.repos[0]!.records[NSID.thread]!.map((r) => r.uri)).toEqual([uri(ANA, NSID.thread, "1")]);
    expect(seen.filter((m) => m.endsWith("listRecords"))).toHaveLength(1);
    expect((await scanPds({ pds: "https://pds.example", maxRepos: 1 })).truncated).toBe(true);
  });
  it("writes only valid records, only to the signed-in account", async () => {
    const fetchHandler = vi.fn(async (_path: string, _init?: RequestInit) => Response.json({ uri: REGISTER, cid: CID }));
    const session = { did: HOUSE, fetchHandler, signOut: async () => {} } as unknown as Session;
    await writeRecord(session, NSID.thread, thread as never);
    await writeRecord(session, NSID.profile, { $type: NSID.profile, displayName: "House", createdAt: at(1) });
    expect(fetchHandler.mock.calls.map((c) => c[0])).toEqual(["/xrpc/com.atproto.repo.createRecord", "/xrpc/com.atproto.repo.putRecord"]);
    expect(JSON.parse(String(fetchHandler.mock.calls[0]![1]!.body))).toEqual({ repo: HOUSE, collection: NSID.thread, record: thread });
    await expect(writeRecord(session, NSID.thread, { ...thread, title: "" } as never)).rejects.toThrow(/does not match/);
    await expect(deleteRecord(session, uri(ANA, NSID.thread, "1"))).rejects.toThrow(/your own/);
    expect(fetchHandler).toHaveBeenCalledTimes(2);
    fetchHandler.mockResolvedValueOnce(Response.json({ error: "InvalidToken", message: "Token expired" }, { status: 401 }));
    await expect(writeRecord(session, NSID.thread, thread as never)).rejects.toThrow("Token expired");
  });
});

describe("moon and text", () => {
  it("is full at the viewing and new half a cycle away", () => {
    expect(moonAt(FULL_MOON).lit).toBe(1);
    expect(moonAt(new Date(FULL_MOON.getTime() + 14.765 * 86_400_000)).lit).toBeLessThan(0.001);
    expect(moonAt(new Date(FULL_MOON.getTime() - 86_400_000)).waxing).toBe(true);
    expect(timeToMoon(new Date("2026-12-23T15:00:00Z"))).toBe("10 h 28 min to go");
    expect(timeToMoon(new Date("2026-12-26T03:28:00Z"))).toBe("2 d 2 h ago");
  });
  it("treats the viewing as past from a minute after it, and names the phase in words", () => {
    expect(isPast(new Date("2026-12-24T01:28:30Z"))).toBe(false);
    expect(isPast(new Date("2026-12-24T01:29:00Z"))).toBe(true);
    expect(phaseWords(FULL_MOON)).toBe("Now full");
    expect(phaseWords(new Date("2026-12-25T14:00:00Z"))).toMatch(/^Now about 9\d% lit, waning$/);
    expect(phaseWords(new Date(FULL_MOON.getTime() + 14.765 * 86_400_000))).toBe("Now new");
    expect(phaseWords(new Date(FULL_MOON.getTime() + 22 * 86_400_000))).toMatch(/^Now about \d+% lit, waxing$/);
  });
  it("takes the first sentence and never cuts inside a word", () => {
    expect(excerpt(SEEDS[1]!.record.text)).toBe("You do not need a wallet to read, review or report.");
    expect(excerpt("word ".repeat(60))).toMatch(/^(word )+word…$/);
  });
});
