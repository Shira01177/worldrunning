import { RunnerGame } from "./game.js";
import { t, applyTranslations, toggleLang } from "./i18n.js";
import * as audio from "./audio.js";
import { ensureUser, loadPlayer, savePlayer, saveScore, saveWeekly, loadLeaderboard, loadWeeklyLeaderboard, emptyPlayer, normalizePlayer, USE_EMULATOR } from "./firebase.js";
import { CHARACTERS, getCharacter, drawPreview, animatePreview } from "./characters.js";

// Item names and descriptions come from i18n.js: item.<key>.name / item.<key>.desc
const SHOP = [
  { key: "shield", icon: "🛡️", price: 60 },
  { key: "magnet", icon: "🧲", price: 40 },
  { key: "doubleCoins", icon: "✖️2", price: 90 },
  { key: "doubleJump", icon: "🦘", price: 250, permanent: true },
];

const NICK_RE = /^[\p{L}\p{N} _\-]{2,16}$/u;
const LOCAL_KEY = "runner.player";

const $ = (id) => document.getElementById(id);

const state = {
  uid: null,
  player: null,
  online: false,
};

// ---------- screens ----------
let current = "welcome";
function show(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(`screen-${name}`).classList.add("active");
  current = name;
}

// Status lines remember their text key, so they can be re-translated when the language changes.
const statuses = {};
function setStatus(id, key, isError = false, vars = {}) {
  statuses[id] = { key, isError, vars };
  const el = $(id);
  el.textContent = key ? t(key, vars) : "";
  el.style.color = isError ? "#c0392b" : "";
}

// ---------- persistence ----------
function cacheLocal() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state.player));
}

function readLocal() {
  try {
    const p = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null");
    if (p && typeof p.nickname === "string") return normalizePlayer(p);
  } catch {
    /* ignore broken cache */
  }
  return null;
}

async function persist(statusId) {
  cacheLocal();
  if (!state.online) return false;
  try {
    await savePlayer(state.uid, state.player);
    return true;
  } catch (e) {
    console.error(e);
    if (statusId) setStatus(statusId, "common.saveError", true);
    return false;
  }
}

async function init() {
  const btn = $("btn-welcome");
  try {
    state.uid = await ensureUser();
    const remote = await loadPlayer(state.uid);
    state.online = true;
    state.player = remote ? normalizePlayer(remote) : readLocal();
    if (remote) cacheLocal();
  } catch (e) {
    console.error(e);
    state.online = false;
    state.player = readLocal();
    setStatus("welcome-status", "welcome.offline", true);
  }
  btn.disabled = false;
  btn.dataset.i18n = "welcome.start";
  btn.textContent = t("welcome.start");
}

// ---------- welcome / nickname ----------
$("btn-welcome").addEventListener("click", () => {
  if (state.player) openMenu();
  else openNick();
});

function openNick() {
  $("nick-input").value = state.player?.nickname || "";
  setStatus("nick-error", "");
  show("nick");
  $("nick-input").focus();
}

$("nick-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const nick = $("nick-input").value.trim().replace(/\s+/g, " ");
  if (!NICK_RE.test(nick)) {
    setStatus("nick-error", "nick.invalid", true);
    return;
  }
  state.player = state.player ? { ...state.player, nickname: nick } : emptyPlayer(nick);
  await persist("nick-error");
  openMenu();
});

// ---------- menu ----------
function activeLoadoutText() {
  const p = state.player;
  const parts = [];
  if (p.items.shield > 0) parts.push(`🛡️×${p.items.shield}`);
  if (p.items.magnet > 0) parts.push(`🧲×${p.items.magnet}`);
  if (p.items.doubleCoins > 0) parts.push(`✖️2×${p.items.doubleCoins}`);
  if (p.doubleJump) parts.push(`🦘 ${t("item.doubleJump.name")}`);
  return parts.length ? t("menu.powers", { list: parts.join("  ") }) : t("menu.noPowers");
}

