// A stand-in for the random forest, which can't run here without its training data.
// It compares a game with each player's average, feature by feature, and weighs every
// feature by how much our forest relied on it.

import { FEATURE_NAMES, PHASES, type Features, type Phase } from "./features";
import { IMPURITY } from "./importance";

export interface Ranked {
  id: string;
  /** Share of the match, all players adding up to 1. */
  share: number;
}

// Rates are counts, so their noise grows with them. The square root evens it out.
const root = (v: number) => Math.sqrt(Math.max(0, v));

export function rankPlayers(game: Features, profiles: Map<string, Features>, played: Phase[] = PHASES): Ranked[] {
  // The race would give half the answer away, so it's left out.
  const names = FEATURE_NAMES.filter((n) => played.some((p) => n.startsWith(`${p}_`)));
  const all = [...profiles.values()];
  const weights = names.map((n) => {
    const values = all.map((f) => root(f[n]));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const spread = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
    return IMPURITY[n] / (spread + 0.01);
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const scored = [...profiles].map(([id, profile]) => {
    const d = names.reduce((s, n, i) => s + weights[i] * (root(game[n]) - root(profile[n])) ** 2, 0) / total;
    return { id, score: Math.exp(-d * 90) };
  });
  const sum = scored.reduce((s, x) => s + x.score, 0);
  return scored
    .map(({ id, score }) => ({ id, share: sum > 0 ? score / sum : 1 / scored.length }))
    .sort((a, b) => b.share - a.share);
}
