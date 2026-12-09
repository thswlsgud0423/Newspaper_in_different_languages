import * as S from './store.js';
import { grade } from './grade.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
import { LANGS as LANG_INFO } from './langs.js';
const LANGS = Object.fromEntries(Object.entries(LANG_INFO).map(([k, v]) => [k, v.name]));
const LANG_EN = Object.fromEntries(Object.entries(LANG_INFO).map(([k, v]) => [k, v.en]));
// Each language has its own page (/de/, /ja/, ...): data-lang tells us which; the root page is the language chooser.
const ROOT = document.documentElement.dataset.root || '';
const PAGE_LANG = document.documentElement.dataset.lang || '';
const levelKey = 'level_' + PAGE_LANG, topicKey = 'topic_' + PAGE_LANG, showKey = 'show_' + PAGE_LANG; // remembered per language
if (PAGE_LANG && !S.prefs[levelKey]) S.setPref(levelKey, S.prefs.level || 'A2');
if (PAGE_LANG && !S.prefs[topicKey]) S.setPref(topicKey, 'all');
const myLevel = () => S.prefs[levelKey] || 'A2';
const LEVELS = ['A2', 'B1', 'B2'];
const TOPICS = { politics: 'Politics', economy: 'Economy', world: 'World', society: 'Society', science: 'Science', culture: 'Culture', sport: 'Sport', environment: 'Environment' };
const REPORT_URL = 'https://github.com/thswlsgud0423/Newspaper_in_different_languages/issues/new';
const KANJI = /[一-鿿々]/;
const isKana = ch => /[぀-ヿ]/.test(ch);
const fmtDate = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const view = $('#view');
$('#today').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

let INDEX = null;
const cache = {};
const getIndex = async () => INDEX ??= await fetch(ROOT + 'data/index.json').then(r => r.json());
async function getArticle(id) {
  if (!cache[id]) {
    const r = await fetch(`${ROOT}data/articles/${encodeURIComponent(id)}.json`);
    if (!r.ok) throw new Error('Article not found.');
    cache[id] = await r.json();
  }
  return cache[id];
}

// ---------------------------------------------------------------- routing

