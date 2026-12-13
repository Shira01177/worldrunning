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

// ---------- color helpers (shared with game.js) ----------
const shadeCache = new Map();

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb color. amt is between -1 and 1. */
export function shade(hex, amt) {
  const key = hex + amt;
  let out = shadeCache.get(key);
  if (out) return out;
  const n = parseInt(hex.slice(1), 16);
  const target = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const mix = (c) => Math.round(c + (target - c) * p);
  out = `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
  shadeCache.set(key, out);
  return out;
}

/** A radial gradient that makes a round shape look like a ball lit from the upper left. */
export function sphereGradient(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, shade(color, 0.35));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.3));
  return g;
}

// ---------- body parts ----------
const OUTLINE = "rgba(0,0,0,0.28)";
const SHOE = "#2b2b33";
const THIGH = 8.5;
const SHIN = 8.5;
const UPPER_ARM = 8;
const FOREARM = 7;

/** A round "tube" through the points: dark edge, base color, and a thin highlight on top. */
function limb(ctx, pts, width, color) {
  const path = (dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + dx, pts[0][1] + dy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + dx, pts[i][1] + dy);
  };
  path(0, 0);
  ctx.strokeStyle = shade(color, -0.4);
  ctx.lineWidth = width + 1.6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  path(-width * 0.15, -width * 0.2);
  ctx.strokeStyle = shade(color, 0.28);
  ctx.lineWidth = width * 0.32;
  ctx.stroke();
}

/** Leg from the hip. a = thigh angle from straight down (positive = forward), k = knee bend. */
function leg(ctx, hx, hy, a, k, color) {
  const kx = hx + Math.sin(a) * THIGH;
  const ky = hy + Math.cos(a) * THIGH;
  const fa = a - k;
  const fx = kx + Math.sin(fa) * SHIN;
  const fy = ky + Math.cos(fa) * SHIN;
  limb(ctx, [[hx, hy], [kx, ky], [fx, fy]], 6.5, color);
  shoe(ctx, fx, fy, fa);
}

function shoe(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-angle * 0.6);
  ctx.fillStyle = SHOE;
  ctx.beginPath();
  ctx.ellipse(2.5, 0.5, 5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(-1.5, 1.6, 8, 1.2); // sole
  ctx.restore();
}

/** Arm from the shoulder. u = upper-arm angle from straight down (positive = forward), e = elbow bend. */
function arm(ctx, sx, sy, u, e, ch, back) {
  const ex = sx + Math.sin(u) * UPPER_ARM;
  const ey = sy + Math.cos(u) * UPPER_ARM;
  const fa = u + e;
  const hx = ex + Math.sin(fa) * FOREARM;
  const hy = ey + Math.cos(fa) * FOREARM;
  const sleeve = back ? shade(ch.shirt, -0.25) : ch.shirt;
  const skin = back ? shade(ch.skin, -0.2) : ch.skin;
  limb(ctx, [[sx, sy], [ex, ey], [hx, hy]], 4.6, skin);
  limb(ctx, [[sx, sy], [sx + (ex - sx) * 0.4, sy + (ey - sy) * 0.4]], 5, sleeve); // short sleeve
  ctx.fillStyle = sphereGradient(ctx, hx, hy, 2.8, skin);
  circle(ctx, hx, hy, 2.8);
}

function torso(ctx, x, y, w, h, ch) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, shade(ch.shirt, -0.3));
  g.addColorStop(0.4, shade(ch.shirt, 0.2));
  g.addColorStop(1, shade(ch.shirt, -0.35));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  // Belt line where the pants start
  ctx.fillStyle = shade(ch.pants, 0.1);
  ctx.beginPath();
  ctx.roundRect(x + 1, y + h - 5, w - 2, 5, [0, 0, 6, 6]);
  ctx.fill();
}

/**
 * Draw a character facing right inside box b = {x, y, w, h}.
 * pose: {
 *   sliding, airborne: booleans
 *   anim: running phase
 *   vy: vertical speed (arms go up while rising)
 *   squash: vertical stretch (1 = normal, <1 squashed, >1 stretched)
 *   idle: seconds, for the standing pose in menus (breathing, blinking)
 *   wave: wave hello (with idle)
 * }
 */
export function drawCharacter(ctx, ch, b, pose = {}) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Squash & stretch around the feet, keeping the volume about the same.
  const sy = pose.squash || 1;
  if (sy !== 1) {
    const fx = b.x + b.w / 2;
    const fy = b.y + b.h;
    ctx.translate(fx, fy);
    ctx.scale(1 + (1 - sy) * 0.7, sy);
    ctx.translate(-fx, -fy);
  }

  if (pose.sliding) drawSliding(ctx, ch, b);
  else drawUpright(ctx, ch, b, pose);
  ctx.restore();
}

function drawUpright(ctx, ch, b, pose) {
  const cx = b.x + b.w / 2;
  const top = b.y;
  const backPants = shade(ch.pants, -0.3);
  let legs; // [[a, k] back, [a, k] front]
  let arms; // [[u, e] back, [u, e] front]
  let bob = 0;
  let lean = 0;

  if (pose.idle !== undefined) {
    const t = pose.idle;
    bob = Math.sin(t * 2.2) * 0.7;
    legs = [[-0.07, 0.04], [0.07, 0.04]];
    const waving = pose.wave && t % 5 < 1.6;
    arms = [[-0.15, 0.35], waving ? [1.95, 0.3 + Math.sin(t * 10) * 0.35] : [0.18, 0.35]];
  } else if (pose.airborne) {
    lean = 0.05;
    legs = [[-0.55, 0.9], [1.05, 1.9]];
    arms = (pose.vy || 0) < 0 ? [[-1.3, 0.5], [2.3, 0.5]] : [[-1.7, 0.3], [1.7, 0.4]];
  } else {
    const ph = (pose.anim || 0) * 1.15;
    const legAt = (p) => [Math.sin(p) * 0.75, 0.25 + Math.max(0, Math.cos(p)) * 1.35];
    legs = [legAt(ph + Math.PI), legAt(ph)];
    arms = [[Math.sin(ph) * 0.95, 1.35], [-Math.sin(ph) * 0.95, 1.35]];
    bob = -(1 - Math.abs(Math.sin(ph))) * 2;
    lean = 0.13;
  }

  const hipY = top + 36 + bob;
  const shoulderX = cx + 1;
  const shoulderY = top + 20;

  // Back leg and back arm first (darker, behind the body)
  leg(ctx, cx - 1, hipY, legs[0][0], legs[0][1], backPants);

  ctx.save();
  // Lean the upper body forward around the hips.
  ctx.translate(cx, hipY);
  ctx.rotate(lean);
  ctx.translate(-cx, -hipY + bob);
  arm(ctx, shoulderX - 2, shoulderY, arms[0][0], arms[0][1], ch, true);
  ctx.restore();

  leg(ctx, cx + 1, hipY, legs[1][0], legs[1][1], ch.pants);

  ctx.save();
  ctx.translate(cx, hipY);
  ctx.rotate(lean);
  ctx.translate(-cx, -hipY + bob);
  torso(ctx, cx - 10, top + 16, 20, 22, ch);
  const blink = pose.idle !== undefined && pose.idle % 3.7 > 3.58;
  drawHead(ctx, ch, cx + 2, top + 8, pose, blink);
  arm(ctx, shoulderX + 1, shoulderY, arms[1][0], arms[1][1], ch, false);
  ctx.restore();
}

function drawSliding(ctx, ch, b) {
  // Feet-first slide: body leaning back, legs stretched forward, one hand on the ground.
  const x = b.x;
  const y = b.y;
  const shoulder = [x + 14, y + 13];
  const hip = [x + 27, y + 20];
  arm(ctx, shoulder[0], shoulder[1], -0.85, -0.5, ch, true);
  limb(ctx, [hip, [x + 33, y + 14], [x + 41, y + 22]], 6.5, shade(ch.pants, -0.3));
  shoe(ctx, x + 41, y + 22, 0.4);
  limb(ctx, [shoulder, hip], 14, ch.shirt);
  limb(ctx, [[hip[0] - 3, hip[1] - 1], hip], 10, shade(ch.pants, 0.1));
  limb(ctx, [hip, [x + 37, y + 22], [x + 46, y + 22]], 6.5, ch.pants);
  shoe(ctx, x + 46, y + 22, 1.2);
  drawHead(ctx, ch, x + 10, y + 7, {}, false);
  arm(ctx, shoulder[0] + 1, shoulder[1], 2.2, 0.5, ch, false);
}

function drawHead(ctx, ch, hx, hy, pose, blink) {
  const r = 10;
  const sway = Math.sin((pose.anim || pose.idle || 0) * 0.6) * 2;
  const hairFill = sphereGradient(ctx, hx, hy, r + 4, ch.hair);

  // Hair behind the head
  ctx.fillStyle = hairFill;
  if (ch.hairStyle === "long") {
    ctx.beginPath();
    ctx.roundRect(hx - r - 2, hy - 4, 11, 21, 5);
    ctx.fill();
  } else if (ch.hairStyle === "ponytail") {
    ctx.beginPath();
    ctx.ellipse(hx - r - 4, hy - 1 + sway, 5, 8.5, -0.5 + sway * 0.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (ch.hairStyle === "bun") {
    ctx.fillStyle = sphereGradient(ctx, hx - 5, hy - r - 2, 5.5, ch.hair);
    circle(ctx, hx - 5, hy - r - 2, 5.5);
  }

  // Face: a lit ball, with a nose and a little cheek color
  ctx.fillStyle = sphereGradient(ctx, hx, hy, r, ch.skin);
  circle(ctx, hx, hy, r);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = shade(ch.skin, -0.12);
  circle(ctx, hx + r - 0.5, hy + 1.5, 2.2);
  ctx.fillStyle = "rgba(255,110,110,0.25)";
  circle(ctx, hx + 4, hy + 4, 2.4);

  // Hair on top
  ctx.fillStyle = hairFill;
  if (ch.hairStyle === "curly") {
    for (const [dx, dy] of [[-10, 1], [-8, -4], [-5, -9], [0, -11], [5, -9]]) {
      ctx.fillStyle = sphereGradient(ctx, hx + dx, hy + dy, 4.8, ch.hair);
      circle(ctx, hx + dx, hy + dy, 4.8);
    }
  } else if (ch.hairStyle === "cap") {
    ctx.fillStyle = sphereGradient(ctx, hx, hy - 1, r + 1, ch.hat);
    ctx.beginPath();
    ctx.arc(hx, hy - 1, r + 1, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(ch.hat, -0.25);
    ctx.beginPath();
    ctx.roundRect(hx + 2, hy - 3, 14, 4, 2); // visor
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(hx, hy - 1, r + 1, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(hx - r - 1, hy - 4, 6, 9, 3); // side / back of the head
    ctx.fill();
  }

  // Eye: white, pupil and a tiny shine (or closed when blinking)
  if (blink) {
    ctx.strokeStyle = "#1d1d1f";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + 3.2, hy - 1);
    ctx.lineTo(hx + 7, hy - 1);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(hx + 5, hy - 1, 2.3, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1d1d1f";
    circle(ctx, hx + 5.8, hy - 0.8, 1.5);
    ctx.fillStyle = "#ffffff";
    circle(ctx, hx + 6.3, hy - 1.5, 0.55);
  }

  if (ch.beard) {
    ctx.fillStyle = sphereGradient(ctx, hx, hy, r, ch.beard);
    // Along the jaw: the bottom slice of the face, cut by a straight line.
    ctx.beginPath();
    ctx.arc(hx + 1, hy, r + 0.5, Math.PI * 0.05, Math.PI * 0.8);
    ctx.closePath();
    ctx.fill();
  }
  if (ch.glasses) {
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(hx + 2, hy - 3.5, 6, 4.5);
    ctx.strokeStyle = ch.glasses;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(hx + 2, hy - 3.5, 6, 4.5);
    ctx.beginPath();
    ctx.moveTo(hx + 2, hy - 2);
    ctx.lineTo(hx - 4, hy - 3);
    ctx.stroke();
  }
  if (ch.headband) {
    const g = ctx.createLinearGradient(0, hy - 7, 0, hy - 3.5);
    g.addColorStop(0, shade(ch.headband, 0.25));
    g.addColorStop(1, shade(ch.headband, -0.25));
    ctx.fillStyle = g;
    ctx.fillRect(hx - r + 1, hy - 7, 2 * r - 2, 3.5);
  }
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw a character on a small canvas (shop, menu). pose defaults to standing still. */
export function drawPreview(canvas, ch, pose = { idle: 0 }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 56;
  const cssH = canvas.clientHeight || 72;
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const scale = Math.min(cssW / 46, cssH / 66) * dpr;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  // Soft shadow on the floor
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(23, 62.5, 13, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  drawCharacter(ctx, ch, { x: 6, y: 10, w: 34, h: 52 }, pose);
}

let previewRaf = 0;
/** Keep the menu character alive (breathing, blinking, waving) while its canvas is on screen. */
export function animatePreview(canvas, ch) {
  cancelAnimationFrame(previewRaf);
  const start = performance.now();
  const step = (now) => {
    if (!canvas.isConnected || canvas.offsetParent === null) {
      previewRaf = 0; // screen hidden: stop until the menu opens again
      return;
    }
    drawPreview(canvas, ch, { idle: (now - start) / 1000, wave: true });
    previewRaf = requestAnimationFrame(step);
  };
  previewRaf = requestAnimationFrame(step);
}
