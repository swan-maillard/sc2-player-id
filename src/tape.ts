// The 15 rates of one phase, top game up and bottom game down. Same habits, same shape.

import { RATE_KEYS, type Features, type Phase, type RateKey } from "./features";
import { IMPURITY } from "./importance";
import { IMPURITY_RANK, countWord, PHASE_SPAN } from "./describe";
import { ordinal, rate } from "./format";

export const COLUMNS: RateKey[] = [
  "hk_1", "hk_2", "hk_3", "hk_4", "hk_5", "hk_6", "hk_7", "hk_8", "hk_9", "hk_0",
  "hk_created", "hk_used", "base", "mineral", "other",
];

const LABELS: Partial<Record<RateKey, string>> = {
  hk_created: "Bound", hk_used: "Used", base: "Base", mineral: "Mineral", other: "Select",
};

export const columnLabel = (k: RateKey) => LABELS[k] ?? k.slice(3);

const HEAVIEST = Math.max(...RATE_KEYS.flatMap((k) => ["start", "early", "mid"].map((p) => IMPURITY[`${p}_${k}`])));

export function tapeSvg(a: Features, b: Features, phase: Phase, width: number, height: number): string {
  const mid = height / 2;
  const label = 17;
  const reach = mid - label - 2;
  const col = width / COLUMNS.length;
  const narrow = col < 34;
  const value = (f: Features, k: RateKey) => f[`${phase}_${k}`] ?? 0;
  const max = Math.max(0.2, ...COLUMNS.flatMap((k) => [value(a, k), value(b, k)]));
  // Square root scale: the rare keys are the ones that tell players apart, so they have to show.
  const h = (v: number) => (v > 0 ? Math.max(2, Math.sqrt(v / max) * reach) : 0);
  const f = (n: number) => n.toFixed(1);
  let s = "";
  COLUMNS.forEach((k, i) => {
    const x = i * col;
    const w = col - (narrow ? 3 : 8);
    const weight = IMPURITY[`${phase}_${k}`] / HEAVIEST;
    const [up, down] = [h(value(a, k)), h(value(b, k))];
    const name = narrow ? columnLabel(k).replace("Mineral", "Min").replace("Select", "Sel") : columnLabel(k);
    const small = narrow && name.length > 1 ? ' class="small"' : "";
    s += `<g class="col" data-key="${k}"><rect class="hit" x="${f(x)}" y="0" width="${f(col)}" height="${height}"/>`;
    s += `<rect class="a" x="${f(x)}" y="${f(mid - label - up)}" width="${f(w)}" height="${f(up)}"/>`;
    s += `<rect class="b" x="${f(x)}" y="${f(mid + label)}" width="${f(w)}" height="${f(down)}"/>`;
    s += `<text${small} x="${f(x)}" y="${f(mid + 5)}">${name}</text>`;
    s += `<rect class="weight" x="${f(x)}" y="${f(mid + 9)}" width="${f(w * weight)}" height="3"/></g>`;
  });
  return s;
}

export function describeColumn(k: RateKey, phase: Phase, a: Features, b: Features, names: [string, string]): string {
  const id = `${phase}_${k}`;
  const word = countWord(k, 2);
  return `${word[0].toUpperCase()}${word.slice(1)} per second, ${PHASE_SPAN[phase]}: ${names[0]} ${rate(a[id] ?? 0)}, ${names[1]} ${rate(b[id] ?? 0)}. ${ordinal(IMPURITY_RANK[id])} of 48 for our forest.`;
}
