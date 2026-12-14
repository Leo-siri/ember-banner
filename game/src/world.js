// Ember Banner — pure game rules. No DOM, no canvas: the same module drives
// the browser game, the screenshot staging, and the headless Node tests.
//
// A campaign is three chapters. Each chapter: the player phase (every ally
// may move once and act once), then the enemy phase (AI), repeat until one
// side is routed or the Banneret falls. Between chapters: pick one boon.

import { BOARD_W, BOARD_H, TERRAIN, CLASSES, ROSTER, CHAPTERS, BOONS } from "./config.js";
import { makeRng } from "./random.js";

let nextId = 1;

function makeUnit(spec, side, boost = 0) {
  const c = CLASSES[spec.cls];
  return {
    id: nextId++,
    cls: spec.cls, name: spec.name, side,
    x: spec.x, y: spec.y,
    maxHp: c.hp + boost * 2, hp: c.hp + boost * 2,
    atk: c.atk + boost, def: c.def, mov: c.mov,
    range: c.range, hit: c.hit, crit: c.crit,
    magic: !!c.magic, healer: !!c.healer, lord: !!c.lord, boss: !!c.boss,
    acted: false, moved: false, alive: true,
  };
}

export function newCampaign(seed = 1) {
  nextId = 1;
  const state = {
    rng: makeRng(seed),
    screen: "title", // title | battle | boon | victory | defeat
    chapter: 0,
    turn: 1, totalTurns: 0,
    phase: "player", // player | enemy
    map: [], units: [],
    boons: [],
    log: [],
    kills: 0, losses: 0,
  };
  loadChapter(state, 0, ROSTER.map((s) => makeUnit(s, "player")));
  return state;
}

function loadChapter(state, index, allies) {
  const ch = CHAPTERS[index];
  state.chapter = index;
  state.map = ch.map.map((row) => row.split(""));
  // Allies keep their campaign stats; deploy on the roster's start tiles,
  // revive the fallen at half health, and mend everyone a little.
  allies.forEach((u, i) => {
    u.x = ROSTER[i].x; u.y = ROSTER[i].y;
    if (!u.alive) { u.alive = true; u.hp = Math.ceil(u.maxHp / 2); }
    else u.hp = Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp / 3));
    u.acted = false; u.moved = false;
  });
  const foes = ch.enemies.map((s) => makeUnit(s, "enemy", ch.boost));
  state.units = [...allies, ...foes];
  state.turn = 1;
  state.phase = "player";
  state.log = [ch.title, ch.brief];
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const terrainAt = (state, x, y) => TERRAIN[state.map[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Dijkstra over terrain costs. Enemy-occupied tiles block passage entirely;
// ally-occupied tiles may be passed through but not stopped on.
export function reachable(state, unit) {
  const key = (x, y) => y * BOARD_W + x;
  const best = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      if (cost < (best.get(key(nx, ny)) ?? Infinity)) {
        best.set(key(nx, ny), cost);
        prev.set(key(nx, ny), key(cur.x, cur.y));
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  const tiles = [];
  for (const [k, cost] of best) {
    const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
    const occupant = unitAt(state, x, y);
    if (occupant && occupant !== unit) continue; // pass-through only
    tiles.push({ x, y, cost });
  }
  return { tiles, prev, key };
}

export function pathTo(state, unit, tx, ty) {
  const { prev, key } = reachable(state, unit);
  const path = [];
  let k = key(tx, ty);
  if (k !== key(unit.x, unit.y) && !prev.has(k)) return path;
  while (k !== undefined) {
    path.unshift({ x: k % BOARD_W, y: Math.floor(k / BOARD_W) });
    if (k === key(unit.x, unit.y)) break;
    k = prev.get(k);
  }
  return path;
}

// Tiles a unit could strike from a given position (its weapon range ring).
export function rangeTiles(unit, from = unit) {
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++)
    for (let x = 0; x < BOARD_W; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= unit.range[0] && d <= unit.range[1]) tiles.push({ x, y });
    }
  return tiles;
}

// Every tile the unit threatens this turn: move, then strike.
export function threatTiles(state, unit) {
  const seen = new Set();
  const out = [];
  for (const t of reachable(state, unit).tiles)
    for (const r of rangeTiles(unit, t)) {
      const k = r.y * BOARD_W + r.x;
      if (!seen.has(k)) { seen.add(k); out.push(r); }
    }
  return out;
}

export function forecast(state, attacker, defender, from = attacker) {
  const atkTerrain = terrainAt(state, from.x, from.y);
  const defTerrain = terrainAt(state, defender.x, defender.y);
  const terrainDef = attacker.magic ? 0 : defTerrain.def;
  const dmg = Math.max(0, attacker.atk - defender.def - terrainDef);
  const hit = Math.max(5, Math.min(100, attacker.hit + atkTerrain.hit - defTerrain.avoid));
  return { dmg, hit, crit: attacker.crit };
}

const inRange = (unit, target, from = unit) => {
  const d = Math.abs(target.x - from.x) + Math.abs(target.y - from.y);
  return d >= unit.range[0] && d <= unit.range[1];
};

// Resolve one strike. Returns an event list the UI animates as floaters.
function strike(state, attacker, defender, events, counter = false) {
  const f = forecast(state, attacker, defender);
  const roll = state.rng() * 100;
  if (roll >= f.hit) {
    events.push({ type: "miss", unit: defender, by: attacker, counter });
    state.log.push(`${attacker.name} ${counter ? "counters" : "attacks"} ${defender.name} — miss!`);
    return;
  }
  const crit = state.rng() * 100 < f.crit;
  const dmg = crit ? f.dmg * 2 : f.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  events.push({ type: crit ? "crit" : "hit", unit: defender, by: attacker, dmg, counter });
  state.log.push(
    `${attacker.name} ${counter ? "counters" : "hits"} ${defender.name} for ${dmg}${crit ? " (CRIT!)" : ""}.`
  );
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    events.push({ type: "death", unit: defender, by: attacker });
    state.log.push(`${defender.name} falls!`);
    if (defender.side === "enemy") state.kills++;
    else state.losses++;
  }
}

