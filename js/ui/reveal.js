// Presentation time is independent of orbital time. Hidden layers keep
// propagating, so releasing a comparison always returns to the live sky.
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let mode = 'natural';
let automatic = true;
let held = false;
let started, lastFrame, buttons, hint;

export function initReveal() {
  buttons = document.querySelectorAll('#reveal button');
  hint = document.getElementById('sky-hint');
  started = lastFrame = performance.now();

  function select(next) {
    automatic = false;
    mode = next;
    held = false;
  }
  const natural = buttons[0];
  let longPress = false;
  for (const button of buttons) {
    button.addEventListener('click', event => {
      if (!(event.detail && button === natural && longPress)) select(button.dataset.sky);
      longPress = false;
      // After a pointer click Space should compare, not click again.
      if (event.detail) button.blur();
    });
  }

  // Hold the first button for a temporary comparison, or tap to stay.
  let press;
  natural.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    natural.setPointerCapture(event.pointerId);
    longPress = false;
    press = performance.now();
    held = true;
  });
  natural.addEventListener('pointerup', event => {
    if (!event.isPrimary || press == null) return;
    // The browser follows pointerup with a click. Only a tap should
    // select Natural sky permanently.
    longPress = performance.now() - press >= 300;
    release();
  });
  function release() {
    held = false;
    press = null;
  }
  natural.addEventListener('pointercancel', release);
  window.addEventListener('keydown', event => {
    if (event.code !== 'Space' || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.target.closest('button, summary, input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    held = true;
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space') release();
  });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
}

function advance(value, show, elapsed, duration) {
  if (motion.matches) return Number(show);
  return show ? Math.min(1, value + elapsed / duration) : Math.max(0, value - elapsed / 360);
}

export function updateReveal(state) {
  const now = performance.now();
  const elapsed = Math.min(160, now - lastFrame);
  lastFrame = now;
  const { layers, satellites, selectedObject } = state;
  const { counts, loading, error } = satellites;
  const ready = counts.aboveHorizon > 0;
  if (automatic && ready && !loading.active && now - started >= 2200) {
    mode = 'satellites';
    automatic = false;
  }
  const current = held ? 'natural' : mode;
  const showBase = current !== 'natural' && ready;
  const showStarlink = current === 'all' && counts.starlinkAbove > 0;
  layers.satelliteFade = advance(layers.satelliteFade, showBase, elapsed, 1450);
  layers.starlinkFade = advance(layers.starlinkFade, showStarlink, elapsed, 2300);

  if (selectedObject?.type === 'iss' || selectedObject?.type === 'satellite') {
    if (!satellites.positions.has(selectedObject.id) || !showBase || (!showStarlink && satellites.starlinkIds.has(selectedObject.id))) {
      state.selectedObject = null;
    }
  }
  for (const button of buttons) {
    const pressed = String(current === button.dataset.sky);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
  }
  let text;
  if (error) text = ready ? 'Some satellite data unavailable' : 'Satellite data unavailable';
  else if (held) text = 'Release to return';
  else if (loading.active || loading.stations) text = 'Loading satellite orbits…';
  else if (!ready) text = 'Waiting for satellite positions…';
  else if (current === 'satellites') text = counts.starlinkAbove
    ? `Reveal ${counts.starlinkAbove.toLocaleString()} Starlink satellites above you`
    : loading.starlink ? 'Loading Starlink…' : 'No Starlink satellites above the horizon';
  else if (current === 'all') text = 'Hold Natural sky or Space to compare';
  else text = 'Select Satellites to see what’s in orbit';
  if (hint.textContent !== text) hint.textContent = text;
}
