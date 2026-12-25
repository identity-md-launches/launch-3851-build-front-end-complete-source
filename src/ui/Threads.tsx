import { useState, type FormEvent } from "react";
import { deleteRecord, writeRecord } from "../atproto/session";
import type { FindingView, Post, ReplyView, ThreadView } from "../forum";
import { NSID } from "../lexicon";
import { hostOf, message, useApp } from "./context";
import { Field, readForm } from "./Field";
import { Status } from "./Moon";
import { SignInPrompt as SignIn } from "./Shell";
import { count, excerpt, PostText, When } from "./Text";

const Byline = ({ post }: { post: Post }) => <><a href={`#/u/${post.author.path}`}>{post.author.name}</a>, <When iso={post.createdAt} /></>;

export function ThreadList({ threads }: { threads: ThreadView[] }) {
  return (
    <ul className="threads">
      {threads.map((t) => (
        <li key={t.key}>
          <h3><a href={`#/t/${t.path}`}>{t.title}</a></h3>
          <p>{excerpt(t.text)}</p>
          <p className="meta">
            {t.author.name}, <When iso={t.lastActivity} />
            {t.isRegister ? ` · ${count(t.findings.length, "finding", "findings")}` : t.seed ? "" : ` · ${count(t.replies.length, "reply", "replies")}`}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Home() {
  const { config, forum, load, gaps, refresh } = useApp();
  const host = hostOf(config.pds);
  return (
    <>
      <section className="lead">
        <h1 tabIndex={-1}>The blueprint is open for review</h1>
        <p>The forum for the house blueprint, opened at the full moon on 24 December. You can read, review and report without a wallet.</p>
        <div className="actions">
          <a className="button primary" href="#/report">Report a finding</a>
          {config.links.blueprint && <a className="button" href={config.links.blueprint}>Read the blueprint</a>}
          {config.posting && <a className="button" href="#/new">Start a thread</a>}
        </div>
      </section>
      <section aria-labelledby="threads-title">
        <h2 id="threads-title">Threads</h2>
        {forum.threads.length > 0 && <ThreadList threads={forum.threads} />}
        <p role="status" className="form-note">{load === "loading" ? `Reading threads from ${host}…` : ""}</p>
        {load === "error" && <div className="notice" role="alert"><p>Unable to read threads from {host}. Check your connection and try again.</p><button type="button" className="button" onClick={() => void refresh()}>Try again</button></div>}
        {load === "ready" && forum.threads.length === 0 && <div className="notice"><p><strong>No threads yet</strong></p><p>Threads appear here once someone starts one.</p></div>}
        {(gaps.failed > 0 || gaps.truncated) && <p className="notice">{gaps.failed > 0 && `${count(gaps.failed, "account", "accounts")} could not be read. `}{gaps.truncated && `Only the first ${config.maxRepos} accounts are shown.`}</p>}
        {!config.posting && <p className="notice">This is a read-only demo with the three opening topics. Replies and new threads open when the forum is connected to {host}.</p>}
      </section>
    </>
  );
}

/** Two steps, because a deleted record cannot be restored. */
function DeletePost({ uri, onDeleted }: { uri: string; onDeleted?: () => void }) {
  const { session, refresh } = useApp();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!session || !uri.startsWith(`at://${session.did}/`)) return null;
  if (!asking) return <button type="button" className="text-button" onClick={() => setAsking(true)}>Delete</button>;
  return (
    <span className="confirm">
      Delete this post for good?
      <button type="button" className="text-button danger" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await deleteRecord(session, uri); await refresh(session.did); onDeleted?.(); } catch (e) { setError(message(e, "delete the post")); setBusy(false); }
      }}>Delete post</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => setAsking(false)}>Keep post</button>
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
}

function ReplyForm({ thread, parent, clearParent }: { thread: ThreadView; parent: ReplyView | null; clearParent: () => void }) {
  const { session, refresh } = useApp();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [note, setNote] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors, ok } = readForm(form, { text: "Write your reply first." });
    setErrors(errors); setFailure(""); setNote("");
    if (!ok || !session || !thread.ref) return;
    setBusy(true);
    try {
      await writeRecord(session, NSID.reply, { $type: NSID.reply, text: data.text!, root: thread.ref, parent: parent?.ref ?? thread.ref, createdAt: new Date().toISOString() });
      form.reset(); clearParent(); setNote("Reply posted.");
      await refresh(session.did);
    } catch (err) { setFailure(message(err, "post your reply")); } finally { setBusy(false); }
  }
  return (
    <form id="reply" className="form" noValidate onSubmit={submit}>
      {parent && <p className="hint">Replying to {parent.author.name}. <button type="button" className="text-button" onClick={clearParent}>Reply to the thread instead</button></p>}
      <Field label="Your reply" name="text" multiline rows={5} maxLength={5000} error={errors.text} />
      <div className="actions"><button className="button primary" disabled={busy}>{busy ? "Posting…" : "Post reply"}</button></div>
      <p role="status" className="form-note">{note}</p>
      {failure && <p className="error" role="alert">{failure}</p>}
    </form>
  );
}

