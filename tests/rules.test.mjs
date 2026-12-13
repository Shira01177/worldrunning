// Security rules tests. Run with: npm run test:rules
import { readFileSync } from "node:fs";
import { test, before, after, beforeEach } from "node:test";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, deleteDoc, addDoc, collection, serverTimestamp, updateDoc } from "firebase/firestore";

let env;
const player = (over = {}) => ({
  nickname: "שירה",
  coins: 10,
  bestScore: 100,
  gamesPlayed: 1,
  items: { shield: 0, magnet: 0, doubleCoins: 0 },
  doubleJump: false,
  characters: ["dan", "maya"],
  character: "dan",
  updatedAt: serverTimestamp(),
  ...over,
});
const score = (uid, over = {}) => ({
  uid, nickname: "שירה", score: 120, distance: 100, coins: 2, zone: "יער", createdAt: serverTimestamp(), ...over,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-runner",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
after(async () => env.cleanup());
beforeEach(async () => env.clearFirestore());

const db = (uid) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

test("signed-out users can't read or write", async () => {
  await assertFails(getDoc(doc(db(), "players/alice")));
  await assertFails(setDoc(doc(db(), "players/alice"), player()));
});

test("player can create and read own doc", async () => {
  await assertSucceeds(setDoc(doc(db("alice"), "players/alice"), player()));
  await assertSucceeds(getDoc(doc(db("bob"), "players/alice"))); // leaderboard reads
});

test("can't write someone else's doc", async () => {
  await assertFails(setDoc(doc(db("bob"), "players/alice"), player()));
});

test("rejects extra fields (e.g. personal info)", async () => {
  await assertFails(setDoc(doc(db("alice"), "players/alice"), player({ email: "x@y.com" })));
});

test("rejects bad nickname and bad numbers", async () => {
  await assertFails(setDoc(doc(db("alice"), "players/alice"), player({ nickname: "x" })));
  await assertFails(setDoc(doc(db("alice"), "players/alice"), player({ nickname: "a".repeat(17) })));
  await assertFails(setDoc(doc(db("alice"), "players/alice"), player({ coins: -5 })));
  await assertFails(setDoc(doc(db("alice"), "players/alice"), player({ bestScore: 1.5 })));
  await assertFails(setDoc(doc(db("alice"), "players/alice"), player({ items: { shield: 1 } })));
});

test("best score can't go down, but coins can (shopping)", async () => {
  const a = db("alice");
  await assertSucceeds(setDoc(doc(a, "players/alice"), player({ bestScore: 500 })));
  await assertFails(setDoc(doc(a, "players/alice"), player({ bestScore: 100 })));
  await assertSucceeds(setDoc(doc(a, "players/alice"), player({ bestScore: 500, coins: 0 })));
});

test("characters: only known ids, and the chosen one must be owned", async () => {
  const a = db("alice");
  await assertSucceeds(setDoc(doc(a, "players/alice"), player({ characters: ["dan", "maya", "tamar"], character: "tamar" })));
  await assertFails(setDoc(doc(a, "players/alice"), player({ characters: ["dan", "maya", "hacker"], character: "dan" })));
  await assertFails(setDoc(doc(a, "players/alice"), player({ character: "ben" }))); // not owned
  await assertFails(setDoc(doc(a, "players/alice"), player({ characters: [], character: "dan" })));
  await assertFails(setDoc(doc(a, "players/alice"), player({ characters: "dan" })));
});

test("can't delete player docs", async () => {
  const a = db("alice");
  await assertSucceeds(setDoc(doc(a, "players/alice"), player()));
  await assertFails(deleteDoc(doc(a, "players/alice")));
});

test("scores: create own only, never edit or delete", async () => {
  const a = db("alice");
  const ref = await assertSucceeds(addDoc(collection(a, "scores"), score("alice")));
  await assertFails(addDoc(collection(a, "scores"), score("bob")));
  await assertFails(addDoc(collection(a, "scores"), score("alice", { phone: "050" })));
  await assertFails(updateDoc(ref, { score: 99999 }));
  await assertFails(deleteDoc(ref));
});

// Same calculation as currentWeekId() in public/js/firebase.js
function weekId(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}
const entry = (over = {}) => ({ nickname: "שירה", best: 300, updatedAt: serverTimestamp(), ...over });

test("weekly: write own entry for the current week only", async () => {
  const a = db("alice");
  const w = weekId();
  await assertSucceeds(setDoc(doc(a, `weeks/${w}/entries/alice`), entry()));
  await assertSucceeds(getDoc(doc(db("bob"), `weeks/${w}/entries/alice`)));
  await assertFails(setDoc(doc(db("bob"), `weeks/${w}/entries/alice`), entry()));
  const lastWeek = weekId(new Date(Date.now() - 7 * 24 * 3600 * 1000));
  await assertFails(setDoc(doc(a, `weeks/${lastWeek}/entries/alice`), entry()));
  const notSunday = new Date(w + "T00:00:00Z"); notSunday.setUTCDate(notSunday.getUTCDate() + 1);
  await assertFails(setDoc(doc(a, `weeks/${notSunday.toISOString().slice(0, 10)}/entries/alice`), entry()));
  await assertFails(setDoc(doc(a, `weeks/hello/entries/alice`), entry()));
});

test("weekly: best can't go down, no extra fields, no delete", async () => {
  const a = db("alice");
  const ref = doc(a, `weeks/${weekId()}/entries/alice`);
  await assertSucceeds(setDoc(ref, entry({ best: 500 })));
  await assertFails(setDoc(ref, entry({ best: 100 })));
  await assertSucceeds(setDoc(ref, entry({ best: 900 })));
  await assertFails(setDoc(ref, entry({ best: 1000, email: "x@y.z" })));
  await assertFails(deleteDoc(ref));
});

test("other collections are closed", async () => {
  await assertFails(setDoc(doc(db("alice"), "secrets/x"), { a: 1 }));
  await assertFails(getDoc(doc(db("alice"), "secrets/x")));
});
