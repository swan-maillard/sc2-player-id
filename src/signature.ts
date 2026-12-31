// The actions of the first minute, each with its time.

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
