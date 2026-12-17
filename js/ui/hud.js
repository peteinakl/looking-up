import { formatLocal, formatUTC, twilightLabel } from '../utils/time.js';

const number = new Intl.NumberFormat('en');

export function initHud(state) {
  const hud = document.getElementById('hud');
  hud.innerHTML = `
    <div class="hud-location">
      <svg width="14" height="16" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="M14 7c0 4-6 10-6 10S2 11 2 7a6 6 0 1 1 12 0Z"/><circle cx="8" cy="7" r="2"/>
      </svg>
      <span data-field="location"></span>
      <time data-field="clock" title="Device time"></time>
    </div>
    <h1><strong data-field="total"></strong><span data-field="caption"></span></h1>
    <div class="hud-breakdown" hidden>
      <div class="hud-scale" aria-hidden="true"></div>
      <div class="hud-labels">
        <span><b data-field="starlink"></b> Starlink</span>
        <span><b data-field="other"></b> other</span>
      </div>
    </div>
    <details>
      <summary>Sky details</summary>
      <div class="hud-details glass">
        <p>Counts include the whole sky above your horizon, even when you zoom or hide a layer.</p>
        <dl>
          <div><dt>Starlink share</dt><dd data-field="share"></dd></div>
          <div><dt>Sunlit</dt><dd data-field="lit"></dd></div>
          <div><dt>In Earth’s shadow</dt><dd data-field="shadow"></dd></div>
          <div><dt>Viewing candidates</dt><dd data-field="possible"></dd></div>
        </dl>
        <p>We shortlist sunlit satellites within 1,500 km and at least 20° up when the Sun is 6° or more below the horizon. Some may be too faint to see.</p>
        <dl>
          <div><dt>Sky</dt><dd data-field="sky"></dd></div>
          <div><dt>Moon</dt><dd data-field="moon"></dd></div>
          <div><dt>Updated</dt><dd data-field="utc"></dd></div>
        </dl>
      </div>
    </details>`;

  // Patch only changing values so a refresh never closes the disclosure.
  const fields = {};
  for (const el of hud.querySelectorAll('[data-field]')) fields[el.dataset.field] = el;
  const breakdown = hud.querySelector('.hud-breakdown');
  const details = hud.querySelector('details');
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && details.open) details.open = false;
  });
  document.addEventListener('pointerdown', e => {
    if (!details.contains(e.target)) details.open = false;
  });

  function set(key, value) {
    if (fields[key].textContent !== value) fields[key].textContent = value;
  }

  let lastCount;
  let lastMinute;
  let lastError;
  return function update() {
    const { observer, timestamp, planets, satellites } = state;
    const { counts, countedAt, error } = satellites;
    const minute = Math.floor(timestamp / 60000);
    if (lastCount === countedAt && lastMinute === minute && lastError === error) return;
    lastCount = countedAt;
    lastMinute = minute;
    lastError = error;
    const { aboveHorizon: total, starlinkAbove, sunlit, viewingCandidates } = counts;
    const available = countedAt != null && (total > 0 || counts.active > 0);
    const display = n => available && n != null ? number.format(n) : '—';
    const share = total ? starlinkAbove / total : 0;
    set('location', observer.displayName);
    set('clock', formatLocal(timestamp));
    set('total', display(total));
    set('caption', available
      ? error ? 'satellites tracked · partial data' : 'satellites above you'
      : error ? 'Satellite data unavailable' : 'Counting satellites…');
    breakdown.hidden = !available || !total;
    hud.style.setProperty('--share', share * 100 + '%');
    set('starlink', display(starlinkAbove));
    set('other', display(total - starlinkAbove));
    set('share', available && total ? Math.round(share * 100) + '%' : '—');
    set('lit', display(sunlit));
    set('shadow', display(sunlit == null ? null : total - sunlit));
    set('possible', display(viewingCandidates));
    set('sky', planets.sunAlt == null ? 'Unavailable' : twilightLabel(planets.sunAlt).label);
    const moon = planets.moon;
    set('moon', !moon ? 'Unavailable' : moon.alt <= 0 ? 'Below horizon'
      : `${moon.phaseName} · ${Math.round(moon.alt * 180 / Math.PI)}°`);
    set('utc', available ? formatUTC(countedAt) : '—');
  };
}
