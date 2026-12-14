export function createUI(actions) {
  const root = document.getElementById('pr');
  const get = id => document.getElementById(id);
  const score = get('prScore'), best = get('prBest'), speed = get('prSpeed'), combo = get('prCombo');
  const mute = get('muteBtn'), pause = get('pauseBtn'), resume = get('resumeBtn'), restart = get('restartBtn');
  const meter = root.querySelector('.meter'), sheet = root.querySelector('.shade');
  const status = get('prStatus'), finalScore = get('prFinal'), record = get('prRecord'), fish = get('prCatch');
  let mode = '', boosting = false;
  const write = (el, value) => {
    const text = String(value);
    if (el.textContent !== text) el.textContent = text;
  };
  const bind = (btn, fn) => {
    btn.addEventListener('click', event => {
      if (event.detail) btn.blur();
      fn();
    });
  };
  bind(get('startBtn'), () => actions.start());
  bind(mute, () => actions.toggleMute());
  bind(pause, () => actions.togglePause());
  bind(resume, () => actions.togglePause());
  bind(restart, () => actions.restart());
  for (const [id, callback] of [['leftBtn', () => actions.move(-1)], ['rightBtn', () => actions.move(1)], ['jumpBtn', () => actions.jump()]]) {
    const btn = get(id);
    btn.addEventListener('pointerdown', e => {
      if (e.button !== 0 || mode !== 'playing') return;
      e.preventDefault();
      e.stopPropagation();
      callback();
    });
    // Keyboard / assistive technology activation lacks a physical pointerdown.
    btn.addEventListener('click', e => { if (!e.detail && mode === 'playing') callback(); });
  }
  function setMuted(value) {
    const label = value ? 'Unmute' : 'Mute';
    mute.setAttribute('aria-pressed', String(Boolean(value)));
    mute.setAttribute('aria-label', label);
    mute.title = label + ' (M)';
  }
  function render(s) {
    if (mode !== s.mode) {
      mode = s.mode;
      root.dataset.mode = mode;
      const paused = mode === 'paused', over = mode === 'gameover';
      sheet.hidden = !paused && !over;
      resume.hidden = !paused;
      restart.className = over ? 'primary' : 'again';
      restart.querySelector('svg').style.display = over ? '' : 'none';
      if (paused || over) {
        write(status, paused ? 'Paused' : 'Game over');
        write(finalScore, Math.floor(s.score || 0));
        write(record, Math.max(Math.floor(s.score || 0), Math.floor(s.best || 0)));
        write(fish, s.fish || 0);
      }
    }
    write(score, Math.floor(s.score || 0));
    write(best, Math.max(Math.floor(s.best || 0), Math.floor(s.score || 0)));
    write(speed, Math.round(3.6 * (s.speed || 0)));
    write(combo, '×' + (s.combo || 0));
    const active = s.boostTime > 0;
    if (boosting !== active) {
      boosting = active;
      root.classList.toggle('boost', active);
      if (!active) meter.style.transform = 'scaleX(0)';
    }
    if (active) meter.style.transform = 'scaleX(' + Math.min(1, s.boostTime / 1.7).toFixed(3) + ')';
  }
  return { render, setMuted };
}