async function route() {
  closePopup();
  const [page, a, b] = location.hash.replace(/^#\/?/, '').split('/');
  document.querySelectorAll('.nav a').forEach(el => el.classList.toggle('on', el.dataset.page === (page || 'home')));
  try {
    if (!PAGE_LANG) await renderChooser();
    else if (page === 'a') await renderArticle(decodeURIComponent(a), b);
    else if (page === 'words') renderWords();
    else if (page === 'cards') renderCards();
    else await renderHome();
  } catch (e) {
    view.innerHTML = `<p class="empty">Something went wrong: ${esc(e.message)}</p>`;
  }
  window.scrollTo(0, 0);
}

function updateDueBadge() {
  const n = S.dueWords(PAGE_LANG || 'all').length;
  const el = $('#due-badge');
  if (!el) return;
  el.textContent = n;
  el.hidden = !n;
}

// ---------------------------------------------------------------- language chooser (root page)
async function renderChooser() {
  // old links like /#/a/de-xyz/B1 go to the language's own page
  const m = location.hash.match(/^#\/a\/(([a-z]+)-[^/]+)(?:\/(\w+))?/);
  if (m && LANGS[m[2]]) { location.replace(`${m[2]}/#/a/${m[1]}/${m[3] || ''}`); return; }
  const idx = await getIndex();
  view.innerHTML = `<section class="chooser">
    <p class="chooser-lead">Real news, rewritten at three levels. Click any word for its meaning, save it, and review it as a flashcard.</p>
    <div class="lang-grid">${Object.entries(LANG_INFO).map(([k, L]) => {
      const list = idx.filter(a => a.lang === k);
      const due = S.dueWords(k).length;
      const read = list.filter(a => S.readInfo(a.id)).length;
      return `<a class="lang-card" href="${k}/">
        <span class="lc-name" lang="${k}">${esc(L.name)}</span>
        <span class="lc-en">${esc(L.en)}</span>
        <span class="lc-count">${list.length} stories${read ? ` · ${read} read` : ' · A2 · B1 · B2'}${due ? ` · <b>${due} cards due</b>` : ''}</span>
        <ul class="lc-heads" lang="${k}">${list.slice(0, 3).map(a => `<li>${esc(a.titles.A2)}</li>`).join('')}</ul>
        <span class="lc-go">Read in ${esc(L.en)} →</span>
      </a>`;
    }).join('')}</div>
    <p class="chooser-note">Tip: bookmark your language's page. Each language keeps its own level, saved words and flashcards.</p>
  </section>`;
}

// ---------------------------------------------------------------- home
async function renderHome() {
  const idx = await getIndex();
  const p = S.prefs;
  const inLang = idx.filter(a => a.lang === PAGE_LANG);
  const topics = Object.keys(TOPICS).filter(t => inLang.some(a => a.topic === t));
  if (p[topicKey] !== 'all' && !topics.includes(p[topicKey])) S.setPref(topicKey, 'all');
  const inTopic = inLang.filter(a => p[topicKey] === 'all' || a.topic === p[topicKey]);
  const show = p[showKey] || 'all';
  const list = inTopic.filter(a => show === 'all' || (show === 'read') === !!S.readInfo(a.id));
  const nRead = inTopic.filter(a => S.readInfo(a.id)).length;
  const chip = (k, v, label, count) => `<button class="chip${p[k] === v || (typeof v === 'boolean' && !!p[k] === v) ? ' on' : ''}" data-pref="${k}" data-val="${v}">${esc(label)}${count != null ? `<small>${count}</small>` : ''}</button>`;

  view.innerHTML = `
    <section class="filters">
      <div class="frow"><span class="flabel">Level</span>${LEVELS.map(l => chip(levelKey, l, l)).join('')}<span class="fhint">${{ A2: 'elementary', B1: 'intermediate', B2: 'upper intermediate' }[myLevel()]}</span></div>
      <div class="frow"><span class="flabel">Topic</span>${chip(topicKey, 'all', 'All', inLang.length)}${topics.map(t => chip(topicKey, t, TOPICS[t], inLang.filter(a => a.topic === t).length)).join('')}</div>
      <div class="frow"><span class="flabel">Show</span>${chip(showKey, 'all', 'All')}${chip(showKey, 'unread', 'Unread', inTopic.length - nRead)}${chip(showKey, 'read', '✓ Read', nRead)}</div>
    </section>
    <details class="settings"><summary>⚙ Settings</summary>
      <div class="frow"><span class="flabel">Word popup</span>${chip('popTrigger', 'hover', 'On hover')}${chip('popTrigger', 'click', 'On click')}<span class="fhint">phones always use tap</span></div>
      <div class="frow"><span class="flabel">Popup position</span>${chip('popPos', 'above', 'Above the word')}${chip('popPos', 'below', 'Below the word')}</div>
      <div class="frow"><span class="flabel">Translation</span>${chip('english', true, 'Show English under text')}${chip('english', false, 'Hide')}</div>
      ${PAGE_LANG === 'ja' ? `<div class="frow"><span class="flabel">Furigana</span>${chip('furigana', true, 'Show')}${chip('furigana', false, 'Hide')}</div>` : ''}
    </details>
    ${list.length ? `<section class="front">${list.map((a, i) => card(a, i)).join('')}</section>`
      : `<p class="empty">${show === 'unread' && inTopic.length ? 'You have read every story here. 🎉' : show === 'read' ? 'No stories read yet.' : 'No stories match these filters.'}</p>`}`;

  view.querySelectorAll('[data-pref]').forEach(btn => btn.onclick = () => { const v = btn.dataset.val; S.setPref(btn.dataset.pref, v === 'true' ? true : v === 'false' ? false : v); const open = view.querySelector('.settings')?.open; renderHome(); if (open) view.querySelector('.settings').open = true; });
}

function card(a, i) {
  const lv = myLevel();
  const rd = S.readInfo(a.id);
  return `<article class="card${i === 0 ? ' lead' : ''}${rd ? ' read' : ''}">
    ${a.image ? `<a class="thumb" href="#/a/${a.id}/${lv}" tabindex="-1" aria-hidden="true"><img src="${ROOT}${esc(a.image)}" alt="" loading="lazy"></a>` : ''}
    <div class="kicker">${TOPICS[a.topic]}${rd ? ` <span class="read-tag">${readText(rd)}</span>` : ''}</div>
    <h2 lang="${a.lang}"><a href="#/a/${a.id}/${lv}">${esc(a.titles[lv])}</a></h2>
    <p class="en-sub">${esc(a.title_en)}</p>
    <p class="teaser" lang="${a.lang}">${esc(a.teaser)}</p>
    <div class="meta">${fmtDate(a.date)} · ${a.size[lv]} ${a.lang === 'ja' ? 'characters' : 'words'} · ${lv}</div>
  </article>`;
}

// "✓ Read · A2, B1 (quiz 3/4)": levels read, with the latest quiz score per level
function readText(rd) {
  return '✓ Read · ' + LEVELS.filter(l => rd[l]).map(l => l + (rd[l].quiz ? ` (quiz ${rd[l].quiz})` : '')).join(', ');
}

// ---------------------------------------------------------------- article
let cur = null; // { a, lv, blocks }

async function renderArticle(id, lv) {
  if (!LEVELS.includes(lv)) lv = myLevel();
  const a = await getArticle(id);
  if (a.lang !== PAGE_LANG) { location.replace(`${ROOT}${a.lang}/#/a/${a.id}/${lv}`); return; }
  const L = a.levels[lv];
  S.setPref(levelKey, lv);
  const blocks = { t: L.title };
  L.paragraphs.forEach((p, i) => blocks['p' + i] = p);
  cur = { a, lv, blocks };
  const p = S.prefs;

  view.innerHTML = `
  <article class="story${p.english ? ' show-en' : ''}${p.furigana ? ' furi' : ''}">
    <a class="back" href="#/">← All stories</a>
    <div class="kicker">${TOPICS[a.topic]} <span class="dot">·</span> <span lang="${a.lang}">${LANGS[a.lang]}</span> <span class="dot">·</span> ${fmtDate(a.date)}<span class="read-state"></span></div>
    <nav class="levels" aria-label="Level">${LEVELS.map(l => `<a class="${l === lv ? 'on' : ''}" href="#/a/${a.id}/${l}">${l}</a>`).join('')}</nav>
    <h1 class="headline" lang="${a.lang}">${tokensHTML(L.title.tokens, 't', a.lang)}</h1>
    <p class="en en-head">${esc(L.title.en)}</p>
    <div class="toolbar">
      <label class="toggle"><input type="checkbox" id="tg-en"${p.english ? ' checked' : ''}><span>English translation</span></label>
      ${a.lang === 'ja' ? `<label class="toggle"><input type="checkbox" id="tg-furi"${p.furigana ? ' checked' : ''}><span>Furigana</span></label>` : ''}
      <span class="hint">Word popups: <b>🔊</b> hears it · <b>★</b> saves it · change in ⚙ Settings on the front page</span>
    </div>
    ${a.image ? `<figure class="photo"><img src="${ROOT}${esc(a.image.src)}" alt="${esc(a.image.alt)}"><figcaption>${esc(a.image.caption || 'Archive photo, not the animal in this story.')} · <a href="${esc(a.image.url)}" target="_blank" rel="noopener">${esc(a.image.credit)}</a></figcaption></figure>` : ''}
    <div class="body">
      ${L.paragraphs.map((para, i) => `<div class="para"><p class="tx" lang="${a.lang}">${tokensHTML(para.tokens, 'p' + i, a.lang)}</p><p class="en">${esc(para.en)}</p></div>`).join('')}
    </div>
    <footer class="source">
      <p><b>AI-assisted rewrite for learners.</b> Facts from: ${(a.sources || [a.source]).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(', ')}.</p>
      <p>Spotted a mistake, or are you a rights holder? <a href="${REPORT_URL}?title=${encodeURIComponent('Story ' + a.id + ': ')}" target="_blank" rel="noopener">Report a problem or request removal</a>.</p>
    </footer>
    ${quizHTML(L.quiz, a.lang)}
  </article>`;

  const story = $('.story');
  $('#tg-en').onchange = e => { S.setPref('english', e.target.checked); story.classList.toggle('show-en', e.target.checked); };
  const furi = $('#tg-furi');
  if (furi) furi.onchange = e => { S.setPref('furigana', e.target.checked); story.classList.toggle('furi', e.target.checked); };
  wireQuiz(story.querySelector('.quiz'), L.quiz, a.id, lv);

  // Reading to the end of the text (the sources line) marks this level as read.
  showReadState(a.id);
  const io = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting) && cur?.a === a) { S.markRead(a.id, lv); showReadState(a.id); io.disconnect(); }
  });
  io.observe(story.querySelector('.source'));
}

