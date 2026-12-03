// Generous answer checking for typed flashcards.
// German: ignores case, articles, umlauts (ä = a = ae), small typos.
// Japanese: accepts kanji, kana or romaji; katakana = hiragana.
// Korean: compares letter-by-letter (jamo), so one wrong vowel is a small mistake.

const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
function jamo(s) {
  let o = '';
  for (const ch of s) {
    const c = ch.codePointAt(0) - 0xac00;
    o += c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28] : ch;
  }
  return o;
}

const kata2hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// --- romaji -> hiragana -------------------------------------------------------
const ROMA = {};
const ROWS = { '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', y: 'や_ゆ_よ', r: 'らりるれろ', w: 'わ___を', g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' };
for (const [c, kana] of Object.entries(ROWS)) [...'aiueo'].forEach((v, i) => { if (kana[i] !== '_') ROMA[c + v] = kana[i]; });
Object.assign(ROMA, { shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ', ji: 'じ', wo: 'を', '-': 'ー' });
const SMALL = { a: 'ゃ', u: 'ゅ', o: 'ょ' };
for (const c of 'kgnhbpmr') for (const v of 'auo') ROMA[c + 'y' + v] = ROMA[c + 'i'] + SMALL[v];
for (const v of 'auo') {
  ROMA['sh' + v] = ROMA['sy' + v] = 'し' + SMALL[v];
  ROMA['ch' + v] = ROMA['ty' + v] = ROMA['cy' + v] = 'ち' + SMALL[v];
  ROMA['j' + v] = ROMA['jy' + v] = ROMA['zy' + v] = 'じ' + SMALL[v];
}
ROMA.she = 'しぇ'; ROMA.che = 'ちぇ'; ROMA.je = 'じぇ';
export function romajiToHira(s) {
  let out = '', i = 0;
  s = s.toLowerCase();
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === n && /[bcdfghjkmprstvwz]/.test(c)) { out += 'っ'; i++; continue; }
    if (c === 'n' && n === "'") { out += 'ん'; i += 2; continue; }
    if (c === 'n' && n === 'n') { out += 'ん'; i += /[aiueoy]/.test(s[i + 2] || '') ? 1 : 2; continue; }
    if (c === 'n' && (!n || !/[aiueoy]/.test(n))) { out += 'ん'; i++; continue; }
    let hit = false;
    for (const len of [3, 2, 1]) {
      const k = s.slice(i, i + len);
      if (ROMA[k]) { out += ROMA[k]; i += len; hit = true; break; }
    }
    if (!hit) { out += c; i++; }
  }
  return out;
}

function lev(a, b) {
  a = [...a]; b = [...b];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

function variants(s, lang) {
  s = s.normalize('NFC').toLowerCase().trim()
    .replace(/[.,!?;:'"„“”«»()[\]。、！？「」・…~〜]/g, '').replace(/\s+/g, ' ');
  if (lang === 'de') {
    s = s.replace(/^(der|die|das|ein|eine|einen|dem|den|des)\s+/, '').replace(/^sich\s+/, '');
    const plain = s.replace(/ß/g, 'ss');
    return [...new Set([
      plain.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u'),
      plain.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'),
    ])];
  }
  if (lang === 'ja') {
    s = s.replace(/\s/g, '');
    if (/^[a-z'\-]+$/.test(s)) s = romajiToHira(s);
    return [kata2hira(s)];
  }
  if (lang === 'ko') return [jamo(s.replace(/\s/g, ''))];
  return [s];
}

// Returns { verdict: 'exact' | 'close' | 'wrong', answer }
export function grade(input, word) {
  const answers = [word.l, word.w, word.lang === 'ja' ? word.r : null].filter(Boolean);
  if (!input.trim()) return { verdict: 'wrong', answer: word.l };
  let best = { ratio: Infinity, d: Infinity, answer: word.l };
  for (const a of answers) for (const va of variants(a, word.lang)) for (const vi of variants(input, word.lang)) {
    const d = lev(vi, va);
    const ratio = d / Math.max([...va].length, 1);
    if (ratio < best.ratio) best = { ratio, d, answer: a, len: [...va].length };
  }
  if (best.d === 0) return { verdict: 'exact', answer: best.answer };
  // generous: one slip in a word of 4+ letters (5+ kana for Japanese, where one kana is a whole syllable),
  // or up to a quarter of the letters off in longer words
  const ok = word.lang === 'ja' ? best.d === 1 && best.len >= 5 : (best.d === 1 && best.len >= 4) || best.ratio <= 0.25;
  return { verdict: ok ? 'close' : 'wrong', answer: best.answer };
}
