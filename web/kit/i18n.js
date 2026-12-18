// Languages. Two choices, both in the parent settings:
//   voice – the language the child HEARS (voice words, recordings, text-to-speech)
//   ui    – the language the parent READS (menus, settings, hints)
// All texts live in web/lang/<code>.js. The code uses keys only.
// Lookup order: the chosen language → English (the master file) → a fallback.

import { LANGS, DEFAULT_VOICE_LANG, DEFAULT_UI_LANG } from '../lang/index.js';

const byCode = new Map(LANGS.map((l) => [l.code, l]));
const EN = byCode.get('en');
const extraWords = new Map(); // key -> { <code>: text } from plugins that bring their own words

function dig(obj, path) {
  let o = obj;
  for (const p of path.split('.')) {
    if (o == null || typeof o !== 'object') return undefined;
    o = o[p];
  }
  return typeof o === 'string' ? o : undefined;
}

export const I18n = {
  langs: LANGS,
  voice: byCode.has(DEFAULT_VOICE_LANG) ? DEFAULT_VOICE_LANG : 'en',
  ui: byCode.has(DEFAULT_UI_LANG) ? DEFAULT_UI_LANG : 'en',

  pack(code) { return byCode.get(code) || EN; },

  // Set the languages (unknown codes are ignored).
  use({ voice, ui } = {}) {
    if (byCode.has(voice)) this.voice = voice;
    if (byCode.has(ui)) this.ui = ui;
  },

  // Text for a key such as 'ui.done'. With { game: id }, 'hint' means 'games.<id>.hint'.
  // Options: lang (default: the ui language), game, fallback (default: the key).
  t(key, { lang = this.ui, game, fallback } = {}) {
    const packs = [this.pack(lang), EN];
    for (const p of packs) {
      if (game) {
        const v = dig(p, `games.${game}.${key}`);
        if (v !== undefined) return v;
      }
      const v = dig(p, key);
      if (v !== undefined) return v;
    }
    return fallback === undefined ? key : fallback;
  },

  // True when the language file (or English) has this key.
  has(key, { lang = this.ui, game } = {}) {
    return this.t(key, { lang, game, fallback: null }) !== null;
  },

  // The text of a voice word in the voice language (for text-to-speech and the parent panel).
  word(key, lang = this.voice) {
    return this.pack(lang).words?.[key] ?? extraWords.get(key)?.[lang]
      ?? EN.words?.[key] ?? extraWords.get(key)?.en ?? key;
  },

  // A phrase as a list of word keys, in the word order of the voice language.
  // phrase('thingColor', { thing: 'car', color: 'red' }) → ['car', 'red'] (fa) / ['red', 'car'] (en)
  phrase(name, slots = {}, lang = this.voice) {
    const order = this.pack(lang).phrases?.[name] || EN.phrases?.[name] || Object.keys(slots);
    return order.map((s) => slots[s] ?? s).filter(Boolean);
  },

  // A game plugin may bring its own words as { key, fa: '…', en: '…' } (old format).
  addWords(clip) {
    const { key, ...texts } = clip;
    if (key && Object.keys(texts).length) extraWords.set(key, { ...texts, ...extraWords.get(key) });
  },

  // HTML: the text in the ui language, plus a second line in the voice language
  // when it is different (both parents can read the hint).
  both(key, opts = {}) {
    const a = this.t(key, { ...opts, lang: this.ui });
    if (this.voice === this.ui) return a;
    const b = this.t(key, { ...opts, lang: this.voice, fallback: null });
    if (!b || b === a) return a;
    const p = this.pack(this.voice);
    return `${a}<br><span dir="${p.dir}" lang="${p.code}">${b}</span>`;
  },

  // HTML: big text in the voice language, small text in the ui language below it.
  dual(key, opts = {}) {
    const p = this.pack(this.voice);
    const big = this.t(key, { ...opts, lang: this.voice });
    const small = this.t(key, { ...opts, lang: this.ui });
    return `<span dir="${p.dir}" lang="${p.code}">${big}</span>`
      + (small !== big ? `<small dir="${this.pack(this.ui).dir}">${small}</small>` : '');
  },

  // Fill the static page: data-i18n (text), data-i18n-dual, data-i18n-aria, <html lang dir>.
  apply(root = document) {
    const p = this.pack(this.ui);
    document.documentElement.lang = p.code;
    document.documentElement.dir = p.dir;
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = this.t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-dual]').forEach((el) => { el.innerHTML = this.dual(el.dataset.i18nDual); });
    root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', this.t(el.dataset.i18nAria)); });
  },
};