function DecisionForm({ finding }: { finding: FindingView }) {
  const { session, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data } = readForm(e.currentTarget, {});
    if (!session || !finding.ref) return;
    setBusy(true); setFailure("");
    try {
      await writeRecord(session, NSID.resolution, { $type: NSID.resolution, subject: finding.ref, status: data.status!, ...(data.note ? { note: data.note } : {}), ...(data.fix ? { fix: data.fix } : {}), createdAt: new Date().toISOString() });
      await refresh(session.did);
    } catch (err) { setFailure(message(err, "publish the decision")); } finally { setBusy(false); }
  }
  return (
    <details className="decide">
      <summary>Publish a decision</summary>
      <form className="form" noValidate onSubmit={submit}>
        <fieldset className="choices"><legend>Status</legend>
          {["confirmed", "fixed", "declined"].map((s, i) => <label key={s}><input type="radio" name="status" value={s} defaultChecked={i === 0} />{s[0]!.toUpperCase() + s.slice(1)}</label>)}
        </fieldset>
        <Field label="Reason or summary of the fix" name="note" multiline rows={3} maxLength={2000} />
        <Field label="Link to the fix (optional)" name="fix" type="url" inputMode="url" />
        <div className="actions"><button className="button primary" disabled={busy}>{busy ? "Publishing…" : "Publish decision"}</button></div>
        {failure && <p className="error" role="alert">{failure}</p>}
      </form>
    </details>
  );
}

function Findings({ thread }: { thread: ThreadView }) {
  const { config, session } = useApp();
  const isHouse = session !== null && config.houseDids.includes(session.did);
  return (
    <section aria-labelledby="findings-title">
      <div className="section-head"><h2 id="findings-title">Findings</h2><a className="button primary" href="#/report">Report a finding</a></div>
      {thread.findings.length === 0 && <p className="notice">No findings published yet. The first one will appear here with its status.</p>}
      <ul className="findings">
        {thread.findings.map((f) => (
          <li key={f.key} id={f.key}>
            <Status status={f.status} />
            <h3>{f.title}</h3>
            <p className="meta"><Byline post={f} /> · Severity: {f.severity}{f.where && ` · Where: ${f.where}`}</p>
            <PostText text={f.text} />
            {(f.note || f.fix) && <div className="decision"><p><strong>From the house</strong>{f.decidedAt && <>, <When iso={f.decidedAt} /></>}</p>{f.note && <PostText text={f.note} />}{f.fix && <p><a href={f.fix}>Read the fix</a></p>}</div>}
            {isHouse && <DecisionForm finding={f} />}
            <DeletePost uri={f.key} />
          </li>
        ))}
      </ul>
      <h3 className="key-title">What the moons mean</h3>
      <dl className="key">
        <div><dt><Status status="reported" /></dt><dd>Published, not yet checked by the house.</dd></div>
        <div><dt><Status status="confirmed" /></dt><dd>The house agrees. A fix is on its way.</dd></div>
        <div><dt><Status status="fixed" /></dt><dd>The fix is published and linked.</dd></div>
        <div><dt><Status status="declined" /></dt><dd>No change, with the reason.</dd></div>
      </dl>
    </section>
  );
}

