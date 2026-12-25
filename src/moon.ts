/** 24 December 2026, 01:28 UTC. The house gave the time; the date and UTC match the astronomical full moon. */
export const FULL_MOON = new Date("2026-12-24T01:28:00.000Z");
const SYNODIC_MS = 29.530588 * 86_400_000;

/** Lit share of the moon, and whether it is growing, from the mean cycle around the viewing. Good for a drawing, not an almanac. */
export function moonAt(at: Date): { lit: number; waxing: boolean } {
  const turn = (((at.getTime() - FULL_MOON.getTime()) / SYNODIC_MS) % 1 + 1) % 1; // 0 is full
  return { lit: (1 + Math.cos(2 * Math.PI * turn)) / 2, waxing: turn > 0.5 };
}

/** Outline of the lit part of a disc. */
export function litPath(lit: number, waxing: boolean, r = 10, c = 12): string {
  const k = Math.min(1, Math.max(0, lit));
  const rx = Math.abs(1 - 2 * k) * r;
  const [outer, inner] = waxing ? [1, k > 0.5 ? 1 : 0] : [0, k > 0.5 ? 0 : 1];
  return `M${c} ${c - r}A${r} ${r} 0 0 ${outer} ${c} ${c + r}A${rx.toFixed(3)} ${r} 0 0 ${inner} ${c} ${c - r}Z`;
}

/** Has the viewing begun? The site keeps working after it; only the copy changes. */
export const isPast = (now: Date) => now.getTime() - FULL_MOON.getTime() >= 60_000;

/** The moon as lit now, in words, to sit beside the drawing. Rounded, because the mean cycle is approximate. */
export function phaseWords(now: Date): string {
  const { lit, waxing } = moonAt(now);
  const pct = Math.round(lit * 100);
  if (pct >= 99) return "Now full";
  if (pct <= 1) return "Now new";
  return `Now about ${pct}% lit, ${waxing ? "waxing" : "waning"}`;
}

export function timeToMoon(now: Date): string {
  const minutes = Math.round((FULL_MOON.getTime() - now.getTime()) / 60_000);
  const abs = Math.abs(minutes);
  if (abs < 1) return "Full now";
  const days = Math.floor(abs / 1440), hours = Math.floor((abs % 1440) / 60), mins = abs % 60;
  const span = days > 0 ? `${days} d ${hours} h` : hours > 0 ? `${hours} h ${mins} min` : `${mins} min`;
  return minutes > 0 ? `${span} to go` : `${span} ago`;
}
