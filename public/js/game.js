import { drawCharacter, shade, sphereGradient } from "./characters.js";

// Endless runner on a <canvas>. All game units are "virtual pixels":
// the world is 400 units tall and the canvas is scaled to fit the screen.

const H = 400; // virtual world height
const GROUND = 320; // y of the ground line
const MIN_VIEW_W = 640; // keep enough look-ahead on narrow (portrait) screens
const GRAVITY = 2600;
const JUMP_V = 900;
const PLAYER_X = 110;
const PLAYER_W = 34;
const PLAYER_H = 52;
const SLIDE_H = 26;
const START_SPEED = 330;
const MAX_SPEED = 820;
const PX_PER_METER = 40;
const ZONE_LENGTH = 800; // meters per zone
const COIN_R = 9;
const ZONE_FADE = 1.8; // seconds to blend one world's look into the next
const DEATH_TIME = 0.85; // seconds of slow motion after a hit, before the results
const MAX_PARTICLES = 220;
const AMBIENT_COUNT = 34;
const BOX_DEPTH = 8; // fake 3D depth of boxes (to the right and up)
const BOX_RISE = 5;

// Zone names are translated in i18n.js (zone.<key>).
export const ZONES = [
  { key: "forest", sky: ["#7cc8f5", "#d9f4ff"], sun: "#fff3b0", cloud: "#ffffff", mount: "#8fb4c4", far: "#5fa86d", ground: "#4b8f3c", dirt: "#6b4a2b", block: "#7a4b24", bar: "#3f6e30", decor: "tree", ambient: "leaf" },
  { key: "desert", sky: ["#ffb85c", "#fff0c9"], sun: "#fffbe0", cloud: "#fff4dd", mount: "#e6b48a", far: "#d99a4e", ground: "#e2b45e", dirt: "#b9853a", block: "#2f8f4e", bar: "#8a5a2b", decor: "cactus", ambient: "sand" },
  { key: "ice", sky: ["#a9dcff", "#f2fbff"], sun: "#ffffff", cloud: "#ffffff", mount: "#a9c9e0", far: "#c4e2f5", ground: "#eef8ff", dirt: "#9cc9e6", block: "#5ba9d6", bar: "#3e7fa8", decor: "pine", ambient: "snow", snowCaps: true },
  { key: "city", sky: ["#5a6fd1", "#f2b5cf"], sun: "#ffe9f2", cloud: "#f6c9e0", mount: "#4c5596", far: "#38406e", ground: "#5a606b", dirt: "#33363d", block: "#e8b730", bar: "#d9534f", decor: "building", ambient: "light" },
  { key: "volcano", sky: ["#2a0f0f", "#ff6a2b"], sun: "#ff9a4a", cloud: "#3a1c1c", mount: "#4a1c1c", far: "#5a2020", ground: "#3b2b2b", dirt: "#1e1414", block: "#ff5a1f", bar: "#8f1d1d", decor: "rock", ambient: "ember", lava: true },
];

