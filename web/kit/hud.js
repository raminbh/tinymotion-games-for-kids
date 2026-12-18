// In-game overlay: stars, celebration star, bye screen, parent hint, long-press.

const $ = (id) => document.getElementById(id);

export const Hud = {
  show(on) { $('hud').hidden = !on; },

  renderStars(count, pop) {
    document.querySelectorAll('#stars .slot').forEach((s, i) => {
      const on = i < count;
      if (on && !s.classList.contains('on') && pop) s.classList.add('on');
      else if (!on) s.classList.remove('on');
    });
  },

  bigStar() {
    const el = $('celebrate');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  },

  bye(on) { $('bye').classList.toggle('show', on); },

  // A hint card for the parent, for example { icon: '📱', text: 'Point the phone at the floor' }.
  // Options: tilt (animated icon), middle (show in the screen middle, not at the bottom).
  // `text` may contain simple HTML (<br>, <span dir="rtl">).
  hint(on, content) {
    const el = $('hint');
    if (content) {
      el.querySelector('.hint-icon').textContent = content.icon || '💡';
      el.querySelector('.hint-text').innerHTML = content.text || '';
      el.querySelector('.hint-icon').classList.toggle('tilt', !!content.tilt);
      el.classList.toggle('middle', !!content.middle);
    }
    el.classList.toggle('show', on);
  },
};

// Long-press so a toddler cannot open settings or exit by accident.
export function longPress(el, ms, cb) {
  let timer = null;
  el.style.setProperty('--hold', ms + 'ms');
  const cancel = () => {
    clearTimeout(timer);
    el.classList.remove('pressing');
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.classList.add('pressing');
    timer = setTimeout(() => { cancel(); cb(); }, ms);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => el.addEventListener(t, cancel));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
