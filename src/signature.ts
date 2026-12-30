// The first minute of a game as one line that jumps from key to key.

import { actionKind, chunkifyActions, hotkeySlot } from "./features";

export const SPAN = 60;
/** Rows from top to bottom, in keyboard order. */
export const KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

export interface Stroke {
  t: number;
  kind: "used" | "bound" | "base" | "select";
  slot: number;
}

/**
 * The logs only say which 5-second window an action falls in, so actions are spread evenly
 * inside it. An open window at the end stretches to `now`, or to 5 seconds.
 */
export function strokes(actions: string[], now?: number): Stroke[] {
  const out: Stroke[] = [];
  for (const chunk of chunkifyActions(actions)) {
    if (chunk.start >= SPAN) break;
    const end = chunk.end > chunk.start ? chunk.end : Math.max(chunk.start + 0.01, now ?? chunk.start + 5);
    chunk.actions.forEach((a, i) => {
      const t = chunk.start + ((i + 0.5) / chunk.actions.length) * (end - chunk.start);
      if (t > SPAN) return;
      const kind = actionKind(a);
      if (kind === "hotkey") out.push({ t, kind: a.endsWith("0") ? "bound" : "used", slot: hotkeySlot(a) });
      else if (kind === "base") out.push({ t, kind: "base", slot: -1 });
      else if (kind !== "ignored") out.push({ t, kind: "select", slot: -1 });
    });
  }
  return out;
}

export function signatureSvg(marks: Stroke[], width: number, height: number, opts: { left: number; keySize: number }): string {
  const { left, keySize } = opts;
  const foot = 20;
  const row = (height - foot) / KEYS.length;
  const X = (t: number) => left + (t / SPAN) * (width - left - 4);
  const Y = (slot: number) => (KEYS.indexOf(slot) + 0.5) * row;
  const f = (n: number) => n.toFixed(1);

  let s = "";
  const pressed = new Set(marks.filter((m) => m.slot >= 0).map((m) => m.slot));
  for (const k of KEYS) {
    const y = Y(k);
    s += `<path class="row" d="M${left} ${f(y)}H${width}"/>`;
    s += `<text class="key${pressed.has(k) ? " on" : ""}" x="0" y="${f(y + keySize * 0.36)}" font-size="${keySize}">${k}</text>`;
  }
  const keys = marks.filter((m) => m.slot >= 0);
  s += `<path class="line" d="${keys.map((m, i) => `${i ? "L" : "M"}${f(X(m.t))} ${f(Y(m.slot))}`).join("")}"/>`;
  for (const m of marks) {
    const x = X(m.t);
    if (m.kind === "bound") s += `<rect class="bound" x="${f(x - 6)}" y="${f(Y(m.slot) - 6)}" width="12" height="12"/>`;
    if (m.kind === "select") s += `<path class="tick" d="M${f(x)} ${height}v-8"/>`;
    if (m.kind === "base") s += `<path class="tick base" d="M${f(x)} ${height}v-16"/>`;
  }
  return s;
}
