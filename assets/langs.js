// The one place to add a language. Then add stories (ids "<code>-...") and run `node tools/build.mjs`,
// which also generates the language's page at /<code>/.
export const LANGS = {
  de: { name: 'Deutsch', en: 'German', unit: 'words', typeTip: 'Article and umlauts optional — small typos are fine.' },
  ja: { name: '日本語', en: 'Japanese', unit: 'characters', typeTip: 'Kanji, kana or romaji all count.' },
  ko: { name: '한국어', en: 'Korean', unit: 'words', typeTip: 'Small typos are fine.' },
};
