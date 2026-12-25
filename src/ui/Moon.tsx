import { useEffect, useId, useState } from "react";
import type { FindingStatus } from "../forum";
import { FULL_MOON, isPast, litPath, moonAt, phaseWords, timeToMoon } from "../moon";

export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** The dark plains of the near side, in their real places: centre and radii on a disc of radius 10 at 12,12. */
const SEAS = [[9.1, 7.6, 2.4, 2.1], [6.1, 10.6, 1.9, 3.2], [13.4, 7.9, 1.5, 1.4], [15.2, 10.3, 1.9, 1.7], [18.4, 8.7, 0.8, 1.1], [17.3, 12.6, 1, 1.6], [15.3, 13.5, 0.8, 0.8], [9.9, 14.4, 1.9, 1.2], [6.9, 14.9, 0.9, 0.9]] as const;

/** The moon as it is lit now. */
export function Moon() {
  const now = useNow(600_000);
  const { lit, waxing } = moonAt(now);
  const clip = useId();
  return (
    <svg className="moon" viewBox="0 0 24 24" aria-hidden="true">
      <clipPath id={clip}><path d={litPath(lit, waxing)} /></clipPath>
      <circle cx="12" cy="12" r="10" className="moon-dark" />
      <g clipPath={`url(#${clip})`}>
        <circle cx="12" cy="12" r="10" className="moon-lit" />
        {SEAS.map(([cx, cy, rx, ry], i) => <ellipse key={i} className="moon-sea" cx={cx} cy={cy} rx={rx} ry={ry} />)}
      </g>
    </svg>
  );
}

const PHASE: Record<FindingStatus, { label: string; lit: number }> = { reported: { label: "Reported", lit: 0 }, confirmed: { label: "Confirmed", lit: 0.5 }, fixed: { label: "Fixed", lit: 1 }, declined: { label: "Declined", lit: 0 } };

/** A finding's status as a moon that fills up. The word always goes with it. */
export function Status({ status }: { status: FindingStatus }) {
  const { label, lit } = PHASE[status];
  return (
    <span className="status">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="10" className="phase-ring" />
        {lit > 0 && <path d={litPath(lit, true)} className="phase-lit" />}
        {status === "declined" && <path d="M5.500 18.500l13-13" className="phase-ring" />}
      </svg>
      {label}
    </span>
  );
}

const local = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });

/** The time of the viewing. Before it: a countdown. After it: the viewing as past, and the moon drawn above in words. */
export function MoonTime() {
  const now = useNow();
  const when = <time dateTime={FULL_MOON.toISOString()}>01:28 UTC, 24 Dec</time>;
  if (isPast(now)) {
    return (
      <p className="moon-time">
        <span>The viewing was at {when}</span>
        <span className="quiet">{phaseWords(now)}</span>
      </p>
    );
  }
  return (
    <p className="moon-time">
      <span>Full moon at {when}</span>
      <span className="quiet">{FULL_MOON.getTimezoneOffset() !== 0 && `${local.format(FULL_MOON)} your time, `}{timeToMoon(now)}</span>
    </p>
  );
}
