import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { deleteRecord, writeRecord } from "../atproto/session";
import type { Stored } from "../atproto/public";
import type { Person } from "../forum";
import { NSID } from "../lexicon";
import { clientsFor, EXPLAIN, readMessage, verifyProof, type Verdict } from "../siwe/verify";
import { hostOf, message, useApp } from "./context";
import { Field, readForm } from "./Field";
import { SignInPrompt } from "./Shell";
import { ThreadList } from "./Threads";
import { When } from "./Text";

const LinkWallet = lazy(() => import("../wallet/LinkWallet"));
const METHOD = { eoa: "signed by the wallet’s key", erc1271: "accepted by the wallet contract (ERC-1271)", erc6492: "accepted by a wallet that is not deployed yet (ERC-6492)" } as const;
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function describe(v: Verdict, chainName: (id: number) => string): string {
  if (v.status === "valid") return `Verified on ${chainName(v.chainId)}: ${METHOD[v.method]}. Valid until ${date.format(v.expiresAt)}.`;
  if (v.status === "invalid") return `Not valid. ${EXPLAIN[v.reason]}`;
  return v.reason === "chain" ? "Not checked. This forum has no connection to that network." : "Not checked. The Ethereum node did not answer. Try again later.";
}

/** Checks the proof in the visitor's browser. An address is never shown as linked on the record's word alone. */
function Membership({ item, own }: { item: Stored<typeof NSID.membership>; own: boolean }) {
  const { config, session, refresh } = useApp();
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const clientFor = useMemo(() => clientsFor(config.chains), [config.chains]);
  useEffect(() => {
    let on = true;
    void verifyProof(item.record, { did: item.did, domains: config.siwe.domains, clientFor }).then((v) => on && setVerdict(v));
    return () => { on = false; };
  }, [item, config.siwe.domains, clientFor]);
  const chainName = (id: number) => config.chains.find((c) => c.id === id)?.name ?? `network ${id}`;
  return (
    <li>
      <code className="address">{item.record.address}</code>
      <p className={verdict?.status === "valid" ? "" : "quiet-ink"}>{verdict ? describe(verdict, chainName) : "Checking the signature…"}</p>
      {own && session && <button type="button" className="text-button" disabled={busy} onClick={async () => {
        setBusy(true); setFailure("");
        try { await deleteRecord(session, item.uri); await refresh(session.did); } catch (e) { setFailure(message(e, "unlink the wallet")); setBusy(false); }
      }}>Unlink wallet</button>}
      {failure && <p className="error" role="alert">{failure}</p>}
    </li>
  );
}

function CheckProof() {
  const { config } = useApp();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ verdict: Verdict; facts: [string, string][] } | null>(null);
  const chainName = (id: number) => config.chains.find((c) => c.id === id)?.name ?? `network ${id}`;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { errors, ok } = readForm(form, { message: "Paste the signed message.", signature: "Paste the signature, starting with 0x." });
    setErrors(errors); setResult(null);
    if (!ok) return;
    // Trim only line ends that a paste adds. Any other change would alter what was signed.
    const signed = String(new FormData(form).get("message")).replace(/\r\n/g, "\n").replace(/^\n+|\s+$/g, "");
    const signature = String(new FormData(form).get("signature"));
    const m = readMessage(signed);
    const did = m?.resources?.[0]?.match(/^at:\/\/(did:[^/]+)\//)?.[1] ?? "";
    setBusy(true);
    const verdict = await verifyProof({ address: m?.address ?? `0x${"0".repeat(40)}`, chainId: m?.chainId ?? 0, message: signed, signature }, { did, domains: config.siwe.domains.length > 0 ? config.siwe.domains : m ? [m.domain] : [], clientFor: clientsFor(config.chains) });
    setBusy(false);
    setResult({ verdict, facts: m ? [["Site", m.domain], ["Wallet", m.address], ["Forum account", did || "none"], ["Network", chainName(m.chainId)]] : [] });
  }
  return (
    <section aria-labelledby="check-title">
      <h2 id="check-title">Check a wallet proof</h2>
      <p>Paste a signed message to see who signed it. You do not connect a wallet. The page asks a public Ethereum node and stores nothing.</p>
      <form className="form" noValidate onSubmit={submit}>
        <Field label="Signed message" name="message" multiline rows={6} spellCheck={false} className="code" error={errors.message} />
        <Field label="Signature" name="signature" spellCheck={false} autoComplete="off" className="code" error={errors.signature} />
        <div className="actions"><button className="button" disabled={busy}>{busy ? "Checking…" : "Check proof"}</button></div>
      </form>
      <div role="status">
        {result && (
          <div className="notice">
            <p><strong>{describe(result.verdict, chainName)}</strong></p>
            {result.facts.length > 0 && <dl className="facts">{result.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          </div>
        )}
      </div>
    </section>
  );
}

export function Members() {
  const { config, forum, session } = useApp();
  return (
    <>
      <section>
        <h1 tabIndex={-1}>Members</h1>
        <p>Anyone with an account on {hostOf(config.pds)} is a member once they post or set up a profile.</p>
        <ul className="people">
          {forum.people.map((p) => <li key={p.path}><a href={`#/u/${p.path}`}>{p.name}</a>{p.handle && p.handle !== p.name && <span className="quiet-ink">@{p.handle}</span>}</li>)}
        </ul>
        {!config.readFromPds && <p className="notice">This demo does not read member accounts. They appear here once the forum is connected.</p>}
      </section>
      <section aria-labelledby="link-title">
        <h2 id="link-title">Link a wallet</h2>
        <p>A linked wallet is optional and shows that you control an address. You sign a plain message. It moves no funds and approves no spending.</p>
        {!config.posting ? <p className="notice">Linking is closed in this demo. This page never asks you to connect a wallet.</p>
          : session ? <p><a className="button" href={`#/u/${session.did}`}>Link a wallet on your profile</a></p> : <SignInPrompt to="link a wallet" />}
      </section>
      <CheckProof />
    </>
  );
}

function EditProfile({ person }: { person: Person }) {
  const { session, refresh } = useApp();
  const [state, setState] = useState<{ busy: boolean; note: string; error: string }>({ busy: false, note: "", error: "" });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data } = readForm(e.currentTarget, {});
    if (!session) return;
    setState({ busy: true, note: "", error: "" });
    try {
      await writeRecord(session, NSID.profile, { $type: NSID.profile, ...(data.name ? { displayName: data.name } : {}), ...(data.bio ? { description: data.bio } : {}), createdAt: person.joinedAt ?? new Date().toISOString() });
      await refresh(session.did);
      setState({ busy: false, note: "Profile saved.", error: "" });
    } catch (err) { setState({ busy: false, note: "", error: message(err, "save your profile") }); }
  }
  return (
    <section aria-labelledby="edit-title">
      <h2 id="edit-title">Edit profile</h2>
      <form className="form" noValidate onSubmit={submit}>
        <Field label="Display name" name="name" maxLength={64} defaultValue={person.joinedAt ? person.name : ""} autoComplete="nickname" />
        <Field label="About you" name="bio" multiline rows={3} maxLength={256} defaultValue={person.bio ?? ""} />
        <div className="actions"><button className="button" disabled={state.busy}>{state.busy ? "Saving…" : "Save profile"}</button></div>
        <p role="status" className="form-note">{state.note}</p>
        {state.error && <p className="error" role="alert">{state.error}</p>}
      </form>
    </section>
  );
}

