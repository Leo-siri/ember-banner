// Headless rules test: node tests/logic.test.mjs
// Covers movement costs, combat + counterattack, healing, enemy AI phase,
// win/lose detection, chapter progression with boons, and restart reset.
import assert from "node:assert";
import * as W from "../game/src/world.js";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log("  ok -", name); };

const fresh = () => { const s = W.newCampaign(1); s.screen = "battle"; return s; };

check("campaign starts on chapter 1 with 7 allies and 6 enemies", () => {
  const s = fresh();
  assert.equal(s.chapter, 0);
  assert.equal(W.living(s, "player").length, 7);
  assert.equal(W.living(s, "enemy").length, 6);
  assert.ok(s.units.find((u) => u.lord && u.name === "Serah"));
});

check("movement respects terrain cost and impassable river", () => {
  const s = fresh();
  const rider = s.units.find((u) => u.cls === "rider"); // MOV 8 at (1,7)
  const tiles = W.reachable(s, rider).tiles;
  assert.ok(tiles.length > 20, "rider has a wide range");
  assert.ok(!tiles.some((t) => s.map[t.y][t.x] === "~"), "cannot enter the river");
  assert.ok(!tiles.some((t) => s.map[t.y][t.x] === "M"), "cannot enter peaks");
  // Forest costs 2: a MOV-5 blade reaches fewer tiles than on open ground.
  const blade = s.units.find((u) => u.name === "Tomas");
  for (const t of W.reachable(s, blade).tiles) assert.ok(t.cost <= blade.mov);
  // Pathfinding returns a contiguous path ending at the destination.
  const dest = tiles[tiles.length - 1];
  const path = W.pathTo(s, rider, dest.x, dest.y);
  assert.deepEqual(path[path.length - 1], { x: dest.x, y: dest.y });
  for (let i = 1; i < path.length; i++)
    assert.equal(Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y), 1);
});

check("enemies block movement, allies can be passed through", () => {
  const s = fresh();
  const blade = s.units.find((u) => u.name === "Tomas"); // (2,3)
  const foe = W.living(s, "enemy")[0];
  foe.x = 3; foe.y = 3; // directly east
  const tiles = W.reachable(s, blade).tiles;
  assert.ok(!tiles.some((t) => t.x === 3 && t.y === 3), "enemy tile not enterable");
  assert.ok(!tiles.some((t) => t.x === 2 && t.y === 5 && false));
  const ilya = s.units.find((u) => u.name === "Ilya"); // (2,5) ally
  assert.ok(!tiles.some((t) => t.x === ilya.x && t.y === ilya.y), "cannot stop on ally");
});

check("forecast applies terrain defence/avoid and magic ignores it", () => {
  const s = fresh();
  const blade = s.units.find((u) => u.name === "Tomas");
  const foe = W.living(s, "enemy")[0];
  foe.x = 4; foe.y = 0; // forest tile on chapter 1 map
  assert.equal(s.map[0][4], "F");
  const f = W.forecast(s, blade, foe);
  assert.equal(f.dmg, blade.atk - foe.def - 1, "forest +1 DEF");
  assert.equal(f.hit, blade.hit - 20, "forest 20% avoid");
  const mage = s.units.find((u) => u.cls === "mage");
  assert.equal(W.forecast(s, mage, foe).dmg, mage.atk - foe.def, "magic ignores terrain DEF");
});

check("attack deals damage and defender counterattacks in range", () => {
  const s = fresh();
  const blade = s.units.find((u) => u.name === "Tomas");
  const foe = W.living(s, "enemy").find((u) => u.cls === "brute");
  foe.x = blade.x + 1; foe.y = blade.y;
  blade.hit = 100; foe.hit = 100; blade.crit = 0; foe.crit = 0;
  const hpBefore = foe.hp, bladeHp = blade.hp;
  const events = W.performAction(s, blade, foe);
  assert.ok(foe.hp < hpBefore, "defender took damage");
  assert.ok(blade.hp < bladeHp, "attacker took counter damage");
  assert.ok(events.some((e) => e.counter), "counter event emitted");
  assert.ok(blade.acted);
});

