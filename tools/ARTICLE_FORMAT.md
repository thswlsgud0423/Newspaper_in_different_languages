# Article format (for writers)

One story = one file `data/articles/<id>.json`. `id` = `<lang>-<short-english-slug>` (lowercase, a-z0-9-), e.g. `de-bahn-strike`.
Check your file with: `node tools/build.mjs --check data/articles/<id>.json` — fix every problem until it prints ✓.

```jsonc
{
  "id": "de-bahn-strike",
  "lang": "de",                       // de | ja | ko
  "date": "2026-11-28",               // date of the real news event/report
  "topic": "economy",                 // politics | economy | science | culture | sport | environment | society | world
  "title_en": "Train drivers announce new strike",
  "source": { "name": "tagesschau.de", "url": "https://www.tagesschau.de/..." },  // the real article you based it on
  "levels": {
    "A2": { "title": BLOCK, "paragraphs": [BLOCK, BLOCK, ...], "quiz": [QUIZ, QUIZ, QUIZ] },
    "B1": { ... },
    "B2": { ... }
  }
}
```

**BLOCK** = `{ "tokens": [TOKEN, ...], "en": "natural English translation of this block" }`

**TOKEN** is either
- a plain string for spaces and punctuation: `" "`, `", "`, `". "`, `"。"`, `"、"`, `"「"` — never for words;
- a word object: `{ "w": surface form exactly as in text, "l": dictionary form, "g": short English meaning IN THIS CONTEXT, "r": reading (ja only), "n": optional short grammar note }`.

Concatenating all `w` and strings must give exactly the text. Every word (including names, numbers written as words, particles) is a word object.

## Language rules

**German (de)** — one token per word, spaces are separate `" "` strings.
- Nouns: `l` includes the article: `{"w":"Regierung","l":"die Regierung","g":"government"}`; plurals: `{"w":"Züge","l":"der Zug","g":"trains","n":"plural"}`.
- Verbs: `l` = infinitive; `g` translates the form: `{"w":"ging","l":"gehen","g":"went"}`.
- Separable verbs: both parts get the full infinitive: `{"w":"fängt","l":"anfangen","g":"starts"} ... {"w":"an","l":"anfangen","g":"(part of anfangen)"}`.
- Do NOT put punctuation inside `w`: `{"w":"Berlin",...}, ". "`.

**Japanese (ja)** — no spaces anywhere. Split into natural words; particles are their own tokens.
- Every token containing kanji needs `r` in hiragana for the whole token: `{"w":"政府","l":"政府","r":"せいふ","g":"government"}`.
- Particles: `{"w":"は","l":"は","g":"(topic marker)"}`, `{"w":"を","l":"を","g":"(object marker)"}`.
- Conjugated verbs stay one token with polite/past endings: `{"w":"発表しました","l":"発表する","r":"はっぴょうしました","g":"announced"}`.
- Use `"。"` / `"、"` / `"「"` `"」"` as plain strings.

**Korean (ko)** — one token per space-separated word (eojeol), spaces are `" "` strings. Particles stay attached.
- `l` = dictionary form of the stem; `g` = meaning of the whole eojeol; `n` explains the particle/ending:
  `{"w":"정부는","l":"정부","g":"the government","n":"는 = topic marker"}`,
  `{"w":"발표했습니다","l":"발표하다","g":"announced","n":"-았/었습니다 = formal past"}`.

## Levels (CEFR) — same story, rewritten each time (not just shortened)
| | length | style |
|---|---|---|
| A2 | 3–4 short paragraphs, ~80–110 words (ja ~200–260 chars) | very short sentences, present/perfect tense, everyday words, explain any hard concept in simple words. ja: polite です/ます; ko: 합니다/해요 style |
| B1 | 4 paragraphs, ~130–170 words (ja ~320–400 chars) | normal sentences, some subordinate clauses, common news words |
| B2 | 4–5 paragraphs, ~180–240 words (ja ~450–550 chars) | real news register, passive, richer vocabulary, background/context. ja: plain だ/である news style is ok; ko: 다 news style |

Each level's title is also a BLOCK (tokens + en) at that level's difficulty.

**QUIZ** (3–4 per level, in the target language, about the text of that level):
`{ "q": "...?", "q_en": "...?", "options": ["...","...","..."], "options_en": ["...","...","..."], "answer": 1 }`
Vary which index is correct.

## Content rules
- Use a REAL, recent news story (last ~2 weeks before 2026-12-03) found via web search; put its real URL in `source`.
- Write your OWN text from the facts. Do not copy sentences from the source.
- Stay factual and neutral; if unsure about a detail, leave it out.
