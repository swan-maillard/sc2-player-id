import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "./style.css";

import { ACTIONS, GROUPS, amount, highest, perMinute, ratesSvg, timelineSvg, type Drawing } from "./charts";
import { EXAMPLES, MODELS } from "./data";
import { PHASE_SPAN, featureLabel, rateLabel } from "./describe";
import { PHASES, ceilActionsFromDuration, chunkifyActions, gameFeatures, phaseTotals, type Features, type Phase, type RateKey } from "./features";
import { el, pct, plural } from "./format";
import { IMPURITY } from "./importance";
import { rankPlayers, type Ranked } from "./match";
import { formatLog, parseLog } from "./parse";
import { ROSTER, makeGame, profileOf, type Player } from "./roster";
import { SPAN, strokes } from "./signature";

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

const profiles = new Map(ROSTER.map((p) => [p.id, profileOf(p)]));
const known = new Map(
  ROSTER.map((p) => {
    const actions = makeGame(p, 101);
    return [p.id, { actions, features: gameFeatures(actions, p.race) }];
  }),
);
const touch = matchMedia("(pointer: coarse)");
const nameOf = (id: string) => ROSTER.find((p) => p.id === id)!.name;

let mode: "quiz" | "own" = "quiz";
let top = { actions: [] as string[], features: {} as Features };
let fromLog = false;
let answer: Player = ROSTER[0];
let candidate: Player = ROSTER[1];
let guess: Player | null = null;
let game = 0;
let phase: Phase = "start";
let hovered: RateKey | null = null;
const tally = { games: 0, you: 0, model: 0 };

// A fixed order, so the first game is always the same and a player doesn't come up twice in a row.
const ORDER = [0, 4, 2, 5, 1, 3, 4, 0, 5, 3, 2, 1];

function setTop(actions: string[]): void {
  top = { actions, features: gameFeatures(actions, "Protoss") };
}

function openGame(): void {
  answer = ROSTER[ORDER[game % ORDER.length]];
  guess = null;
  setTop(makeGame(answer, 501 + game));
}

function playedPhases(): Phase[] {
  const totals = phaseTotals(chunkifyActions(ceilActionsFromDuration(top.actions)));
  return PHASES.filter((p) => totals.durations[p] > 0);
}

/* ---------- recording your own keys ---------- */

let startedAt = 0;
let ticker = 0;
let lastWindow = 0;

const recording = () => ticker !== 0;
const elapsed = () => Math.min(SPAN, (performance.now() - startedAt) / 1000);

function press(token: string): void {
  if (!recording()) return;
  top.actions.push(token);
  const key = document.querySelector<HTMLElement>(`[data-token="${token.replace(/0$/, "2")}"]`);
  key?.classList.add("hit");
  setTimeout(() => key?.classList.remove("hit"), 100);
}

function startRecording(): void {
  fromLog = false;
  $<HTMLDetailsElement>("log-box").open = false;
  setPhase("start");
  setTop([]);
  startedAt = performance.now();
  lastWindow = 0;
  // Space is one of the recorded keys, so it mustn't land on the button.
  (document.activeElement as HTMLElement | null)?.blur();
  const loop = () => {
    const now = elapsed();
    // Same format as the dataset: a marker every 5 seconds.
    while (lastWindow + 5 <= now) {
      lastWindow += 5;
      top.actions.push(`t${lastWindow}`);
    }
    // Closed on the current window, or its few actions would count as if they took one second.
    top.features = gameFeatures([...top.actions, `t${lastWindow + 5}`], "Protoss");
    if (now >= SPAN) return stopRecording();
    ticker = requestAnimationFrame(loop);
    draw();
  };
  ticker = requestAnimationFrame(loop);
}

function stopRecording(): void {
  cancelAnimationFrame(ticker);
  ticker = 0;
  const end = Math.ceil(elapsed());
  if (end > lastWindow) top.actions.push(`t${end}`);
  setTop(top.actions);
  draw();
}

