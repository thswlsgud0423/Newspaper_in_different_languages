// Validates article JSON files, writes data/index.json and generates the pages
// (index.html = language chooser, <lang>/index.html = one page per language) from tools/page.html.
//   node tools/build.mjs                 -> validate all + write index + pages
//   node tools/build.mjs --check a.json  -> validate only the given files
//   node tools/build.mjs --pages         -> regenerate the pages only
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { LANGS as LANG_INFO } from '../assets/langs.js';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART_DIR = join(ROOT, 'data', 'articles');
const LANGS = Object.keys(LANG_INFO);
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
  if (a.source) errs.push('use "sources": [{name,url}, ...] (at least 2) instead of "source"');
  if (!Array.isArray(a.sources) || a.sources.length < 2) errs.push('"sources" needs at least 2 entries from different outlets');
  (a.sources || []).forEach((s, i) => { if (!s?.name || !/^https?:\/\//.test(s?.url || '')) errs.push(`sources[${i}]: needs name and http(s) url`); });
  if (Array.isArray(a.sources) && new Set(a.sources.map(s => s?.url)).size !== a.sources.length) errs.push('sources: duplicate url');
  if (a.image) {
    const im = a.image;
    if (!/^assets\/img\/[a-z0-9-]+\.(jpg|png|webp)$/.test(im.src || '')) errs.push('image.src must be assets/img/<name>.jpg|png|webp');
    else if (!existsSync(join(ROOT, im.src))) errs.push(`image.src: file ${im.src} does not exist`);
    for (const k of ['alt', 'credit']) if (!im[k]) errs.push(`image.${k} is required`);
    if (!/^https?:\/\//.test(im.url || '')) errs.push('image.url must be the http(s) page of the image licence/source');
  }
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
if (args[0] === '--pages') { writePages(); process.exit(0); } // regenerate pages only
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
      id: a.id, lang: a.lang, date: a.date, topic: a.topic, title_en: a.title_en, sources: a.sources.map(s => s.name),
      titles: Object.fromEntries(LEVELS.map(l => [l, a.levels[l].title.tokens.map(t => typeof t === 'string' ? t : t.w).join('')])),
      teaser: A2.paragraphs[0].tokens.map(t => typeof t === 'string' ? t : t.w).join(''),
      size: stats,
      ...(a.image ? { image: a.image.src, image_alt: a.image.alt } : {}),
    });
  }
}
if (!checkOnly) {
  if (bad) {
    console.log(`\n${bad} invalid file(s): index.json and pages NOT written. Fix them first.`);
  } else {
    index.sort((x, y) => y.date.localeCompare(x.date) || x.id.localeCompare(y.id));
    writeFileSync(join(ROOT, 'data', 'index.json'), JSON.stringify(index, null, 1));
    console.log(`\nindex.json: ${index.length} article(s)`);
    writePages();
  }
}
process.exit(bad ? 1 : 0);

// ---- pages: index.html (language chooser) + <lang>/index.html, all from tools/page.html
function writePages() {
  const tpl = readFileSync(join(ROOT, 'tools', 'page.html'), 'utf8').replace(/<!-- Template:.*?-->\r?\n/, '');
  const fill = (v) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k] ?? '');
  const links = (prefix, current) => LANGS.map(l =>
    `<a href="${prefix}${l}/" lang="${l}"${l === current ? ' class="on" aria-current="page"' : ''}>${LANG_INFO[l].name}</a>`).join(' · ');
  const names = LANGS.map(l => LANG_INFO[l].en);
  const banner = '<!-- Generated by tools/build.mjs from tools/page.html: edit the template, not this file. -->\n';
  writeFileSync(join(ROOT, 'index.html'), fill({
    ROOT: '', LANG: '', HOME: './', TITLE: 'The Graded Gazette: graded news for language learners',
    DESC: `Recent news in ${names.join(', ')} at A2, B1 and B2. Click any word for its meaning and save words as flashcards.`,
    TAG: 'The news, at your level: pick a language', LANGLINKS: links('', null), NAV: '',
  }).replace('<html', banner + '<html'));
  for (const l of LANGS) {
    const L = LANG_INFO[l];
    mkdirSync(join(ROOT, l), { recursive: true });
    writeFileSync(join(ROOT, l, 'index.html'), fill({
      ROOT: '../', LANG: l, HOME: '#/', TITLE: `${L.en} news for learners (A2–B2) · The Graded Gazette`,
      DESC: `Easy ${L.en} news at A2, B1 and B2. Click any word for its English meaning, take a quiz, and save words as flashcards.`,
      TAG: `${L.en} news, at your level: A2 · B1 · B2`, LANGLINKS: links('../', l),
      NAV: `<nav class="nav">
    <a href="#/" data-page="home">Front page</a>
    <a href="#/words" data-page="words">Saved words</a>
    <a href="#/cards" data-page="cards">Flashcards <span id="due-badge" class="badge" hidden></span></a>
  </nav>`,
    }).replace('<html', banner + '<html'));
  }
  console.log(`pages: index.html, ${LANGS.map(l => l + '/index.html').join(', ')}`);
}
