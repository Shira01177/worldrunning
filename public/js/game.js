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

// Zone names are translated in i18n.js (zone.<key>).
export const ZONES = [
  { key: "forest", sky: ["#7cc8f5", "#d9f4ff"], far: "#5fa86d", ground: "#4b8f3c", dirt: "#6b4a2b", block: "#7a4b24", bar: "#3f6e30", decor: "tree" },
  { key: "desert", sky: ["#ffb85c", "#fff0c9"], far: "#d99a4e", ground: "#e2b45e", dirt: "#b9853a", block: "#2f8f4e", bar: "#8a5a2b", decor: "cactus" },
  { key: "ice", sky: ["#a9dcff", "#f2fbff"], far: "#c4e2f5", ground: "#eef8ff", dirt: "#9cc9e6", block: "#5ba9d6", bar: "#3e7fa8", decor: "pine" },
  { key: "city", sky: ["#5a6fd1", "#f2b5cf"], far: "#38406e", ground: "#5a606b", dirt: "#33363d", block: "#e8b730", bar: "#d9534f", decor: "building" },
  { key: "volcano", sky: ["#2a0f0f", "#ff6a2b"], far: "#5a2020", ground: "#3b2b2b", dirt: "#1e1414", block: "#ff5a1f", bar: "#8f1d1d", decor: "rock" },
];

const POWER_ICONS = { shield: "🛡️", magnet: "🧲", double: "✖️2" };

