// The list of languages. To add a language: create lang/<code>.js (copy en.js),
// import it here and add it to LANGS. The parent picks the languages in the
// parent settings; these are only the first-run defaults.

import en from './en.js';
import fa from './fa.js';

export const LANGS = [fa, en];

export const DEFAULT_VOICE_LANG = 'fa'; // what the child hears
export const DEFAULT_UI_LANG = 'en';    // what the parent reads