export function ThreadPage({ path }: { path: string }) {
  const { config, forum, load, session } = useApp();
  const [parent, setParent] = useState<ReplyView | null>(null);
  const thread = forum.threads.find((t) => t.path === path);
  if (!thread) {
    return (
      <section>
        <h1 tabIndex={-1}>{load === "loading" ? "Reading the thread…" : "Thread not found"}</h1>
        {load !== "loading" && <><p>{load === "error" ? `${hostOf(config.pds)} did not answer, so this thread may still exist.` : "It may have been deleted, or the link may be incomplete."}</p><p><a href="#/">See all threads</a></p></>}
      </section>
    );
  }
  const byKey = new Map(thread.replies.map((r) => [r.key, r]));
  return (
    <>
      <article className="post">
        <h1 tabIndex={-1}>{thread.title}</h1>
        <p className="meta"><Byline post={thread} /></p>
        <PostText text={thread.text} />
        <DeletePost uri={thread.key} onDeleted={() => { location.hash = "#/"; }} />
      </article>
      {thread.isRegister && <Findings thread={thread} />}
      <section aria-labelledby="replies-title">
        <h2 id="replies-title">{thread.replies.length > 0 ? count(thread.replies.length, "reply", "replies") : "Replies"}</h2>
        {thread.replies.length > 0 && (
          <ul className="replies">
            {thread.replies.map((r) => {
              const to = byKey.get(r.parent);
              return (
                <li key={r.key}>
                  <p className="meta"><Byline post={r} />{to && ` · Answers ${to.author.name}: “${excerpt(to.text, 60)}”`}</p>
                  <PostText text={r.text} />
                  {session && <button type="button" className="text-button" onClick={() => { setParent(r); document.querySelector<HTMLTextAreaElement>("#reply textarea")?.focus(); }}>Reply to {r.author.name}</button>}
                  <DeletePost uri={r.key} />
                </li>
              );
            })}
          </ul>
        )}
        {!config.posting ? <p className="notice">Replies are closed in this demo. You can still <a href="#/report">report a finding</a>.</p>
          : thread.seed ? <p className="notice">This topic is not posted on {hostOf(config.pds)} yet, so it cannot take replies.</p>
          : session ? <ReplyForm thread={thread} parent={parent} clearParent={() => setParent(null)} /> : <SignIn to="reply" />}
      </section>
    </>
  );
}

export function NewThread() {
  const { config, session, refresh } = useApp();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors, ok } = readForm(e.currentTarget, { title: "Give the thread a title.", text: "Write the first post." });
    setErrors(errors); setFailure("");
    if (!ok || !session) return;
    setBusy(true);
    try {
      const { uri } = await writeRecord(session, NSID.thread, { $type: NSID.thread, title: data.title!, text: data.text!, createdAt: new Date().toISOString() });
      await refresh(session.did);
      location.hash = `#/t/${uri.replace("at://", "").replace(`/${NSID.thread}/`, "/")}`;
    } catch (err) { setFailure(message(err, "post the thread")); setBusy(false); }
  }
  return (
    <section>
      <h1 tabIndex={-1}>Start a thread</h1>
      {!config.posting ? <p>New threads are closed in this demo. <a href="#/">See the open threads</a></p> : !session ? <SignIn to="start a thread" /> : (
        <form className="form" noValidate onSubmit={submit}>
          <Field label="Title" name="title" maxLength={140} error={errors.title} autoComplete="off" />
          <Field label="First post" name="text" multiline rows={10} maxLength={10000} hint="Leave a blank line between paragraphs. Start a line with “- ” for a list." error={errors.text} />
          <div className="actions"><button className="button primary" disabled={busy}>{busy ? "Posting…" : "Post thread"}</button></div>
          {failure && <p className="error" role="alert">{failure}</p>}
        </form>
      )}
    </section>
  );
}
