import type { Phase, RateKey } from "./features";

export const PHASE_SPAN: Record<Phase, string> = {
  start: "first minute",
  early: "1 to 6 min",
  mid: "6 to 25 min",
};

const LABELS: Partial<Record<RateKey, string>> = {
  hk_created: "Set a group",
  hk_used: "All groups used",
  base: "Select base",
  mineral: "Select mineral",
  other: "Select other",
};

export const rateLabel = (key: RateKey): string => LABELS[key] ?? `Group ${key.slice(3)}`;

/** A model feature such as "early_hk_3", in words. */
export function featureLabel(name: string): string {
  if (name.startsWith("played_race_")) return `Plays ${name.slice("played_race_".length)}`;
  const [phase, ...rest] = name.split("_");
  return `${rateLabel(rest.join("_") as RateKey)}, ${PHASE_SPAN[phase as Phase]}`;
}
