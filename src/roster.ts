// Six invented players. The real games aren't public, so these logs are generated from a few
// habits each, in the competition's format, and go through the same feature code as real ones.

import { FEATURE_NAMES, gameFeatures, type Features, type Race } from "./features";

export interface Player {
  id: string;
  name: string;
  race: Race;
  /** Key loops she comes back to, and how often each one is used. */
  loops: [number[], number][];
  /** Loops for the rest of the game, once there's an army. */
  later: [number[], number][];
  /** Key presses per second in the first minute, then later. */
  pace: [number, number];
  /** Slots bound during the first minute, with the time. */
  binds: [number, number][];
  /** Selections per second. */
  base: number;
  mineral: number;
  other: number;
}

export const ROSTER: Player[] = [
  {
    id: "kestrel", name: "Kestrel", race: "Zerg",
    loops: [[[4, 5, 4, 5, 4, 5], 6], [[1, 4], 1]], later: [[[1, 2, 4, 5], 4], [[4, 5, 6], 3]],
    pace: [2.4, 2.9], binds: [[4, 1], [5, 19], [1, 38]], base: 0.03, mineral: 0.02, other: 0.6,
  },
  {
    id: "vantz", name: "Vantz", race: "Zerg",
    loops: [[[4, 5, 6, 4, 5, 6], 5], [[2, 4], 1]], later: [[[1, 1, 4, 5, 6], 4], [[2, 3], 1]],
    pace: [1.9, 2.5], binds: [[4, 2], [5, 14], [6, 31]], base: 0.09, mineral: 0.01, other: 0.8,
  },
  {
    id: "ohm", name: "Ohm", race: "Terran",
    loops: [[[1, 1], 3], [[3, 3, 1, 1], 3]], later: [[[1, 1, 2, 2], 4], [[3, 3, 3], 2]],
    pace: [1.1, 1.6], binds: [[3, 4], [1, 26]], base: 0.02, mineral: 0.12, other: 0.9,
  },
  {
    id: "pell", name: "Pell", race: "Terran",
    loops: [[[3, 4, 5, 0], 4], [[0, 0], 2]], later: [[[1, 2, 3, 4, 5, 0], 4], [[0, 5], 2]],
    pace: [1.6, 2.2], binds: [[3, 2], [4, 18], [5, 33], [0, 6]], base: 0.05, mineral: 0.03, other: 0.45,
  },
  {
    id: "moku", name: "Moku", race: "Protoss",
    loops: [[[9, 0, 9, 0], 5], [[5, 9], 2]], later: [[[1, 9, 0], 4], [[5, 6, 9, 0], 2]],
    pace: [2.0, 2.3], binds: [[9, 3], [0, 9], [5, 28]], base: 0.12, mineral: 0.02, other: 0.5,
  },
  {
    id: "tarn", name: "Tarn", race: "Protoss",
    loops: [[[2, 7, 2, 7], 3], [[2, 3, 7], 3]], later: [[[1, 2, 3, 7], 4], [[7, 8, 7], 2]],
    pace: [1.4, 1.9], binds: [[2, 3], [7, 12], [3, 30]], base: 0.04, mineral: 0.05, other: 0.7,
  },
];

export function rng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WINDOW = 5;

/** One full game, 25 minutes of tokens with a marker every 5 seconds. */
export function makeGame(p: Player, seed: number, length = 1500): string[] {
  const r = rng(seed * 97 + ROSTER.indexOf(p) * 7919 + 13);
  const mood = 0.85 + r() * 0.3; // nobody plays every game at the same speed
  const actions: string[] = [];
  const count = (perSecond: number) => {
    const n = perSecond * WINDOW * (0.7 + r() * 0.6);
    return Math.floor(n) + (r() < n % 1 ? 1 : 0);
  };
  let loop: number[] = [];
  let at = 0;

  for (let start = 0; start < length; start += WINDOW) {
    const opening = start < 60;
    const ready = p.binds.filter(([, t]) => t < start + WINDOW).map(([slot]) => slot);
    const press = () => {
      if (r() < 0.06) return Math.floor(r() * 10);
      for (let tries = 0; tries < 12; tries++) {
        if (at >= loop.length) {
          const loops = opening ? p.loops : p.later;
          let pick = r() * loops.reduce((s, [, w]) => s + w, 0);
          loop = loops.find(([, w]) => (pick -= w) < 0)![0];
          at = 0;
        }
        const slot = loop[at++];
        // A key only does something once a group is bound to it.
        if (!opening || ready.includes(slot)) return slot;
      }
      return ready[0] ?? 0;
    };

    const window: string[] = [];
    for (let i = count(p.pace[opening ? 0 : 1] * mood); i > 0 && ready.length; i--) window.push(`hotkey${press()}2`);
    const scatter = (token: string, n: number) => {
      for (; n > 0; n--) window.splice(Math.floor(r() * (window.length + 1)), 0, token);
    };
    scatter("s", count(p.other * mood));
    scatter("Base", count(p.base));
    scatter("sMineral", count(p.mineral));
    for (const [slot, t] of p.binds) if (t >= start && t < start + WINDOW) window.unshift(`hotkey${slot}0`);
    if (!opening && r() < 0.25) scatter(`hotkey${press()}${r() < 0.5 ? 0 : 1}`, 1);
    actions.push(...window, `t${start + WINDOW}`);
  }
  return actions;
}

const PROFILE_GAMES = [101, 102, 103, 104, 105, 106];

/** What the demo knows about a player: the average of six of her games. */
export function profileOf(p: Player): Features {
  const games = PROFILE_GAMES.map((seed) => gameFeatures(makeGame(p, seed), p.race));
  return Object.fromEntries(FEATURE_NAMES.map((n) => [n, games.reduce((s, g) => s + g[n], 0) / games.length]));
}
