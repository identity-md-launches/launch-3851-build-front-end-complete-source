import { Lexicons, type LexiconDoc } from "@atproto/lexicon";
import thread from "../lexicons/place/ein/forum/thread.json";
import reply from "../lexicons/place/ein/forum/reply.json";
import finding from "../lexicons/place/ein/forum/finding.json";
import resolution from "../lexicons/place/ein/forum/resolution.json";
import profile from "../lexicons/place/ein/forum/profile.json";
import membership from "../lexicons/place/ein/forum/membership.json";

export const NSID = {
  thread: "place.ein.forum.thread",
  reply: "place.ein.forum.reply",
  finding: "place.ein.forum.finding",
  resolution: "place.ein.forum.resolution",
  profile: "place.ein.forum.profile",
  membership: "place.ein.forum.membership",
} as const;
export type Collection = (typeof NSID)[keyof typeof NSID];
export const COLLECTIONS = Object.values(NSID) as Collection[];

/** Access asked for at sign-in: this forum's own record types and nothing else in the account. */
export const OAUTH_SCOPE = ["atproto", ...COLLECTIONS.map((c) => `repo:${c}`)].join(" ");

export interface StrongRef { uri: string; cid: string }
export interface ThreadRecord { $type: typeof NSID.thread; title: string; text: string; createdAt: string }
export interface ReplyRecord { $type: typeof NSID.reply; text: string; root: StrongRef; parent: StrongRef; createdAt: string }
export interface FindingRecord { $type: typeof NSID.finding; title: string; text: string; where?: string; severity: string; register: StrongRef; createdAt: string }
export interface ResolutionRecord { $type: typeof NSID.resolution; subject: StrongRef; status: string; note?: string; fix?: string; createdAt: string }
export interface ProfileRecord { $type: typeof NSID.profile; displayName?: string; description?: string; createdAt: string }
export interface MembershipRecord { $type: typeof NSID.membership; address: string; chainId: number; message: string; signature: string; createdAt: string }
export interface RecordTypes {
  [NSID.thread]: ThreadRecord;
  [NSID.reply]: ReplyRecord;
  [NSID.finding]: FindingRecord;
  [NSID.resolution]: ResolutionRecord;
  [NSID.profile]: ProfileRecord;
  [NSID.membership]: MembershipRecord;
}

/** com.atproto.repo.strongRef, as published by the protocol. */
const strongRef: LexiconDoc = {
  lexicon: 1,
  id: "com.atproto.repo.strongRef",
  defs: { main: { type: "object", required: ["uri", "cid"], properties: { uri: { type: "string", format: "at-uri" }, cid: { type: "string", format: "cid" } } } },
};

export const lexicons = new Lexicons([strongRef, ...([thread, reply, finding, resolution, profile, membership] as unknown as LexiconDoc[])]);

/** Returns the record when it matches the lexicon, or the reason it does not. Records come from strangers: check before use. */
export function checkRecord<C extends Collection>(collection: C, value: unknown): { ok: true; record: RecordTypes[C] } | { ok: false; error: string } {
  const result = lexicons.validate(collection, value);
  if (result.success) return { ok: true, record: value as RecordTypes[C] };
  return { ok: false, error: result.error.message };
}
