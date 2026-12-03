// Validates article JSON files and writes data/index.json.
//   node tools/build.mjs                 -> validate all + write index
//   node tools/build.mjs --check a.json  -> validate only the given files
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART_DIR = join(ROOT, 'data', 'articles');
const LANGS = ['de', 'ja', 'ko'];
const LEVELS = ['A2', 'B1', 'B2'];
const TOPICS = ['politics', 'economy', 'science', 'culture', 'sport', 'environment', 'society', 'world'];
const KANJI = /[一-鿿々]/;
const HAS_LETTER = /[\p{L}\p{N}]/u;

function checkTokens(tokens, lang, where, errs) {
  if (!Array.isArray(tokens) || !tokens.length) { errs.push(`${where}: tokens must be a non-empty array`); return ''; }
  let text = '';
  let prevWord = false;
  tokens.forEach((t, i) => {
    const at = `${where}.tokens[${i}]`;
    if (typeof t === 'string') {
      if (!t) errs.push(`${at}: empty string token`);
      if (lang === 'ja' && /\s/.test(t)) errs.push(`${at}: Japanese text must not contain spaces`);
      text += t; prevWord = false; return;
    }
    if (!t || typeof t !== 'object') { errs.push(`${at}: token must be a string or an object`); return; }
    for (const k of ['w', 'l', 'g']) if (typeof t[k] !== 'string' || !t[k].trim()) errs.push(`${at} (${JSON.stringify(t.w)}): missing "${k}"`);
    if (typeof t.w === 'string') {
      if (/\s/.test(t.w)) errs.push(`${at}: word "${t.w}" contains whitespace; split it`);
      if (!HAS_LETTER.test(t.w)) errs.push(`${at}: "${t.w}" is punctuation; use a plain string`);
      if (lang === 'ja' && KANJI.test(t.w) && !(t.r && t.r.trim())) errs.push(`${at}: "${t.w}" has kanji but no reading "r"`);
      if (prevWord && lang !== 'ja') errs.push(`${at}: "${t.w}" follows another word with no space/punctuation string between`);
      text += t.w;
    }
    prevWord = true;
  });
  return text;
}

function checkBlock(b, lang, where, errs) {
  if (!b || typeof b !== 'object') { errs.push(`${where}: missing`); return ''; }
  const text = checkTokens(b.tokens, lang, where, errs);
  if (typeof b.en !== 'string' || !b.en.trim()) errs.push(`${where}: missing English "en"`);
  return text;
}

function words(text, lang) {
  if (lang === 'ja') return [...text.replace(/[\s。、「」・（）！？]/g, '')].length; // characters
  return text.split(/\s+/).filter(w => HAS_LETTER.test(w)).length;
}

export function validate(a, file = '') {
  const errs = [];
  if (!a || typeof a !== 'object') return ['not an object'];
  const id = basename(file, '.json');
  if (file && a.id !== id) errs.push(`id "${a.id}" must equal file name "${id}"`);
  if (!/^[a-z0-9-]+$/.test(a.id || '')) errs.push('id must be lowercase a-z0-9-');
  if (!LANGS.includes(a.lang)) errs.push(`lang must be one of ${LANGS}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) errs.push('date must be YYYY-MM-DD');
  if (!TOPICS.includes(a.topic)) errs.push(`topic must be one of ${TOPICS}`);
  if (!a.title_en) errs.push('missing title_en');
  if (!a.source || !a.source.name || !/^https?:\/\//.test(a.source.url || '')) errs.push('source needs name and http(s) url');
  const stats = {};
  for (const lv of LEVELS) {
    const L = a.levels?.[lv];
    const w = `levels.${lv}`;
    if (!L) { errs.push(`${w}: missing`); continue; }
    checkBlock(L.title, a.lang, `${w}.title`, errs);
    if (!Array.isArray(L.paragraphs) || L.paragraphs.length < 2) errs.push(`${w}: needs at least 2 paragraphs`);
    let body = '';
    (L.paragraphs || []).forEach((p, i) => { body += checkBlock(p, a.lang, `${w}.paragraphs[${i}]`, errs) + '\n'; });
    stats[lv] = words(body, a.lang);
    if (!Array.isArray(L.quiz) || L.quiz.length < 3) errs.push(`${w}: quiz needs at least 3 questions`);
    (L.quiz || []).forEach((q, i) => {
      const at = `${w}.quiz[${i}]`;
      if (!q.q || !q.q_en) errs.push(`${at}: needs q and q_en`);
      if (!Array.isArray(q.options) || q.options.length < 3) errs.push(`${at}: needs >= 3 options`);
      if (!Array.isArray(q.options_en) || q.options_en.length !== q.options?.length) errs.push(`${at}: options_en must match options`);
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options?.length || 0)) errs.push(`${at}: answer must be an option index`);
    });
  }
  return { errs, stats };
}

function load(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { return { __err: `cannot parse: ${e.message}` }; }
}

const args = process.argv.slice(2);
const checkOnly = args[0] === '--check';
const files = checkOnly ? args.slice(1) : readdirSync(ART_DIR).filter(f => f.endsWith('.json')).map(f => join(ART_DIR, f));
let bad = 0;
const index = [];
for (const f of files) {
  const a = load(f);
  const { errs, stats } = a.__err ? { errs: [a.__err], stats: {} } : validate(a, f);
  if (errs.length) {
    bad++;
    console.log(`✗ ${basename(f)} — ${errs.length} problem(s):`);
    errs.slice(0, 40).forEach(e => console.log('   ' + e));
    if (errs.length > 40) console.log(`   ... and ${errs.length - 40} more`);
  } else {
    console.log(`✓ ${basename(f)}  size: ${LEVELS.map(l => `${l}=${stats[l]}`).join(' ')}${a.lang === 'ja' ? ' chars' : ' words'}`);
    const A2 = a.levels.A2;
    index.push({
      id: a.id, lang: a.lang, date: a.date, topic: a.topic, title_en: a.title_en, source: a.source.name,
      titles: Object.fromEntries(LEVELS.map(l => [l, a.levels[l].title.tokens.map(t => typeof t === 'string' ? t : t.w).join('')])),
      teaser: A2.paragraphs[0].tokens.map(t => typeof t === 'string' ? t : t.w).join(''),
      size: stats,
    });
  }
}
if (!checkOnly) {
  index.sort((x, y) => y.date.localeCompare(x.date) || x.id.localeCompare(y.id));
  writeFileSync(join(ROOT, 'data', 'index.json'), JSON.stringify(index, null, 1));
  console.log(`\nindex.json: ${index.length} article(s)` + (bad ? `, ${bad} skipped (invalid)` : ''));
}
process.exit(bad ? 1 : 0);
