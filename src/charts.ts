import { rateLabel } from "./describe";
import type { Features, Phase, RateKey } from "./features";
import { KEYS, SPAN, type Stroke } from "./signature";

export const GROUPS = KEYS.map((k) => `hk_${k}` as RateKey);
// "hk_used" is the sum of the ten groups, so it's in the table of numbers but not in the chart.
export const ACTIONS: RateKey[] = ["hk_created", "base", "mineral", "other"];
const SHORT: Partial<Record<RateKey, string>> = { hk_created: "Set group", base: "Base", mineral: "Mineral", other: "Other" };

export const perMinute = (f: Features, phase: Phase, key: RateKey) => (f[`${phase}_${key}`] ?? 0) * 60;
export const amount = (v: number) => (v > 0 && v < 10 ? v.toFixed(1).replace(".0", "") : v.toFixed(0));

const n = (v: number) => v.toFixed(1);

/** The highest bar among these games, so the axis stays put from one player to the next. */
export function highest(games: Features[], phase: Phase): number {
  return Math.max(10, ...games.flatMap((g) => [...GROUPS, ...ACTIONS].map((k) => perMinute(g, phase, k))));
}

function ticks(max: number): number[] {
  const step = [5, 10, 20, 25, 50, 100, 200].find((s) => max / s <= 5) ?? 500;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/** Bar with a rounded end, growing up or to the right from the baseline. */
function bar(cls: string, x: number, y: number, w: number, h: number, up: boolean): string {
  const r = Math.min(2, up ? h : w);
  if (r <= 0) return "";
  const d = up
    ? `M${n(x)} ${n(y + h)}V${n(y + r)}q0 ${-r} ${r} ${-r}H${n(x + w - r)}q${r} 0 ${r} ${r}V${n(y + h)}Z`
    : `M${n(x)} ${n(y)}H${n(x + w - r)}q${r} 0 ${r} ${r}V${n(y + h - r)}q0 ${r} ${-r} ${r}H${n(x)}Z`;
  return `<path class="${cls}" d="${d}"/>`;
}

export interface Drawing {
  height: number;
  html: string;
}

export function ratesSvg(a: Features, b: Features, phase: Phase, max: number, width: number): Drawing {
  return width < 560 ? ratesRows(a, b, phase, max, width) : ratesColumns(a, b, phase, max, width);
}

function ratesColumns(a: Features, b: Features, phase: Phase, max: number, width: number): Drawing {
  const left = 32;
  const top = 12;
  const plot = 232;
  const base = top + plot;
  const gap = 24;
  const unit = (width - left - gap) / (GROUPS.length + ACTIONS.length * 1.4);
  const marks = ticks(max);
  const h = (v: number) => (v > 0 ? Math.max(1, (v / marks[marks.length - 1]) * plot) : 0);

  let html = "";
  for (const t of marks) {
    const y = Math.round(base - h(t)) + 0.5;
    html += `<path class="${t ? "grid" : "base"}" d="M${left} ${y}H${width}"/><text class="tick" x="${left - 8}" y="${y + 4}" text-anchor="end">${t}</text>`;
  }
  const column = (k: RateKey, x: number, w: number) => {
    const thick = Math.min(18, (w - 12) / 2);
    const mid = x + w / 2;
    const [ha, hb] = [h(perMinute(a, phase, k)), h(perMinute(b, phase, k))];
    html += `<g data-key="${k}" data-x="${n(mid)}" data-w="${n(w)}"><rect class="hit" x="${n(x)}" y="${top}" width="${n(w)}" height="${plot + 28}"/>`;
    html += bar("a", mid - thick - 1, base - ha, thick, ha, true) + bar("b", mid + 1, base - hb, thick, hb, true);
    html += `<text class="cat" x="${n(mid)}" y="${base + 20}" text-anchor="middle">${SHORT[k] ?? k.slice(3)}</text></g>`;
  };
  GROUPS.forEach((k, i) => column(k, left + i * unit, unit));
  const second = left + GROUPS.length * unit + gap;
  ACTIONS.forEach((k, i) => column(k, second + i * unit * 1.4, unit * 1.4));
  html += `<text class="axis" x="${n(left + (GROUPS.length * unit) / 2)}" y="${base + 44}" text-anchor="middle">Control group used</text>`;
  html += `<text class="axis" x="${n(second + ACTIONS.length * unit * 0.7)}" y="${base + 44}" text-anchor="middle">Groups set and selections</text>`;
  return { height: base + 52, html };
}

function ratesRows(a: Features, b: Features, phase: Phase, max: number, width: number): Drawing {
  const left = 104;
  const row = 36;
  const w = (v: number) => (v > 0 ? Math.max(1, (v / max) * (width - left - 36)) : 0);
  let html = "";
  let y = 0;
  for (const k of [...GROUPS, ...ACTIONS]) {
    if (k === ACTIONS[0]) {
      html += `<path class="grid" d="M0 ${y + 6.5}H${width}"/>`;
      y += 13;
    }
    const [va, vb] = [perMinute(a, phase, k), perMinute(b, phase, k)];
    html += `<text class="cat" x="0" y="${y + 22}">${rateLabel(k)}</text>`;
    html += bar("a", left, y + 5, w(va), 12, false) + bar("b", left, y + 19, w(vb), 12, false);
    html += `<text class="tick" x="${n(left + w(va) + 6)}" y="${y + 15.5}">${amount(va)}</text>`;
    html += `<text class="tick" x="${n(left + w(vb) + 6)}" y="${y + 29.5}">${amount(vb)}</text>`;
    y += row;
  }
  return { height: y, html };
}

/** One row per key: the unknown game on the upper half, the compared player on the lower half. */
export function timelineSvg(a: Stroke[], b: Stroke[], width: number, now?: number): Drawing {
  const left = 56;
  const row = 26;
  const rows = [...KEYS.map(String), "Base", "Select"];
  const bottom = rows.length * row;
  const x = (t: number) => left + 6 + (t / SPAN) * (width - left - 12);
  let html = "";
  rows.forEach((name, i) => {
    html += `<text class="cat" x="0" y="${i * row + 18}">${name}</text><path class="${i === rows.length - 1 ? "base" : "grid"}" d="M0 ${(i + 1) * row - 0.5}H${width}"/>`;
  });
  for (let t = 0; t <= SPAN; t += width < 480 ? 20 : 10) {
    const anchor = t === 0 ? "start" : t === SPAN ? "end" : "middle";
    html += `<path class="base" d="M${n(x(t))} ${bottom}v5"/><text class="tick" x="${n(t === 0 ? x(t) - 6 : t === SPAN ? width : x(t))}" y="${bottom + 20}" text-anchor="${anchor}">${t} s</text>`;
  }
  const draw = (marks: Stroke[], cls: string, y0: number) => {
    let line = "";
    let rings = "";
    for (const m of marks) {
      const i = m.kind === "base" ? 10 : m.kind === "select" ? 11 : KEYS.indexOf(m.slot);
      const y = i * row + y0;
      if (m.kind === "bound") rings += `<circle class="ring ${cls}" cx="${n(x(m.t))}" cy="${y + 4.5}" r="4"/>`;
      else line += `M${n(x(m.t))} ${y}v9`;
    }
    html += `<path class="stroke ${cls}" d="${line}"/>${rings}`;
  };
  draw(b, "b", 14);
  draw(a, "a", 3);
  if (now !== undefined) html += `<path class="now" d="M${n(x(now))} 0V${bottom}"/>`;
  return { height: bottom + 26, html };
}
