// Ember Banner — entry point. Owns the UI state machine (selection,
// targeting, enemy-phase pacing, animation) and wires world.js rules to
// render.js drawing and input.js events.

import * as W from "./world.js";
import { BOARD_W, BOARD_H } from "./config.js";
import {
  draw, tileCenter, pixelToTile, VIEW_W, VIEW_H,
  endPhaseRect, startRect, restartRect, boonRects,
} from "./render.js";
import { fitCanvas, attachInput } from "./input.js";
import { stageShot } from "./shots.js";
import { sfx } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || 1;
let state = W.newCampaign(seed);

const view = {
  state,
  selected: null,      // ally currently giving orders
  moveTiles: null,     // blue movement range for the selected unit
  strikeTiles: null,   // red strike ring around the hovered destination
  path: null,          // dotted path preview
  targets: [],         // units the selected unit may act on right now
  cursor: { x: 1, y: 4 },
  hover: null,         // logical pixel position
  hoverTile: null,
  focus: null,         // unit shown in the side panel
  forecast: null,      // {attacker, defender} under the cursor
  floaters: [],
  displayPos: new Map(),
  busy: false,         // animating / enemy phase: input locked
};

let phaseAfterMove = false; // selected unit has moved and must act or wait

function announce(msg) { statusEl.textContent = msg; }

function refreshSelection() {
  const u = view.selected;
  view.moveTiles = null; view.strikeTiles = null; view.path = null;
  view.targets = []; view.forecast = null;
  if (!u || !u.alive || state.screen !== "battle" || state.phase !== "player") return;
  if (!phaseAfterMove) view.moveTiles = W.reachable(state, u).tiles;
  const from = phaseAfterMove ? u : (view.hoverTile && view.moveTiles.some(
    (t) => t.x === view.hoverTile.x && t.y === view.hoverTile.y) ? view.hoverTile : u);
  view.strikeTiles = W.rangeTiles(u, from);
  if (!phaseAfterMove && from !== u) view.path = W.pathTo(state, u, from.x, from.y);
  // Targets reachable from where the unit stands now (before or after moving).
  const pool = u.healer ? W.living(state, "player") : W.living(state, "enemy");
  view.targets = pool.filter((t) => {
    if (t === u) return false;
    if (u.healer && t.hp >= t.maxHp) return false;
    const d = Math.abs(t.x - u.x) + Math.abs(t.y - u.y);
    return d >= u.range[0] && d <= u.range[1];
  });
  const hovered = view.hoverTile && W.unitAt(state, view.hoverTile.x, view.hoverTile.y);
  if (hovered && view.targets.includes(hovered))
    view.forecast = { attacker: u, defender: hovered };
}

function select(unit) {
  view.selected = unit;
  phaseAfterMove = false;
  if (unit) {
    view.cursor = { x: unit.x, y: unit.y };
    view.focus = unit;
    sfx.select();
    announce(`${unit.name} selected. Click a highlighted tile to move.`);
  }
  refreshSelection();
}

function deselect() {
  view.selected = null;
  phaseAfterMove = false;
  refreshSelection();
}