function showReadState(id) {
  const el = $('.read-state');
  if (!el) return;
  const rd = S.readInfo(id);
  el.innerHTML = rd ? ` <span class="dot">·</span> <span class="read-tag">${readText(rd)}</span> <button class="linkbtn" id="unread">Mark as unread</button>` : '';
  const b = $('#unread');
  if (b) b.onclick = () => { S.markUnread(id); showReadState(id); };
}

function rubyHTML(w, r) {
  // put the reading only over the kanji part: 発表しました / はっぴょうしました -> 発表(はっぴょう)しました
  const W = [...w], R = [...r];
  let pre = 0, suf = 0;
  while (pre < W.length && pre < R.length && isKana(W[pre]) && W[pre] === R[pre]) pre++;
  while (suf < W.length - pre && suf < R.length - pre && isKana(W[W.length - 1 - suf]) && W[W.length - 1 - suf] === R[R.length - 1 - suf]) suf++;
  const core = W.slice(pre, W.length - suf).join(''), coreR = R.slice(pre, R.length - suf).join('');
  if (!core || !coreR) return esc(w);
  return `${esc(W.slice(0, pre).join(''))}<ruby>${esc(core)}<rt>${esc(coreR)}</rt></ruby>${esc(W.slice(W.length - suf).join(''))}`;
}

