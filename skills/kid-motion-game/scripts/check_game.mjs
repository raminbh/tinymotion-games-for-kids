#!/usr/bin/env node
// Static checks for a kit game plugin. No browser needed.
//
//   node skills/kid-motion-game/scripts/check_game.mjs <game-id> [repo-root]
//
// Exit code 0 = no errors (warnings may remain). Run it after every change,
// then test the game in the browser (see SKILL.md, step 6).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const id = process.argv[2];
const root = path.resolve(process.argv[3] || process.cwd());
if (!id) {
  console.error('usage: node check_game.mjs <game-id> [repo-root]');
  process.exit(2);
}

const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const file = `web/games/${id}/game.js`;
if (!fs.existsSync(path.join(root, file))) {
  console.error(`✗ ${file} not found (repo root: ${root})`);
  process.exit(1);
}
const src = read(file);
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1'); // without comments

// 1. Syntax (ES module)
try {
  const tmp = path.join(os.tmpdir(), `kit-check-${process.pid}.mjs`);
  fs.writeFileSync(tmp, src);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); }
  finally { fs.rmSync(tmp, { force: true }); }
} catch (e) {
  err(`syntax error:\n${String(e.stderr || e.message).trim()}`);
}

// 2. Placeholders from the template
const ph = code.match(/__[A-Z_]+__/g);
if (ph) err(`template placeholders left: ${[...new Set(ph)].join(', ')}`);
else if (/__[A-Z_]+__/.test(src)) warn('template placeholders left in comments: update the comments for this game');

