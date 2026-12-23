import type { OAuthSession } from "@atproto/oauth-client-browser";
import type { ForumConfig } from "../config";
import { checkRecord, NSID, OAUTH_SCOPE, type Collection, type RecordTypes, type StrongRef } from "../lexicon";
import { readError } from "./public";

/** The part of an OAuth session this client uses. Tokens stay inside the OAuth library, bound to a key the page cannot export. */
export type Session = Pick<OAuthSession, "did" | "fetchHandler" | "signOut">;
export interface Auth {
  session: Session | null;
  /** Leaves for the PDS. Passwords are typed there, never here. */
  signIn(create: boolean): Promise<void>;
}

const isLoopback = (host: string) => host === "127.0.0.1" || host === "[::1]";

/** Loopback client for local testing, as the ATProto OAuth profile defines it. */
export const loopbackClientId = (location: { origin: string; pathname: string }) =>
  `http://localhost?${new URLSearchParams({ redirect_uri: location.origin + location.pathname, scope: OAUTH_SCOPE })}`;

export async function startAuth(config: ForumConfig): Promise<Auth> {
  const { BrowserOAuthClient } = await import("@atproto/oauth-client-browser");
  const clientId = isLoopback(location.hostname) ? loopbackClientId(location) : config.oauth.clientId;
  if (!clientId) throw new Error("oauth.clientId is not set.");
  // `query` keeps the OAuth answer out of the URL fragment, which the router uses.
  const client = await BrowserOAuthClient.load({ clientId, handleResolver: config.pds, responseMode: "query" });
  const result = await client.init();
  let session: Session | null = null;
  if (result) {
    if (new URL(result.session.serverMetadata.issuer).origin !== config.pds) {
      await result.session.signOut();
      throw new Error(`Sign in with an account on ${new URL(config.pds).host}.`);
    }
    session = result.session;
    if (typeof result.state === "string" && result.state.startsWith("#/")) location.hash = result.state;
  }
  return {
    session,
    signIn: (create) => client.signInRedirect(config.pds, { state: location.hash || "#/", ...(create ? { prompt: "create" as const } : {}) }),
  };
}

async function call<T>(session: Session, method: string, body: unknown): Promise<T> {
  const res = await session.fetchHandler(`/xrpc/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw await readError(res);
  return (await res.json().catch(() => ({}))) as T;
}

/** Writes one record to the signed-in account's repository, after checking it against the lexicon. */
export async function writeRecord<C extends Collection>(session: Session, collection: C, record: RecordTypes[C]): Promise<StrongRef> {
  const checked = checkRecord(collection, record);
  if (!checked.ok) throw new Error(`The record does not match ${collection}: ${checked.error}`);
  const self = collection === NSID.profile;
  return call<StrongRef>(session, self ? "com.atproto.repo.putRecord" : "com.atproto.repo.createRecord", { repo: session.did, collection, ...(self ? { rkey: "self" } : {}), record });
}

export async function deleteRecord(session: Session, uri: string): Promise<void> {
  const [repo, collection, rkey] = uri.replace("at://", "").split("/");
  if (repo !== session.did) throw new Error("You can only delete your own posts.");
  await call(session, "com.atproto.repo.deleteRecord", { repo, collection, rkey });
}