function tokensHTML(tokens, b, lang) {
  return tokens.map((t, i) => {
    if (typeof t === 'string') return esc(t);
    const inner = lang === 'ja' && t.r && KANJI.test(t.w) && !/[0-9０-９]/.test(t.w) ? rubyHTML(t.w, t.r) : esc(t.w);
    return `<span class="w${S.isSaved(lang, t.l) ? ' saved' : ''}" data-b="${b}" data-i="${i}" data-l="${esc(t.l)}" tabindex="0">${inner}</span>`;
  }).join('');
}

function sentenceAround(tokens, i) {
  const END = /[.!?。！？]/;
  let s = i, e = i;
  while (s > 0 && !(typeof tokens[s - 1] === 'string' && END.test(tokens[s - 1]))) s--;
  while (e < tokens.length - 1 && !(typeof tokens[e] === 'string' && END.test(tokens[e]))) e++;
  const part = tokens.slice(s, e + 1);
  const at = i - s;
  const text = (arr) => arr.map(t => typeof t === 'string' ? t : t.w).join('');
  return { before: text(part.slice(0, at)).trimStart(), word: tokens[i].w, after: text(part.slice(at + 1)).trimEnd() };
}

// ---------------------------------------------------------------- word popup
const pop = document.createElement('div');
pop.id = 'pop';
pop.hidden = true;
document.body.append(pop);
let popFor = null, pinned = false, hideT = 0;

