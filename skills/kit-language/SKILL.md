---
name: kit-language
description: Add, change or remove a language in the TinyMotion kid motion game kit (web/lang/), or change any word or text the games show or say. Use when the user says things like "add German", "make the games in Arabic", "translate the menus to Spanish", "change the word for stop", "the Persian hint is wrong", or "make Turkish the default voice". Not for writing new games (use kid-motion-game).
---

# Kit language

All text for people lives in `web/lang/<code>.js`, one file per language. The code uses keys only.
`web/lang/en.js` is the **master** file: it has every key, and comments that explain each section.

Two language choices exist for the family (Parent settings, hold ⚙️):
- **voice language** – what the child hears: `words` (recorded by the parent, or text-to-speech).
- **menu language** – what the parent reads: `ui` and `games`.

If the repository has no `web/lang/` folder, stop and tell the user: this skill needs the kit repository.

## Add a language

1. Pick the code: the BCP 47 / ISO 639-1 code, for example `de`, `ar`, `es`, `tr`, `sv`.
2. Copy `web/lang/en.js` to `web/lang/<code>.js`.
3. Set the header: `code`, `name` (the language name in that language: `Deutsch`, `العربية`),
   `dir` (`'rtl'` for Arabic, Persian, Hebrew, Urdu; else `'ltr'`), `tts` (speech prefix, usually = code).
4. Translate the **values**, never the keys. Rules:
   - `words`: what a parent says to a 2–3-year-old. One or two short, common words. Use the words a
     parent really says at home ("Stopp!", not "Halt an!"). Keep `!` and `?` as the language writes them.
   - `phrases`: put the slots in the natural word order. A color after the noun (fa, ar, es, fr):
     `thingColor: ['thing', 'color']`; before the noun (en, de, tr, sv): `['color', 'thing']`.
     `askWhere`: `['where', 'thing']` or `['thing', 'where']`, as a parent asks "where is the ball?".
   - `ui` and `games`: plain, short sentences for a parent. Keep emoji, `<br>`, numbers and units.
     Use the language's own digits only if they are normal in that language.
5. Add the language to `web/lang/index.js`: `import de from './de.js';` and add it to `LANGS`.
   Change `DEFAULT_VOICE_LANG` / `DEFAULT_UI_LANG` only if the user asks (they are first-run defaults).
6. Run `node tests/lang.test.mjs`. It must show no errors (a missing or empty key is an error).
7. Browser test when you can (see `skills/kid-motion-game/references/kit-api.md`, "Test in the browser"):
   `python serve.py 8765`, open the page, hold ⚙️ (or run the long press in script), pick the
   language in both selects, and check the start screen, the parent panel, and one game hint.
   For a right-to-left language, check that the parent panel reads from right to left.
8. Tell the user: the parent must record the words again in the new language (Parent settings →
   🎙️). Until then, text-to-speech speaks them if the device has an offline voice for that language
   (Windows: Settings → Time & language → Speech → add a voice; Android: Google text-to-speech languages).

## Change a word or a text

Edit the value in `web/lang/<code>.js`. Change the same key in the other languages only if the
meaning changes. If a recorded word changes, tell the parent to record it again.

## Remove a language

Remove its line from `LANGS` in `web/lang/index.js` and delete the file. Never remove `en.js`.
A parent who used it falls back to the default language. Recordings stay in the browser storage, unused.

## New keys (when the code needs a new text)

Add the key to `en.js` first, then to every other language file (translated). The test lists what
is missing. Game texts go in `games['<id>']`: `title`, `hint`, `opt.<optionKey>`, `opt.<selectKey>_<value>`.

## Rules

- Never put text for people in `.js` code outside `web/lang/`. The test rejects right-to-left letters in games.
- Never translate keys, word keys (`red`, `stop`), option keys, or game ids.
- Text in `ui` and `games` may contain simple HTML (`<b>`, `<br>`); `words` must be plain text.
- If you are not sure of a translation, say so to the user and ask a native speaker to check `words`
  first: the child hears them.
