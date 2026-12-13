// Playable characters: 4 men and 4 women. Two are free (one of each), the rest are bought with coins.
// Names are translated in i18n.js (char.<id>). Every id here must also be listed in firestore.rules.

export const CHARACTERS = [
  { id: "dan", price: 0, skin: "#ffd0a6", hair: "#5a3825", hairStyle: "short", shirt: "#ff7a18", pants: "#2b2b44", headband: "#e8505b" },
  { id: "maya", price: 0, skin: "#f1c27d", hair: "#2b1b10", hairStyle: "ponytail", shirt: "#2fb5a3", pants: "#2b2b44", headband: "#ffd23f" },
  { id: "yael", price: 80, skin: "#ffdbb5", hair: "#c9772f", hairStyle: "long", shirt: "#8e5bd6", pants: "#3a2a5c" },
  { id: "omer", price: 120, skin: "#c68642", hair: "#1a1a1a", hairStyle: "cap", hat: "#2f8f4e", shirt: "#f2f2f2", pants: "#2f4f8f", beard: "#1a1a1a" },
  { id: "lior", price: 150, skin: "#8d5524", hair: "#1a1110", hairStyle: "bun", shirt: "#e8505b", pants: "#222222" },
  { id: "avi", price: 200, skin: "#e0ac69", hair: "#a8a8a8", hairStyle: "short", shirt: "#3b6fd8", pants: "#333333", beard: "#a8a8a8", glasses: "#111111" },
  { id: "tamar", price: 300, skin: "#ffd0a6", hair: "#f2c94c", hairStyle: "curly", shirt: "#ffb300", pants: "#5a3d00", glasses: "#7a2e8f" },
  { id: "ben", price: 400, skin: "#5c3a21", hair: "#111111", hairStyle: "curly", shirt: "#ff4fa3", pants: "#1f2a44", headband: "#ffffff" },
];

export const FREE_CHARACTERS = CHARACTERS.filter((c) => c.price === 0).map((c) => c.id);
export const DEFAULT_CHARACTER = "dan";

export function getCharacter(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

/**
 * Draw a character facing right inside box b = {x, y, w, h}.
 * pose: { sliding: boolean, anim: number (running phase), airborne: boolean }
 */
export function drawCharacter(ctx, ch, b, pose = {}) {
  ctx.save();
  ctx.lineCap = "round";
  if (pose.sliding) {
    // Low, stretched pose: body flat, head in front.
    ctx.fillStyle = ch.pants;
    roundRect(ctx, b.x, b.y + b.h - 10, b.w - 18, 9, 4);
    ctx.fillStyle = ch.shirt;
    roundRect(ctx, b.x + 8, b.y + 6, b.w - 24, b.h - 12, 7);
    drawHead(ctx, ch, b.x + b.w - 10, b.y + 10, pose);
  } else {
    const swing = pose.airborne ? 6 : Math.sin(pose.anim || 0) * 9;
    const cx = b.x + b.w / 2;
    // Legs
    ctx.strokeStyle = ch.pants;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, b.y + b.h - 16);
    ctx.lineTo(cx + swing, b.y + b.h - 2);
    ctx.moveTo(cx, b.y + b.h - 16);
    ctx.lineTo(cx - swing, b.y + b.h - 2);
    ctx.stroke();
    // Body
    ctx.fillStyle = ch.shirt;
    roundRect(ctx, b.x + 4, b.y + 16, b.w - 8, b.h - 30, 8);
    // Arm (swings opposite the legs)
    ctx.strokeStyle = ch.skin;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, b.y + 21);
    ctx.lineTo(cx - swing * 0.8, b.y + 32);
    ctx.stroke();
    drawHead(ctx, ch, cx + 2, b.y + 9, pose);
  }
  ctx.restore();
}

function drawHead(ctx, ch, hx, hy, pose) {
  const r = 10;
  const sway = Math.sin((pose.anim || 0) * 0.5) * 2;

  // Hair behind the head
  ctx.fillStyle = ch.hair;
  if (ch.hairStyle === "long") {
    roundRect(ctx, hx - r - 2, hy - 4, 10, 20, 4);
  } else if (ch.hairStyle === "ponytail") {
    ctx.beginPath();
    ctx.ellipse(hx - r - 4, hy - 1 + sway, 5, 8, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (ch.hairStyle === "bun") {
    circle(ctx, hx - 5, hy - r - 2, 5);
  }

  // Face
  ctx.fillStyle = ch.skin;
  circle(ctx, hx, hy, r);

  // Hair on top
  ctx.fillStyle = ch.hair;
  if (ch.hairStyle === "curly") {
    for (const [dx, dy] of [[-8, -4], [-5, -9], [0, -11], [5, -9], [-10, 1]]) circle(ctx, hx + dx, hy + dy, 4.5);
  } else if (ch.hairStyle === "cap") {
    ctx.fillStyle = ch.hat;
    ctx.beginPath();
    ctx.arc(hx, hy - 1, r + 1, Math.PI, Math.PI * 2);
    ctx.fill();
    roundRect(ctx, hx + 2, hy - 3, 14, 4, 2); // visor
  } else {
    ctx.beginPath();
    ctx.arc(hx, hy - 1, r + 1, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    roundRect(ctx, hx - r - 1, hy - 4, 6, 8, 3); // side / back of the head
  }

  // Eye
  ctx.fillStyle = "#1d1d1f";
  circle(ctx, hx + 5, hy - 1, 1.6);

  if (ch.beard) {
    ctx.fillStyle = ch.beard;
    // Along the jaw: the bottom slice of the face, cut by a straight line.
    ctx.beginPath();
    ctx.arc(hx + 1, hy, r + 0.5, Math.PI * 0.05, Math.PI * 0.8);
    ctx.closePath();
    ctx.fill();
  }
  if (ch.glasses) {
    ctx.strokeStyle = ch.glasses;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(hx + 2, hy - 3.5, 6, 4.5);
    ctx.beginPath();
    ctx.moveTo(hx + 2, hy - 2);
    ctx.lineTo(hx - 4, hy - 3);
    ctx.stroke();
  }
  if (ch.headband) {
    ctx.fillStyle = ch.headband;
    ctx.fillRect(hx - r + 1, hy - 7, 2 * r - 2, 3.5);
  }
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Draw a still preview of a character on a small canvas (shop, menu). */
export function drawPreview(canvas, ch) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 56;
  const cssH = canvas.clientHeight || 72;
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  const ctx = canvas.getContext("2d");
  const scale = Math.min(cssW / 46, cssH / 66) * dpr;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, 100, 100);
  drawCharacter(ctx, ch, { x: 6, y: 10, w: 34, h: 52 }, { anim: 1.2 });
}