// Attack (with counterattack if the defender survives and can reach back),
// or heal an ally. Marks the actor as done for this phase.
export function performAction(state, actor, target) {
  const events = [];
  if (!actor.alive || !target.alive) return events;
  if (actor.healer && target.side === actor.side) {
    const amount = Math.min(actor.atk, target.maxHp - target.hp);
    target.hp += amount;
    events.push({ type: "heal", unit: target, by: actor, dmg: amount });
    state.log.push(`${actor.name} mends ${target.name} for ${amount}.`);
  } else {
    strike(state, actor, target, events);
    if (target.alive && !target.healer && inRange(target, actor))
      strike(state, target, actor, events, true);
  }
  actor.acted = true;
  checkEnd(state);
  return events;
}

export function moveUnit(state, unit, x, y) {
  unit.x = x; unit.y = y; unit.moved = true;
}

export function waitUnit(unit) { unit.acted = true; }

export function checkEnd(state) {
  if (state.screen !== "battle") return state.screen;
  const lord = state.units.find((u) => u.lord);
  if (!lord.alive || living(state, "player").length === 0) {
    state.screen = "defeat";
    state.log.push("The banner falls. The company scatters into the ash.");
  } else if (living(state, "enemy").length === 0) {
    if (state.chapter >= CHAPTERS.length - 1) {
      state.screen = "victory";
      state.log.push("Varg is broken and the gate is yours. The ember banner flies again!");
    } else {
      state.screen = "boon";
      state.log.push("The field is yours. The company rests and regroups.");
    }
  }
  return state.screen;
}

export function applyBoon(state, boonId) {
  const allies = state.units.filter((u) => u.side === "player");
  if (boonId === "ember") allies.forEach((u) => { if (!u.healer) u.atk += 2; });
  if (boonId === "rations") allies.forEach((u) => { u.maxHp += 6; u.hp = Math.min(u.maxHp, u.hp + 6); });
  if (boonId === "boots") allies.forEach((u) => { u.mov += 1; });
  state.boons.push(boonId);
  loadChapter(state, state.chapter + 1, allies);
  state.screen = "battle";
}

// Start-of-phase upkeep: gatehouse mending, fresh actions.
function beginPhase(state, side) {
  for (const u of living(state, side)) {
    u.acted = false; u.moved = false;
    const heal = terrainAt(state, u.x, u.y).heal;
    if (heal > 0 && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + heal);
      state.log.push(`${u.name} recovers ${heal} HP at the gatehouse.`);
    }
  }
}

