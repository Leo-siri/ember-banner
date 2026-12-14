// Ember Banner — canvas rendering. Draws whatever view-state main.js hands
// it; contains no game rules. Logical resolution is 1280x800, scaled to fit.

import { BOARD_W, BOARD_H, TERRAIN, CLASSES, CHAPTERS, BOONS, CONTROLS } from "./config.js";
import { terrainAt, living, forecast, rating } from "./world.js";
import { tileHash } from "./random.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 92;
const PANEL_X = 944;

export const tileCenter = (x, y) => ({
  x: BOARD_X + x * TILE + TILE / 2,
  y: BOARD_Y + y * TILE + TILE / 2,
});
export const pixelToTile = (px, py) => {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H ? { x, y } : null;
};

// Clickable rectangles, shared with input handling in main.js.
export const endPhaseRect = { x: PANEL_X + 16, y: 676, w: 280, h: 48 };
export const startRect = { x: 440, y: 596, w: 400, h: 64 };
export const restartRect = { x: 440, y: 620, w: 400, h: 60 };
export const boonRects = BOONS.map((_, i) => ({ x: 150 + i * 340, y: 330, w: 300, h: 220 }));

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 16, color = "#f3e9d2", bold = false, align = "left", font = FONT } = {}) {
  ctx.font = `${bold ? "700 " : ""}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, lineH, opts) {
  const words = str.split(" ");
  const tx = opts?.align === "center" ? x + maxW / 2 : x;
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    ctx.font = `${opts?.bold ? "700 " : ""}${opts?.size || 16}px ${FONT}`;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, tx, yy, opts); line = word; yy += lineH;
    } else line = test;
  }
  if (line) text(ctx, line, tx, yy, opts);
  return yy;
}

// --- terrain ---------------------------------------------------------------
const GROUND = {
  ".": ["#7da95c", "#749e54"], "=": ["#c9b083", "#bfa678"],
  "F": ["#5d8a4a", "#557f43"], "H": ["#a8a06b", "#9c945f"],
  "M": ["#8d8d99", "#82828f"], "~": ["#3f7fbf", "#3974b2"],
  "G": ["#9a8f7d", "#8f8471"],
};

function drawTile(ctx, state, x, y, time) {
  const ch = state.map[y][x];
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  ctx.fillStyle = GROUND[ch][(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  const h1 = tileHash(x, y, 1), h2 = tileHash(x, y, 2), h3 = tileHash(x, y, 3);

  if (ch === "." || ch === "F") { // grass flecks
    ctx.strokeStyle = "rgba(46,84,32,0.5)"; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 8 + tileHash(x, y, 10 + i) * 48;
      const gy = py + 14 + tileHash(x, y, 20 + i) * 40;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 7); ctx.stroke();
    }
  }
  if (ch === "F") { // pine trees
    for (const [ox, oy, s] of [[18, 40, 1], [42, 34, 0.8], [30, 52, 0.65]]) {
      const cx = px + ox + (h1 - 0.5) * 6, base = py + oy;
      ctx.fillStyle = "#5b4128";
      ctx.fillRect(cx - 2.5 * s, base - 6 * s, 5 * s, 8 * s);
      for (let i = 0; i < 3; i++) {
        const w = (26 - i * 6) * s, ty = base - 6 * s - i * 11 * s;
        ctx.fillStyle = ["#2e5d33", "#35703c", "#3f8347"][i];
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, ty); ctx.lineTo(cx + w / 2, ty); ctx.lineTo(cx, ty - 16 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  if (ch === "H") { // highland contour arcs
    ctx.strokeStyle = "rgba(110,96,52,0.75)"; ctx.lineWidth = 3;
    for (const r of [12, 21]) {
      ctx.beginPath();
      ctx.arc(px + 32, py + 46, r, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(90,78,40,0.8)";
    ctx.beginPath(); ctx.arc(px + 32, py + 30, 3.5, 0, 7); ctx.fill();
  }
  if (ch === "M") { // peaks
    for (const [ox, s] of [[22, 1], [44, 0.75]]) {
      const cx = px + ox, base = py + 56;
      ctx.fillStyle = "#6f6f7c";
      ctx.beginPath();
      ctx.moveTo(cx - 20 * s, base); ctx.lineTo(cx, base - 42 * s); ctx.lineTo(cx + 20 * s, base);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#eef2f5";
      ctx.beginPath();
      ctx.moveTo(cx - 7 * s, base - 27 * s); ctx.lineTo(cx, base - 42 * s); ctx.lineTo(cx + 7 * s, base - 27 * s);
      ctx.lineTo(cx + 2 * s, base - 31 * s); ctx.lineTo(cx - 2 * s, base - 29 * s);
      ctx.closePath(); ctx.fill();
    }
  }
  if (ch === "~") { // river waves, gently animated
    ctx.strokeStyle = "rgba(220,240,255,0.65)"; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 16;
      const off = Math.sin(time / 700 + x * 1.3 + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(px + 8 + off, wy);
      ctx.quadraticCurveTo(px + 22 + off, wy - 5, px + 36 + off, wy);
      ctx.quadraticCurveTo(px + 46 + off, wy + 4, px + 56 + off, wy);
      ctx.stroke();
    }
  }
  if (ch === "=") { // road ruts
    ctx.fillStyle = "rgba(120,95,55,0.35)";
    ctx.fillRect(px, py + 14, TILE, 4);
    ctx.fillRect(px, py + 46, TILE, 4);
  }
  if (ch === "G") { // gatehouse stone + battlements
    ctx.strokeStyle = "rgba(70,62,48,0.55)"; ctx.lineWidth = 2;
    ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
    ctx.fillStyle = "#7d7260";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 15, py + 4, 9, 9);
    ctx.fillStyle = "#4c4436";
    rr(ctx, px + 24, py + 30, 16, 26, 7); ctx.fill();
    text(ctx, "✚", px + 32, py + 22, { size: 13, color: "#ffe9a8", align: "center", bold: true });
  }
  ctx.strokeStyle = "rgba(30,40,25,0.22)"; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  void h2; void h3;
}

// --- units -----------------------------------------------------------------
function drawUnit(ctx, unit, pos, view) {
  const { x: cx, y: cy } = pos;
  const ally = unit.side === "player";
  const dim = ally && unit.acted && view.state.phase === "player";
  ctx.save();
  if (dim) ctx.globalAlpha = 0.45;

  // shadow + token body
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 19, 6, 0, 0, 7); ctx.fill();
  const grad = ctx.createRadialGradient(cx - 7, cy - 9, 4, cx, cy, 24);
  if (ally) { grad.addColorStop(0, "#5b8fe0"); grad.addColorStop(1, "#274b8f"); }
  else { grad.addColorStop(0, "#e0654f"); grad.addColorStop(1, "#8c2b1e"); }
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 7); ctx.fill();
  ctx.lineWidth = unit.boss || unit.lord ? 3.5 : 2.5;
  ctx.strokeStyle = unit.lord ? "#ffd75e" : unit.boss ? "#2b2b2b" : ally ? "#cfe2ff" : "#ffd2c4";
  ctx.stroke();

  text(ctx, CLASSES[unit.cls].glyph, cx, cy + 1, {
    size: 24, color: "#ffffff", align: "center", bold: true,
  });
  if (unit.lord) text(ctx, "♛", cx + 15, cy - 17, { size: 16, color: "#ffd75e", align: "center", bold: true });
  if (unit.boss) text(ctx, "☠", cx + 15, cy - 17, { size: 15, color: "#1c1c1c", align: "center", bold: true });

  // HP bar
  const w = 38, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  rr(ctx, cx - w / 2, cy + 23, w, 6, 3); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? "#57d95e" : frac > 0.25 ? "#f2c94c" : "#eb5757";
  if (frac > 0) { rr(ctx, cx - w / 2 + 1, cy + 24, (w - 2) * frac, 4, 2); ctx.fill(); }
  ctx.restore();
}

// --- battle screen ---------------------------------------------------------
function drawBattle(ctx, view, time) {
  const { state } = view;
  // backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, "#1d2436"); bg.addColorStop(1, "#141a29");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // header
  text(ctx, "⚑ EMBER BANNER", 24, 30, { size: 26, bold: true, color: "#ffd75e", font: SERIF });
  text(ctx, CHAPTERS[state.chapter].title, 24, 62, { size: 17, color: "#cdbf9e" });
  const phaseLabel = state.phase === "player" ? "YOUR PHASE" : "ENEMY PHASE";
  text(ctx, `Turn ${state.turn}  ·  ${phaseLabel}`, BOARD_X + BOARD_W * TILE, 30, {
    size: 22, bold: true, align: "right",
    color: state.phase === "player" ? "#8fd0ff" : "#ff9a86",
  });
  text(ctx,
    `Allies ${living(state, "player").length}   ·   Enemies ${living(state, "enemy").length}   ·   Rout the enemy — if Serah falls, all is lost`,
    BOARD_X + BOARD_W * TILE, 62, { size: 15, align: "right", color: "#aeb8cc" });

  // board frame + terrain
  ctx.fillStyle = "#0d1119";
  rr(ctx, BOARD_X - 6, BOARD_Y - 6, BOARD_W * TILE + 12, BOARD_H * TILE + 12, 10); ctx.fill();
  for (let y = 0; y < BOARD_H; y++)
    for (let x = 0; x < BOARD_W; x++) drawTile(ctx, state, x, y, time);

  // movement range (blue) and strike range from the hovered destination (red)
  if (view.moveTiles) {
    for (const t of view.moveTiles) {
      ctx.fillStyle = "rgba(64,140,255,0.38)";
      ctx.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (view.strikeTiles) {
    for (const t of view.strikeTiles) {
      ctx.fillStyle = "rgba(255,70,50,0.16)";
      ctx.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(255,80,55,0.75)"; ctx.lineWidth = 2;
      ctx.strokeRect(BOARD_X + t.x * TILE + 5, BOARD_Y + t.y * TILE + 5, TILE - 10, TILE - 10);
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]); ctx.lineCap = "round";
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }

  // target rings
  for (const t of view.targets || []) {
    const c = tileCenter(t.x, t.y);
    const pulse = 24 + Math.sin(time / 180) * 2.5;
    ctx.strokeStyle = t.side === "enemy" ? "#ff4b33" : "#57d95e";
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(c.x, c.y, pulse, 0, 7); ctx.stroke();
  }

  // cursor + selection
  if (view.cursor) {
    const { x, y } = view.cursor;
    ctx.strokeStyle = "#ffe45e"; ctx.lineWidth = 3;
    ctx.strokeRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (view.selected) {
    const c = tileCenter(view.selected.x, view.selected.y);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.x, c.y, 26 + Math.sin(time / 200) * 1.5, 0, 7); ctx.stroke();
  }

  // units (display positions allow slide animation)
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const pos = view.displayPos?.get(unit.id) || tileCenter(unit.x, unit.y);
    drawUnit(ctx, unit, pos, view);
  }

  // damage floaters
  for (const f of view.floaters || []) {
    const c = tileCenter(f.x, f.y);
    const rise = (1 - f.t) * 44;
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.t * 2.2);
    text(ctx, f.text, c.x, c.y - 30 - rise, {
      size: f.big ? 30 : 23, bold: true, align: "center", color: f.color,
    });
    ctx.restore();
  }

  // last log line under the board
  const last = state.log[state.log.length - 1] || "";
  text(ctx, last, BOARD_X, BOARD_Y + BOARD_H * TILE + 34, { size: 16, color: "#d8cfae" });

  drawPanel(ctx, view, time);
}

function drawPanel(ctx, view, time) {
  const { state } = view;
  ctx.fillStyle = "#232c42";
  rr(ctx, PANEL_X, BOARD_Y - 6, 312, BOARD_H * TILE + 12, 10); ctx.fill();
  ctx.strokeStyle = "#3c4a6b"; ctx.lineWidth = 2;
  rr(ctx, PANEL_X, BOARD_Y - 6, 312, BOARD_H * TILE + 12, 10); ctx.stroke();
  const px = PANEL_X + 16;
  let y = BOARD_Y + 18;

  // turn order strip: allies then enemies, acted units dimmed
  text(ctx, "TURN ORDER", px, y, { size: 13, bold: true, color: "#93a5c9" }); y += 26;
  const order = [
    ...state.units.filter((u) => u.side === "player"),
    ...state.units.filter((u) => u.side === "enemy"),
  ];
  order.forEach((u, i) => {
    const cx = px + 14 + (i % 8) * 36;
    const cy = y + Math.floor(i / 8) * 38;
    ctx.save();
    if (!u.alive) ctx.globalAlpha = 0.18;
    else if (u.acted) ctx.globalAlpha = 0.4;
    ctx.fillStyle = u.side === "player" ? "#2c5db0" : "#b03a28";
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 7); ctx.fill();
    ctx.strokeStyle = u.lord || u.boss ? "#ffd75e" : "rgba(255,255,255,0.5)";
    ctx.lineWidth = u.lord || u.boss ? 2.5 : 1.5;
    ctx.stroke();
    text(ctx, CLASSES[u.cls].glyph, cx, cy + 1, { size: 15, color: "#fff", align: "center", bold: true });
    ctx.restore();
    if (view.selected === u) {
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.stroke();
    }
  });
  y += Math.ceil(order.length / 8) * 38 + 12;

  // inspected / selected unit card
  const focus = view.focus;
  text(ctx, focus ? "UNIT" : "INSPECT", px, y, { size: 13, bold: true, color: "#93a5c9" }); y += 24;
  if (focus) {
    const c = CLASSES[focus.cls];
    text(ctx, `${focus.name}`, px, y, {
      size: 21, bold: true, color: focus.side === "player" ? "#9ec7ff" : "#ffb59e",
    });
    text(ctx, c.name, PANEL_X + 296, y, { size: 15, align: "right", color: "#cdbf9e" });
    y += 28;
    const w = 280, frac = Math.max(0, focus.hp / focus.maxHp);
    ctx.fillStyle = "rgba(0,0,0,0.5)"; rr(ctx, px, y - 6, w, 13, 6); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? "#57d95e" : frac > 0.25 ? "#f2c94c" : "#eb5757";
    if (frac > 0) { rr(ctx, px + 1, y - 5, (w - 2) * frac, 11, 5); ctx.fill(); }
    text(ctx, `HP ${focus.hp}/${focus.maxHp}`, px + w / 2, y + 1, {
      size: 13, bold: true, align: "center", color: "#10141f",
    });
    y += 26;
    const range = focus.range[0] === focus.range[1] ? `${focus.range[0]}` : `${focus.range[0]}–${focus.range[1]}`;
    const stats = focus.healer
      ? `Heal ${focus.atk}   DEF ${focus.def}   MOV ${focus.mov}   RNG ${range}`
      : `ATK ${focus.atk}   DEF ${focus.def}   MOV ${focus.mov}   RNG ${range}`;
    text(ctx, stats, px, y, { size: 16, color: "#f3e9d2" }); y += 22;
    text(ctx, `Hit ${focus.hit}%   Crit ${focus.crit}%${focus.magic ? "   · magic ignores terrain" : ""}`,
      px, y, { size: 14, color: "#aeb8cc" }); y += 22;
    const terr = terrainAt(state, focus.x, focus.y);
    text(ctx, `Standing: ${terr.name}${terr.def ? ` (+${terr.def} DEF` : ""}${terr.avoid ? `, ${terr.avoid}% avoid` : ""}${terr.def ? ")" : ""}`,
      px, y, { size: 14, color: "#aeb8cc" }); y += 26;
  } else {
    y = wrap(ctx, "Hover or click any unit to inspect it. Blue units are yours; red units must fall.",
      px, y, 280, 20, { size: 14, color: "#aeb8cc" }) + 28;
  }

  // combat forecast when a target is hovered
  if (view.forecast) {
    const { attacker, defender } = view.forecast;
    const f = forecast(state, attacker, defender);
    ctx.fillStyle = "rgba(255,90,60,0.14)";
    rr(ctx, px - 6, y - 14, 292, 74, 8); ctx.fill();
    text(ctx, attacker.healer ? `Mend ${defender.name}: +${Math.min(attacker.atk, defender.maxHp - defender.hp)} HP`
      : `${attacker.name} → ${defender.name}: ${f.dmg} dmg · ${f.hit}% hit · ${f.crit}% crit`,
      px, y, { size: 15, bold: true, color: "#ffd9a8" });
    y += 24;
    if (!attacker.healer && defender.alive && !defender.healer) {
      const d = Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y);
      if (d >= defender.range[0] && d <= defender.range[1]) {
        const back = forecast(state, defender, attacker);
        text(ctx, `Counter: ${back.dmg} dmg · ${back.hit}% hit`, px, y, { size: 14, color: "#ff9a86" });
      } else {
        text(ctx, "No counterattack — out of their range.", px, y, { size: 14, color: "#9fd89a" });
      }
    }
    y += 40;
  }

  // recent log
  text(ctx, "BATTLE LOG", px, y, { size: 13, bold: true, color: "#93a5c9" }); y += 22;
  for (const line of state.log.slice(-5)) {
    y = wrap(ctx, line, px, y, 280, 18, { size: 13, color: "#c9d2e4" }) + 19;
    if (y > endPhaseRect.y - 30) break;
  }

  // end phase button
  const active = state.phase === "player" && !view.busy;
  const hover = view.hover && view.hover.x >= endPhaseRect.x && view.hover.x <= endPhaseRect.x + endPhaseRect.w
    && view.hover.y >= endPhaseRect.y && view.hover.y <= endPhaseRect.y + endPhaseRect.h;
  ctx.fillStyle = active ? (hover ? "#e8a33d" : "#c9822e") : "#4a4234";
  rr(ctx, endPhaseRect.x, endPhaseRect.y, endPhaseRect.w, endPhaseRect.h, 10); ctx.fill();
  text(ctx, state.phase === "player" ? "End Phase  (E)" : "Enemy phase…",
    endPhaseRect.x + endPhaseRect.w / 2, endPhaseRect.y + endPhaseRect.h / 2,
    { size: 19, bold: true, align: "center", color: active ? "#241a08" : "#9a8f74" });
  void time;
}

// --- title / boon / end screens --------------------------------------------
function emberBackdrop(ctx, time, bannerTop = 118) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, "#191426"); bg.addColorStop(0.6, "#241a2e"); bg.addColorStop(1, "#331d1a");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // drifting embers (deterministic positions, animated rise)
  for (let i = 0; i < 70; i++) {
    const hx = tileHash(i, 7, 1), hy = tileHash(i, 7, 2), hs = tileHash(i, 7, 3);
    const x = hx * VIEW_W + Math.sin(time / 900 + i) * 14;
    const y = VIEW_H - ((hy * VIEW_H + time / (14 + hs * 22)) % (VIEW_H + 40));
    ctx.fillStyle = `rgba(255,${140 + Math.floor(hs * 80)},60,${0.25 + hs * 0.55})`;
    ctx.beginPath(); ctx.arc(x, y, 1.4 + hs * 2.6, 0, 7); ctx.fill();
  }
  // the banner itself: pole + waving cloth with an ember sigil
  const bx = 640, top = bannerTop;
  ctx.strokeStyle = "#6b5636"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(bx - 190, top - 26); ctx.lineTo(bx - 190, top + 190); ctx.stroke();
  ctx.fillStyle = "#ffd75e";
  ctx.beginPath(); ctx.arc(bx - 190, top - 32, 8, 0, 7); ctx.fill();
  const wave = Math.sin(time / 480) * 7;
  ctx.beginPath();
  ctx.moveTo(bx - 186, top - 18);
  ctx.quadraticCurveTo(bx - 60, top - 30 + wave, bx + 150, top - 6 + wave);
  ctx.lineTo(bx + 118, top + 52 + wave);
  ctx.lineTo(bx + 150, top + 112 + wave);
  ctx.quadraticCurveTo(bx - 60, top + 92 - wave, bx - 186, top + 104);
  ctx.closePath();
  const cloth = ctx.createLinearGradient(bx - 186, top, bx + 150, top + 110);
  cloth.addColorStop(0, "#8c2b1e"); cloth.addColorStop(1, "#c1442a");
  ctx.fillStyle = cloth; ctx.fill();
  ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, "✦", bx - 30, top + 46 + wave / 2, { size: 64, bold: true, align: "center", color: "#ffd75e" });
}

function drawTitle(ctx, view, time) {
  emberBackdrop(ctx, time);
  text(ctx, "EMBER BANNER", 640, 356, { size: 76, bold: true, align: "center", color: "#ffd75e", font: SERIF });
  text(ctx, "A turn-based tactics campaign in three chapters", 640, 406,
    { size: 21, align: "center", color: "#e8dcc0" });
  wrap(ctx,
    "Lead Serah's company across the ford, through the pinewood ambush, and against Varg the Warlord. " +
    "Use forests for cover, highlands for accuracy, and the gatehouse to mend — and never let the banner fall.",
    290, 442, 700, 24, { size: 16, color: "#c9bfa5", align: "center" });

  // class legend
  const legend = ["banner", "blade", "archer", "rider", "mage", "cleric"];
  legend.forEach((cls, i) => {
    const cx = 340 + i * 120, cy = 520;
    ctx.fillStyle = "#2c5db0";
    ctx.beginPath(); ctx.arc(cx, cy, 19, 0, 7); ctx.fill();
    ctx.strokeStyle = cls === "banner" ? "#ffd75e" : "#cfe2ff"; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, CLASSES[cls].glyph, cx, cy + 1, { size: 21, bold: true, align: "center", color: "#fff" });
    text(ctx, CLASSES[cls].name, cx, cy + 34, { size: 13, align: "center", color: "#d8cfae" });
  });

  const hover = view.hover && view.hover.x >= startRect.x && view.hover.x <= startRect.x + startRect.w
    && view.hover.y >= startRect.y && view.hover.y <= startRect.y + startRect.h;
  ctx.fillStyle = hover ? "#e8a33d" : "#c9822e";
  rr(ctx, startRect.x, startRect.y, startRect.w, startRect.h, 12); ctx.fill();
  text(ctx, "▶  Begin the Campaign", 640, startRect.y + 32, {
    size: 26, bold: true, align: "center", color: "#241a08",
  });
  CONTROLS.forEach((line, i) =>
    text(ctx, line, 640, 700 + i * 24, { size: 15, align: "center", color: "#a99e83" }));
}

function drawBoon(ctx, view, time) {
  emberBackdrop(ctx, time);
  const { state } = view;
  text(ctx, "The field is yours", 640, 210, { size: 52, bold: true, align: "center", color: "#ffd75e", font: SERIF });
  text(ctx, `${CHAPTERS[state.chapter].title} — won in ${state.turn} turns. ` +
    `${living(state, "player").length} of the company still stand.`,
    640, 258, { size: 19, align: "center", color: "#e8dcc0" });
  text(ctx, "The company rests. Choose one boon before marching on:", 640, 292,
    { size: 17, align: "center", color: "#c9bfa5" });
  BOONS.forEach((boon, i) => {
    const r = boonRects[i];
    const hover = view.hover && view.hover.x >= r.x && view.hover.x <= r.x + r.w
      && view.hover.y >= r.y && view.hover.y <= r.y + r.h;
    ctx.fillStyle = hover ? "#3a2c3f" : "#2a2133";
    rr(ctx, r.x, r.y, r.w, r.h, 14); ctx.fill();
    ctx.strokeStyle = hover ? "#ffd75e" : "#7a6238"; ctx.lineWidth = hover ? 3 : 2;
    rr(ctx, r.x, r.y, r.w, r.h, 14); ctx.stroke();
    text(ctx, ["✦", "✚", "♞"][i], r.x + r.w / 2, r.y + 52, {
      size: 44, bold: true, align: "center", color: "#ffb84d",
    });
    text(ctx, boon.name, r.x + r.w / 2, r.y + 104, {
      size: 23, bold: true, align: "center", color: "#ffd75e", font: SERIF,
    });
    wrap(ctx, boon.text, r.x + 26, r.y + 142, r.w - 52, 22, { size: 15, color: "#d8cfae", align: "center" });
    text(ctx, `Press ${i + 1}`, r.x + r.w / 2, r.y + r.h - 24, {
      size: 13, align: "center", color: "#8d8271",
    });
  });
  text(ctx, `Next: ${CHAPTERS[state.chapter + 1].title}`, 640, 610,
    { size: 18, align: "center", color: "#a99e83" });
}

function drawEnd(ctx, view, time) {
  emberBackdrop(ctx, time, 64);
  const { state } = view;
  const won = state.screen === "victory";
  text(ctx, won ? "VICTORY" : "DEFEAT", 640, 262, {
    size: 84, bold: true, align: "center", font: SERIF,
    color: won ? "#ffd75e" : "#ff8a75",
  });
  text(ctx, won
    ? "Varg is broken, the gate is yours, and the ember banner flies again."
    : "The banner falls, and the company scatters into the ash.",
    640, 318, { size: 20, align: "center", color: "#e8dcc0" });

  const survivors = living(state, "player");
  const rows = [
    ["Chapters cleared", won ? "3 / 3" : `${state.chapter} / 3`],
    ["Total turns", `${state.totalTurns + state.turn}`],
    ["Enemies routed", `${state.kills}`],
    ["Allies fallen", `${state.losses}`],
    ["Company standing", `${survivors.length} / 7`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 386 + i * 40;
    text(ctx, label, 480, y, { size: 19, color: "#c9bfa5" });
    text(ctx, value, 800, y, { size: 19, bold: true, align: "right", color: "#f3e9d2" });
  });
  if (won) {
    text(ctx, `Campaign rating:  ${rating(state)}`, 640, 596, {
      size: 30, bold: true, align: "center", color: "#ffd75e", font: SERIF,
    });
  }
  const hover = view.hover && view.hover.x >= restartRect.x && view.hover.x <= restartRect.x + restartRect.w
    && view.hover.y >= restartRect.y && view.hover.y <= restartRect.y + restartRect.h;
  ctx.fillStyle = hover ? "#e8a33d" : "#c9822e";
  rr(ctx, restartRect.x, restartRect.y, restartRect.w, restartRect.h, 12); ctx.fill();
  text(ctx, "↻  Play Again  (R)", 640, restartRect.y + 30, {
    size: 24, bold: true, align: "center", color: "#241a08",
  });
}

export function draw(ctx, view, time) {
  const screen = view.state.screen;
  if (screen === "title") drawTitle(ctx, view, time);
  else if (screen === "boon") drawBoon(ctx, view, time);
  else if (screen === "victory" || screen === "defeat") drawEnd(ctx, view, time);
  else drawBattle(ctx, view, time);
}