function openPopup(el) {
  clearTimeout(hideT);
  if (!cur) return;
  const t = cur.blocks[el.dataset.b]?.tokens[+el.dataset.i];
  if (!t || typeof t === 'string') return;
  popFor?.classList.remove('active');
  popFor = el;
  el.classList.add('active');
  const lang = cur.a.lang;
  const saved = S.isSaved(lang, t.l);
  const canSpeak = 'speechSynthesis' in window;
  pop.innerHTML = `
    <div class="pw" lang="${lang}">${esc(t.w)}${canSpeak ? ' <button class="pspeak" title="Hear the pronunciation" aria-label="Hear the pronunciation">🔊</button>' : ''}</div>
    ${t.r ? `<div class="pr" lang="ja">${esc(t.r)}</div>` : ''}
    ${t.l !== t.w ? `<div class="pl">dictionary form <b lang="${lang}">${esc(t.l)}</b></div>` : ''}
    <div class="pg">${esc(t.g)}</div>
    ${t.n ? `<div class="pn">${esc(t.n)}</div>` : ''}
    <button class="psave${saved ? ' on' : ''}">${saved ? '★ Saved' : '☆ Save for flashcards'}</button>`;
  const sp = pop.querySelector('.pspeak');
  if (sp) sp.onclick = e => { e.stopPropagation(); speak(t.r || t.w, lang); };
  pop.querySelector('.psave').onclick = (e) => {
    e.stopPropagation();
    if (S.isSaved(lang, t.l)) S.removeWord(S.keyOf(lang, t.l));
    else {
      const blk = cur.blocks[el.dataset.b];
      S.saveWord({ lang, l: t.l, w: t.w, r: t.r || '', g: t.g, n: t.n || '', sentence: sentenceAround(blk.tokens, +el.dataset.i), article: cur.a.id, level: cur.lv, title: cur.a.title_en });
    }
    view.querySelectorAll('.w').forEach(s => { if (s.dataset.l === t.l) s.classList.toggle('saved', S.isSaved(lang, t.l)); });
    updateDueBadge();
    openPopup(el);
  };
  pop.hidden = false;
  const r = el.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 4;
  let x = r.left + r.width / 2 - pw / 2 + scrollX;
  x = Math.max(scrollX + 8, Math.min(x, scrollX + document.documentElement.clientWidth - pw - 8));
  const fitsAbove = r.top > ph + gap + 8, fitsBelow = innerHeight - r.bottom > ph + gap + 8;
  const above = (S.prefs.popPos || 'above') === 'above' ? (fitsAbove || !fitsBelow) : !(fitsBelow || !fitsAbove);
  const y = above ? r.top + scrollY - ph - gap : r.bottom + scrollY + gap;
  pop.style.left = x + 'px';
  pop.style.top = Math.max(scrollY + 4, y) + 'px';
}
// Pronunciation through the browser's speech synthesis (works offline on most phones and desktops).
const TTS = { de: 'de-DE', ja: 'ja-JP', ko: 'ko-KR' };
function speak(text, lang) {
  const ss = window.speechSynthesis;
  if (!ss) return;
  ss.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = TTS[lang] || lang;
  const v = ss.getVoices().find(v => v.lang.replace('_', '-') === u.lang) || ss.getVoices().find(v => v.lang.startsWith(lang));
  if (v) u.voice = v;
  u.rate = 0.85;
  ss.speak(u);
}
if ('speechSynthesis' in window) speechSynthesis.getVoices();
function closePopup() {
  pinned = false;
  pop.hidden = true;
  popFor?.classList.remove('active');
  popFor = null;
}

// Trigger is a setting: "hover" (mouse points at a word; a click pins it) or "click". Touch screens have no hover,
// so a tap always opens the word; tap it again or tap elsewhere to close.
const hoverMode = () => (S.prefs.popTrigger || 'hover') === 'hover';
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || !hoverMode() || pinned) return;
  const el = e.target.closest?.('.w');
  if (el && view.contains(el)) openPopup(el);
  else if (e.target.closest?.('#pop')) clearTimeout(hideT);
});
document.addEventListener('pointerout', e => {
  if (e.pointerType !== 'mouse' || !hoverMode() || pinned) return;
  if (e.target.closest?.('.w, #pop') && !e.relatedTarget?.closest?.('.w, #pop')) hideT = setTimeout(closePopup, 250);
});
document.addEventListener('click', e => {
  const el = e.target.closest('.w');
  if (el && view.contains(el)) {
    if (pinned && popFor === el) closePopup();
    else { openPopup(el); pinned = true; }
  } else if (!e.target.closest('#pop')) closePopup();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closePopup();
  if (e.key === 'Enter' && e.target.classList?.contains('w')) { openPopup(e.target); pinned = true; }
});
window.addEventListener('resize', closePopup);