function addFloaters(events) {
  for (const e of events) {
    if (e.type === "hit" || e.type === "crit")
      view.floaters.push({ x: e.unit.x, y: e.unit.y, t: 1, big: e.type === "crit",
        text: `${e.dmg}${e.type === "crit" ? " CRIT!" : ""}`,
        color: e.unit.side === "player" ? "#ff8a75" : "#ffe45e" });
    else if (e.type === "miss")
      view.floaters.push({ x: e.unit.x, y: e.unit.y, t: 1, text: "MISS", color: "#cfd8e6" });
    else if (e.type === "heal")
      view.floaters.push({ x: e.unit.x, y: e.unit.y, t: 1, text: `+${e.dmg}`, color: "#7be382" });
    else if (e.type === "death")
      view.floaters.push({ x: e.unit.x, y: e.unit.y, t: 1.2, big: true, text: "☠", color: "#ffffff" });
  }
  if (events.some((e) => e.type === "crit")) sfx.crit();
  else if (events.some((e) => e.type === "hit")) sfx.hit();
  else if (events.some((e) => e.type === "miss")) sfx.miss();
  if (events.some((e) => e.type === "heal")) sfx.heal();
  if (events.some((e) => e.type === "death")) sfx.death();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Slide a unit along its path; the logical position updates at the end.
async function animateMove(unit, path) {
  if (path.length < 2) return;
  sfx.move();
  const perTile = 110;
  for (let i = 1; i < path.length; i++) {
    const a = tileCenter(path[i - 1].x, path[i - 1].y);
    const b = tileCenter(path[i].x, path[i].y);
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / perTile);
        view.displayPos.set(unit.id, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  view.displayPos.delete(unit.id);
}

function afterAction() {
  deselect();
  if (state.screen === "victory") { sfx.win(); announce("Victory!"); }
  else if (state.screen === "defeat") { sfx.lose(); announce("Defeat."); }
  else if (state.screen === "boon") { sfx.win(); announce("Chapter won. Choose a boon."); }
  else if (W.living(state, "player").every((u) => u.acted)) endPhase();
}

async function doMove(unit, tile) {
  view.busy = true;
  const path = W.pathTo(state, unit, tile.x, tile.y);
  await animateMove(unit, path);
  W.moveUnit(state, unit, tile.x, tile.y);
  view.cursor = { x: tile.x, y: tile.y };
  phaseAfterMove = true;
  view.busy = false;
  refreshSelection();
  announce(view.targets.length
    ? "Choose a ringed target, or click the unit again to wait."
    : "No target in range. Click the unit again to wait.");
  if (!view.targets.length) { /* let the player confirm the wait */ }
}

async function doAction(unit, target) {
  view.busy = true;
  const events = W.performAction(state, unit, target);
  addFloaters(events);
  await sleep(520);
  view.busy = false;
  afterAction();
}

async function endPhase() {
  if (state.screen !== "battle" || state.phase !== "player" || view.busy) return;
  deselect();
  W.endPlayerPhase(state);
  W.startEnemyPhase(state);
  view.busy = true;
  sfx.enemyTurn();
  announce("Enemy phase.");
  await sleep(450);
  // Pace the AI one unit at a time so the player can follow the battle.
  for (const foe of [...state.units]) {
    if (state.screen !== "battle") break;
    if (foe.side !== "enemy" || !foe.alive) continue;
    const plan = W.planUnit(state, foe);
    if (plan.x !== foe.x || plan.y !== foe.y) {
      const path = W.pathTo(state, foe, plan.x, plan.y);
      await animateMove(foe, path);
      W.moveUnit(state, foe, plan.x, plan.y);
    }
    if (plan.target && plan.target.alive) {
      const events = W.performAction(state, foe, plan.target);
      addFloaters(events);
      await sleep(560);
    } else {
      W.waitUnit(foe);
      await sleep(120);
    }
  }
  view.busy = false;
  if (state.screen === "battle") {
    W.endTurn(state);
    sfx.turn();
    announce(`Turn ${state.turn}. Your move.`);
    const first = W.living(state, "player").find((u) => !u.acted);
    if (first) select(first);
  } else afterAction();
}

function startCampaign() {
  state = W.newCampaign(seed);
  view.state = state;
  view.floaters = [];
  state.screen = "battle";
  sfx.turn();
  const first = W.living(state, "player")[0];
  select(first);
  announce("Chapter I. Click a blue unit, then a highlighted tile to move.");
}

const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

async function onPointer(p) {
  view.hover = p;
  if (view.busy) return;
  if (state.screen === "title") { if (inRect(p, startRect)) startCampaign(); return; }
  if (state.screen === "victory" || state.screen === "defeat") {
    if (inRect(p, restartRect)) startCampaign();
    return;
  }
  if (state.screen === "boon") {
    const i = boonRects.findIndex((r) => inRect(p, r));
    if (i >= 0) chooseBoon(i);
    return;
  }
  if (state.phase !== "player") return;
  if (inRect(p, endPhaseRect)) { endPhase(); return; }
  const tile = pixelToTile(p.x, p.y);
  if (!tile) return;
  view.cursor = tile;
  view.hoverTile = tile;
  const clicked = W.unitAt(state, tile.x, tile.y);
  const sel = view.selected;

  if (sel && clicked && view.targets.includes(clicked)) { doAction(sel, clicked); return; }
  if (sel && clicked === sel) {
    if (phaseAfterMove) { W.waitUnit(sel); afterAction(); }
    else deselect();
    return;
  }
  if (clicked && clicked.side === "player" && !clicked.acted) { select(clicked); return; }
  if (clicked) { view.focus = clicked; return; }
  if (sel && !phaseAfterMove && view.moveTiles?.some((t) => t.x === tile.x && t.y === tile.y)) {
    doMove(sel, tile);
    return;
  }
  if (!phaseAfterMove) deselect();
}

function chooseBoon(i) {
  W.applyBoon(state, W.BOONS[i].id);
  sfx.heal();
  const first = W.living(state, "player")[0];
  select(first);
  announce(`${W.BOONS[i].name} chosen. ${state.log[0]}`);
}

function onHover(p) {
  view.hover = p;
  const tile = pixelToTile(p.x, p.y);
  if (tile && (tile.x !== view.hoverTile?.x || tile.y !== view.hoverTile?.y)) {
    view.hoverTile = tile;
    const unit = W.unitAt(state, tile.x, tile.y);
    if (unit && !view.selected) view.focus = unit;
    refreshSelection();
  }
}

function onKey(key) {
  if (key === "r" || key === "R") { startCampaign(); return; }
  if (state.screen === "title") {
    if (key === "Enter" || key === " ") startCampaign();
    return;
  }
  if (state.screen === "victory" || state.screen === "defeat") {
    if (key === "Enter" || key === " ") startCampaign();
    return;
  }
  if (state.screen === "boon") {
    const i = ["1", "2", "3"].indexOf(key);
    if (i >= 0) chooseBoon(i);
    return;
  }
  if (view.busy || state.phase !== "player") return;
  const dirs = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  };
  if (dirs[key]) {
    const [dx, dy] = dirs[key];
    view.cursor = {
      x: Math.max(0, Math.min(BOARD_W - 1, view.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD_H - 1, view.cursor.y + dy)),
    };
    view.hoverTile = view.cursor;
    const unit = W.unitAt(state, view.cursor.x, view.cursor.y);
    if (unit && !view.selected) view.focus = unit;
    refreshSelection();
  } else if (key === "Enter" || key === " ") {
    const c = tileCenter(view.cursor.x, view.cursor.y);
    onPointer(c);
  } else if (key === "Escape") {
    if (view.selected && phaseAfterMove) { W.waitUnit(view.selected); afterAction(); }
    else deselect();
  } else if (key === "e" || key === "E") {
    endPhase();
  } else if (key === "Tab") {
    const ready = W.living(state, "player").filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.indexOf(view.selected);
      select(ready[(idx + 1) % ready.length]);
    }
  }
}

// Screenshot staging: ?shot=start|play|deep|end plays real rules to the scene.
const shot = params.get("shot");
if (shot) {
  const staged = stageShot(state, shot);
  if (staged.selected) { view.selected = staged.selected; view.focus = staged.selected; }
  if (staged.cursor) view.cursor = staged.cursor;
  if (staged.hoverTile) view.hoverTile = staged.hoverTile;
  if (staged.floaters) view.floaters = staged.floaters;
  refreshSelection();
}

let fit = fitCanvas(canvas);
window.addEventListener("resize", () => { fit = fitCanvas(canvas); });
attachInput(canvas, { onPointer, onHover, onKey });

function frame(now) {
  // Letterbox the 1280x800 view inside the window.
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  const ox = (canvas.width - VIEW_W * scale) / 2;
  const oy = (canvas.height - VIEW_H * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0d1119";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  for (const f of view.floaters) f.t -= 0.008;
  view.floaters = view.floaters.filter((f) => f.t > 0);
  draw(ctx, view, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void fit;
