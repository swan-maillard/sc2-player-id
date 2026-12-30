import "@fontsource-variable/sofia-sans-extra-condensed/wght.css";
import "@fontsource-variable/sofia-sans-extra-condensed/wght-italic.css";
import "@fontsource-variable/sofia-sans-semi-condensed/wght.css";
import "./style.css";

import { EXAMPLES, MODELS } from "./data";
import { parseName, PHASE_SPAN, rowLabel } from "./describe";
import { PHASES, ceilActionsFromDuration, chunkifyActions, gameFeatures, phaseTotals, type Features, type Phase, type RateKey } from "./features";
import { el, pct, plural } from "./format";
import { IMPURITY, PERMUTATION } from "./importance";
import { rankPlayers } from "./match";
import { formatLog, parseLog } from "./parse";
import { ROSTER, makeGame, profileOf, type Player } from "./roster";
import { SPAN, signatureSvg, strokes } from "./signature";
import { describeColumn, tapeSvg } from "./tape";

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

type Source = "mystery" | "live" | "paste" | "real";

const profiles = new Map(ROSTER.map((p) => [p.id, profileOf(p)]));
const known = new Map(ROSTER.map((p) => {
  const actions = makeGame(p, 101);
  return [p.id, { actions, features: gameFeatures(actions, p.race) }];
}));

let source: Source = "mystery";
let top = { actions: [] as string[], features: {} as Features };
let answer: Player = ROSTER[0];
let game = 0;
let locked = false;
let candidate: Player = ROSTER[1];
let phase: Phase = "start";
let column: RateKey | null = null;
const tally = { games: 0, you: 0, model: 0 };

// A fixed order, so the first game is always the same and a player doesn't come up twice in a row.
const ORDER = [0, 4, 2, 5, 1, 3, 4, 0, 5, 3, 2, 1];

/* ---------- top game ---------- */

function setTop(actions: string[]): void {
  top = { actions, features: gameFeatures(actions, "Protoss") };
}

function newMystery(): void {
  answer = ROSTER[ORDER[game % ORDER.length]];
  game++;
  locked = false;
  setTop(makeGame(answer, 500 + game));
  draw(true);
}

function playedPhases(): Phase[] {
  const totals = phaseTotals(chunkifyActions(ceilActionsFromDuration(top.actions)));
  return PHASES.filter((p) => totals.durations[p] > 0);
}

/* ---------- live capture ---------- */

let startedAt = 0;
let ticker = 0;
let lastWindow = 0;

const recording = () => ticker !== 0;
const elapsed = () => Math.min(SPAN, (performance.now() - startedAt) / 1000);

function record(token: string): void {
  if (!recording()) return;
  top.actions.push(token);
  const key = document.querySelector<HTMLElement>(`[data-token="${token}"]`) ?? document.querySelector<HTMLElement>(`[data-token="${token.replace(/0$/, "2")}"]`);
  key?.classList.add("hit");
  setTimeout(() => key?.classList.remove("hit"), 90);
}

function startRecording(): void {
  setTop([]);
  startedAt = performance.now();
  lastWindow = 0;
  (document.activeElement as HTMLElement | null)?.blur();
  const loop = () => {
    const now = elapsed();
    // Same format as the dataset: a marker every 5 seconds.
    while (lastWindow + 5 <= now) {
      lastWindow += 5;
      top.actions.push(`t${lastWindow}`);
    }
    setTop(top.actions);
    draw();
    if (now >= SPAN) return stopRecording();
    ticker = requestAnimationFrame(loop);
  };
  ticker = requestAnimationFrame(loop);
}

function stopRecording(): void {
  cancelAnimationFrame(ticker);
  ticker = 0;
  draw();
}

// e.code is the physical key, so the number row works without Shift on French keyboards too.
addEventListener("keydown", (e) => {
  if (!recording() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const digit = e.code.match(/^(?:Digit|Numpad)(\d)$/)?.[1];
  if (e.key === "Escape") return stopRecording();
  if (digit) record(`hotkey${digit}${e.shiftKey ? 0 : 2}`);
  else if (e.code === "Space") record("s");
  else if (e.code === "KeyB") record("Base");
  else return;
  e.preventDefault();
});

function buildPad(): void {
  const key = (label: string, token: string, cls = "") => {
    const b = el("button", { type: "button", "data-token": token, class: cls }, label);
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      record(token);
    });
    return b;
  };
  $("pad").append(
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => key(String(n), `hotkey${n}2`)),
    key("Base (B)", "Base", "wide"),
    key("Select (space)", "s", "wide"),
  );
}

/* ---------- drawing ---------- */

const topName = () => {
  if (source === "mystery") return locked ? answer.name : "Unknown";
  if (source === "live") return "You";
  if (source === "paste") return "Your log";
  const ex = EXAMPLES.find((x) => x.id === $<HTMLSelectElement>("source").value)!;
  return ex.player ? `Player ${ex.player}` : ex.id === "data-page" ? "Example" : ex.label.replace("Test game", "Test");
};