const POWER_ICONS = { shield: "🛡️", magnet: "🧲", double: "✖️2" };
const POWER_TINT = { shield: "#7ef0ff", magnet: "#ff6b6b", double: "#ffd23f" };
const LEAF_COLORS = ["#e8a33d", "#d9682b", "#7fb84a", "#c9c23a"];
const LIGHT_COLORS = ["#ffd6e8", "#fff1a8", "#a8f0ff", "#d0b0ff"];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
// Stable pseudo-random 0..1 for a slot number, so scenery doesn't flicker.
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class RunnerGame {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{onHud: Function, onZone: Function, onGameOver: Function, onSound?: Function}} hooks
   */
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.hooks = hooks;
    this.running = false;
    this.paused = false;
    this.raf = 0;
    this.resize = this.resize.bind(this);
    this.frame = this.frame.bind(this);
    window.addEventListener("resize", this.resize);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    // Fit the 400-unit-tall world, but never show less than MIN_VIEW_W units across.
    this.scale = Math.min(this.canvas.height / H, this.canvas.width / MIN_VIEW_W);
    this.viewW = this.canvas.width / this.scale;
    this.viewH = this.canvas.height / this.scale;
    // On tall screens, put the world a bit below the middle and fill the rest with sky.
    this.offsetY = Math.max(0, (this.viewH - H) * 0.6);
    // Darker edges, for a little depth.
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    this.vignette = this.ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.78);
    this.vignette.addColorStop(0, "rgba(0,0,0,0)");
    this.vignette.addColorStop(1, "rgba(0,0,0,0.28)");
    if (this.running && this.paused) this.draw();
  }

  /** @param {{shield:boolean, magnet:boolean, doubleCoins:boolean, doubleJump:boolean, character:object}} loadout */
  start(loadout) {
    this.resize();
    this.loadout = loadout;
    this.speed = START_SPEED;
    this.time = 0;
    this.distancePx = 0;
    this.coinsPicked = 0;
    this.coinsEarned = 0;
    this.zoneIndex = 0;
    this.prevZone = null;
    this.zoneBlend = 1;
    this.player = { y: GROUND - PLAYER_H, vy: 0, onGround: true, jumpsLeft: 0, sliding: false, slideTimer: 0, slideHeld: false, invuln: 0, anim: 0, squash: 1, dustTimer: 0, tumble: 0 };
    this.shield = loadout.shield;
    this.magnetTime = loadout.magnet ? 15 : 0;
    this.doubleTime = 0;
    this.doubleAllRun = loadout.doubleCoins;
    this.obstacles = [];
    this.coins = [];
    this.powers = [];
    this.particles = [];
    this.nextSpawn = 500;
    this.lineTimer = 0;
    this.shake = 0;
    this.flash = 0;
    this.dying = 0;
    this.final = null;
    this.initAmbient();
    this.running = true;
    this.paused = false;
    this.lastT = performance.now();
    this.hooks.onZone(ZONES[0].key);
    this.emitHud();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    cancelAnimationFrame(this.raf);
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---- input ----
  canAct() {
    return this.running && !this.paused && this.dying <= 0;
  }

  jump() {
    if (!this.canAct()) return;
    const p = this.player;
    p.sliding = false;
    p.slideHeld = false;
    if (p.onGround) {
      p.vy = -JUMP_V;
      p.onGround = false;
      p.jumpsLeft = this.loadout.doubleJump ? 1 : 0;
      p.squash = 1.25; // stretch up
      this.dust(PLAYER_X + PLAYER_W / 2, GROUND - 2, 5, 60);
      this.sound("jump");
    } else if (p.jumpsLeft > 0) {
      p.vy = -JUMP_V * 0.85;
      p.jumpsLeft--;
      p.squash = 1.2;
      this.sound("doubleJump");
      this.burst(PLAYER_X + PLAYER_W / 2, p.y + PLAYER_H, "#ffffff", 6);
      this.dust(PLAYER_X + PLAYER_W / 2, p.y + PLAYER_H, 6, 120);
    }
  }

  slideStart() {
    if (!this.canAct()) return;
    const p = this.player;
    if (!p.sliding) this.sound("slide");
    p.slideHeld = true;
    p.slideTimer = 0.75;
    if (!p.onGround) p.vy = Math.max(p.vy, 1200); // dive down fast
    p.sliding = true;
  }

  slideEnd() {
    if (this.player) this.player.slideHeld = false;
  }

  // ---- loop ----
  frame(t) {
    if (!this.running || this.paused) return;
    // Clamp: the first frame time can be slightly earlier than lastT (negative dt).
    const dt = Math.max(0, Math.min(0.05, (t - this.lastT) / 1000));
    this.lastT = t;
    this.update(dt);
    if (this.running) {
      this.draw();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt * 1.5);
    if (this.dying > 0) {
      this.updateDying(dt);
      return;
    }

    this.time += dt;
    this.speed = Math.min(MAX_SPEED, START_SPEED + this.time * 9);
    const dx = this.speed * dt;
    this.distancePx += dx;

    // Zones
    const meters = this.distancePx / PX_PER_METER;
    const zi = Math.floor(meters / ZONE_LENGTH) % ZONES.length;
    if (zi !== this.zoneIndex) {
      this.prevZone = ZONES[this.zoneIndex];
      this.zoneBlend = 0;
      this.zoneIndex = zi;
      this.hooks.onZone(ZONES[zi].key);
    }
    this.zoneBlend = Math.min(1, this.zoneBlend + dt / ZONE_FADE);

    // Player physics
    const p = this.player;
    p.anim += dt * (this.speed / 40);
    p.squash += (1 - p.squash) * Math.min(1, dt * 10);
    if (p.invuln > 0) p.invuln -= dt;
    if (p.sliding && !p.slideHeld) {
      p.slideTimer -= dt;
      if (p.slideTimer <= 0) p.sliding = false;
    }
    if (!p.onGround) {
      p.vy += GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y >= GROUND - PLAYER_H) {
        const hard = p.vy;
        p.y = GROUND - PLAYER_H;
        p.vy = 0;
        p.onGround = true;
        p.squash = hard > 1000 ? 0.68 : 0.76; // squash on landing
        this.dust(PLAYER_X + PLAYER_W / 2, GROUND - 2, 8, 140);
      }
    }

    // Dust from the feet while running / sliding
    p.dustTimer -= dt;
    if (p.onGround && p.dustTimer <= 0) {
      if (p.sliding) {
        p.dustTimer = 0.04;
        this.dust(PLAYER_X + PLAYER_W + 8, GROUND - 3, 1, 40);
      } else {
        p.dustTimer = 0.12;
        this.dust(PLAYER_X + 8, GROUND - 2, 1, 30);
      }
    }

    // Speed lines: when sliding, and more of them at high speed
    this.lineTimer -= dt;
    const fast = (this.speed - 560) / (MAX_SPEED - 560);
    if (this.lineTimer <= 0 && (p.sliding || fast > 0)) {
      this.lineTimer = p.sliding ? 0.03 : 0.12 - fast * 0.07;
      const nearPlayer = p.sliding && Math.random() < 0.7;
      this.addParticle({
        kind: "line",
        x: nearPlayer ? PLAYER_X - rand(0, 30) : this.viewW + rand(0, 40),
        y: nearPlayer ? GROUND - rand(5, 24) : rand(GROUND - 230, GROUND - 10),
        len: rand(18, 46),
        life: nearPlayer ? 0.25 : 0.6,
        max: nearPlayer ? 0.25 : 0.6,
        a: nearPlayer ? 0.55 : 0.18 + Math.max(0, fast) * 0.2,
      });
    }

    // Timers
    if (this.magnetTime > 0) this.magnetTime = Math.max(0, this.magnetTime - dt);
    if (this.doubleTime > 0) this.doubleTime = Math.max(0, this.doubleTime - dt);

    // Spawning
    this.nextSpawn -= dx;
    if (this.nextSpawn <= 0) this.spawn();

    // Move world objects
    for (const o of this.obstacles) o.x -= dx;
    for (const c of this.coins) c.x -= dx;
    for (const pw of this.powers) pw.x -= dx;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -50);
    this.coins = this.coins.filter((c) => c.x > -30 && !c.taken);
    this.powers = this.powers.filter((pw) => pw.x > -30 && !pw.taken);

    this.updateParticles(dt, dx);
    this.updateAmbient(dt, dx);

    // Collisions
    const box = this.playerBox();
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;

    for (const c of this.coins) {
      if (this.magnetTime > 0) {
        const ddx = cx - c.x;
        const ddy = cy - c.y;
        const dist = Math.hypot(ddx, ddy);
        if (dist < 200) {
          const pull = Math.min(1, (900 * dt) / Math.max(dist, 1));
          c.x += ddx * pull;
          c.y += ddy * pull;
        }
      }
      if (circleHitsBox(c.x, c.y, COIN_R, box)) {
        c.taken = true;
        const value = this.doubleAllRun || this.doubleTime > 0 ? 2 : 1;
        this.coinsPicked++;
        this.coinsEarned += value;
        this.sound("coin");
        this.burst(c.x, c.y, "#ffd23f", 4);
        this.addParticle({ kind: "text", text: `+${value}`, x: c.x, y: c.y - 10, life: 0.7, max: 0.7 });
      }
    }

    for (const pw of this.powers) {
      if (circleHitsBox(pw.x, pw.y, 16, box)) {
        pw.taken = true;
        if (pw.kind === "shield") this.shield = true;
        if (pw.kind === "magnet") this.magnetTime = 10;
        if (pw.kind === "double") this.doubleTime = 12;
        this.sound("power");
        this.burst(pw.x, pw.y, POWER_TINT[pw.kind], 12);
      }
    }

    const hitBox = { x: box.x + 4, y: box.y + 4, w: box.w - 8, h: box.h - 6 };
    for (const o of this.obstacles) {
      if (o.hit) continue;
      if (boxesOverlap(hitBox, o)) {
        if (p.invuln > 0) continue;
        if (this.shield) {
          this.shield = false;
          o.hit = true;
          p.invuln = 1.0;
          this.shake = 6;
          this.sound("shieldBreak");
          this.burst(o.x + o.w / 2, o.y + o.h / 2, "#7ef0ff", 16);
        } else {
          this.hit(cx, cy);
          return;
        }
      }
    }

    this.emitHud();
  }

  /** Hit an obstacle: freeze the result, then a short slow-motion tumble before the results. */
  hit(cx, cy) {
    const p = this.player;
    this.final = this.results();
    this.burst(cx, cy, "#ff4d4d", 20);
    this.sound("hit");
    this.shake = 14;
    this.flash = 0.35;
    this.dying = DEATH_TIME;
    p.sliding = false;
    p.onGround = false;
    p.vy = -520;
    p.squash = 1;
  }

  updateDying(dt) {
    const s = dt * 0.35; // slow motion
    this.dying -= dt;
    this.time += s;
    const p = this.player;
    p.tumble = Math.max(-1.6, p.tumble - s * 7); // fall over backwards
    p.vy += GRAVITY * s;
    p.y += p.vy * s;
    const lying = GROUND - 36; // box top when the rotated body lies on the ground
    if (p.y > lying) {
      p.y = lying;
      p.vy = 0;
    }
    this.updateParticles(s, 0);
    this.updateAmbient(s, 0);
    if (this.dying <= 0) this.gameOver();
  }

  playerBox() {
    const p = this.player;
    const h = p.sliding && p.onGround ? SLIDE_H : PLAYER_H;
    const w = p.sliding && p.onGround ? PLAYER_W + 14 : PLAYER_W;
    const y = p.onGround ? GROUND - h : p.y;
    return { x: PLAYER_X, y, w, h };
  }

  spawn() {
    const x = this.viewW + 60;
    const z = ZONES[this.zoneIndex];
    const meters = this.distancePx / PX_PER_METER;
    const r = Math.random();

    if (r < 0.58 || meters < 60) {
      // Ground block: jump over it. Coins arc above it.
      const w = rand(28, 46);
      const h = rand(36, 62);
      this.obstacles.push({ kind: "block", x, y: GROUND - h, w, h, color: z.block });
      for (let k = -2; k <= 2; k++) {
        this.coins.push({ x: x + w / 2 + k * 32, y: GROUND - h - 34 - (2 - Math.abs(k)) * 20 });
      }
      // Sometimes a second block right after (close enough to clear both in one jump).
      if (this.speed > 460 && Math.random() < 0.3) {
        const w2 = rand(26, 40);
        const h2 = rand(34, 54);
        this.obstacles.push({ kind: "block", x: x + w + 70, y: GROUND - h2, w: w2, h: h2, color: z.block });
      }
    } else {
      // Hanging bar: slide under it. Coins along the floor beneath it.
      const w = rand(44, 70);
      const bottom = GROUND - 36;
      this.obstacles.push({ kind: "bar", x, y: bottom - 150, w, h: 150, color: z.bar });
      for (let k = 0; k < 4; k++) this.coins.push({ x: x - 30 + k * 32, y: GROUND - 14 });
    }

    const gap = rand(1.0, 1.7) * this.speed * 0.95 + 170;

    // A line of coins in the gap.
    if (Math.random() < 0.45) {
      const n = 4 + Math.floor(Math.random() * 4);
      const y = Math.random() < 0.5 ? GROUND - 20 : GROUND - 110;
      const startX = x + 120 + (gap - 120 - n * 30) / 2;
      for (let k = 0; k < n; k++) this.coins.push({ x: startX + k * 30, y });
    }

    // A rare power-up.
    if (meters > 80 && Math.random() < 0.09) {
      const kinds = ["shield", "magnet", "double"];
      this.powers.push({ x: x + gap / 2 + 60, y: GROUND - 120, kind: kinds[Math.floor(Math.random() * 3)] });
    }

    this.nextSpawn = gap;
  }

  sound(name) {
    this.hooks.onSound?.(name);
  }

  // ---- particles ----
  addParticle(part) {
    if (this.particles.length < MAX_PARTICLES) this.particles.push(part);
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const life = rand(0.3, 0.6);
      this.addParticle({ kind: "spark", x, y, vx: rand(-180, 180), vy: rand(-380, -60), life, max: life, color, r: rand(2, 3.5) });
    }
  }

  dust(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const life = rand(0.35, 0.6);
      this.addParticle({ kind: "dust", x: x + rand(-6, 6), y, vx: rand(-spread, spread * 0.4), vy: rand(-40, -5), life, max: life, r: rand(2.5, 4.5) });
    }
  }

  updateParticles(dt, dx) {
    const drag = Math.max(0, 1 - dt * 4);
    for (const q of this.particles) {
      q.life -= dt;
      switch (q.kind) {
        case "dust":
          q.x += q.vx * dt - dx;
          q.y += q.vy * dt;
          q.vx *= drag;
          q.r += dt * 14;
          break;
        case "text":
          q.y -= 48 * dt;
          q.x -= dx * 0.2;
          break;
        case "line":
          q.x -= dx * 1.8 + 200 * dt;
          break;
        default:
          q.x += q.vx * dt - dx * 0.5;
          q.y += q.vy * dt;
          q.vy += 900 * dt;
      }
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }

  // Weather of each world: leaves, sand, snow, city lights, embers.
  initAmbient() {
    this.ambient = [];
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const a = {};
      this.respawnAmbient(a, true);
      this.ambient.push(a);
    }
  }

  respawnAmbient(a, anywhere) {
    const kind = ZONES[this.zoneIndex].ambient;
    const top = -this.offsetY;
    const W = this.viewW;
    a.kind = kind;
    a.alpha = 1;
    a.z = rand(0.35, 1); // depth: 1 = close to the camera (bigger, faster)
    a.seed = Math.random() * 10;
    a.rot = rand(0, Math.PI * 2);
    switch (kind) {
      case "leaf":
      case "snow":
        a.x = rand(0, W + 200);
        a.y = anywhere ? rand(top, GROUND) : top - 10;
        a.vx = kind === "leaf" ? rand(-30, -10) : rand(-25, 5);
        a.vy = (kind === "leaf" ? rand(25, 50) : rand(30, 70)) * a.z;
        a.c = pick(LEAF_COLORS);
        break;
      case "ember":
        a.x = rand(0, W + 100);
        a.y = anywhere ? rand(top, GROUND) : GROUND + rand(0, 30);
        a.vx = rand(-30, 10);
        a.vy = -rand(40, 90) * a.z;
        break;
      case "sand":
        a.x = anywhere ? rand(0, W) : W + rand(0, 100);
        a.y = rand(GROUND - 150, GROUND + 10);
        a.vx = rand(-180, -90);
        a.vy = rand(-8, 8);
        break;
      default: // city lights
        a.x = anywhere ? rand(0, W) : W + rand(0, 100);
        a.y = rand(top + 10, GROUND - 120);
        a.vx = rand(-15, -5);
        a.vy = 0;
        a.c = pick(LIGHT_COLORS);
    }
  }

  updateAmbient(dt, dx) {
    const top = -this.offsetY;
    const kindNow = ZONES[this.zoneIndex].ambient;
    for (const a of this.ambient) {
      // Weather from the previous world fades out and is replaced by the new world's.
      if (a.kind !== kindNow) {
        a.alpha -= dt * 0.8;
        if (a.alpha <= 0) {
          this.respawnAmbient(a, false);
          continue;
        }
      }
      a.x += a.vx * dt - dx * a.z * 0.6;
      a.y += a.vy * dt;
      a.rot += dt * 2;
      if (a.kind === "leaf" || a.kind === "snow") a.x += Math.sin(this.time * 2 + a.seed) * 20 * dt;
      if (a.x < -20 || a.y > GROUND + 40 || a.y < top - 30) this.respawnAmbient(a, false);
    }
  }

  results() {
    if (this.final) return this.final;
    const distance = Math.floor(this.distancePx / PX_PER_METER);
    return {
      distance,
      coins: this.coinsEarned,
      score: distance + this.coinsPicked * 10,
      zone: ZONES[this.zoneIndex].key, // language-neutral id, e.g. "forest"
    };
  }

  emitHud() {
    const powers = [];
    if (this.shield) powers.push(POWER_ICONS.shield);
    if (this.magnetTime > 0) powers.push(`${POWER_ICONS.magnet}${Math.ceil(this.magnetTime)}`);
    if (this.doubleAllRun || this.doubleTime > 0) powers.push(this.doubleAllRun ? POWER_ICONS.double : `${POWER_ICONS.double} ${Math.ceil(this.doubleTime)}`);
    const r = this.results();
    this.hooks.onHud({ score: r.score, coins: this.coinsEarned, zone: r.zone, powers: powers.join(" ") });
  }

  gameOver() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.hooks.onGameOver(this.results());
  }

  // ---- drawing ----
  worldTransform() {
    const s = this.scale;
    ctxSet(this.ctx, s, this.camX * s, (this.offsetY + this.camY) * s);
  }

  draw() {
    const ctx = this.ctx;
    const z = ZONES[this.zoneIndex];
    const prev = this.prevZone;
    const k = this.zoneBlend;
    this.camX = this.shake ? rand(-1, 1) * this.shake : 0;
    this.camY = this.shake ? rand(-1, 1) * this.shake : 0;

    // Far scenery: while switching worlds, the new one fades in over the old one.
    if (prev && k < 1) {
      this.drawBackdrop(prev);
      ctx.globalAlpha = k;
      this.drawBackdrop(z);
      ctx.globalAlpha = 1;
    } else {
      this.drawBackdrop(z);
    }

    this.worldTransform();
    this.drawAmbient(false);
    this.drawGround(prev && k < 1 ? prev : z, z, k);

    // Shadows on the ground
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (const o of this.obstacles) {
      if (o.hit) continue;
      ellipse(ctx, o.x + o.w / 2 + 4, GROUND + 3, o.w * 0.7, o.kind === "bar" ? 3 : 4.5);
    }
    for (const pw of this.powers) ellipse(ctx, pw.x, GROUND + 3, 10, 2.5);

    for (const o of this.obstacles) {
      if (o.hit) continue;
      if (o.kind === "bar") this.drawBar(o);
      else box3d(ctx, o.x, o.y, o.w, o.h, o.color);
    }

    for (const c of this.coins) this.drawCoin(c);
    for (const pw of this.powers) this.drawPower(pw);

    // Speed lines go behind the runner
    ctx.lineCap = "round";
    for (const q of this.particles) {
      if (q.kind !== "line") continue;
      ctx.strokeStyle = `rgba(255,255,255,${(q.a * q.life) / q.max})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(q.x + q.len, q.y);
      ctx.stroke();
    }

    this.drawPlayer();
    this.drawParticles(z);
    this.drawAmbient(true);

    // Full-screen effects
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,70,70,${this.flash})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Sky, sun, clouds, mountains, hills and decor of one world. */
  drawBackdrop(z) {
    const ctx = this.ctx;
    const W = this.viewW;
    const d = this.distancePx;

    // Sky fills the whole canvas.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    sky.addColorStop(0, z.sky[0]);
    sky.addColorStop(1, z.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.worldTransform();

    // Sun (or moon) with a soft glow
    const sx = W * 0.78;
    const sy = 62;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 110);
    glow.addColorStop(0, hexA(z.sun, 0.7));
    glow.addColorStop(1, hexA(z.sun, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 110, sy - 110, 220, 220);
    ctx.fillStyle = z.sun;
    circle(ctx, sx, sy, 24);

    // Clouds (smoke in the volcano), very slow
    const cloudOff = d * 0.03 + this.time * 6;
    const cs = 260;
    for (let i = -1; i < W / cs + 2; i++) {
      const slot = Math.floor(cloudOff / cs) + i;
      const cx = i * cs - (cloudOff % cs) + hash(slot) * 90;
      const cy = 25 + hash(slot + 7) * 80 - this.offsetY * 0.5;
      this.drawCloud(cx, cy, 0.7 + hash(slot + 3) * 0.6, z.cloud);
    }

    // Distant mountains (or a faint skyline in the city)
    const mOff = d * 0.06;
    if (z.decor === "building") {
      const sp = 46;
      for (let i = -1; i < W / sp + 2; i++) {
        const slot = Math.floor(mOff / sp) + i;
        const bx = i * sp - (mOff % sp);
        const bh = 90 + hash(slot) * 110;
        ctx.fillStyle = z.mount;
        ctx.fillRect(bx, GROUND - 30 - bh, 40, bh + 30);
        ctx.fillStyle = "rgba(255,230,160,0.35)";
        for (let wy = GROUND - 22 - bh; wy < GROUND - 40; wy += 14) {
          if (hash(slot * 13 + wy) > 0.55) ctx.fillRect(bx + 8 + (hash(wy) > 0.5 ? 14 : 0), wy, 5, 6);
        }
      }
    } else {
      const sp = 210;
      for (let i = -1; i < W / sp + 2; i++) {
        const slot = Math.floor(mOff / sp) + i;
        const px = i * sp - (mOff % sp) + hash(slot) * 60;
        const ph = 110 + hash(slot + 1) * 70;
        this.drawMountain(px, ph, 140 + hash(slot + 2) * 40, z, hash(slot + 5) > 0.6);
      }
    }

    // Hills / skyline, a bit closer
    const hOff = d * 0.15;
    const hillFill = ctx.createLinearGradient(0, GROUND - 120, 0, GROUND);
    hillFill.addColorStop(0, shade(z.far, 0.12));
    hillFill.addColorStop(1, shade(z.far, -0.18));
    ctx.fillStyle = hillFill;
    if (z.decor === "building") {
      for (let i = -1; i < W / 70 + 2; i++) {
        const slot = Math.floor(hOff / 70) + i;
        const bx = i * 70 - (hOff % 70);
        const bh = 60 + hash(slot) * 90;
        // side face for depth, then the front
        ctx.fillStyle = shade(z.far, -0.3);
        quad(ctx, bx + 58, GROUND - 40 - bh, bx + 66, GROUND - 45 - bh, bx + 66, GROUND, bx + 58, GROUND);
        ctx.fillStyle = shade(z.far, 0.15);
        quad(ctx, bx, GROUND - 40 - bh, bx + 8, GROUND - 45 - bh, bx + 66, GROUND - 45 - bh, bx + 58, GROUND - 40 - bh);
        ctx.fillStyle = hillFill;
        ctx.fillRect(bx, GROUND - 40 - bh, 58, bh + 40);
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      for (let x = 0; x <= W + 20; x += 20) {
        const wx = x + hOff;
        ctx.lineTo(x, GROUND - 70 - Math.sin(wx / 140) * 35 - Math.sin(wx / 57) * 12);
      }
      ctx.lineTo(W + 20, GROUND);
      ctx.closePath();
      ctx.fill();
      // light along the hill tops
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Mid decor
    const dOff = d * 0.45;
    const spacing = 180;
    for (let i = -1; i < W / spacing + 2; i++) {
      const slot = Math.floor(dOff / spacing) + i;
      if (hash(slot + 11) < 0.33) continue;
      const dx = i * spacing - (dOff % spacing) + hash(slot) * 60;
      this.drawDecor(z.decor, dx, GROUND, slot);
    }
  }

  drawCloud(x, y, s, color) {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, y - 22 * s, 0, y + 14 * s);
    g.addColorStop(0, hexA(color, 0.95));
    g.addColorStop(1, hexA(shade(color, -0.15), 0.85));
    ctx.fillStyle = g;
    ctx.beginPath();
    for (const [dx, dy, r] of [[-26, 4, 14], [-10, -6, 18], [10, -10, 20], [28, 2, 14], [6, 6, 16]]) {
      ctx.moveTo(x + dx * s + r * s, y + dy * s);
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  drawMountain(px, h, hw, z, special) {
    const ctx = this.ctx;
    const base = GROUND - 20;
    const top = base - h;
    // Lit left face, shaded right face
    ctx.fillStyle = shade(z.mount, 0.1);
    tri(ctx, px - hw, base, px, top, px, base);
    ctx.fillStyle = shade(z.mount, -0.14);
    tri(ctx, px, top, px + hw, base, px, base);
    if (z.snowCaps || (special && z.key === "forest")) {
      const capH = h * 0.28;
      const capW = (hw * capH) / h;
      ctx.fillStyle = "#ffffff";
      tri(ctx, px - capW, top + capH, px, top, px, top + capH * 0.8);
      ctx.fillStyle = "#dce9f5";
      tri(ctx, px, top, px + capW, top + capH, px, top + capH * 0.8);
    }
    if (z.lava && special) {
      // Glowing crater on some volcano peaks
      const glow = this.ctx.createRadialGradient(px, top, 2, px, top, 40);
      glow.addColorStop(0, "rgba(255,170,60,0.9)");
      glow.addColorStop(1, "rgba(255,90,30,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(px - 40, top - 40, 80, 80);
      ctx.strokeStyle = "rgba(255,120,40,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, top + 2);
      ctx.quadraticCurveTo(px + 10, top + h * 0.3, px + 4, top + h * 0.55);
      ctx.stroke();
    }
  }

  drawGround(from, to, k) {
    const ctx = this.ctx;
    const W = this.viewW;
    const ground = k < 1 ? mixHex(from.ground, to.ground, k) : to.ground;
    const dirt = k < 1 ? mixHex(from.dirt, to.dirt, k) : to.dirt;

    // Top surface, seen a little from above
    const top = ctx.createLinearGradient(0, GROUND, 0, GROUND + 18);
    top.addColorStop(0, shade(ground, 0.2));
    top.addColorStop(1, shade(ground, -0.08));
    ctx.fillStyle = top;
    ctx.fillRect(-20, GROUND, W + 40, 18);
    // Tiles that slant away from the middle (perspective)
    ctx.strokeStyle = "rgba(0,0,0,0.09)";
    ctx.lineWidth = 2;
    const tile = 48;
    const off = this.distancePx % tile;
    ctx.beginPath();
    for (let x = -off - tile; x < W + tile; x += tile) {
      ctx.moveTo(x, GROUND);
      ctx.lineTo(x + (x - W / 2) * 0.1, GROUND + 18);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(-20, GROUND, W + 40, 2);

    // Earth below, darker as it goes down
    const earth = ctx.createLinearGradient(0, GROUND + 18, 0, GROUND + 90);
    earth.addColorStop(0, shade(dirt, -0.1));
    earth.addColorStop(1, shade(dirt, -0.45));
    ctx.fillStyle = earth;
    ctx.fillRect(-20, GROUND + 18, W + 40, this.viewH);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    const stripe = 48;
    const off2 = this.distancePx % stripe;
    for (let x = -off2; x < W + stripe; x += stripe) ctx.fillRect(x, GROUND + 30, 24, 5);
  }

  drawBar(o) {
    const ctx = this.ctx;
    // Two hanging poles (round, lit from the left)
    for (const px of [o.x + 8, o.x + o.w - 8]) {
      const g = ctx.createLinearGradient(px - 3, 0, px + 3, 0);
      g.addColorStop(0, "#777");
      g.addColorStop(0.4, "#ddd");
      g.addColorStop(1, "#444");
      ctx.fillStyle = g;
      ctx.fillRect(px - 2.5, o.y - 400, 5, 400);
    }
    box3d(ctx, o.x, o.y, o.w, o.h, o.color);
    // Warning stripes at the bottom
    const sy = o.y + o.h - 20;
    ctx.save();
    ctx.beginPath();
    ctx.rect(o.x + 3, sy, o.w - 6, 14);
    ctx.clip();
    ctx.fillStyle = "#222";
    ctx.fillRect(o.x, sy, o.w, 14);
    ctx.fillStyle = "#ffd23f";
    for (let x = o.x - 14; x < o.x + o.w + 14; x += 14) quad(ctx, x, sy + 14, x + 7, sy + 14, x + 21, sy, x + 14, sy);
    ctx.restore();
  }

  drawCoin(c) {
    const ctx = this.ctx;
    const turn = Math.cos(this.time * 5 + c.x / 60);
    const face = Math.abs(turn);
    const rx = COIN_R * Math.max(0.15, face);
    // Edge (thickness) shows while the coin turns
    const edge = (1 - face) * 3.5 * (turn >= 0 ? 1 : -1);
    ctx.fillStyle = "#b8860b";
    ellipse(ctx, c.x + edge, c.y, rx, COIN_R);
    const g = ctx.createRadialGradient(c.x - rx * 0.35, c.y - 3.5, 1, c.x, c.y, COIN_R);
    g.addColorStop(0, "#fff7c2");
    g.addColorStop(0.5, "#ffd23f");
    g.addColorStop(1, "#e0a000");
    ctx.fillStyle = g;
    ellipse(ctx, c.x, c.y, rx, COIN_R);
    ctx.strokeStyle = "rgba(150,100,0,0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx * 0.6, COIN_R * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    // A little twinkle when it faces the camera
    if (face > 0.92) sparkle(ctx, c.x + 4, c.y - 5, (face - 0.92) * 60);
  }

  drawPower(pw) {
    const ctx = this.ctx;
    const bob = Math.sin(this.time * 4 + pw.x / 40) * 5;
    const y = pw.y + bob;
    const tint = POWER_TINT[pw.kind];
    // Glass bubble
    const g = ctx.createRadialGradient(pw.x - 5, y - 6, 2, pw.x, y, 19);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.6, hexA(tint, 0.45));
    g.addColorStop(1, hexA(tint, 0.85));
    ctx.fillStyle = g;
    circle(ctx, pw.x, y, 18);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "20px sans-serif";
    ctx.fillStyle = "#000";
    ctx.fillText(pw.kind === "double" ? "×2" : POWER_ICONS[pw.kind], pw.x, y + 1);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.ellipse(pw.x - 6, y - 9, 6, 3, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawParticles(z) {
    const ctx = this.ctx;
    const dustColor = z.ambient === "ember" ? "#8a7070" : shade(z.ground, 0.35);
    for (const q of this.particles) {
      const a = Math.max(0, q.life / q.max);
      switch (q.kind) {
        case "dust":
          ctx.globalAlpha = a * 0.55;
          ctx.fillStyle = dustColor;
          circle(ctx, q.x, q.y, q.r);
          break;
        case "text":
          ctx.globalAlpha = Math.min(1, a * 2);
          ctx.font = "bold 15px system-ui, sans-serif";
          ctx.direction = "ltr"; // the page may be right-to-left; "+1" must stay "+1"
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#7a5200";
          ctx.strokeText(q.text, q.x, q.y);
          ctx.fillStyle = "#ffe066";
          ctx.fillText(q.text, q.x, q.y);
          break;
        case "spark":
          ctx.globalAlpha = Math.min(1, a * 1.6);
          ctx.fillStyle = q.color;
          circle(ctx, q.x, q.y, q.r);
          ctx.fillStyle = "rgba(255,255,255,0.8)";
          circle(ctx, q.x - q.r * 0.3, q.y - q.r * 0.3, q.r * 0.4);
          break;
      }
    }
    ctx.globalAlpha = 1;
  }

  drawAmbient(front) {
    const ctx = this.ctx;
    for (const a of this.ambient) {
      if (a.z >= 0.75 !== front) continue;
      ctx.globalAlpha = a.alpha;
      switch (a.kind) {
        case "leaf":
          ctx.save();
          ctx.translate(a.x, a.y);
          ctx.rotate(a.rot);
          ctx.fillStyle = a.c;
          ellipse(ctx, 0, 0, 4.5 * a.z + 1.5, 2 * a.z + 0.8);
          ctx.restore();
          break;
        case "snow":
          ctx.fillStyle = `rgba(255,255,255,${0.55 + a.z * 0.4})`;
          circle(ctx, a.x, a.y, 1 + a.z * 2.2);
          break;
        case "sand":
          ctx.fillStyle = `rgba(225,180,110,${0.35 + a.z * 0.35})`;
          ctx.fillRect(a.x, a.y, 3 + a.z * 5, 1.2 + a.z);
          break;
        case "ember": {
          const flick = 0.6 + Math.sin(this.time * 12 + a.seed * 7) * 0.4;
          ctx.fillStyle = `rgba(255,120,40,${0.25 * flick})`;
          circle(ctx, a.x, a.y, 3 + a.z * 3);
          ctx.fillStyle = `rgba(255,210,120,${0.9 * flick})`;
          circle(ctx, a.x, a.y, 0.8 + a.z * 1.2);
          break;
        }
        case "light": {
          const tw = 0.5 + Math.sin(this.time * 2.5 + a.seed * 5) * 0.5;
          ctx.globalAlpha = a.alpha * (0.15 + tw * 0.25);
          ctx.fillStyle = a.c;
          circle(ctx, a.x, a.y, 3 + a.z * 5);
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  drawDecor(kind, x, g, slot) {
    const ctx = this.ctx;
    switch (kind) {
      case "tree": {
        const tg = ctx.createLinearGradient(x - 6, 0, x + 6, 0);
        tg.addColorStop(0, "#8a6440");
        tg.addColorStop(1, "#4a301a");
        ctx.fillStyle = tg;
        ctx.fillRect(x - 5, g - 55, 10, 55);
        for (const [dx, dy, r] of [[-15, -62, 20], [15, -64, 20], [0, -82, 24]]) {
          ctx.fillStyle = sphereGradient(ctx, x + dx, g + dy, r, "#3d7a34");
          circle(ctx, x + dx, g + dy, r);
        }
        break;
      }
      case "cactus": {
        const cg = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
        cg.addColorStop(0, "#5cbf78");
        cg.addColorStop(1, "#2a6e3f");
        ctx.fillStyle = cg;
        roundRect(ctx, x - 8, g - 70, 16, 70, 8);
        roundRect(ctx, x - 26, g - 50, 10, 26, 5);
        roundRect(ctx, x - 26, g - 32, 22, 9, 4);
        roundRect(ctx, x + 16, g - 58, 10, 24, 5);
        roundRect(ctx, x + 6, g - 40, 20, 9, 4);
        ctx.strokeStyle = "rgba(0,0,0,0.15)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - 3, g - 64);
        ctx.lineTo(x - 3, g - 2);
        ctx.moveTo(x + 3, g - 64);
        ctx.lineTo(x + 3, g - 2);
        ctx.stroke();
        break;
      }
      case "pine":
        ctx.fillStyle = "#5a3a22";
        ctx.fillRect(x - 3, g - 20, 6, 20);
        for (let i = 0; i < 3; i++) {
          const ty = g - 90 + i * 22;
          const by = g - 44 + i * 18;
          const hw = 26 + i * 4;
          ctx.fillStyle = "#22574a"; // shaded right half
          tri(ctx, x, ty, x + hw, by, x, by);
          ctx.fillStyle = "#3a8a6c"; // lit left half
          tri(ctx, x, ty, x - hw, by, x, by);
        }
        ctx.fillStyle = "#ffffff";
        tri(ctx, x, g - 90, x - 10, g - 72, x + 10, g - 72);
        break;
      case "building": {
        const top = g - 110 - hash(slot) * 30;
        ctx.fillStyle = "#1c2140";
        quad(ctx, x + 30, top, x + 40, top - 6, x + 40, g, x + 30, g); // side
        ctx.fillStyle = "#3a4170";
        quad(ctx, x - 30, top, x - 20, top - 6, x + 40, top - 6, x + 30, top); // roof
        const fg = ctx.createLinearGradient(x - 30, 0, x + 30, 0);
        fg.addColorStop(0, "#343b6b");
        fg.addColorStop(1, "#242a50");
        ctx.fillStyle = fg;
        ctx.fillRect(x - 30, top, 60, g - top);
        for (let wy = top + 10; wy < g - 15; wy += 20) {
          for (let wx = x - 22; wx < x + 22; wx += 16) {
            const lit = hash(slot * 31 + wx * 3 + wy) > 0.3;
            ctx.fillStyle = lit ? "#ffe08a" : "#1a1f3a";
            ctx.fillRect(wx, wy, 8, 10);
          }
        }
        break;
      }
      case "rock":
        ctx.fillStyle = "#3a2626"; // lit face
        tri(ctx, x - 34, g, x - 14, g - 46, x - 4, g);
        ctx.fillStyle = "#1c1212"; // shaded faces
        quad(ctx, x - 14, g - 46, x + 8, g - 30, x + 30, g, x - 4, g);
        ctx.strokeStyle = "#ff6a2b";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - 13, g - 42);
        ctx.lineTo(x - 9, g - 26);
        ctx.lineTo(x - 12, g - 12);
        ctx.stroke();
        break;
    }
  }

  drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    const b = this.playerBox();

    // Shadow: smaller and lighter the higher the runner is
    const lift = Math.max(0, GROUND - (b.y + b.h));
    const s = Math.max(0.35, 1 - lift / 220);
    ctx.fillStyle = `rgba(0,0,0,${0.28 * s})`;
    ellipse(ctx, b.x + b.w / 2, GROUND + 3, b.w * 0.6 * s, 4 * s);

    if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.save();
    if (this.dying > 0) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      ctx.translate(cx, cy);
      ctx.rotate(p.tumble);
      ctx.translate(-cx, -cy);
    }
    drawCharacter(ctx, this.loadout.character, b, {
      sliding: p.sliding && p.onGround,
      anim: p.anim,
      airborne: !p.onGround,
      vy: p.vy,
      squash: p.squash,
    });
    ctx.restore();
    ctx.globalAlpha = 1;

    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    if (this.shield) {
      const r = Math.max(b.w, b.h) / 2 + 10;
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r);
      g.addColorStop(0, "rgba(126,240,255,0.05)");
      g.addColorStop(0.8, "rgba(126,240,255,0.18)");
      g.addColorStop(1, "rgba(126,240,255,0.45)");
      ctx.fillStyle = g;
      circle(ctx, cx, cy, r);
      ctx.strokeStyle = "rgba(126,240,255,0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
      // a shine that slides around the bubble
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const a0 = this.time * 2;
      ctx.arc(cx, cy, r - 4, a0, a0 + 0.7);
      ctx.stroke();
    }
    if (this.magnetTime > 0) {
      ctx.strokeStyle = "rgba(255,90,90,0.4)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -this.time * 40;
      ctx.beginPath();
      ctx.arc(cx, cy, 60 + Math.sin(this.time * 8) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

// ---------- drawing helpers ----------
function ctxSet(ctx, s, tx, ty) {
  ctx.setTransform(s, 0, 0, s, tx, ty);
}

/** A box with a front, a lit top and a shaded side, so it looks solid. */
function box3d(ctx, x, y, w, h, color) {
  const D = BOX_DEPTH;
  const R = BOX_RISE;
  ctx.fillStyle = shade(color, -0.38);
  quad(ctx, x + w, y, x + w + D, y - R, x + w + D, y + h - R, x + w, y + h);
  ctx.fillStyle = shade(color, 0.3);
  quad(ctx, x, y, x + D, y - R, x + w + D, y - R, x + w, y);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(color, 0.12));
  g.addColorStop(1, shade(color, -0.22));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(x, y, w, 1.5);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(x + 4, y + h * 0.45, w - 8, 2);
}

function sparkle(ctx, x, y, r) {
  if (r <= 0) return;
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.25, y - r * 0.25);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.25, y + r * 0.25);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.25, y + r * 0.25);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.25, y - r * 0.25);
  ctx.closePath();
  ctx.fill();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  ctx.fill();
}

function tri(ctx, x1, y1, x2, y2, x3, y3) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
}

function quad(ctx, x1, y1, x2, y2, x3, y3, x4, y4) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function toRgb(c) {
  if (c.startsWith("#")) {
    const n = parseInt(c.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  return c.match(/\d+/g).slice(0, 3).map(Number); // "rgb(r,g,b)"
}

/** A color with transparency, from "#rrggbb" or "rgb(...)". */
function hexA(c, a) {
  const [r, g, b] = toRgb(c);
  return `rgba(${r},${g},${b},${a})`;
}

/** Blend two #rrggbb colors; t = 0 gives a, t = 1 gives b. */
function mixHex(a, b, t) {
  const ca = toRgb(a);
  const cb = toRgb(b);
  const m = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return "#" + m.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function circleHitsBox(cx, cy, r, b) {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
}
