// Ember Banner — DOM input translated into logical 1280x800 coordinates.
// main.js owns what clicks and keys mean; this file only reports them.

import { VIEW_W, VIEW_H } from "./render.js";

export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = Math.round(VIEW_W * scale * dpr);
  canvas.height = Math.round(VIEW_H * scale * dpr);
  return { scale: scale * dpr, cssScale: scale };
}

export function attachInput(canvas, { onPointer, onHover, onKey }) {
  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    // The canvas fills the window; the game view is letterboxed inside it.
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    const ox = (rect.width - VIEW_W * scale) / 2;
    const oy = (rect.height - VIEW_H * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  };
  canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); onPointer(toLogical(e)); });
  canvas.addEventListener("pointermove", (e) => onHover(toLogical(e)));
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab", " "].includes(e.key))
      e.preventDefault();
    onKey(e.key);
  });
}