export function Profile({ path }: { path: string }) {
  const { config, forum, load, session, refresh } = useApp();
  const own = session?.did === path;
  const person = forum.people.find((p) => p.path === path) ?? (own && load !== "loading" ? { path, did: path, name: "Your profile", handle: null, bio: null, joinedAt: null, memberships: [] } satisfies Person : undefined);
  if (!person) return <section><h1 tabIndex={-1}>{load === "loading" ? "Reading the profile…" : "Member not found"}</h1>{load !== "loading" && <p><a href="#/members">See all members</a></p>}</section>;
  const threads = forum.threads.filter((t) => t.author.path === path);
  const replies = forum.threads.flatMap((t) => t.replies.filter((r) => r.author.path === path).map((r) => ({ r, t })));
  const findings = forum.threads.flatMap((t) => t.findings.filter((f) => f.author.path === path).map((f) => ({ f, t })));
  return (
    <>
      <section>
        <h1 tabIndex={-1}>{person.name}</h1>
        {person.bio && <p>{person.bio}</p>}
        <dl className="facts">
          {person.handle && <div><dt>Handle</dt><dd>@{person.handle}</dd></div>}
          {person.did ? <div><dt>Account</dt><dd><code>{person.did}</code></dd></div> : <div><dt>Account</dt><dd>Not on {hostOf(config.pds)} yet. These topics ship with the site.</dd></div>}
          {person.joinedAt && <div><dt>Profile made</dt><dd><When iso={person.joinedAt} /></dd></div>}
        </dl>
      </section>
      {(person.memberships.length > 0 || own) && (
        <section aria-labelledby="wallets-title">
          <h2 id="wallets-title">Linked wallets</h2>
          {person.memberships.length > 0 ? <ul className="wallets">{person.memberships.map((m) => <Membership key={m.uri} item={m} own={own} />)}</ul> : <p>No wallet linked. You do not need one to take part.</p>}
          {own && session && <Suspense fallback={<p className="form-note">Loading wallet options…</p>}><LinkWallet config={config} session={session} onLinked={() => refresh(session.did)} /></Suspense>}
        </section>
      )}
      {own && <EditProfile key={person.joinedAt} person={person} />}
      <section aria-labelledby="posts-title">
        <h2 id="posts-title">Threads</h2>
        {threads.length > 0 ? <ThreadList threads={threads} /> : <p>No threads yet.</p>}
      </section>
      {findings.length > 0 && <section aria-labelledby="pf-title"><h2 id="pf-title">Findings</h2><ul className="threads">{findings.map(({ f, t }) => <li key={f.key}><h3><a href={`#/t/${t.path}`}>{f.title}</a></h3><p className="meta"><When iso={f.createdAt} /></p></li>)}</ul></section>}
      {replies.length > 0 && <section aria-labelledby="pr-title"><h2 id="pr-title">Replies</h2><ul className="threads">{replies.map(({ r, t }) => <li key={r.key}><h3><a href={`#/t/${t.path}`}>{t.title}</a></h3><p>{r.text.length > 200 ? `${r.text.slice(0, 200)}…` : r.text}</p><p className="meta"><When iso={r.createdAt} /></p></li>)}</ul></section>}
    </>
  );
}
