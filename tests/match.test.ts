import { describe, expect, it } from "vitest";
import { gameFeatures } from "../src/features";
import { rankPlayers } from "../src/match";
import { parseLog } from "../src/parse";
import { ROSTER, makeGame, profileOf } from "../src/roster";
import { SPAN, strokes } from "../src/signature";

const profiles = new Map(ROSTER.map((p) => [p.id, profileOf(p)]));

describe("the invented players", () => {
  it("write logs in the competition's format", () => {
    for (const p of ROSTER) {
      const log = makeGame(p, 7);
      const parsed = parseLog(log.join(", "));
      expect(parsed.errors).toEqual([]);
      expect(parsed.actions).toEqual(log);
    }
  });

  it("play the same game for the same seed, and another one for another seed", () => {
    expect(makeGame(ROSTER[0], 3)).toEqual(makeGame(ROSTER[0], 3));
    expect(makeGame(ROSTER[0], 3)).not.toEqual(makeGame(ROSTER[0], 4));
  });
});

describe("naming the player", () => {
  const accuracy = (length: number, played?: ["start"]) => {
    let right = 0;
    let n = 0;
    for (const p of ROSTER) {
      for (let seed = 1; seed <= 25; seed++, n++) {
        const ranked = rankPlayers(gameFeatures(makeGame(p, 2000 + seed, length), p.race), profiles, played);
        expect(ranked.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1, 6);
        if (ranked[0].id === p.id) right++;
      }
    }
    return right / n;
  };

  it("works on games it hasn't seen", () => {
    expect(accuracy(1500)).toBeGreaterThan(0.95);
  });

  it("works from the first minute alone", () => {
    expect(accuracy(60, ["start"])).toBeGreaterThan(0.9);
  });
});

describe("the line", () => {
  it("keeps every action of the first minute, in order", () => {
    const log = makeGame(ROSTER[2], 5);
    const upTo = log.slice(0, log.indexOf("t60")).filter((t) => !t.startsWith("t"));
    const marks = strokes(log);
    expect(marks).toHaveLength(upTo.length);
    marks.forEach((m, i) => {
      if (i) expect(m.t).toBeGreaterThan(marks[i - 1].t);
      expect(m.t).toBeLessThanOrEqual(SPAN);
    });
  });
});