// ---------------------------------------------------------------- quiz
function quizHTML(quiz, lang) {
  return `<section class="quiz">
    <h3>Check your understanding</h3>
    ${quiz.map((q, qi) => `<div class="q" data-q="${qi}">
      <p class="qq"><span class="qn">${qi + 1}</span><span lang="${lang}">${esc(q.q)}</span></p>
      <p class="en">${esc(q.q_en)}</p>
      <div class="opts">${q.options.map((o, oi) => `<button class="opt" data-o="${oi}"><span lang="${lang}">${esc(o)}</span><span class="en">${esc(q.options_en[oi])}</span></button>`).join('')}</div>
    </div>`).join('')}
    <div class="qfoot"><p class="score"></p><button class="btn ghost retry" hidden>Try again</button></div>
  </section>`;
}
function wireQuiz(sec, quiz, id, level) {
  let right = 0, done = 0;
  sec.querySelectorAll('.q').forEach(qEl => {
    const q = quiz[+qEl.dataset.q];
    qEl.querySelectorAll('.opt').forEach(btn => btn.onclick = () => {
      if (qEl.classList.contains('answered')) return;
      qEl.classList.add('answered'); // reveals the English translation of the question and every option
      const ok = +btn.dataset.o === q.answer;
      btn.classList.add(ok ? 'right' : 'wrong');
      qEl.querySelector(`.opt[data-o="${q.answer}"]`).classList.add('right');
      right += ok; done++;
      if (done === quiz.length) {
        sec.querySelector('.score').textContent = `You got ${right} of ${quiz.length} right.` + (right === quiz.length ? ' Perfect!' : '');
        sec.querySelector('.retry').hidden = false;
        S.setQuiz(id, level, right, quiz.length); // finishing the quiz also counts as reading
        showReadState(id);
      }
    });
  });
  sec.querySelector('.retry').onclick = () => {
    sec.querySelectorAll('.q').forEach(q => q.classList.remove('answered'));
    sec.querySelectorAll('.opt').forEach(b => b.classList.remove('right', 'wrong'));
    sec.querySelector('.score').textContent = '';
    sec.querySelector('.retry').hidden = true;
    right = done = 0;
  };
}

