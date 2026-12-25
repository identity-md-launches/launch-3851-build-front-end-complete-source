import type { RepoSnapshot, Stored } from "./atproto/public";
import type { ForumConfig } from "./config";
import { NSID, type StrongRef, type ThreadRecord } from "./lexicon";
import invitation from "../seed/invitation.json";
import register from "../seed/register.json";
import rules from "../seed/rules.json";

/** What the interface shows. Built from records; holds nothing a record or the config does not say. */
export interface Author { path: string; name: string; handle: string | null; did: string | null }
export interface Post { key: string; ref: StrongRef | null; author: Author; text: string; createdAt: string }
export interface ReplyView extends Post { parent: string }
export type FindingStatus = "reported" | "confirmed" | "fixed" | "declined";
export interface FindingView extends Post { title: string; where: string | null; severity: string; status: FindingStatus; note: string | null; fix: string | null; decidedAt: string | null }
export interface ThreadView extends Post { path: string; title: string; seed: boolean; pinned: boolean; isRegister: boolean; replies: ReplyView[]; findings: FindingView[]; lastActivity: string }
export interface Person extends Author { bio: string | null; joinedAt: string | null; memberships: Stored<typeof NSID.membership>[] }
export interface Forum { threads: ThreadView[]; people: Person[] }

/** Author of the topics that ship with the site. It has no DID, because these are not records on a PDS yet. */
export const HOUSE: Person = { path: "house", name: "The house", handle: null, did: null, bio: "Hosted the moon viewing on 24 December. Runs the open review.", joinedAt: null, memberships: [] };
export const SEEDS: { id: string; record: ThreadRecord }[] = [
  { id: "invitation", record: invitation as ThreadRecord },
  { id: "rules", record: rules as ThreadRecord },
  { id: "register", record: register as ThreadRecord },
];

const STATUSES: readonly string[] = ["confirmed", "fixed", "declined"];
const byTime = (a: { createdAt: string }, b: { createdAt: string }) => Date.parse(a.createdAt) - Date.parse(b.createdAt);
/** `createdAt` is whatever the author's client wrote. A date in the future must not hold a thread at the top. */
const past = (iso: string, now: number) => Math.min(Date.parse(iso) || 0, now);
export const threadPath = (uri: string) => uri.replace("at://", "").replace(`/${NSID.thread}/`, "/");
export const isWebLink = (url: string) => /^https?:\/\//i.test(url);

export function buildForum(repos: readonly RepoSnapshot[], config: Pick<ForumConfig, "seeds" | "pinned" | "registerThread" | "houseDids">, now = Date.now()): Forum {
  const people = new Map<string, Person>();
  for (const repo of repos) {
    const profile = repo.records[NSID.profile]?.[0]?.record;
    people.set(repo.did, {
      path: repo.did, did: repo.did, handle: repo.handle, name: profile?.displayName?.trim() || repo.handle || repo.did,
      bio: profile?.description?.trim() || null, joinedAt: profile?.createdAt ?? null, memberships: repo.records[NSID.membership] ?? [],
    });
  }
  const all = <C extends keyof RepoSnapshot["records"]>(c: C) => repos.flatMap((r) => (r.records[c] ?? []) as Stored<C>[]);
  const post = (s: Stored<typeof NSID.thread | typeof NSID.reply | typeof NSID.finding>): Post => ({
    key: s.uri, ref: { uri: s.uri, cid: s.cid }, author: people.get(s.did)!, text: s.record.text, createdAt: s.record.createdAt,
  });

  const latest = new Map<string, Stored<typeof NSID.resolution>>();
  for (const r of all(NSID.resolution).filter((r) => config.houseDids.includes(r.did) && STATUSES.includes(r.record.status)).sort((a, b) => byTime(a.record, b.record))) latest.set(r.record.subject.uri, r);

  const threads: ThreadView[] = all(NSID.thread).map((s) => {
    const replies = all(NSID.reply).filter((r) => r.record.root.uri === s.uri).map((r) => ({ ...post(r), parent: r.record.parent.uri })).sort(byTime);
    const isRegister = s.uri === config.registerThread;
    const findings: FindingView[] = !isRegister ? [] : all(NSID.finding).filter((f) => f.record.register.uri === s.uri).map((f) => {
      const d = latest.get(f.uri)?.record;
      return {
        ...post(f), title: f.record.title, where: f.record.where?.trim() || null, severity: f.record.severity, status: (d?.status as FindingStatus) ?? "reported",
        note: d?.note?.trim() || null, fix: d?.fix && isWebLink(d.fix) ? d.fix : null, decidedAt: d?.createdAt ?? null,
      };
    }).sort((a, b) => byTime(b, a));
    const last = Math.max(...[s.record, ...replies, ...findings].map((x) => past(x.createdAt, now)));
    return { ...post(s), path: threadPath(s.uri), title: s.record.title, seed: false, pinned: config.pinned.includes(s.uri), isRegister, replies, findings, lastActivity: new Date(last).toISOString() };
  });
  threads.sort((a, b) => {
    const pa = config.pinned.indexOf(a.key), pb = config.pinned.indexOf(b.key);
    if (pa !== pb) return pa === -1 ? 1 : pb === -1 ? -1 : pa - pb;
    return Date.parse(b.lastActivity) - Date.parse(a.lastActivity);
  });

  const seeds: ThreadView[] = !config.seeds ? [] : SEEDS.map(({ id, record }) => ({
    key: `seed:${id}`, ref: null, author: HOUSE, text: record.text, createdAt: record.createdAt, path: id, title: record.title, seed: true, pinned: true, isRegister: id === "register", replies: [], findings: [], lastActivity: record.createdAt,
  }));
  return { threads: [...seeds, ...threads], people: [...(config.seeds ? [HOUSE] : []), ...people.values()] };
}
