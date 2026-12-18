// Parent panel: voice recording for every clip of every game, general
// settings, TV camera settings, and each game's own options.

import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { I18n } from './i18n.js';
import { kit, settings, saveSettings } from './core.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function renderClipList() {
  const ul = $('clipList');
  ul.innerHTML = '';
  const vp = I18n.pack(I18n.voice);
  for (const key of Voice.clips) {
    const c = { key };
    const main = I18n.word(key, I18n.voice);
    const sub = I18n.voice === I18n.ui ? '' : I18n.word(key, I18n.ui);
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="clip-word"><div class="main" dir="${vp.dir}" lang="${vp.code}">${esc(main)}</div><div class="sub">${esc(sub)}</div></div>
      <span class="clip-state">${Voice.has(c.key) ? '✅' : ''}</span>
      <button class="clip-btn play" aria-label="${esc(I18n.t('ui.play'))}">▶</button>
      <button class="clip-btn rec" aria-label="${esc(I18n.t('ui.record'))}">●</button>
      <button class="clip-btn del" aria-label="${esc(I18n.t('ui.delete'))}">🗑</button>`;
    const [playB, recB, delB] = li.querySelectorAll('button');
    const state = li.querySelector('.clip-state');
    const refresh = () => {
      const has = Voice.has(c.key);
      state.textContent = has ? '✅' : '';
      delB.disabled = !has;
      playB.disabled = !has && !Voice.hasTTS;
    };
    refresh();

    playB.onclick = () => { Sound.unlock(); Voice.playSeq([c.key]); };
    delB.onclick = async () => { await Voice.remove(c.key); refresh(); };

    let session = null;
    recB.onclick = async () => {
      if (session) { session.stop(); return; }
      try {
        Voice.cancel();
        session = await Voice.startRecording(3000);
        recB.classList.add('recording');
        recB.textContent = '■';
        const blob = await session.done;
        await Voice.save(c.key, blob);
        Voice.playSeq([c.key]);
      } catch (e) {
        console.warn('[rec] failed', e);
        state.textContent = '⚠️';
        return;
      } finally {
        session = null;
        recB.classList.remove('recording');
        recB.textContent = '●';
      }
      refresh();
    };
    ul.appendChild(li);
  }
}

// Option texts: lang/<code>.js games.<id>.opt.<key> (choices: <key>_<value>), else the plugin's label.
function optText(game, key, fallback) {
  return I18n.t(`opt.${key}`, { game: game.id, fallback: fallback ?? key });
}

function renderGameOptions(games, gameTitle) {
  const box = $('gameOptions');
  box.innerHTML = '';
  for (const game of games) {
    if (!game.options?.length) continue;
    const h = document.createElement('h3');
    h.textContent = `${game.icon} ${gameTitle(game, I18n.ui)}`;
    box.appendChild(h);
    for (const o of game.options) {
      const id = `opt-${game.id}-${o.key}`;
      const row = document.createElement('label');
      row.className = 'row';
      const label = `${o.icon ? o.icon + ' ' : ''}${esc(optText(game, o.key, o.label))}`;
      if (o.type === 'select') {
        row.innerHTML = `${label} <select id="${id}">${o.choices
          .map((c) => `<option value="${esc(c.value)}">${esc(optText(game, `${o.key}_${c.value}`, c.label))}</option>`).join('')}</select>`;
        box.appendChild(row);
        $(id).value = String(settings[o.key]);
      } else {
        row.innerHTML = `<input type="checkbox" id="${id}"> ${label}`;
        box.appendChild(row);
        $(id).checked = !!settings[o.key];
      }
      if (o.note) {
        const p = document.createElement('p');
        p.className = 'note';
        p.textContent = typeof o.note === 'function' ? o.note(kit) : o.note;
        box.appendChild(p);
      }
    }
  }
}

function readGameOptions(games) {
  for (const game of games) {
    for (const o of game.options || []) {
      const el = $(`opt-${game.id}-${o.key}`);
      if (!el) continue;
      if (o.type === 'select') {
        const v = el.value;
        settings[o.key] = typeof o.default === 'number' ? Number(v) : v;
      } else {
        settings[o.key] = el.checked;
      }
    }
  }
}

function fillLangSelect(sel, value) {
  sel.innerHTML = I18n.langs.map((l) => `<option value="${esc(l.code)}">${esc(l.name)}</option>`).join('');
  sel.value = value;
}

export function initParentPanel(games, onClose, gameTitle) {
  // Re-draw the panel in the new language at once (settings are saved on "Done").
  function render() {
    I18n.apply();
    renderGameOptions(games, gameTitle);
    renderClipList();
  }

  ['optVoiceLang', 'optUiLang'].forEach((id) => $(id).addEventListener('change', () => {
    readGameOptions(games);
    I18n.use({ voice: $('optVoiceLang').value, ui: $('optUiLang').value });
    Voice.cancel();
    render();
  }));

  function open() {
    Sound.unlock();
    fillLangSelect($('optVoiceLang'), I18n.voice);
    fillLangSelect($('optUiLang'), I18n.ui);
    $('optMinutes').value = String(settings.minutes);
    $('optCamFacing').value = settings.camFacing;
    $('optDetect').value = settings.detect;
    $('optShowPoints').checked = settings.showPoints;
    $('optTrack').value = settings.trackQuality;
    $('optOneChild').checked = settings.oneChild;
    $('optTogether').checked = !!settings.together;
    $('optHandMarks').checked = settings.handMarks !== false;
    $('optCamSoft').checked = settings.camSoft;
    render();
    $('parent').hidden = false;
  }

  $('closeParent').addEventListener('click', () => {
    settings.minutes = Number($('optMinutes').value);
    settings.camFacing = $('optCamFacing').value;
    settings.detect = $('optDetect').value;
    settings.showPoints = $('optShowPoints').checked;
    settings.trackQuality = $('optTrack').value;
    settings.oneChild = $('optOneChild').checked;
    settings.together = $('optTogether').checked;
    settings.handMarks = $('optHandMarks').checked;
    settings.camSoft = $('optCamSoft').checked;
    settings.voiceLang = I18n.voice;
    settings.uiLang = I18n.ui;
    readGameOptions(games);
    saveSettings();
    Voice.releaseMic();
    $('parent').hidden = true;
    onClose?.();
  });

  return { open };
}