const pace = (actions: string[]) => {
  const n = strokes(actions).length;
  return `${plural(n, "action")} in the first minute`;
};

function drawSignature(id: string, actions: string[], name: string, reveal: boolean): void {
  const svg = $<SVGSVGElement>(id);
  const { width, height } = svg.getBoundingClientRect();
  if (!width) return;
  const live = id === "sig-a" && recording();
  const marks = strokes(actions, live ? elapsed() : undefined);
  const narrow = width < 600;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-label", `${name}: ${plural(marks.length, "action")} in the first minute.`);
  let html = signatureSvg(marks, width, height, { left: narrow ? 18 : 28, keySize: narrow ? 13 : 17 });
  if (live) {
    const left = narrow ? 18 : 28;
    const x = left + (elapsed() / SPAN) * (width - left - 4);
    html += `<path class="head" d="M${x.toFixed(1)} 0V${height}"/>`;
  }
  svg.innerHTML = html;
  if (reveal && !calm.matches) {
    svg.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 900, easing: "cubic-bezier(.3,0,.2,1)" });
  }
}

function draw(revealA = false, revealB = false): void {
  const bottom = known.get(candidate.id)!;
  const nameA = topName();
  $("name-a").textContent = nameA;
  $("sub-a").textContent = recording() ? `${Math.floor(elapsed())} of 60 seconds` : pace(top.actions);
  $("name-b").textContent = candidate.name;
  $("sub-b").textContent = `${candidate.race}, ${pace(bottom.actions)}`;
  // Before the drawings: it can show or hide controls, which changes the room they get.
  drawCall();
  drawSignature("sig-a", top.actions, nameA, revealA);
  drawSignature("sig-b", bottom.actions, candidate.name, revealB);

  const tape = $<SVGSVGElement>("tape");
  const box = tape.getBoundingClientRect();
  if (box.width) {
    tape.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    tape.innerHTML = tapeSvg(top.features, bottom.features, phase, box.width, box.height);
    tape.setAttribute("aria-label", `Actions per second in ${PHASE_SPAN[phase]}, ${nameA} above and ${candidate.name} below, for the ten hotkeys and five kinds of action.`);
  }
  $("readout").textContent = column
    ? describeColumn(column, phase, top.features, bottom.features, [nameA, candidate.name])
    : "The line under each label is how much our random forest relied on it.";
}

function drawCall(): void {
  const button = $<HTMLButtonElement>("main");
  const verdict = $("verdict");
  const played = playedPhases();
  const showRanking = source === "mystery" ? locked : played.length > 0;
  const ranked = showRanking ? rankPlayers(top.features, profiles, played) : [];
  const nameOf = (id: string) => ROSTER.find((p) => p.id === id)!.name;

  button.hidden = source === "paste" || source === "real";
  $("pad").hidden = source !== "live";
  $("paste").hidden = source !== "paste";
  document.body.classList.toggle("is-locked", source === "mystery" && locked);

  if (source === "mystery") {
    button.textContent = locked ? "Next game" : `It's ${candidate.name}`;
    const model = ranked[0]?.id === answer.id ? `The model got it${guess === answer.id ? " too" : ""}.` : ranked[0] ? `The model said ${nameOf(ranked[0].id)}.` : "";
    verdict.textContent = !locked
      ? "Same habits, same line. Go through the players, then call it."
      : guess === answer.id
        ? `Yes, that's ${answer.name}. ${model}`
        : `No, it's ${answer.name}. ${model}`;
  } else if (source === "live") {
    button.textContent = recording() ? "Stop" : top.actions.length ? "Play again" : "Start";
    verdict.textContent = recording()
      ? "Number keys, space to select, B for the base. Shift and a number binds it."
      : ranked.length ? `You play like ${nameOf(ranked[0].id)}.` : "You get one minute. Use the number keys as if you had an army on each.";
  } else {
    verdict.textContent = ranked.length ? `Closest to ${nameOf(ranked[0].id)}, but it's not one of the six.` : "No actions yet.";
  }

  // Once there's something to say, each player's row doubles as the model's answer.
  document.querySelectorAll<HTMLElement>("#roster label").forEach((label) => {
    const share = ranked.find((r) => r.id === label.dataset.id)?.share;
    label.style.setProperty("--share", `${(share ?? 0) * 100}%`);
    label.querySelector("b")!.textContent = share === undefined ? "" : pct(share, 0);
  });
  const t = $("tally");
  t.hidden = source !== "mystery" || !tally.games;
  t.textContent = `After ${plural(tally.games, "game")}: you ${tally.you}, model ${tally.model}`;
}

/* ---------- controls ---------- */

let guess = "";