// 3. Plugin fields
const field = (name) => new RegExp(`\\b${name}\\s*:`).test(code);
if (!new RegExp(`\\bid\\s*:\\s*['"]${id}['"]`).test(code)) err(`plugin id must be '${id}' (= folder name)`);
if (!/\btitle\s*:\s*['"]/.test(code)) err("title must be an English string (translations go in web/lang/<code>.js games['<id>'].title)");
if (!field('icon')) err('missing icon');
const setup = code.match(/\bsetup\s*:\s*['"]([\w-]+)['"]/);
if (!setup) err("missing setup ('mirror' | 'phone-ar')");
else if (!['mirror', 'phone-ar'].includes(setup[1])) err(`unknown setup '${setup[1]}'`);
for (const fn of ['start', 'update', 'stop']) {
  if (!new RegExp(`\\b${fn}\\s*\\(`).test(code)) err(`missing ${fn}(kit) method`);
}
if (!/export\s+default\s*\{/.test(code)) err('the plugin must be `export default { ... }`');

// 4. Imports: only three (and its addons, same import map), the kit, and local vendored libraries
//    in web/vendor/ (checked copies with a license, see web/vendor/README.md). No network.
for (const m of code.matchAll(/import\s+[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
  const spec = m[1];
  const vendored = spec.startsWith('../../vendor/') && fs.existsSync(path.join(root, path.dirname(file), spec));
  if (spec !== 'three' && !spec.startsWith('three/addons/') && !spec.startsWith('../../kit/') && !spec.startsWith('./') && !vendored) {
    err(`import '${spec}' is not allowed (use 'three', 'three/addons/...', '../../kit/...' or an existing file in '../../vendor/')`);
  }
  if (spec.startsWith('../../kit/') && !fs.existsSync(path.join(root, 'web', spec.slice(6)))) {
    err(`import '${spec}': file not found`);
  }
}
if (/\bimport\s*\(/.test(code)) warn('dynamic import(): make sure it loads only local files');

// 5. Privacy: no network calls
for (const [re, what] of [
  [/\bfetch\s*\(/, 'fetch()'], [/XMLHttpRequest/, 'XMLHttpRequest'], [/WebSocket/, 'WebSocket'],
  [/sendBeacon/, 'navigator.sendBeacon'], [/RTCPeerConnection/, 'WebRTC'], [/https?:\/\//, 'an http(s) URL'],
]) if (re.test(code)) err(`${what} found: games must not use the network (camera frames stay on the device)`);
if (/localStorage|indexedDB/.test(code)) warn('direct storage access: use kit.settings / kit.saveSettings() for options');

// 6. Voice keys (word texts are in web/lang/<code>.js `words`)
const clipKeys = (block) => [...block.matchAll(/(?:key\s*:\s*)?['"](\w+)['"]/g)].map((m) => m[1]);
const kitClips = clipKeys(read('web/kit/voice.js').match(/KIT_WORDS\s*=\s*\[([^\]]*)\]/)?.[1] || '');
const ownBlock = code.match(/voiceClips\s*:\s*\[([\s\S]*?)\]\s*,/);
const ownClips = ownBlock ? clipKeys(ownBlock[1]) : [];
const otherClips = [];
for (const d of fs.readdirSync(path.join(root, 'web/games'))) {
  const f = path.join(root, 'web/games', d, 'game.js');
  if (d === id || !fs.existsSync(f)) continue;
  const b = fs.readFileSync(f, 'utf8').match(/voiceClips\s*:\s*\[([\s\S]*?)\]\s*,/);
  if (b) otherClips.push(...clipKeys(b[1]));
}
const known = new Set([...kitClips, ...ownClips]);
for (const m of code.matchAll(/voice\.say\(\s*\[([^\]]*)\]/g)) {
  for (const k of m[1].matchAll(/['"](\w+)['"]/g)) {
    if (!known.has(k[1])) {
      if (otherClips.includes(k[1])) err(`voice key '${k[1]}' comes from another game: add it to this game's voiceClips too`);
      else err(`voice key '${k[1]}' is not in voiceClips (add the key, and its text to \`words\` in every web/lang/*.js)`);
    }
  }
}
if (!/voice\.say\(/.test(code)) warn('the game never speaks: every instruction should use the parent voice');
for (const k of ownClips) {
  if (!kitClips.includes(k) && !otherClips.includes(k)) warn(`new voice word '${k}': tell the parent to record it`);
}

// 6b. Languages: no text for people in the code (it goes in web/lang/<code>.js)
if (/\blabel\s*:\s*['"`]/.test(code)) warn("option label in the code: put it in web/lang/<code>.js games['<id>'].opt.<key> (en.js at least)");
if (/\btext\s*:\s*['"`]/.test(code)) warn("hint text in the code: use { textKey: 'hint' } and put the text in web/lang/<code>.js");
try {
  execFileSync(process.execPath, [path.join(root, 'tests/lang.test.mjs')], { stdio: 'pipe' });
} catch (e) {
  const lines = String(e.stdout || '').split('\n').filter((l) => l.startsWith('✗'));
  const mine = lines.filter((l) => l.includes(`games/${id}/`) || l.includes(`games.${id}.`));
  for (const l of mine) err(`language: ${l.slice(2)}`);
  if (lines.length > mine.length) warn(`node tests/lang.test.mjs shows ${lines.length - mine.length} other language error(s)`);
}

// 7. Options: unique keys across games, defaults present
const optBlock = code.match(/options\s*:\s*\[([\s\S]*?)\]\s*,\s*\n\s*(status|celebrateDelay|debug|start|update|voiceClips)\b/);
const optKeys = optBlock ? [...optBlock[1].matchAll(/key\s*:\s*['"](\w+)['"]/g)].map((m) => m[1]) : [];
const base = ['minutes', 'camFacing', 'detect', 'showPoints'];
for (const d of fs.readdirSync(path.join(root, 'web/games'))) {
  const f = path.join(root, 'web/games', d, 'game.js');
  if (d === id || !fs.existsSync(f)) continue;
  const other = fs.readFileSync(f, 'utf8');
  for (const k of optKeys) if (new RegExp(`key\\s*:\\s*['"]${k}['"]\\s*,\\s*type`).test(other)) err(`option key '${k}' is also used by ${d}`);
}
for (const k of optKeys) if (base.includes(k)) err(`option key '${k}' is a kit setting`);
if (optBlock && /type\s*:\s*['"](checkbox|select)['"]/.test(optBlock[1]) && !/default\s*:/.test(optBlock[1])) err('every option needs a default');

// 8. Registry
const reg = read('web/games/registry.js');
if (!reg.includes(`./${id}/game.js`)) err(`not imported in web/games/registry.js`);
else {
  const name = reg.match(new RegExp(`import\\s+(\\w+)\\s+from\\s+['"]\\./${id}/game\\.js['"]`))?.[1];
  if (name && !new RegExp(`GAMES\\s*=\\s*\\[[^\\]]*\\b${name}\\b`).test(reg)) err(`imported but not in the GAMES list`);
}

// 9. Toddler rules (heuristics)
if (!/reward\.star\(/.test(code)) err('no kit.reward.star(): every success needs a star');
if (setup?.[1] === 'mirror') {
  if (!/view\.setup\(/.test(code)) err('mirror game: call kit.view.setup() in start()');
  if (!/startTracking\(/.test(code)) err('mirror game: call kit.startTracking() in start()');
  if (!/hitCircle\(/.test(code) && !/body\.center/.test(code)) warn('no hitCircle() and no body.center: how does the child play?');
  if (!/resize\s*\(/.test(code)) warn('no resize(kit): the scene will not fit after a window change');
}
if (!/hitCircle\([^)]*\)/.test(code) && !/onTouch\s*\(/.test(code)) err('parent taps must always work: use hitCircle() or onTouch()');
if (/hitCircle\([^)]*kinds\s*:\s*\[\s*\]\s*,\s*motion\s*:\s*false/.test(code) && !/hitCircle\((?![^)]*kinds\s*:\s*\[\s*\]\s*,\s*motion\s*:\s*false)/.test(code) && !/body\.(center|handsUp|points)/.test(code)) {
  warn('every hitCircle() is tap-only: the child cannot touch anything with his body');
}
if (!/elapsed\s*-\s*g?\.?\w*([Pp]rompt|[Nn]udge)|PROMPT|NUDGE/.test(code)) warn('no idle prompt found: after ~9 s without action, invite the child (wiggle + voice)');
const strings = [...code.matchAll(/['"`]([^'"`\n]{3,})['"`]/g)].map((m) => m[1].toLowerCase());
if (strings.some((s) => /\b(game over|you lose|wrong|fail(ed)?|try again)\b/.test(s))) err('fail / wrong text found: toddler games have no fail state');
if (/sound\.(brake)\(\s*\)/.test(code)) warn('full-volume brake sound: use a soft volume, for example brake(0.6)');
const r = code.match(/innerHeight\s*\*\s*(0\.\d+)/g) || [];
const small = r.map((x) => Number(x.split('*')[1])).filter((v) => v < 0.1);
if (small.length) warn(`a touch zone may be small (innerHeight * ${small.join(', ')}): use at least 0.10`);
// Ready-made parts (references/ready-parts.md): no sad or fail-like animations and faces.
if (/['"`]Death['"`]/.test(code) && !/\bONCE\b[^\n]*Death|Death[^\n]*never/.test(code)) err("robot clip 'Death' used: a fail-like animation, never use it with small children");
if (/setFace\([^)]*['"`](Angry|Sad)['"`]/.test(code) || /morphTargetDictionary\s*(\.|\[\s*['"`])(Angry|Sad)/.test(code)) err("robot face 'Angry' or 'Sad' used: use 'Surprised' or no face");
if (/vendor\/cannon-es|kit\/physics\.js/.test(code)) {
  if (!/\.step\(|stepWorld\(/.test(code)) warn('physics imported but no stepWorld(world, dt): the physics does not run');
  if (!/removeBody\(|clearWorld\(|world\s*=\s*null/.test(code)) warn('physics: remove the bodies (clearWorld) or drop the world in stop()');
}

// 9b. Look and speed (the kit sets one light and the renderer for all games)
if (/new\s+THREE\.(Ambient|Directional|Point|Spot|Hemisphere|RectArea)Light\b/.test(code)) warn('the game adds a light: the kit already lights every game (kit/core.js); remove it unless the user asked for it');
if (/toneMapping|outputColorSpace|setPixelRatio/.test(code)) err('the game changes the renderer (tone mapping, color space or pixel ratio): the kit controls these for all games');
if (/\bfilter\s*[:=]\s*['"`](?!none)|backdrop-?[Ff]ilter|box-?[Ss]hadow/.test(code)) warn('CSS filter or box-shadow in the game: over the camera video this costs 3-15 FPS');
const art = code.match(/\bart\s*:\s*new\s+URL\(\s*['"]\.\/([^'"]+)['"]/);
if (!art) warn(`no start-screen picture: draw web/games/${id}/card.svg and add art: new URL('./card.svg', import.meta.url).href`);
else if (!fs.existsSync(path.join(root, 'web/games', id, art[1]))) err(`art file web/games/${id}/${art[1]} not found`);
if (!field('cardColor')) warn("no cardColor: add a light card color, for example cardColor: '#e9fbef'");

// 10. Cleanup
if (/scene\.add\(/.test(code) && !/scene\.remove\(|disposeTree\(|disposeGroup\(/.test(code)) err('stop() must remove what start() added to kit.scene');
if (/setInterval\(/.test(code) && !/clearInterval\(/.test(code)) err('setInterval without clearInterval: clear it in stop()');
if (/setTimeout\(/.test(code)) warn('use kit.delay(callback, ms) so delayed actions stop with the game');

// Report
for (const m of errors) console.log(`✗ ${m}`);
for (const m of warns) console.log(`! ${m}`);
console.log(errors.length ? `\n${errors.length} error(s), ${warns.length} warning(s)` : `\n✓ ${id}: no errors, ${warns.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