// --- AI ---------------------------------------------------------------------
// One unit's decision: the best (destination, target) it can reach, scored by
// expected damage, kills, focus on wounded targets and on the Banneret,
// minus exposure. Healers seek the most wounded ally. With no target in
// reach, advance toward the nearest foe, preferring cover.
export function planUnit(state, unit) {
  const foes = living(state, unit.side === "player" ? "enemy" : "player");
  const friends = living(state, unit.side);
  const spots = reachable(state, unit).tiles;
  let best = null;

  const consider = (spot, target, score) => {
    if (!best || score > best.score) best = { x: spot.x, y: spot.y, target, score };
  };

  for (const spot of spots) {
    const cover = terrainAt(state, spot.x, spot.y);
    const coverBonus = cover.def * 1.5 + cover.avoid / 10;
    if (unit.healer) {
      for (const ally of friends) {
        if (ally === unit || ally.hp >= ally.maxHp) continue;
        if (inRange(unit, ally, spot))
          consider(spot, ally, (ally.maxHp - ally.hp) * 2 + coverBonus);
      }
      continue;
    }
    for (const foe of foes) {
      if (!inRange(unit, foe, spot)) continue;
      const f = forecast(state, unit, foe, spot);
      const expected = (f.dmg * f.hit) / 100;
      let score = expected * 3 + coverBonus;
      if (f.dmg >= foe.hp) score += 30; // secure the kill
      score += (1 - foe.hp / foe.maxHp) * 8; // focus the wounded
      if (foe.lord) score += 4; // hunt the banner
      if (foe.healer) score += 6;
      // Don't trade into a counter that kills us, unless we kill first.
      if (foe.alive && !foe.healer && f.dmg < foe.hp && inRange(foe, unit, foe)) {
        const back = forecast(state, foe, unit);
        if (back.dmg >= unit.hp) score -= 25;
        else score -= (back.dmg * back.hit) / 100;
      }
      score -= exposure(state, unit, spot, foes) * 0.35;
      consider(spot, foe, score);
    }
  }
  if (best) return best;

  // No target reachable: close the distance, favouring cover on ties.
  const targets = unit.healer
    ? friends.filter((u) => u !== unit)
    : foes;
  if (!targets.length) return { x: unit.x, y: unit.y, target: null, score: 0 };
  let bestSpot = { x: unit.x, y: unit.y };
  let bestScore = -Infinity;
  for (const spot of spots) {
    const nearest = Math.min(...targets.map((t) => Math.abs(t.x - spot.x) + Math.abs(t.y - spot.y)));
    const cover = terrainAt(state, spot.x, spot.y);
    const danger = unit.healer ? 0 : exposure(state, unit, spot, foes);
    const score = -nearest * 2 + cover.def + cover.avoid / 20 - spot.cost * 0.05 - danger * 0.5;
    if (score > bestScore) { bestScore = score; bestSpot = spot; }
  }
  return { x: bestSpot.x, y: bestSpot.y, target: null, score: bestScore };
}

// Rough incoming damage if the unit ends its move on `spot`: every foe that
// could reach the tile next phase contributes its expected strike.
function exposure(state, unit, spot, foes) {
  let total = 0;
  for (const foe of foes) {
    if (foe.healer) continue;
    const d = Math.abs(foe.x - spot.x) + Math.abs(foe.y - spot.y);
    if (d > foe.mov + foe.range[1]) continue;
    const ghost = { ...unit, x: spot.x, y: spot.y };
    const f = forecast(state, foe, ghost);
    total += (f.dmg * f.hit) / 100;
  }
  return total;
}

// Run one AI unit fully (move + act). Returns animation events.
export function aiAct(state, unit) {
  const plan = planUnit(state, unit);
  const events = [];
  if (plan.x !== unit.x || plan.y !== unit.y) {
    events.push({ type: "move", unit, from: { x: unit.x, y: unit.y }, to: { x: plan.x, y: plan.y } });
    moveUnit(state, unit, plan.x, plan.y);
  }
  if (plan.target && plan.target.alive) events.push(...performAction(state, unit, plan.target));
  else waitUnit(unit);
  return events;
}

// The whole enemy phase, synchronously. The UI paces aiAct itself for
// animation; tests and screenshot staging use this.
export function startEnemyPhase(state) {
  state.phase = "enemy";
  beginPhase(state, "enemy");
}

export function runEnemyPhase(state) {
  const events = [];
  startEnemyPhase(state);
  for (const foe of living(state, "enemy")) {
    if (state.screen !== "battle") break;
    if (foe.alive && !foe.acted) events.push(...aiAct(state, foe));
  }
  if (state.screen === "battle") endTurn(state);
  return events;
}

export function endPlayerPhase(state) {
  living(state, "player").forEach((u) => { u.acted = true; });
}

export function endTurn(state) {
  state.totalTurns++;
  state.turn++;
  state.phase = "player";
  beginPhase(state, "player");
  living(state, "enemy").forEach((u) => { u.acted = false; });
  state.log.push(`— Turn ${state.turn}: your move. —`);
}

// Campaign rating for the victory / defeat screens.
export function rating(state) {
  const survivors = living(state, "player").length;
  if (state.screen !== "victory") return "—";
  const score = survivors * 10 - state.totalTurns;
  if (score >= 45) return "S";
  if (score >= 32) return "A";
  if (score >= 20) return "B";
  return "C";
}

export { BOONS, CHAPTERS };