function openMenu() {
  const p = state.player;
  $("menu-hello").textContent = t("menu.hello", { name: p.nickname });
  $("menu-coins").textContent = p.coins;
  $("menu-best").textContent = p.bestScore;
  $("menu-active").textContent = activeLoadoutText();
  show("menu"); // show first, so the preview canvas has its size
  animatePreview($("menu-char"), getCharacter(p.character));
  setStatus("menu-status", state.online ? "" : "menu.offline", !state.online);
}

$("btn-play").addEventListener("click", startRun);
$("btn-shop").addEventListener("click", openShop);
$("btn-board").addEventListener("click", () => openBoard("menu"));
$("btn-help").addEventListener("click", () => show("welcome"));
$("btn-rename").addEventListener("click", openNick);
document.querySelectorAll(".btn.back").forEach((b) => b.addEventListener("click", () => (backTarget === "over" ? show("over") : openMenu())));

// ---------- shop ----------
function openShop() {
  backTarget = "menu";
  show("shop"); // show first, so the preview canvases have their size
  renderShop();
  setStatus("shop-status", "");
}

function renderShop() {
  const p = state.player;
  $("shop-coins").textContent = p.coins;
  const list = $("shop-list");
  list.replaceChildren();
  for (const item of SHOP) {
    const owned = item.permanent ? (p.doubleJump ? t("shop.bought") : "") : p.items[item.key] > 0 ? t("shop.owned", { n: p.items[item.key] }) : "";
    const row = document.createElement("div");
    row.className = "shop-item";
    const icon = document.createElement("span");
    icon.className = "shop-icon";
    icon.textContent = item.icon;
    const info = document.createElement("div");
    info.className = "shop-info";
    const title = document.createElement("b");
    title.textContent = t(`item.${item.key}.name`) + (owned ? ` · ${owned}` : "");
    const desc = document.createElement("small");
    desc.textContent = t(`item.${item.key}.desc`);
    info.append(title, desc);
    const buy = document.createElement("button");
    buy.className = "btn primary";
    const soldOut = item.permanent && p.doubleJump;
    buy.textContent = soldOut ? "✓" : `${item.price} 🪙`;
    buy.disabled = soldOut || p.coins < item.price;
    buy.addEventListener("click", () => buyItem(item));
    row.append(icon, info, buy);
    list.append(row);
  }
  renderCharacters();
}

function renderCharacters() {
  const p = state.player;
  const grid = $("char-list");
  grid.replaceChildren();
  for (const ch of CHARACTERS) {
    const owned = p.characters.includes(ch.id);
    const selected = p.character === ch.id;
    const card = document.createElement("div");
    card.className = "char-card" + (selected ? " selected" : "");
    const canvas = document.createElement("canvas");
    canvas.className = "char-preview";
    const name = document.createElement("b");
    name.textContent = t(`char.${ch.id}`);
    const btn = document.createElement("button");
    btn.className = "btn" + (owned && !selected ? "" : " primary");
    if (selected) {
      btn.textContent = t("shop.selected");
      btn.disabled = true;
    } else if (owned) {
      btn.textContent = t("shop.select");
      btn.addEventListener("click", () => selectCharacter(ch));
    } else {
      btn.textContent = `${ch.price} 🪙`;
      btn.disabled = p.coins < ch.price;
      btn.addEventListener("click", () => buyCharacter(ch));
    }
    card.append(canvas, name, btn);
    grid.append(card);
    drawPreview(canvas, ch);
  }
}

async function buyCharacter(ch) {
  const p = state.player;
  if (p.coins < ch.price || p.characters.includes(ch.id)) return;
  p.coins -= ch.price;
  p.characters = [...p.characters, ch.id];
  p.character = ch.id; // wear it right away
  audio.play("buy");
  renderShop();
  const ok = await persist("shop-status");
  if (ok || !state.online) setStatus("shop-status", "shop.purchased", false, { name: t(`char.${ch.id}`) });
}

async function selectCharacter(ch) {
  state.player.character = ch.id;
  renderShop();
  await persist("shop-status");
}