// ---------------------------------------------------------------- saved words
function renderWords() {
  const words = S.allWords().filter(w => w.lang === PAGE_LANG);
  if (!words.length) {
    view.innerHTML = `<section class="page"><h1 class="page-title">Saved words</h1><p class="empty">No saved words yet. Open a story, point at a word and press <b>☆ Save</b>.</p></section>`;
    return;
  }
  const groups = Object.keys(LANGS).filter(l => words.some(w => w.lang === l));
  view.innerHTML = `<section class="page">
    <h1 class="page-title">Saved words</h1>
    <div class="page-actions">
      <a class="btn" href="#/cards">Study flashcards →</a>
      <button class="btn ghost" id="export">Export for Anki (.csv)</button>
    </div>
    ${groups.map(lang => `<h2 class="section-head">${LANG_EN[lang]} <small>${words.filter(w => w.lang === lang).length}</small></h2>
      <ul class="wordlist">${words.filter(w => w.lang === lang).map(w => `
        <li>
          <div class="wl-word" lang="${lang}">${esc(w.l)}${w.r && w.l === w.w ? `<span class="wl-r">${esc(w.r)}</span>` : ''}</div>
          <div class="wl-mean">${esc(w.g)}${w.n ? `<span class="wl-n">${esc(w.n)}</span>` : ''}</div>
          <div class="wl-ctx" lang="${lang}">${esc(w.sentence.before)}<mark>${esc(w.sentence.word)}</mark>${esc(w.sentence.after)}</div>
          <div class="wl-meta"><a href="#/a/${w.article}/${w.level}">${esc(w.title)}</a> · review ${S.humanTime(w.srs.due) === 'now' ? 'due now' : 'in ' + S.humanTime(w.srs.due)}</div>
          <button class="wl-del" data-key="${esc(w.key)}" title="Remove">×</button>
        </li>`).join('')}</ul>`).join('')}
  </section>`;
  view.querySelectorAll('.wl-del').forEach(b => b.onclick = () => { S.removeWord(b.dataset.key); updateDueBadge(); renderWords(); });
  $('#export').onclick = () => {
    const q = s => `"${String(s).replace(/"/g, '""')}"`;
    const rows = words.map(w => [w.l + (w.r && w.l === w.w ? ` (${w.r})` : ''), w.g + (w.n ? ` — ${w.n}` : ''), w.sentence.before + w.sentence.word + w.sentence.after, LANG_EN[w.lang]].map(q).join(','));
    const blob = new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `graded-gazette-${LANG_EN[PAGE_LANG].toLowerCase()}-words.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
}

// ---------------------------------------------------------------- flashcards
let session = null;

function renderCards() {
  const p = S.prefs;
  const words = S.allWords().filter(w => w.lang === PAGE_LANG);
  const due = S.dueWords(PAGE_LANG);
  const chip = (k, v, label) => `<button class="chip${p[k] === v ? ' on' : ''}" data-pref="${k}" data-val="${v}">${label}</button>`;
  view.innerHTML = `<section class="page cards-page">
    <h1 class="page-title">Flashcards</h1>
    ${words.length ? `<div class="filters compact">
      <div class="frow"><span class="flabel">Mode</span>${chip('cardMode', 'flip', 'Flip — see word, recall meaning')}${chip('cardMode', 'type', 'Type — see meaning, type the word')}</div>
    </div>` : ''}
    <div id="deck"></div>
  </section>`;
  view.querySelectorAll('[data-pref]').forEach(b => b.onclick = () => { S.setPref(b.dataset.pref, b.dataset.val); renderCards(); });
  if (!words.length) { $('#deck').innerHTML = `<p class="empty">You haven't saved any words yet. Open a story, point at a word and press <b>☆ Save</b>.</p>`; return; }
  session = { queue: due.map(w => w.key), done: 0, practice: false };
  nextCard();
}

function nextCard() {
  const deck = $('#deck');
  if (!deck) return;
  updateDueBadge();
  const words = Object.fromEntries(S.allWords().map(w => [w.key, w]));
  session.queue = session.queue.filter(k => words[k]);
  if (!session.queue.length) {
    const pool = S.allWords().filter(w => w.lang === PAGE_LANG);
    const next = pool.length ? Math.min(...pool.map(w => w.srs.due)) : 0;
    deck.innerHTML = `<div class="fc done">
      <p class="fc-big">${session.done ? 'Done for now 🎉' : 'Nothing due right now'}</p>
      <p class="muted">${session.done ? `You reviewed ${session.done} card${session.done > 1 ? 's' : ''}. ` : ''}${pool.length ? `Next review in ${S.humanTime(next)}.` : ''}</p>
      ${pool.length ? '<button class="btn ghost" id="practice">Practice all anyway</button>' : ''}
    </div>`;
    const pr = $('#practice');
    if (pr) pr.onclick = () => { session.queue = pool.map(w => w.key).sort(() => Math.random() - .5); session.practice = true; nextCard(); };
    return;
  }
  const w = words[session.queue[0]];
  const left = session.queue.length;
  if (S.prefs.cardMode === 'type') typeCard(deck, w, left); else flipCard(deck, w, left);
}

function sentenceHTML(w, blank) {
  const s = w.sentence;
  return `<p class="fc-ctx" lang="${w.lang}">${esc(s.before)}${blank ? '<span class="blank">＿＿＿</span>' : `<mark>${esc(s.word)}</mark>`}${esc(s.after)}</p>`;
}
function answerHTML(w) {
  return `<div class="fc-answer">
    <div class="fc-word" lang="${w.lang}">${esc(w.l)}</div>
    ${w.r ? `<div class="fc-r" lang="ja">${esc(w.w)} · ${esc(w.r)}</div>` : w.w !== w.l ? `<div class="fc-r" lang="${w.lang}">in the text: ${esc(w.w)}</div>` : ''}
    <div class="fc-g">${esc(w.g)}</div>
    ${w.n ? `<div class="fc-n">${esc(w.n)}</div>` : ''}
  </div>`;
}
function ratingHTML(w, suggest) {
  const lab = { again: 'Again', good: 'Good', easy: 'Easy' };
  return `<div class="rate">${['again', 'good', 'easy'].map((r, i) => `<button class="rbtn ${r}${suggest === r ? ' suggest' : ''}" data-r="${r}"><b>${lab[r]}</b><small>${S.humanTime(S.preview(w.srs, r).due)} · ${i + 1}</small></button>`).join('')}</div>`;
}
function wireRating(deck, w, suggest) {
  const go = r => {
    S.rate(w.key, r);
    session.queue.shift();
    if (r === 'again') session.queue.push(w.key); // see it again this session
    else session.done++;
    nextCard();
  };
  deck.querySelectorAll('.rbtn').forEach(b => b.onclick = () => go(b.dataset.r));
  deck.onkey = e => {
    if (e.target.tagName === 'INPUT' && !e.target.disabled) return;
    const r = { 1: 'again', 2: 'good', 3: 'easy' }[e.key] || (e.key === 'Enter' && suggest);
    if (r) { e.preventDefault(); go(r); }
  };
}
document.addEventListener('keydown', e => { const d = $('#deck'); if (d?.onkey && !e.repeat) d.onkey(e); });

function flipCard(deck, w, left) {
  deck.innerHTML = `<div class="fc">
    <div class="fc-top"><span>${LANG_EN[w.lang]}</span><span>${left} left</span></div>
    <div class="fc-word big" lang="${w.lang}">${esc(w.l)}</div>
    ${sentenceHTML(w, false)}
    <div class="fc-back"></div>
    <button class="btn" id="show">Show answer <small>space</small></button>
  </div>`;
  const show = () => {
    $('#show').remove();
    deck.querySelector('.fc-back').innerHTML = answerHTML(w) + ratingHTML(w, null);
    wireRating(deck, w, null);
  };
  $('#show').onclick = show;
  deck.onkey = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } };
}