// e.code is the physical key, so the number row works without Shift on French keyboards too.
addEventListener("keydown", (e) => {
  if (!recording() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") return stopRecording();
  const digit = e.code.match(/^(?:Digit|Numpad)(\d)$/)?.[1];
  if (digit) press(`hotkey${digit}${e.shiftKey ? 0 : 2}`);
  else if (e.code === "Space") press("s");
  else if (e.code === "KeyB") press("Base");
  else return;
  e.preventDefault();
});

/* ---------- drawing ---------- */

function put(id: string, drawing: Drawing, width: number, label: string): void {
  const svg = $<SVGSVGElement>(id);
  svg.setAttribute("viewBox", `0 0 ${width} ${drawing.height}`);
  svg.setAttribute("height", String(drawing.height));
  svg.setAttribute("aria-label", label);
  svg.innerHTML = drawing.html;
}

function draw(): void {
  const other = known.get(candidate.id)!;
  const nameA = mode === "quiz" ? (guess ? `Unknown game (${answer.name})` : "Unknown game") : fromLog ? "Game log" : "You";
  all("[data-name=a]").forEach((x) => (x.textContent = nameA));
  all("[data-name=b]").forEach((x) => (x.textContent = candidate.name));

  const played = playedPhases();
  all<HTMLInputElement>('input[name="phase"]').forEach((r) => (r.disabled = mode === "own" && r.value !== "start" && !played.includes(r.value as Phase)));

  drawPicker(played);

  const width = Math.floor($("rates").parentElement!.clientWidth);
  if (!width) return;
  const games = [top.features, ...[...known.values()].map((k) => k.features)];
  put("rates", ratesSvg(top.features, other.features, phase, highest(games, phase), width), width,
    `Actions per minute, ${PHASE_SPAN[phase]}: ${nameA} and ${candidate.name}. The numbers are in the table below.`);
  drawTip();

  const [a, b] = [strokes(top.actions, recording() ? elapsed() : undefined), strokes(other.actions)];
  put("timeline", timelineSvg(a, b, width, recording() ? elapsed() : undefined), width,
    `Keys pressed over 60 seconds. ${nameA}: ${plural(a.length, "action")}. ${candidate.name}: ${plural(b.length, "action")}.`);

  $("numbers").replaceChildren(
    ...[...GROUPS, "hk_used" as RateKey, ...ACTIONS].map((k) =>
      el("tr", {},
        el("th", { scope: "row" }, rateLabel(k)),
        el("td", { class: "num" }, amount(perMinute(top.features, phase, k))),
        el("td", { class: "num" }, amount(perMinute(other.features, phase, k))),
      ),
    ),
  );
}

function drawPicker(played: Phase[]): void {
  const answered = guess !== null;
  let ranked: Ranked[] = [];
  if (mode === "quiz" ? answered : played.length > 0 && !recording()) ranked = rankPlayers(top.features, profiles, played);

  document.body.classList.toggle("has-similarity", ranked.length > 0);
  all<HTMLTableRowElement>("#players tr").forEach((row) => {
    const id = row.dataset.id!;
    const share = ranked.find((r) => r.id === id)?.share ?? 0;
    row.querySelector("input")!.checked = id === candidate.id;
    row.style.setProperty("--share", `${share * 100}%`);
    row.querySelector(".after b")!.textContent = share > 0 && share < 0.01 ? "<1%" : pct(share, 0);
    row.querySelector("small")!.textContent =
      mode === "quiz" && guess ? (id === answer.id ? (guess === answer ? "Correct, your answer" : "Correct player") : id === guess.id ? "Your answer" : "") : "";
  });
  $<HTMLSelectElement>("quick").value = candidate.id;

  $("own").hidden = mode !== "own";
  $("bar").hidden = mode !== "quiz";
  document.body.classList.toggle("quiz", mode === "quiz");
  all("[data-answer]").forEach((b) => {
    b.hidden = mode !== "quiz";
    b.textContent = answered ? "Next game" : "Confirm answer";
  });
  $("quick").hidden = answered;
  $("bar-result").hidden = !answered;

  if (mode === "quiz") {
    if (!guess) return showResult();
    const right = guess === answer;
    const headline = right ? `Correct, it was ${answer.name}` : `It was ${answer.name}, not ${guess.name}`;
    $("bar-result").textContent = right ? headline : `It was ${answer.name}`;
    showResult(headline, `The model picked ${nameOf(ranked[0].id)}, with ${pct(ranked[0].share, 0)} similarity.`, `Score after ${plural(tally.games, "game")}: you ${tally.you}, model ${tally.model}.`);
  } else {
    all<HTMLButtonElement>("#pad button").forEach((b) => (b.disabled = !recording()));
    $("record").textContent = recording() ? "Stop" : top.actions.length && !fromLog ? "Record again" : "Start recording";
    $("hint").textContent = recording()
      ? `${Math.floor(elapsed())} of ${SPAN} seconds`
      : touch.matches
        ? "Tap the number keys as you would in a game. Select picks units, Base goes back to your base."
        : "Press the number keys as you would in a game. Space selects, B selects your base, Shift and a number sets a group.";
    if (ranked.length) showResult(`Closest to ${nameOf(ranked[0].id)}`, `${pct(ranked[0].share, 0)} similarity among the six players.`);
    else showResult();
  }
}

let shown = "";
function showResult(headline = "", ...lines: string[]): void {
  // Only touched when it changes, so screen readers read it once.
  const key = [headline, ...lines].join("|");
  if (key === shown) return;
  shown = key;
  $("result").replaceChildren(...(headline ? [el("h2", {}, headline), ...lines.map((l) => el("p", {}, l))] : []));
}

function drawTip(): void {
  const tip = $("tip");
  const group = hovered && document.querySelector<SVGGElement>(`#rates [data-key="${hovered}"]`);
  tip.hidden = !group;
  all("#rates .hit").forEach((h) => h.classList.toggle("on", h.parentElement === (group as Element | null)));
  if (!group || !hovered) return;
  const other = known.get(candidate.id)!.features;
  const line = (cls: string, name: string, v: number) => el("span", {}, el("i", { class: cls }), name, el("b", {}, amount(v)));
  tip.replaceChildren(
    el("strong", {}, rateLabel(hovered)),
    line("a", mode === "quiz" ? "Unknown game" : fromLog ? "Game log" : "You", perMinute(top.features, phase, hovered)),
    line("b", candidate.name, perMinute(other, phase, hovered)),
  );
  // Beside the column, on whichever side has room.
  const x = Number(group.dataset.x);
  const space = Number(group.dataset.w) / 2 + 8;
  const fits = x + space + tip.offsetWidth <= tip.parentElement!.clientWidth;
  tip.style.left = `${fits ? x + space : x - space - tip.offsetWidth}px`;
}

/* ---------- controls ---------- */

function compareWith(id: string): void {
  candidate = ROSTER.find((p) => p.id === id)!;
  draw();
}

function setPhase(p: Phase): void {
  phase = p;
  document.querySelector<HTMLInputElement>(`input[name="phase"][value="${p}"]`)!.checked = true;
}

function setMode(next: typeof mode): void {
  if (recording()) stopRecording();
  mode = next;
  all("[data-mode]").forEach((b) => (b.dataset.mode === mode ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  $("title").textContent = mode === "quiz" ? "Who played this game?" : "Who do you play like?";
  $("intro").textContent =
    mode === "quiz"
      ? "Compare the keyboard habits in an unknown StarCraft II game with six players, then confirm your answer. The players and their games are invented, and the model is simplified."
      : "Record one minute of key presses and compare it with six StarCraft II players. The players and their games are invented, and the model is simplified.";
  fromLog = false;
  setPhase("start");
  if (mode === "quiz") openGame();
  else setTop([]);
  draw();
}

function readLog(): void {
  if (recording()) stopRecording();
  const parsed = parseLog($<HTMLTextAreaElement>("log").value);
  $("log-errors").textContent = parsed.errors[0] ?? "";
  fromLog = true;
  setTop(parsed.actions);
  if (!playedPhases().includes(phase)) setPhase("start");
  draw();
}

function useSample(): void {
  const sample = EXAMPLES.find((x) => x.id === $<HTMLSelectElement>("sample").value)!;
  $<HTMLTextAreaElement>("log").value = formatLog(sample.actions);
  readLog();
}

all("[data-mode]").forEach((b) => b.addEventListener("click", () => b.dataset.mode !== mode && setMode(b.dataset.mode as typeof mode)));

all("[data-answer]").forEach((b) =>
  b.addEventListener("click", () => {
    if (guess) {
      game++;
      openGame();
      return draw();
    }
    guess = candidate;
    tally.games++;
    if (guess === answer) tally.you++;
    if (rankPlayers(top.features, profiles)[0].id === answer.id) tally.model++;
    candidate = answer;
    draw();
  }),
);

$("record").addEventListener("click", () => (recording() ? stopRecording() : startRecording()));
$("log-box").addEventListener("toggle", () => {
  if ($<HTMLDetailsElement>("log-box").open && !$<HTMLTextAreaElement>("log").value) useSample();
});
$("sample").addEventListener("change", useSample);
$("log").addEventListener("input", readLog);
$("quick").addEventListener("change", () => compareWith($<HTMLSelectElement>("quick").value));
$("players").addEventListener("change", (e) => compareWith((e.target as HTMLInputElement).value));
$("phases").addEventListener("change", (e) => {
  phase = (e.target as HTMLInputElement).value as Phase;
  draw();
});

const hover = (e: Event) => {
  const key = ((e.target as Element).closest<SVGGElement>("[data-key]")?.dataset.key as RateKey | undefined) ?? null;
  if (key === hovered) return;
  hovered = key;
  drawTip();
};
$("rates").addEventListener("pointermove", hover);
$("rates").addEventListener("pointerdown", hover);
$("rates").addEventListener("pointerleave", () => {
  hovered = null;
  drawTip();
});

/* ---------- page ---------- */

$("players").append(
  ...ROSTER.map((p) =>
    el("tr", { "data-id": p.id },
      el("th", { scope: "row" }, el("label", {}, el("input", { type: "radio", name: "player", value: p.id }), el("span", {}, p.name, el("small")))),
      el("td", {}, p.race),
      el("td", { class: "num" }, el("span", { class: "after" }, el("i"), el("b"))),
    ),
  ),
);
$("quick").append(...ROSTER.map((p) => el("option", { value: p.id }, `${p.name}, ${p.race}`)));
$("sample").append(...EXAMPLES.map((x) => el("option", { value: x.id }, x.id === "data-page" ? "Example from the competition" : x.player ? `${x.label}, player ${x.player}` : x.label)));

const padKey = (label: string, token: string, cls = "") => {
  const b = el("button", { type: "button", "data-token": token, class: cls }, label);
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    press(token);
  });
  return b;
};
$("pad").append(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => padKey(String(k), `hotkey${k}2`)), padKey("Base", "Base", "wide"), padKey("Select", "s", "wide"));

const measured = (label: string, value: number, max?: number) => {
  const row = el("tr", {}, el("th", { scope: "row" }, label), el("td", { class: "num" }, ...(max ? [el("i")] : []), pct(value)));
  if (max) row.style.setProperty("--share", `${(value / max) * 100}%`);
  return row;
};
$("models").append(...[...MODELS].sort((a, b) => b.test - a.test).map((m) => measured(m.name, m.test)));

let full = false;
function drawImportance(): void {
  const items = Object.entries(IMPURITY);
  $("importance").replaceChildren(...items.slice(0, full ? items.length : 7).map(([name, v]) => measured(featureLabel(name), v, items[0][1])));
  $("more").textContent = full ? "Show fewer" : "Show all 48";
  $("more").setAttribute("aria-expanded", String(full));
}
$("more").addEventListener("click", () => {
  full = !full;
  drawImportance();
});

drawImportance();
setMode("quiz");
new ResizeObserver(() => draw()).observe($("rates").parentElement!);
