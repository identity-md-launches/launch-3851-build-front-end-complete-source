import type { ForumConfig } from "../config";
import { checkRecord, COLLECTIONS, type Collection, type RecordTypes } from "../lexicon";

/** Public, unauthenticated reads. Only calls that every ATProto PDS answers. */
export interface Stored<C extends Collection = Collection> { uri: string; cid: string; did: string; record: RecordTypes[C] }
export interface RepoSnapshot { did: string; handle: string | null; records: { [C in Collection]?: Stored<C>[] } }
export interface Scan { repos: RepoSnapshot[]; /** Accounts that could not be read. */ failed: number; /** More accounts exist than `maxRepos`. */ truncated: boolean }

const PAGE = 100;
const MAX_PAGES = 10;
const PARALLEL = 6;

export class XrpcError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export async function readError(res: Response): Promise<XrpcError> {
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  return new XrpcError(res.status, body.error ?? "Unknown", body.message ?? `The PDS answered with status ${res.status}.`);
}

async function get<T>(pds: string, method: string, params: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
  const url = new URL(`/xrpc/${method}`, pds);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const timeout = AbortSignal.timeout(15_000);
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, credentials: "omit" });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}

async function listRecords<C extends Collection>(pds: string, did: string, collection: C, signal?: AbortSignal): Promise<Stored<C>[]> {
  const out: Stored<C>[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await get<{ cursor?: string; records: { uri: string; cid: string; value: unknown }[] }>(pds, "com.atproto.repo.listRecords", { repo: did, collection, limit: PAGE, cursor }, signal);
    for (const item of body.records) {
      // The URI must sit in the repository and collection we asked for, and the record must match the lexicon.
      if (!item.uri.startsWith(`at://${did}/${collection}/`)) continue;
      const checked = checkRecord(collection, item.value);
      if (checked.ok) out.push({ uri: item.uri, cid: item.cid, did, record: checked.record });
    }
    if (!body.cursor || body.cursor === cursor || body.records.length === 0) break;
    cursor = body.cursor;
  }
  return out;
}

export async function readRepo(pds: string, did: string, signal?: AbortSignal): Promise<RepoSnapshot> {
  const repo = await get<{ handle: string; handleIsCorrect?: boolean; collections: string[] }>(pds, "com.atproto.repo.describeRepo", { repo: did }, signal);
  const present = COLLECTIONS.filter((c) => repo.collections.includes(c));
  const lists = await Promise.all(present.map((c) => listRecords(pds, did, c, signal)));
  return { did, handle: repo.handleIsCorrect === false ? null : repo.handle, records: Object.fromEntries(present.map((c, i) => [c, lists[i]])) };
}

/** Reads every account on the PDS that has forum records. Fits a community on one PDS; a larger one needs the house's own index. */
export async function scanPds(config: Pick<ForumConfig, "pds" | "maxRepos">, signal?: AbortSignal): Promise<Scan> {
  const dids: string[] = [];
  let cursor: string | undefined;
  let truncated = false;
  do {
    const body = await get<{ cursor?: string; repos: { did: string; active?: boolean }[] }>(config.pds, "com.atproto.sync.listRepos", { limit: 500, cursor }, signal);
    dids.push(...body.repos.filter((r) => r.active !== false).map((r) => r.did));
    if (dids.length > config.maxRepos) { truncated = true; dids.length = config.maxRepos; break; }
    if (body.cursor === cursor || body.repos.length === 0) break;
    cursor = body.cursor;
  } while (cursor);

  const repos: RepoSnapshot[] = [];
  let failed = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, dids.length) }, async () => {
      while (next < dids.length) {
        const did = dids[next++]!;
        try {
          const repo = await readRepo(config.pds, did, signal);
          if (Object.keys(repo.records).length > 0) repos.push(repo);
        } catch (error) {
          if (signal?.aborted) throw error;
          failed++;
        }
      }
    }),
  );
  return { repos, failed, truncated };
}
