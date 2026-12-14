// Screenshot staging (?shot=start|play|deep|end). Every scene is a real
// game state reached by playing the actual rules with the built-in AI —
// nothing is faked for the camera.

import * as W from "./world.js";

function autoRound(state, collect) {
  for (const unit of W.living(state, "player")) {
    if (state.screen !== "battle") break;
    if (unit.alive && !unit.acted) {
      const events = W.aiAct(state, unit);
      if (collect) collect.push(...events);
    }
  }
  if (state.screen === "battle") {
    const events = W.runEnemyPhase(state);
    if (collect) collect.push(...events);
  }
  if (state.screen === "boon") W.applyBoon(state, "ember");
}

function eventsToFloaters(events) {
  return events
    .filter((e) => ["hit", "crit", "miss", "heal", "death"].includes(e.type))
    .slice(-3)
    .map((e) => ({
      x: e.unit.x, y: e.unit.y, t: 0.55, big: e.type === "crit" || e.type === "death",
      text: e.type === "miss" ? "MISS"
        : e.type === "death" ? "☠"
        : e.type === "heal" ? `+${e.dmg}`
        : `${e.dmg}${e.type === "crit" ? "!" : ""}`,
      color: e.type === "heal" ? "#7be382" : e.type === "miss" ? "#cfd8e6"
        : e.unit.side === "player" ? "#ff8a75" : "#ffe45e",
    }));
}

// Returns view overrides (selection, cursor, floaters) for main.js.
export function stageShot(state, name) {
  if (name === "start") {
    state.screen = "title";
    return {};
  }
  state.screen = "battle";

  if (name === "play") {
    // One real round, then select the Longbow with a destination hovered so
    // both her movement range (blue) and strike range (red) are on show.
    autoRound(state);
    const archer = state.units.find((u) => u.cls === "archer" && u.alive)
      || W.living(state, "player")[0];
    const spots = W.reachable(state, archer).tiles;
    const dest = spots.reduce((a, b) => (b.x > a.x ? b : a), spots[0]);
    return { selected: archer, cursor: { x: dest.x, y: dest.y }, hoverTile: dest };
  }

  if (name === "deep") {
    // Play into Chapter II, stop mid-battle with fresh damage floaters.
    let guard = 0;
    while (state.screen === "battle" && state.chapter < 1 && guard++ < 40) autoRound(state);
    const events = [];
    autoRound(state, events);
    // One more real player action so the floaters are from this very turn.
    const actor = W.living(state, "player").find((u) => !u.acted && !u.healer);
    if (actor && state.screen === "battle") events.push(...W.aiAct(state, actor));
    const selected = W.living(state, "player").find((u) => !u.acted)
      || W.living(state, "player")[0];
    return {
      selected,
      cursor: selected ? { x: selected.x, y: selected.y } : null,
      floaters: eventsToFloaters(events),
    };
  }

  if (name === "end") {
    let guard = 0;
    while ((state.screen === "battle" || state.screen === "boon") && guard++ < 80)
      autoRound(state);
    return {};
  }
  return {};
}