function pickCandidate(id: string): void {
  candidate = ROSTER.find((p) => p.id === id)!;
  document.querySelectorAll<HTMLInputElement>('input[name="player"]').forEach((r) => (r.checked = r.value === id));
  draw(false, true);
}

$("main").addEventListener("click", () => {
  if (source === "live") return recording() ? stopRecording() : startRecording();
  if (locked) return newMystery();
  locked = true;
  guess = candidate.id;
  tally.games++;
  if (guess === answer.id) tally.you++;
  if (rankPlayers(top.features, profiles)[0].id === answer.id) tally.model++;
  if (candidate !== answer) pickCandidate(answer.id);
  else draw();
});

$("source").addEventListener("change", () => {
  if (recording()) stopRecording();
  const value = $<HTMLSelectElement>("source").value;
  if (value === "mystery") {
    source = "mystery";
    return newMystery();
  }
  if (value === "live") {
    source = "live";
    setTop([]);
  } else if (value === "paste") {
    source = "paste";
    const box = $<HTMLTextAreaElement>("log");
    if (!box.value) box.value = formatLog(EXAMPLES[EXAMPLES.length - 1].actions);
    readPasted();
  } else {
    source = "real";
    setTop(EXAMPLES.find((x) => x.id === value)!.actions);
  }
  phase = "start";
  document.querySelector<HTMLInputElement>('input[name="phase"][value="start"]')!.checked = true;
  draw(true);
});

function readPasted(): void {
  const parsed = parseLog($<HTMLTextAreaElement>("log").value);
  $("log-errors").textContent = parsed.errors[0] ?? "";
  setTop(parsed.actions);
}
$("log").addEventListener("input", () => {
  readPasted();
  draw();
});

$("roster").append(
  ...ROSTER.map((p) =>
    el("label", { "data-id": p.id },
      el("input", { type: "radio", name: "player", value: p.id, ...(p === candidate ? { checked: "" } : {}) }),
      el("span", {}, p.name, el("small", {}, p.race), el("b")),
    ),
  ),
);
$("roster").addEventListener("change", (e) => pickCandidate((e.target as HTMLInputElement).value));
$("phases").addEventListener("change", (e) => {
  phase = (e.target as HTMLInputElement).value as Phase;
  draw();
});
$("tape").addEventListener("pointermove", (e) => {
  const key = (e.target as Element).closest<SVGGElement>("[data-key]")?.dataset.key as RateKey | undefined;
  if (key && key !== column) {
    column = key;
    $("readout").textContent = describeColumn(key, phase, top.features, known.get(candidate.id)!.features, [topName(), candidate.name]);
  }
});
$("tape").addEventListener("pointerleave", () => {
  column = null;
  draw();
});

$("real").append(...EXAMPLES.map((x) => el("option", { value: x.id }, x.player ? `${x.label}, player ${x.player}` : x.label)));

/* ---------- results of the competition ---------- */

let measure: "impurity" | "permutation" = "impurity";
let all = false;

function featureName(name: string): string {
  const { race, phase: p, key } = parseName(name);
  if (race) return `Plays ${race}`;
  const label = /^hk_\d$/.test(key!) ? `Key ${key!.slice(3)}` : key === "other" ? "Other selections" : key!.startsWith("hk_") ? `Hotkeys ${rowLabel(key!).toLowerCase()}` : `${rowLabel(key!)} selections`;
  return `${label}, ${PHASE_SPAN[p!]}`;
}

function drawImportance(): void {
  const items = measure === "impurity" ? Object.entries(IMPURITY) : Object.entries(PERMUTATION).map(([n, p]) => [n, p.mean] as [string, number]);
  const max = items[0][1];
  $("importance").replaceChildren(
    ...items.slice(0, all ? 48 : 10).map(([name, v]) => {
      const li = el("li", {}, el("span", {}, featureName(name)), el("b", {}, measure === "impurity" ? pct(v) : `${(v * 100).toFixed(1)} pts`));
      li.style.setProperty("--share", `${Math.max(0, (v / max) * 100)}%`);
      return li;
    }),
  );
}
$("measures").addEventListener("change", (e) => {
  measure = (e.target as HTMLInputElement).value as typeof measure;
  drawImportance();
});
$("more").addEventListener("click", () => {
  all = !all;
  $("more").textContent = all ? "Show the first 10" : "Show all 48";
  $("more").setAttribute("aria-expanded", String(all));
  drawImportance();
});

$("models").append(
  ...[...MODELS].sort((a, b) => b.test - a.test).map((m) =>
    el("tr", {}, el("th", { scope: "row" }, m.name), el("td", { class: "big" }, pct(m.test)), el("td", {}, m.cv === undefined ? "none" : pct(m.cv))),
  ),
);

buildPad();
drawImportance();
newMystery();
const resized = new ResizeObserver(() => draw());
resized.observe($("sig-a"));
resized.observe($("tape"));
document.fonts.ready.then(() => draw());
