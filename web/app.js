// Boot: the start screen (one big button per game) and the parent panel.

import { Sound } from './kit/audio.js';
import { Voice } from './kit/voice.js';
import { I18n } from './kit/i18n.js';
import { longPress } from './kit/hud.js';
import { kit, startGame, addOptionDefaults, detectXR } from './kit/core.js';
import { initParentPanel } from './kit/parent.js';
import { GAMES } from './games/registry.js';

const $ = (id) => document.getElementById(id);

for (const game of GAMES) {
  Voice.register(game.voiceClips);
  addOptionDefaults(game.options);
}

// A game title: from lang/<code>.js, else the plugin's own title ({ fa, en } or a string).
export function gameTitle(game, lang) {
  const own = typeof game.title === 'string' ? game.title : game.title?.[lang] ?? game.title?.en;
  return I18n.t('title', { game: game.id, lang, fallback: own ?? game.id });
}

function renderLauncher() {
  I18n.apply();
  const box = $('games');
  box.innerHTML = '';
  for (const game of GAMES) {
    const b = document.createElement('button');
    b.className = 'game-card';
    b.dataset.game = game.id;
    if (game.cardColor) b.style.setProperty('--card-tint', game.cardColor);
    b.innerHTML = `
      ${game.art
    ? `<img class="game-art" src="${game.art}" alt="" draggable="false">`
    : `<span class="game-icon" aria-hidden="true">${game.icon}</span>`}
      <span class="game-main" dir="${I18n.pack(I18n.voice).dir}">${gameTitle(game, I18n.voice)}</span>
      <span class="game-sub">${gameTitle(game, I18n.ui) === gameTitle(game, I18n.voice) ? '' : gameTitle(game, I18n.ui)}</span>
      <span class="game-status">${game.status ? game.status(kit) : ''}</span>`;
    b.addEventListener('click', () => {
      Sound.unlock();
      Sound.pop();
      startGame(game);
    });
    box.appendChild(b);
  }
}

const parent = initParentPanel(GAMES, renderLauncher, gameTitle);
longPress($('gearBtn'), 1500, parent.open);

renderLauncher();
Voice.load();
detectXR().then(renderLauncher);

// Debug hook for desktop testing: __app.start('traffic-light')
window.__app = {
  games: GAMES,
  start: (id) => startGame(GAMES.find((g) => g.id === id)),
};