function typeCard(deck, w, left) {
  deck.innerHTML = `<div class="fc">
    <div class="fc-top"><span>${LANG_EN[w.lang]}</span><span>${left} left</span></div>
    <div class="fc-prompt">${esc(w.g)}</div>
    ${sentenceHTML(w, true)}
    <form class="fc-type" autocomplete="off">
      <input id="ans" lang="${w.lang}" placeholder="Type the ${LANG_EN[w.lang]} word…" autocapitalize="off" spellcheck="false">
      <button class="btn">Check</button>
    </form>
    <p class="fc-tip">${esc(LANG_INFO[w.lang].typeTip)}</p>
    <div class="fc-back"></div>
  </div>`;
  deck.onkey = null;
  const input = $('#ans');
  input.focus();
  deck.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const res = grade(input.value, w);
    input.disabled = true;
    deck.querySelector('.fc-type .btn').remove();
    deck.querySelector('.fc-tip').remove();
    const suggest = res.verdict === 'wrong' ? 'again' : 'good';
    const msg = {
      exact: '<span class="ok">✓ Correct</span>',
      close: `<span class="ok">✓ Close enough</span> — exact spelling: <b lang="${w.lang}">${esc(res.answer)}</b>`,
      wrong: `<span class="no">✗ Not quite</span>`,
    }[res.verdict];
    input.classList.add(res.verdict);
    deck.querySelector('.fc-ctx').outerHTML = sentenceHTML(w, false);
    deck.querySelector('.fc-back').innerHTML = `<p class="verdict">${msg}</p>${answerHTML(w)}${ratingHTML(w, suggest)}<p class="fc-tip">Press Enter to accept the highlighted rating.</p>`;
    // let the Enter that submitted this form finish before listening for the next one
    setTimeout(() => wireRating(deck, w, suggest), 0);
  };
}

// ---------------------------------------------------------------- start (after everything is defined)
window.addEventListener('hashchange', route);
route();
updateDueBadge();
