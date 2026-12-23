import { Fragment, type ReactNode } from "react";

const LINK = /https?:\/\/[^\s<>"']+/g;

/** Turns web addresses into links and leaves everything else as text. Posts never become HTML. */
function linkify(line: string): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  for (const match of line.matchAll(LINK)) {
    const url = match[0].replace(/[.,;:!?)\]]+$/, "");
    out.push(line.slice(at, match.index), <a key={match.index} href={url} rel="nofollow noopener noreferrer ugc" target="_blank">{url}</a>);
    at = match.index + url.length;
  }
  out.push(line.slice(at));
  return out;
}

export function PostText({ text }: { text: string }) {
  return (
    <div className="prose">
      {text.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim());
        if (lines.length === 0) return null;
        for (const [Tag, marker] of [["ul", /^- /], ["ol", /^\d+\. /]] as const) {
          if (lines.every((l) => marker.test(l))) return <Tag key={i}>{lines.map((l, j) => <li key={j}>{linkify(l.replace(marker, ""))}</li>)}</Tag>;
        }
        return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{linkify(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}

/** First sentence of a post, for lists. */
export function excerpt(text: string, max = 160): string {
  const first = text.split("\n").find((l) => l.trim())?.replace(/^(- |\d+\. )/, "") ?? "";
  const sentence = first.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? first;
  return sentence.length <= max ? sentence : `${sentence.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const When = ({ iso }: { iso: string }) => (Number.isNaN(Date.parse(iso)) ? null : <time dateTime={iso}>{day.format(new Date(iso))}</time>);
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