async function buyItem(item) {
  const p = state.player;
  if (p.coins < item.price) return;
  p.coins -= item.price;
  if (item.permanent) p.doubleJump = true;
  else p.items[item.key] += 1;
  audio.play("buy");
  renderShop();
  const ok = await persist("shop-status");
  if (ok || !state.online) setStatus("shop-status", "shop.purchased", false, { name: t(`item.${item.key}.name`) });
}

// ---------- leaderboard ----------
let backTarget = "menu";
let boardTab = "week"; // "week" or "all"

async function openBoard(from) {
  backTarget = from;
  show("board");
  await renderBoard();
}

document.querySelectorAll(".tab").forEach((tab) =>
  tab.addEventListener("click", () => {
    boardTab = tab.dataset.tab;
    renderBoard();
  })
);

async function renderBoard() {
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === boardTab));
  $("board-note").textContent = boardTab === "week" ? t("board.weekNote") : "";
  const list = $("board-list");
  list.replaceChildren();
  if (!state.online) {
    setStatus("board-status", "board.offline", true);
    return;
  }
  setStatus("board-status", "board.loading");
  try {
    const tab = boardTab;
    const rows = tab === "week" ? await loadWeeklyLeaderboard(10) : await loadLeaderboard(10);
    if (tab !== boardTab) return; // the player switched tabs while loading
    setStatus("board-status", rows.length ? "" : "board.empty");
    const medals = ["🥇", "🥈", "🥉"];
    rows.forEach((r, i) => {
      const li = document.createElement("li");
      if (r.uid === state.uid) li.classList.add("me");
      const rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = medals[i] || String(i + 1);
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = r.nickname;
      const score = document.createElement("b");
      score.textContent = r.score;
      li.append(rank, name, score);
      list.append(li);
    });
  } catch (e) {
    console.error(e);
    setStatus("board-status", "board.error", true);
  }
}

// ---------- game ----------
const banner = $("zone-banner");
let currentZone = null;
let bannerTimer = 0;

const game = new RunnerGame($("game-canvas"), {
  onHud({ score, coins, zone, powers }) {
    $("hud-score").textContent = score;
    $("hud-coins").textContent = coins;
    $("hud-zone").textContent = t(`zone.${zone}`);
    $("hud-powers").textContent = powers;
  },
  onZone(name) {
    if (name !== currentZone) {
      if (currentZone) audio.play("zone");
      currentZone = name;
      audio.setMusicZone(name);
    }
    banner.textContent = `🌍 ${t(`zone.${name}`)}`;
    banner.classList.add("show");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => banner.classList.remove("show"), 1600);
  },
  onGameOver: finishRun,
  onSound: (name) => audio.play(name),
});
if (USE_EMULATOR) window.__game = game; // for local testing only

function startRun() {
  const p = state.player;
  // Each owned consumable is used once in this run.
  const loadout = {
    shield: p.items.shield > 0,
    magnet: p.items.magnet > 0,
    doubleCoins: p.items.doubleCoins > 0,
    doubleJump: p.doubleJump,
    character: getCharacter(p.character),
  };
  for (const k of ["shield", "magnet", "doubleCoins"]) if (loadout[k]) p.items[k] -= 1;
  cacheLocal();
  $("pause-overlay").classList.remove("show");
  show("game");
  currentZone = null;
  game.start(loadout);
  audio.startMusic(currentZone);
}

async function finishRun(result) {
  audio.stopMusic();
  const p = state.player;
  const newBest = result.score > p.bestScore;
  p.coins += result.coins;
  p.bestScore = Math.max(p.bestScore, result.score);
  p.gamesPlayed += 1;

  $("over-score").textContent = result.score;
  $("over-distance").textContent = t("over.meters", { n: result.distance });
  $("over-coins").textContent = `+${result.coins}`;
  $("over-best").textContent = newBest ? t("over.newBest") : "";
  if (newBest) setTimeout(() => audio.play("newBest"), 600);
  setStatus("over-status", state.online ? "over.saving" : "over.offline", !state.online);
  setTimeout(() => show("over"), 300);

  const ok = await persist("over-status");
  if (ok) {
    try {
      await saveScore(state.uid, p.nickname, result);
      await saveWeekly(state.uid, p.nickname, result.score);
      setStatus("over-status", "over.saved");
    } catch (e) {
      console.error(e);
      setStatus("over-status", "over.saveError", true);
    }
  }
}

