// Firebase setup: anonymous sign-in + Cloud Firestore.
// No personal data is collected: a player is an anonymous id plus a nickname.
// Firebase SDK loaded straight from Google's CDN (no build step needed).
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getAuth, signInAnonymously, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

// Web app config (public values, safe to keep in the code).
const firebaseConfig = {
  apiKey: "AIzaSyANAmcejB-rFgDBduX87EAYHBFEfW8chtk",
  authDomain: "my-app1-c2f41.firebaseapp.com",
  projectId: "my-app1-c2f41",
  storageBucket: "my-app1-c2f41.firebasestorage.app",
  messagingSenderId: "230983208604",
  appId: "1:230983208604:web:cac8ec69f4b9b366e0a759",
};

export const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Local testing against the Firebase emulators: open http://localhost:5000/?emulator
export const USE_EMULATOR =
  ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("emulator");
if (USE_EMULATOR) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

export const ITEM_KEYS = ["shield", "magnet", "doubleCoins"];
const FREE_CHARACTERS = ["dan", "maya"];

export function emptyPlayer(nickname) {
  return {
    nickname,
    coins: 0,
    bestScore: 0,
    gamesPlayed: 0,
    items: { shield: 0, magnet: 0, doubleCoins: 0 },
    doubleJump: false,
    characters: [...FREE_CHARACTERS],
    character: "dan",
  };
}

/** Fill in fields that older saved players don't have yet. */
export function normalizePlayer(p) {
  const base = emptyPlayer(p.nickname);
  const characters = [...new Set([...FREE_CHARACTERS, ...(Array.isArray(p.characters) ? p.characters : [])])];
  return {
    ...base,
    ...p,
    items: { ...base.items, ...(p.items || {}) },
    characters,
    character: characters.includes(p.character) ? p.character : base.character,
  };
}

/** Signs in anonymously (or reuses the saved session) and returns the user id. */
export async function ensureUser() {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const cred = await signInAnonymously(auth);
  return cred.user.uid;
}

export async function loadPlayer(uid) {
  const snap = await getDoc(doc(db, "players", uid));
  return snap.exists() ? snap.data() : null;
}

/** Writes the whole player document (the security rules validate every field). */
export async function savePlayer(uid, p) {
  await setDoc(doc(db, "players", uid), {
    nickname: p.nickname,
    coins: p.coins,
    bestScore: p.bestScore,
    gamesPlayed: p.gamesPlayed,
    items: {
      shield: p.items.shield,
      magnet: p.items.magnet,
      doubleCoins: p.items.doubleCoins,
    },
    doubleJump: p.doubleJump,
    characters: p.characters,
    character: p.character,
    updatedAt: serverTimestamp(),
  });
}

export async function saveScore(uid, nickname, result) {
  await addDoc(collection(db, "scores"), {
    uid,
    nickname,
    score: result.score,
    distance: result.distance,
    coins: result.coins,
    zone: result.zone,
    createdAt: serverTimestamp(),
  });
}

/** All-time leaderboard: one row per player, by best score. */
export async function loadLeaderboard(max = 10) {
  const q = query(collection(db, "players"), orderBy("bestScore", "desc"), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, nickname: d.data().nickname, score: d.data().bestScore }));
}

// ---------- weekly leaderboard ----------
// Each week has its own collection: weeks/{weekId}/entries/{uid}.
// weekId is the date of that week's Sunday (UTC), e.g. "2026-12-13". A new week starts a fresh board.

export function currentWeekId(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay()); // back to Sunday
  return d.toISOString().slice(0, 10);
}

/** Save this run to the weekly board if it beats the player's best of the week. */
export async function saveWeekly(uid, nickname, score) {
  const ref = doc(db, "weeks", currentWeekId(), "entries", uid);
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data().best >= score) return;
  await setDoc(ref, { nickname, best: score, updatedAt: serverTimestamp() });
}

export async function loadWeeklyLeaderboard(max = 10) {
  const q = query(collection(db, "weeks", currentWeekId(), "entries"), orderBy("best", "desc"), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, nickname: d.data().nickname, score: d.data().best }));
}
