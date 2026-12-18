// Language check: every language file has every key of en.js (the master file),
// and every text key and voice word the code uses exists in en.js.
// Run: node tests/lang.test.mjs            (exit code 1 = something is missing)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, DEFAULT_VOICE_LANG, DEFAULT_UI_LANG } from '../web/lang/index.js';
import { I18n } from '../web/kit/i18n.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const read = (p) => fs.readFileSync(path.join(web, p), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const errors = [];
const warns = [];
const EN = LANGS.find((l) => l.code === 'en');
if (!EN) { console.log('✗ lang/index.js: en.js (the master file) is not in LANGS'); process.exit(1); }

// Flatten { a: { b: 'x' } } → { 'a.b': 'x' }
function flat(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    const key = pre ? `${pre}.${k}` : k;
    if (Array.isArray(v)) out[key] = v;
    else if (v && typeof v === 'object') flat(v, key, out);
    else out[key] = v;
  }
  return out;
}

// 1. Every language file against en.js
const META = ['code', 'name', 'dir', 'tts'];
const enFlat = flat(EN);
const langFiles = fs.readdirSync(path.join(web, 'lang')).filter((f) => f.endsWith('.js') && f !== 'index.js');
for (const f of langFiles) {
  if (!LANGS.some((l) => `${l.code}.js` === f)) errors.push(`lang/${f} is not in LANGS in lang/index.js`);
}
for (const L of LANGS) {
  const where = `lang/${L.code}.js`;
  if (!fs.existsSync(path.join(web, where))) errors.push(`${where}: file name must be <code>.js`);
  for (const m of META) if (!L[m]) errors.push(`${where}: missing '${m}'`);
  if (!['ltr', 'rtl'].includes(L.dir)) errors.push(`${where}: dir must be 'ltr' or 'rtl'`);
  const lf = flat(L);
  for (const k of Object.keys(enFlat)) {
    if (META.includes(k)) continue;
    if (!(k in lf)) errors.push(`${where}: missing '${k}'`);
    else if (typeof lf[k] === 'string' && !lf[k].trim()) errors.push(`${where}: '${k}' is empty`);
  }
  for (const k of Object.keys(lf)) if (!(k in enFlat)) warns.push(`${where}: '${k}' is not in en.js (unused?)`);
  for (const [name, order] of Object.entries(L.phrases || {})) {
    const slots = EN.phrases[name]?.filter((s) => !(s in EN.words)) || [];
    for (const s of slots) if (!order.includes(s)) errors.push(`${where}: phrase '${name}' lost the slot '${s}'`);
  }
}
for (const [n, c] of [['DEFAULT_VOICE_LANG', DEFAULT_VOICE_LANG], ['DEFAULT_UI_LANG', DEFAULT_UI_LANG]]) {
  if (!LANGS.some((l) => l.code === c)) errors.push(`lang/index.js: ${n} '${c}' is not in LANGS`);
}

// 2. Keys used by the code
const need = (key, from, game) => {
  if (!I18n.has(key, { lang: 'en', game })) errors.push(`${from}: text key '${game ? `games.${game}.` : ''}${key}' is not in en.js`);
};
const needWord = (w, from) => { if (!(w in EN.words)) errors.push(`${from}: voice word '${w}' is not in en.js words`); };

const html = read('index.html');
for (const m of html.matchAll(/data-i18n(?:-dual|-aria)?="([^"]+)"/g)) need(m[1], 'index.html');

for (const f of fs.readdirSync(path.join(web, 'kit')).filter((x) => x.endsWith('.js'))) {
  const src = strip(read(`kit/${f}`));
  for (const m of src.matchAll(/\bI18n\.t\(\s*'([\w.-]+)'/g)) need(m[1], `kit/${f}`);
}
for (const m of strip(read('kit/voice.js')).match(/KIT_WORDS\s*=\s*\[([^\]]*)\]/)?.[1].matchAll(/'(\w+)'/g) || []) {
  needWord(m[1], 'kit/voice.js');
}

const gamesDir = path.join(web, 'games');
for (const id of fs.readdirSync(gamesDir)) {
  const p = `games/${id}/game.js`;
  if (!fs.existsSync(path.join(web, p))) continue;
  const code = strip(read(p));
  need('title', p, id);
  for (const m of code.matchAll(/textKey\s*:\s*'([\w.-]+)'/g)) need(m[1], p, id);
  for (const m of code.matchAll(/\bkit\.t\(\s*'([\w.-]+)'|\bK\.t\(\s*'([\w.-]+)'/g)) need(m[1] || m[2], p, id);
  for (const m of code.matchAll(/kit\.t\(\s*[^)]*\?\s*'([\w.-]+)'\s*:\s*'([\w.-]+)'/g)) { need(m[1], p, id); need(m[2], p, id); }
  // voice words: voiceClips, say([...]) literals, phrase slots
  const clipBlock = code.match(/voiceClips\s*:\s*\[([\s\S]*?)\]\s*,/)?.[1] || '';
  for (const m of clipBlock.matchAll(/(?:key\s*:\s*)?'(\w+)'/g)) needWord(m[1], p);
  for (const m of code.matchAll(/say\(\s*\[([^\]]*)\]/g)) for (const w of m[1].matchAll(/'(\w+)'/g)) needWord(w[1], p);
  for (const m of code.matchAll(/phrase\(\s*'(\w+)'/g)) if (!EN.phrases?.[m[1]]) errors.push(`${p}: phrase '${m[1]}' is not in en.js phrases`);
  // options
  const optBlock = code.match(/options\s*:\s*\[([\s\S]*?)\n\s*\],/)?.[1] || '';
  for (const m of optBlock.matchAll(/\{\s*key\s*:\s*'(\w+)'([^\n]*(?:\n(?!\s*\{\s*key)[^\n]*)*)/g)) {
    need(`opt.${m[1]}`, p, id);
    const ch = m[2].match(/choices\s*:\s*\[([^\]]*)\]/)?.[1];
    if (ch) for (const v of ch.matchAll(/value\s*:\s*'?([\w.-]+)'?/g)) need(`opt.${m[1]}_${v[1]}`, p, id);
  }
  // text for people must not be in the code: Persian/Arabic letters, or the old { fa, en } title
  if (/[֐-ࣿ]/.test(code)) errors.push(`${p}: right-to-left letters in the code: move the text to web/lang/<code>.js`);
}

for (const m of errors) console.log(`✗ ${m}`);
for (const m of warns) console.log(`! ${m}`);
console.log(errors.length
  ? `\n${errors.length} error(s), ${warns.length} warning(s)`
  : `✓ languages ${LANGS.map((l) => l.code).join(', ')}: complete, ${warns.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