$("btn-again").addEventListener("click", startRun);
$("btn-over-menu").addEventListener("click", openMenu);
$("btn-over-board").addEventListener("click", () => openBoard("over"));

function togglePause() {
  if (current !== "game" || !game.running) return;
  document.activeElement?.blur(); // so Space (jump) doesn't press the pause button again
  if (game.paused) {
    $("pause-overlay").classList.remove("show");
    game.resume();
    audio.startMusic(currentZone);
  } else {
    game.pause();
    audio.stopMusic();
    $("pause-overlay").classList.add("show");
  }
}
$("btn-pause").addEventListener("click", togglePause);
$("btn-resume").addEventListener("click", togglePause);
$("btn-quit").addEventListener("click", async () => {
  game.stop();
  audio.stopMusic();
  $("pause-overlay").classList.remove("show");
  openMenu();
  await persist(); // consumed items stay consumed
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && current === "game" && game.running && !game.paused) togglePause();
});

// Keyboard
document.addEventListener("keydown", (e) => {
  if (current !== "game") return;
  if (["Space", "ArrowUp", "KeyW"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) game.jump();
  } else if (["ArrowDown", "KeyS"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) game.slideStart();
  } else if (["KeyP", "Escape"].includes(e.code)) {
    togglePause();
  }
});
document.addEventListener("keyup", (e) => {
  if (["ArrowDown", "KeyS"].includes(e.code)) game.slideEnd();
});

// Touch / mouse on the game area: tap = jump, swipe down = slide
const canvas = $("game-canvas");
let touchStart = null;
canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse") {
    game.jump();
    return;
  }
  touchStart = { y: e.clientY, slid: false };
});
canvas.addEventListener("pointermove", (e) => {
  if (!touchStart || touchStart.slid) return;
  if (e.clientY - touchStart.y > 30) {
    touchStart.slid = true;
    game.slideStart();
    game.slideEnd();
  }
});
canvas.addEventListener("pointerup", () => {
  if (touchStart && !touchStart.slid) game.jump();
  touchStart = null;
});
canvas.addEventListener("pointercancel", () => (touchStart = null));

// On-screen buttons (phones)
$("touch-jump").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  game.jump();
});
$("touch-slide").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  game.slideStart();
});
["pointerup", "pointercancel", "pointerleave"].forEach((t) => $("touch-slide").addEventListener(t, () => game.slideEnd()));

// ---------- sound ----------
// Browsers start audio only after a user gesture.
["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => audio.unlock(), { capture: true }));

function renderMuteButtons() {
  const muted = audio.isMuted();
  document.querySelectorAll(".mute-btn").forEach((b) => {
    b.textContent = muted ? "🔇" : "🔊";
    b.setAttribute("aria-label", t(muted ? "sound.unmute" : "sound.mute"));
    b.title = b.getAttribute("aria-label");
  });
}
document.querySelectorAll(".mute-btn").forEach((b) =>
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    b.blur(); // so Space (jump) doesn't press this button again
    audio.toggleMuted();
    renderMuteButtons();
  })
);
// A soft click for menu buttons (not the big ones that start a run).
document.addEventListener("click", (e) => {
  const b = e.target.closest(".btn, .lang-btn");
  if (b && !b.disabled && !b.classList.contains("primary")) audio.play("click");
});

// ---------- language ----------
document.querySelectorAll(".lang-btn").forEach((b) =>
  b.addEventListener("click", () => {
    toggleLang();
    for (const [id, st] of Object.entries(statuses)) setStatus(id, st.key, st.isError, st.vars);
    if (current === "menu") openMenu();
    if (current === "board") renderBoard();
    renderMuteButtons();
  })
);

applyTranslations();
renderMuteButtons();
init();
