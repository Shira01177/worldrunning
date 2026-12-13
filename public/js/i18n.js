// All game texts in Hebrew and English.
// HTML elements use data-i18n="key" (text) or data-i18n-attr="attr:key" (attributes).
// Code uses t("key", { name: value }) with {name} placeholders.

const STRINGS = {
  he: {
    "app.title": "ריצת העולמות",
    "lang.switch": "English",
    "sound.mute": "השתקה",
    "sound.unmute": "הפעלת צליל",
    "welcome.tagline": "רצים דרך יער, מדבר, קרח, עיר והר געש, אוספים מטבעות וקונים כוחות על.",
    "welcome.howto": "איך משחקים",
    "welcome.jumpLabel": "קפיצה:",
    "welcome.jump": "רווח / חץ למעלה, או נגיעה במסך",
    "welcome.slideLabel": "החלקה:",
    "welcome.slide": "חץ למטה, או החלקת אצבע למטה",
    "welcome.pauseLabel": "השהיה:",
    "welcome.pause": "P או כפתור ⏸",
    "welcome.coins": "🪙 אספו מטבעות: הם הכסף לחנות",
    "welcome.obstacles": "🧱 קפצו מעל מכשולים על הקרקע, ⛔ החליקו מתחת למחסומים באוויר",
    "welcome.powers": "🛡️ מגן, 🧲 מגנט ו-✖️2 מופיעים לפעמים בדרך",
    "welcome.zones": "כל 800 מטר עוברים לעולם חדש, והקצב עולה",
    "welcome.loading": "טוען…",
    "welcome.start": "בואו נתחיל!",
    "welcome.offline": "אין חיבור לשרת. אפשר לשחק, אבל התוצאות לא יישמרו בלוח המובילים.",
    "nick.title": "בחרו כינוי",
    "nick.privacy": "הכינוי יופיע בלוח המובילים. אנחנו לא שומרים שום מידע אישי מעבר לכינוי.",
    "nick.placeholder": "2–16 תווים",
    "nick.save": "שמירה",
    "nick.invalid": "הכינוי צריך להיות באורך 2–16 תווים: אותיות, מספרים, רווח, _ או -",
    "menu.hello": "שלום, {name}!",
    "menu.coins": "מטבעות",
    "menu.best": "שיא אישי",
    "menu.play": "▶ לרוץ!",
    "menu.shop": "🛒 חנות",
    "menu.board": "🏆 לוח מובילים",
    "menu.help": "הוראות",
    "menu.rename": "שינוי כינוי",
    "menu.powers": "כוחות שלך: {list}",
    "menu.noPowers": "אין לך עדיין כוחות על. אפשר לקנות בחנות.",
    "menu.offline": "מצב לא מקוון: התוצאות נשמרות רק במכשיר הזה.",
    "shop.title": "🛒 חנות",
    "shop.youHave": "יש לך",
    "shop.owned": "יש לך {n}",
    "shop.bought": "נרכש",
    "shop.purchased": "קנית {name}!",
    "shop.powers": "כוחות על",
    "shop.characters": "דמויות",
    "shop.select": "בחירה",
    "shop.selected": "נבחר ✓",
    "char.dan": "דן",
    "char.maya": "מאיה",
    "char.yael": "יעל",
    "char.omer": "עומר",
    "char.lior": "ליאור",
    "char.avi": "אבי",
    "char.tamar": "תמר",
    "char.ben": "בן",
    "item.shield.name": "מגן",
    "item.shield.desc": "הריצה הבאה מתחילה עם מגן שסופג פגיעה אחת",
    "item.magnet.name": "מגנט",
    "item.magnet.desc": "מושך מטבעות ב-15 השניות הראשונות של הריצה הבאה",
    "item.doubleCoins.name": "כפל מטבעות",
    "item.doubleCoins.desc": "כל מטבע שווה 2 לאורך כל הריצה הבאה",
    "item.doubleJump.name": "קפיצה כפולה",
    "item.doubleJump.desc": "קנייה אחת, לתמיד: קפיצה נוספת באוויר",
    "board.title": "🏆 לוח מובילים",
    "board.offline": "לוח המובילים זמין רק כשיש חיבור לשרת.",
    "board.week": "השבוע",
    "board.all": "כל הזמנים",
    "board.weekNote": "הלוח מתאפס בכל יום ראשון",
    "board.loading": "טוען…",
    "board.empty": "עדיין אין תוצאות. היו הראשונים!",
    "board.error": "לא הצלחנו לטעון את לוח המובילים.",
    "common.back": "חזרה",
    "common.saveError": "לא הצלחנו לשמור בשרת. ננסה שוב בפעם הבאה.",
    "hud.score": "ניקוד",
    "game.pause": "השהיה",
    "game.jump": "קפיצה",
    "game.slide": "החלקה",
    "game.rotate": "🔄 סובבו את הטלפון למסך רחב יותר",
    "pause.title": "הפסקה",
    "pause.resume": "המשך",
    "pause.quit": "יציאה לתפריט",
    "over.title": "הריצה הסתיימה",
    "over.score": "ניקוד",
    "over.distance": "מרחק",
    "over.coins": "מטבעות",
    "over.meters": "{n} מ׳",
    "over.newBest": "🎉 שיא אישי חדש!",
    "over.saving": "שומר תוצאה…",
    "over.saved": "התוצאה נשמרה ✓",
    "over.saveError": "לא הצלחנו לשמור את התוצאה בשרת.",
    "over.offline": "מצב לא מקוון: התוצאה נשמרה רק במכשיר הזה.",
    "over.again": "שוב!",
    "over.menu": "תפריט",
    "zone.forest": "יער",
    "zone.desert": "מדבר",
    "zone.ice": "קרח",
    "zone.city": "עיר",
    "zone.volcano": "הר געש",
  },
  en: {
    "app.title": "World Runner",
    "lang.switch": "עברית",
    "sound.mute": "Mute",
    "sound.unmute": "Unmute",
    "welcome.tagline": "Run through forest, desert, ice, city and volcano, collect coins and buy superpowers.",
    "welcome.howto": "How to play",
    "welcome.jumpLabel": "Jump:",
    "welcome.jump": "Space / Up arrow, or tap the screen",
    "welcome.slideLabel": "Slide:",
    "welcome.slide": "Down arrow, or swipe down",
    "welcome.pauseLabel": "Pause:",
    "welcome.pause": "P or the ⏸ button",
    "welcome.coins": "🪙 Collect coins: they're your money for the shop",
    "welcome.obstacles": "🧱 Jump over obstacles on the ground, ⛔ slide under barriers in the air",
    "welcome.powers": "🛡️ Shield, 🧲 Magnet and ✖️2 sometimes appear on the way",
    "welcome.zones": "Every 800 meters you reach a new world, and the pace picks up",
    "welcome.loading": "Loading…",
    "welcome.start": "Let's go!",
    "welcome.offline": "No connection to the server. You can play, but scores won't reach the leaderboard.",
    "nick.title": "Choose a nickname",
    "nick.privacy": "Your nickname appears on the leaderboard. We don't store any personal information besides it.",
    "nick.placeholder": "2–16 characters",
    "nick.save": "Save",
    "nick.invalid": "Nickname must be 2–16 characters: letters, numbers, space, _ or -",
    "menu.hello": "Hi, {name}!",
    "menu.coins": "Coins",
    "menu.best": "Best score",
    "menu.play": "▶ Run!",
    "menu.shop": "🛒 Shop",
    "menu.board": "🏆 Leaderboard",
    "menu.help": "How to play",
    "menu.rename": "Change nickname",
    "menu.powers": "Your powers: {list}",
    "menu.noPowers": "No superpowers yet. You can buy some in the shop.",
    "menu.offline": "Offline: scores are saved on this device only.",
    "shop.title": "🛒 Shop",
    "shop.youHave": "You have",
    "shop.owned": "You have {n}",
    "shop.bought": "Owned",
    "shop.purchased": "You bought {name}!",
    "shop.powers": "Superpowers",
    "shop.characters": "Characters",
    "shop.select": "Select",
    "shop.selected": "Selected ✓",
    "char.dan": "Dan",
    "char.maya": "Maya",
    "char.yael": "Yael",
    "char.omer": "Omer",
    "char.lior": "Lior",
    "char.avi": "Avi",
    "char.tamar": "Tamar",
    "char.ben": "Ben",
    "item.shield.name": "Shield",
    "item.shield.desc": "Your next run starts with a shield that absorbs one hit",
    "item.magnet.name": "Magnet",
    "item.magnet.desc": "Pulls in coins for the first 15 seconds of your next run",
    "item.doubleCoins.name": "Double coins",
    "item.doubleCoins.desc": "Every coin is worth 2 for your whole next run",
    "item.doubleJump.name": "Double jump",
    "item.doubleJump.desc": "Buy once, keep forever: an extra jump in the air",
    "board.title": "🏆 Leaderboard",
    "board.offline": "The leaderboard needs a connection to the server.",
    "board.week": "This week",
    "board.all": "All time",
    "board.weekNote": "Resets every Sunday",
    "board.loading": "Loading…",
    "board.empty": "No scores yet. Be the first!",
    "board.error": "Couldn't load the leaderboard.",
    "common.back": "Back",
    "common.saveError": "Couldn't save to the server. We'll try again next time.",
    "hud.score": "Score",
    "game.pause": "Pause",
    "game.jump": "Jump",
    "game.slide": "Slide",
    "game.rotate": "🔄 Turn your phone sideways for a wider view",
    "pause.title": "Paused",
    "pause.resume": "Resume",
    "pause.quit": "Quit to menu",
    "over.title": "Run over",
    "over.score": "Score",
    "over.distance": "Distance",
    "over.coins": "Coins",
    "over.meters": "{n} m",
    "over.newBest": "🎉 New personal best!",
    "over.saving": "Saving score…",
    "over.saved": "Score saved ✓",
    "over.saveError": "Couldn't save your score to the server.",
    "over.offline": "Offline: score saved on this device only.",
    "over.again": "Again!",
    "over.menu": "Menu",
    "zone.forest": "Forest",
    "zone.desert": "Desert",
    "zone.ice": "Ice",
    "zone.city": "City",
    "zone.volcano": "Volcano",
  },
};

const LANG_KEY = "runner.lang";
// Hebrew by default; the player's choice is remembered on this device.
let lang = STRINGS[localStorage.getItem(LANG_KEY)] ? localStorage.getItem(LANG_KEY) : "he";

export function getLang() {
  return lang;
}

/** Translate a key; {placeholders} are filled from vars. Falls back to Hebrew, then to the key. */
export function t(key, vars = {}) {
  const text = STRINGS[lang][key] ?? STRINGS.he[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}

/** Fill every element marked with data-i18n / data-i18n-attr, and set page direction. */
export function applyTranslations(root = document) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
  document.title = t("app.title");
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":");
      el.setAttribute(attr.trim(), t(key.trim()));
    }
  });
}

export function setLang(next) {
  if (!(next in STRINGS)) return;
  lang = next;
  localStorage.setItem(LANG_KEY, next);
  applyTranslations();
}

export function toggleLang() {
  setLang(lang === "he" ? "en" : "he");
}