const rand = (a, b) => a + Math.random() * (b - a);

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
    if (this.running && this.paused) this.draw();
  }

  /** @param {{shield:boolean, magnet:boolean, doubleCoins:boolean, doubleJump:boolean}} loadout */
  start(loadout) {
    this.resize();
    this.loadout = loadout;
    this.speed = START_SPEED;
    this.time = 0;
    this.distancePx = 0;
    this.coinsPicked = 0;
    this.coinsEarned = 0;
    this.zoneIndex = 0;
    this.player = { y: GROUND - PLAYER_H, vy: 0, onGround: true, jumpsLeft: 0, sliding: false, slideTimer: 0, slideHeld: false, invuln: 0, anim: 0 };
    this.shield = loadout.shield;
    this.magnetTime = loadout.magnet ? 15 : 0;
    this.doubleTime = 0;
    this.doubleAllRun = loadout.doubleCoins;
    this.obstacles = [];
    this.coins = [];
    this.powers = [];
    this.particles = [];
    this.nextSpawn = 500;
    this.decorOffset = 0;
    this.farOffset = 0;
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
  jump() {
    if (!this.running || this.paused) return;
    const p = this.player;
    p.sliding = false;
    p.slideHeld = false;
    if (p.onGround) {
      p.vy = -JUMP_V;
      p.onGround = false;
      p.jumpsLeft = this.loadout.doubleJump ? 1 : 0;
      this.sound("jump");
    } else if (p.jumpsLeft > 0) {
      p.vy = -JUMP_V * 0.85;
      p.jumpsLeft--;
      this.sound("doubleJump");
      this.burst(PLAYER_X + PLAYER_W / 2, p.y + PLAYER_H, "#ffffff", 6);
    }
  }

  slideStart() {
    if (!this.running || this.paused) return;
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
    this.time += dt;
    this.speed = Math.min(MAX_SPEED, START_SPEED + this.time * 9);
    const dx = this.speed * dt;
    this.distancePx += dx;
    this.farOffset += dx * 0.15;
    this.decorOffset += dx * 0.45;

    // Zones
    const meters = this.distancePx / PX_PER_METER;
    const zi = Math.floor(meters / ZONE_LENGTH) % ZONES.length;
    if (zi !== this.zoneIndex) {
      this.zoneIndex = zi;
      this.hooks.onZone(ZONES[zi].key);
    }

    // Player physics
    const p = this.player;
    p.anim += dt * (this.speed / 40);
    if (p.invuln > 0) p.invuln -= dt;
    if (p.sliding && !p.slideHeld) {
      p.slideTimer -= dt;
      if (p.slideTimer <= 0) p.sliding = false;
    }
    if (!p.onGround) {
      p.vy += GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y >= GROUND - PLAYER_H) {
        p.y = GROUND - PLAYER_H;
        p.vy = 0;
        p.onGround = true;
      }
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

    for (const part of this.particles) {
      part.life -= dt;
      part.x += part.vx * dt - dx * 0.5;
      part.y += part.vy * dt;
      part.vy += 900 * dt;
    }
    this.particles = this.particles.filter((part) => part.life > 0);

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
        this.coinsPicked++;
        this.coinsEarned += this.doubleAllRun || this.doubleTime > 0 ? 2 : 1;
        this.sound("coin");
        this.burst(c.x, c.y, "#ffd23f", 4);
      }
    }

    for (const pw of this.powers) {
      if (circleHitsBox(pw.x, pw.y, 16, box)) {
        pw.taken = true;
        if (pw.kind === "shield") this.shield = true;
        if (pw.kind === "magnet") this.magnetTime = 10;
        if (pw.kind === "double") this.doubleTime = 12;
        this.sound("power");
        this.burst(pw.x, pw.y, "#7ef0ff", 10);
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
          this.sound("shieldBreak");
          this.burst(o.x + o.w / 2, o.y + o.h / 2, "#7ef0ff", 16);
        } else {
          this.burst(cx, cy, "#ff4d4d", 20);
          this.sound("hit");
          this.draw();
          this.gameOver();
          return;
        }
      }
    }

    this.emitHud();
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

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      this.particles.push({ x, y, vx: rand(-180, 180), vy: rand(-380, -60), life: rand(0.3, 0.6), color });
    }
  }

  results() {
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
  draw() {
    const ctx = this.ctx;
    const z = ZONES[this.zoneIndex];
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Sky fills the whole canvas.
    const sky = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    sky.addColorStop(0, z.sky[0]);
    sky.addColorStop(1, z.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, this.offsetY * this.scale);
    const W = this.viewW;

    // Far hills / skyline
    ctx.fillStyle = z.far;
    if (z.decor === "building") {
      for (let i = -1; i < W / 70 + 2; i++) {
        const bx = i * 70 - (this.farOffset % 70);
        const seed = Math.floor((this.farOffset + i * 70) / 70);
        const bh = 60 + ((seed * 37) % 90);
        ctx.fillRect(bx, GROUND - 40 - bh, 58, bh + 40);
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      for (let x = 0; x <= W + 20; x += 20) {
        const wx = x + this.farOffset;
        ctx.lineTo(x, GROUND - 70 - Math.sin(wx / 140) * 35 - Math.sin(wx / 57) * 12);
      }
      ctx.lineTo(W + 20, GROUND);
      ctx.closePath();
      ctx.fill();
    }

    // Mid decor
    const spacing = 180;
    for (let i = -1; i < W / spacing + 2; i++) {
      const dx = i * spacing - (this.decorOffset % spacing);
      const seed = Math.floor((this.decorOffset + i * spacing) / spacing);
      if (seed % 3 === 1) continue;
      this.drawDecor(z.decor, dx + ((seed * 53) % 60), GROUND);
    }

    // Ground
    ctx.fillStyle = z.ground;
    ctx.fillRect(-10, GROUND, W + 20, 18);
    ctx.fillStyle = z.dirt;
    ctx.fillRect(-10, GROUND + 18, W + 20, this.viewH);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    const stripe = 48;
    const off = this.distancePx % stripe;
    for (let x = -off; x < W + stripe; x += stripe) ctx.fillRect(x, GROUND + 26, 24, 5);

    // Obstacles
    for (const o of this.obstacles) {
      if (o.hit) continue;
      ctx.fillStyle = o.color;
      if (o.kind === "bar") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(o.x + 6, o.y - 400, 4, 400);
        ctx.fillRect(o.x + o.w - 10, o.y - 400, 4, 400);
        ctx.fillStyle = o.color;
        roundRect(ctx, o.x, o.y, o.w, o.h, 6);
        ctx.fillStyle = "#ffd23f";
        for (let sy = o.y + o.h - 22; sy < o.y + o.h - 6; sy += 8) ctx.fillRect(o.x + 4, sy, o.w - 8, 3);
      } else {
        roundRect(ctx, o.x, o.y, o.w, o.h, 5);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(o.x + 4, o.y + 4, o.w - 8, 5);
      }
    }

    // Coins
    for (const c of this.coins) {
      const squash = Math.abs(Math.sin(this.time * 6 + c.x / 50));
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, COIN_R * (0.35 + 0.65 * squash), COIN_R, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#c99700";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Power-ups
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "22px sans-serif";
    for (const pw of this.powers) {
      const bob = Math.sin(this.time * 4 + pw.x / 40) * 5;
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(pw.x, pw.y + bob, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000";
      ctx.fillText(pw.kind === "double" ? "×2" : POWER_ICONS[pw.kind], pw.x, pw.y + bob + 1);
    }

    this.drawPlayer();

    for (const part of this.particles) {
      ctx.globalAlpha = Math.max(0, part.life * 2);
      ctx.fillStyle = part.color;
      ctx.fillRect(part.x - 3, part.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  drawDecor(kind, x, g) {
    const ctx = this.ctx;
    switch (kind) {
      case "tree":
        ctx.fillStyle = "#6b4a2b";
        ctx.fillRect(x - 5, g - 50, 10, 50);
        ctx.fillStyle = "#3d7a34";
        ctx.beginPath();
        ctx.arc(x, g - 68, 30, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "cactus":
        ctx.fillStyle = "#3f9a5a";
        roundRect(ctx, x - 8, g - 70, 16, 70, 8);
        roundRect(ctx, x - 26, g - 50, 10, 26, 5);
        roundRect(ctx, x - 26, g - 32, 22, 9, 4);
        roundRect(ctx, x + 16, g - 58, 10, 24, 5);
        roundRect(ctx, x + 6, g - 40, 20, 9, 4);
        break;
      case "pine":
        ctx.fillStyle = "#2f6f5a";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(x, g - 90 + i * 22);
          ctx.lineTo(x - 26 + i * -4, g - 44 + i * 18);
          ctx.lineTo(x + 26 + i * 4, g - 44 + i * 18);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(x, g - 90);
        ctx.lineTo(x - 10, g - 72);
        ctx.lineTo(x + 10, g - 72);
        ctx.closePath();
        ctx.fill();
        break;
      case "building":
        ctx.fillStyle = "#2a2f52";
        ctx.fillRect(x - 30, g - 110, 60, 110);
        ctx.fillStyle = "#ffe08a";
        for (let wy = g - 100; wy < g - 15; wy += 20) {
          for (let wx = x - 22; wx < x + 22; wx += 16) ctx.fillRect(wx, wy, 8, 10);
        }
        break;
      case "rock":
        ctx.fillStyle = "#241818";
        ctx.beginPath();
        ctx.moveTo(x - 34, g);
        ctx.lineTo(x - 14, g - 46);
        ctx.lineTo(x + 8, g - 30);
        ctx.lineTo(x + 30, g);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ff6a2b";
        ctx.fillRect(x - 15, g - 44, 4, 30);
        break;
    }
  }

  drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    const b = this.playerBox();
    if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.45;

    const body = "#ff7a18";
    const skin = "#ffd0a6";
    if (p.sliding && p.onGround) {
      // Sliding: low, stretched pose
      ctx.fillStyle = body;
      roundRect(ctx, b.x, b.y + 6, b.w - 12, b.h - 6, 8);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(b.x + b.w - 8, b.y + 10, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const legSwing = p.onGround ? Math.sin(p.anim) * 9 : 6;
      ctx.strokeStyle = "#2b2b44";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y + b.h - 16);
      ctx.lineTo(b.x + b.w / 2 + legSwing, b.y + b.h - 2);
      ctx.moveTo(b.x + b.w / 2, b.y + b.h - 16);
      ctx.lineTo(b.x + b.w / 2 - legSwing, b.y + b.h - 2);
      ctx.stroke();
      ctx.fillStyle = body;
      roundRect(ctx, b.x + 4, b.y + 16, b.w - 8, b.h - 30, 8);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2 + 2, b.y + 9, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8505b"; // headband
      ctx.fillRect(b.x + b.w / 2 - 8, b.y + 3, 20, 4);
    }
    ctx.globalAlpha = 1;

    if (this.shield) {
      ctx.strokeStyle = "rgba(126,240,255,0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) / 2 + 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.magnetTime > 0) {
      ctx.strokeStyle = "rgba(255,90,90,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 60 + Math.sin(this.time * 8) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function circleHitsBox(cx, cy, r, b) {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
}
