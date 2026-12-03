// Saved words + spaced repetition + preferences, all in localStorage.
const WORDS_KEY = 'gg.words.v1';
const PREFS_KEY = 'gg.prefs.v1';
const MIN = 60e3, DAY = 864e5;

function load(key, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return { ...fallback }; }
}

export const prefs = load(PREFS_KEY, {
  lang: 'all', level: 'A2', topic: 'all', english: false, furigana: true, cardLang: 'all', cardMode: 'flip', popTrigger: 'hover', popPos: 'above',
});
export function setPref(k, v) { prefs[k] = v; localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); }

let words = load(WORDS_KEY, {});
const persist = () => localStorage.setItem(WORDS_KEY, JSON.stringify(words));
export const keyOf = (lang, l) => `${lang}|${l}`;

export const allWords = () => Object.values(words).sort((a, b) => b.added - a.added);
export const isSaved = (lang, l) => !!words[keyOf(lang, l)];

export function saveWord(w) {
  const key = keyOf(w.lang, w.l);
  if (words[key]) return words[key];
  words[key] = { ...w, key, added: Date.now(), srs: { due: Date.now(), ivl: 0, ease: 2.5, reps: 0, lapses: 0 } };
  persist();
  return words[key];
}
export function removeWord(key) { delete words[key]; persist(); }

// Simplified SM-2. ivl is in days; 0 = still learning.
export function preview(srs, rating) {
  let { ivl, ease, reps, lapses } = srs;
  if (rating === 'again') return { due: Date.now() + 10 * MIN, ivl: 0, ease: Math.max(1.3, ease - 0.2), reps: 0, lapses: lapses + 1 };
  if (rating === 'good') ivl = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(Math.max(ivl, 1) * ease);
  if (rating === 'easy') { ivl = reps === 0 ? 4 : Math.round(Math.max(ivl, 1) * ease * 1.3); ease += 0.15; }
  return { due: Date.now() + ivl * DAY, ivl, ease, reps: reps + 1, lapses };
}
export function rate(key, rating) {
  const w = words[key];
  if (!w) return;
  w.srs = preview(w.srs, rating);
  persist();
}
export function dueWords(lang) {
  const now = Date.now();
  return allWords().filter(w => (lang === 'all' || w.lang === lang) && w.srs.due <= now).sort((a, b) => a.srs.due - b.srs.due);
}

export function humanTime(ms) {
  const d = ms - Date.now();
  if (d <= 0) return 'now';
  if (d < 60 * MIN) return `${Math.max(1, Math.round(d / MIN))} min`;
  if (d < DAY) return `${Math.round(d / 36e5)} h`;
  const days = Math.round(d / DAY);
  return days < 31 ? `${days} d` : `${Math.round(days / 30)} mo`;
}

// ---- reading history: { [articleId]: { [level]: { at: ms, quiz: "3/4" | undefined } } }
const READ_KEY = 'gg.read.v1';
let readLog = load(READ_KEY, {});
const persistRead = () => localStorage.setItem(READ_KEY, JSON.stringify(readLog));
export const readInfo = (id) => readLog[id] || null; // null = unread
export function markRead(id, level) {
  readLog[id] ??= {};
  if (!readLog[id][level]) { readLog[id][level] = { at: Date.now() }; persistRead(); }
}
export function setQuiz(id, level, right, total) {
  readLog[id] ??= {};
  readLog[id][level] = { ...(readLog[id][level] || { at: Date.now() }), quiz: `${right}/${total}` };
  persistRead();
}
export function markUnread(id) { delete readLog[id]; persistRead(); }