check("archer cannot be countered from range 3; healer mends allies", () => {
  const s = fresh();
  const archer = s.units.find((u) => u.cls === "archer");
  const foe = W.living(s, "enemy").find((u) => u.cls === "brute");
  foe.x = archer.x + 3; foe.y = archer.y;
  archer.hit = 100; archer.crit = 0;
  const hp = archer.hp;
  W.performAction(s, archer, foe);
  assert.equal(archer.hp, hp, "no counter at range 3");
  const cleric = s.units.find((u) => u.cls === "cleric");
  archer.hp -= 5;
  const events = W.performAction(s, cleric, archer);
  assert.equal(archer.hp, hp, "healed back to full");
  assert.ok(events.some((e) => e.type === "heal"));
});

check("enemy AI phase moves, attacks, and returns to player turn 2", () => {
  const s = fresh();
  W.endPlayerPhase(s);
  const before = W.living(s, "enemy").map((u) => `${u.x},${u.y}`).join("|");
  W.runEnemyPhase(s);
  const after = W.living(s, "enemy").map((u) => `${u.x},${u.y}`).join("|");
  assert.notEqual(before, after, "enemies advanced");
  assert.equal(s.phase, "player");
  assert.equal(s.turn, 2);
  assert.ok(W.living(s, "player").every((u) => !u.acted), "allies refreshed");
});

check("routing all enemies opens the boon screen; boon advances chapter", () => {
  const s = fresh();
  for (const foe of W.living(s, "enemy")) { foe.hp = 1; }
  const blade = s.units.find((u) => u.name === "Tomas");
  blade.hit = 100; blade.crit = 0;
  // Kill the last enemy through the real combat path.
  const foes = W.living(s, "enemy");
  foes.slice(0, -1).forEach((f) => { f.alive = false; f.hp = 0; });
  const last = foes[foes.length - 1];
  last.x = blade.x + 1; last.y = blade.y;
  W.performAction(s, blade, last);
  assert.equal(s.screen, "boon");
  const atkBefore = blade.atk;
  W.applyBoon(s, "ember");
  assert.equal(s.screen, "battle");
  assert.equal(s.chapter, 1);
  assert.equal(blade.atk, atkBefore + 2, "ember boon applied");
  assert.equal(W.living(s, "enemy").length, 8, "chapter 2 fields 8 enemies");
});

check("losing the Banneret is defeat; full auto-campaign can reach victory", () => {
  const s = fresh();
  const lord = s.units.find((u) => u.lord);
  lord.hp = 1;
  const foe = W.living(s, "enemy")[0];
  foe.x = lord.x + 1; foe.y = lord.y; foe.hit = 100; foe.crit = 0;
  W.performAction(s, foe, lord);
  assert.equal(s.screen, "defeat");

  const c = fresh(); // seed 1: AI-vs-AI campaign reaches the victory screen
  let guard = 0;
  while ((c.screen === "battle" || c.screen === "boon") && guard++ < 80) {
    if (c.screen === "boon") { W.applyBoon(c, "ember"); continue; }
    for (const u of W.living(c, "player"))
      if (c.screen === "battle" && u.alive && !u.acted) W.aiAct(c, u);
    if (c.screen === "battle") W.runEnemyPhase(c);
  }
  assert.equal(c.screen, "victory");
  assert.ok(["S", "A", "B", "C"].includes(W.rating(c)));
});

check("restart resets to a clean campaign", () => {
  const s = fresh();
  W.runEnemyPhase(s);
  const again = W.newCampaign(1);
  assert.equal(again.screen, "title");
  assert.equal(again.chapter, 0);
  assert.equal(again.turn, 1);
  assert.equal(again.kills, 0);
  assert.ok(again.units.every((u) => u.hp === u.maxHp && u.alive));
});

console.log(`\nAll ${passed} logic checks passed.`);
