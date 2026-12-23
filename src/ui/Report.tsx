import { useEffect, useRef, useState, type FormEvent } from "react";
import { writeRecord } from "../atproto/session";
import { NSID } from "../lexicon";
import { message, useApp } from "./context";
import { Field, readForm } from "./Field";
import { SignInPrompt } from "./Shell";

const SEVERITIES = [["low", "Low", "Unclear or untidy"], ["medium", "Medium", "Wrong, with a way around it"], ["high", "High", "Unsafe, or cannot work as written"]] as const;

export const reportText = (r: Record<string, string>, at = new Date()) =>
  [`# ${r.title}`, "", `Severity: ${r.severity}`, `Where: ${r.where || "not given"}`, `Written: ${at.toISOString()}`, "", r.text, ""].join("\n");

const fileName = (title: string) => `finding-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "report"}.md`;

function Ready({ text, title, edit }: { text: string; title: string; edit: () => void }) {
  const { config } = useApp();
  const [note, setNote] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const [href, setHref] = useState<string>();
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    setHref(url);
    return () => URL.revokeObjectURL(url);
  }, [text]);
  return (
    <div className="stack">
      <h2 ref={heading} tabIndex={-1}>Your report is ready to send</h2>
      <p>{config.links.reports ? "This page does not store reports. Copy yours, then send it on the report page." : "This page does not store or send reports. Copy or download yours, and post it in the register when posting opens."}</p>
      <pre className="report-text" tabIndex={0} aria-label="Report text">{text}</pre>
      <div className="actions">
        <button type="button" className="button primary" onClick={() => navigator.clipboard.writeText(text).then(() => setNote("Report copied."), () => setNote("Unable to copy. Select the text above, or download it."))}>Copy report</button>
        <a className="button" href={href} download={fileName(title)}>Download report</a>
        {config.links.reports && <a className="button" href={config.links.reports}>Open the report page</a>}
        <button type="button" className="button" onClick={edit}>Edit report</button>
      </div>
      <p role="status" className="form-note">{note}</p>
    </div>
  );
}

export function Report() {
  const { config, forum, session, refresh } = useApp();
  const register = forum.threads.find((t) => t.isRegister);
  const live = config.posting && register?.ref;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({ severity: "medium" });
  const [ready, setReady] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors, ok } = readForm(e.currentTarget, { title: "Sum up the finding in one line.", text: "Describe what happens and what you expected." });
    setErrors(errors); setFailure(""); setDraft(data);
    if (!ok) return;
    if (!live) return setReady(reportText(data));
    if (!session) return;
    setBusy(true);
    try {
      await writeRecord(session, NSID.finding, { $type: NSID.finding, title: data.title!, text: data.text!, severity: data.severity!, ...(data.where ? { where: data.where } : {}), register: register.ref!, createdAt: new Date().toISOString() });
      await refresh(session.did);
      location.hash = `#/t/${register.path}`;
    } catch (err) { setFailure(message(err, "post the finding")); setBusy(false); }
  }

  return (
    <section>
      <h1 tabIndex={-1}>Report a finding</h1>
      {ready ? <Ready text={ready} title={draft.title ?? ""} edit={() => setReady(null)} /> : live && !session ? <SignInPrompt to="post a finding" /> : (
        <>
          <p>Report one problem at a time. You do not need a wallet.</p>
          <form className="form" noValidate onSubmit={submit}>
            <Field label="Finding" name="title" maxLength={140} hint="One line, such as “Step 3 names a page that does not exist”." error={errors.title} defaultValue={draft.title} autoComplete="off" />
            <Field label="Where in the blueprint (optional)" name="where" maxLength={300} hint="A section, page or line." defaultValue={draft.where} autoComplete="off" />
            <Field label="What happens, and what you expected" name="text" multiline rows={7} maxLength={10000} error={errors.text} defaultValue={draft.text} />
            <fieldset className="choices"><legend>How serious is it?</legend>
              {SEVERITIES.map(([value, label, hint]) => <label key={value}><input type="radio" name="severity" value={value} defaultChecked={(draft.severity ?? "medium") === value} /><span>{label}<span className="hint">{hint}</span></span></label>)}
            </fieldset>
            <p className="hint">{live ? "Findings are public. Leave out personal details." : "The report stays in this page until you copy or download it."}</p>
            <div className="actions"><button className="button primary" disabled={busy}>{live ? (busy ? "Posting…" : "Post finding") : "Prepare report"}</button></div>
            {failure && <p className="error" role="alert">{failure}</p>}
          </form>
        </>
      )}
    </section>
  );
}
