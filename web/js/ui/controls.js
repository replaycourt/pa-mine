// Top bar: brand, mode badge (always visible), replay transport, autopilot, data-source settings.

import { icon, logoSVG } from './art.js';
import { esc, $, $$, el } from '../core/util.js';

// Pesos per testnet CKB for the rate label (the store keeps CKB per peso).
const perCkb = (rate) => { const v = 1 / Number(rate); return Number.isFinite(v) ? +v.toFixed(2) : '?'; };

export function mountControls(root, app) {
  const isReplay = app.adapter.mode === 'replay';
  root.innerHTML = `
    <a class="brand" href="./" aria-label="Pa-Mine home">${logoSVG(30, { onDark: true })}<span class="wm">Pa-Mine</span></a>
    <span class="tagline">Claim on live. Pay at the door.</span>
    <div class="cue-hint" aria-live="polite"></div>
    <div class="ctrl">
      <button type="button" class="mode-pill" aria-haspopup="dialog" title="Data source"><span class="mp-badge"><i class="dot"></i><b class="mp-name">${isReplay ? 'Replay' : 'Live'}</b></span><span class="mode-txt">…</span></button>
      ${isReplay ? `
      <div class="transport" role="group" aria-label="Replay controls">
        <button type="button" class="ib play" aria-label="Pause">${icon('pause')}</button>
        <div class="speed" role="radiogroup" aria-label="Replay speed">
          ${[1, 2, 4].map((s) => `<button type="button" role="radio" data-speed="${s}" aria-checked="${s === app.speed() ? 'true' : 'false'}">${s}×</button>`).join('')}
        </div>
        <button type="button" class="ib restart" aria-label="Restart replay" title="Restart">${icon('restart')}</button>
      </div>
      <label class="auto" title="Autopilot taps the highlighted button for you"><input type="checkbox" ${app.autopilot ? 'checked' : ''}><span class="sw"></span><span class="auto-txt">Autopilot</span></label>` : ''}
      <span class="rate" title="CKB stands in for a peso stablecoin on testnet. This is a demo rate, not the CKB market price.">1 CKB = ₱${esc(perCkb(app.store.state.rate))} · demo rate</span>
      <button type="button" class="ib log" data-log aria-expanded="false" aria-label="Fiber event log" title="Fiber event log">${icon('list')}</button>
      <button type="button" class="ib help" aria-label="How it works" title="How it works">${icon('help')}</button>
    </div>
    ${isReplay ? '<div class="progress" aria-hidden="true"><i class="bar"></i><div class="marks"></div></div>' : ''}`;

  const pill = $('.mode-pill', root);
  const pop = el(`<div class="popover" role="dialog" aria-label="Data source" hidden>
    <b class="pop-h">Data source</b>
    <label class="opt"><input type="radio" name="pm-mode" value="replay"><span><b>Replay</b> a recorded Fiber testnet run<small>What the hosted page shows. Works anywhere, no wallet needed.</small></span></label>
    <select class="pop-run" aria-label="Recorded run"></select>
    <label class="opt"><input type="radio" name="pm-mode" value="live"><span><b>Live</b>: talk to a Pa-Mine hub<small>Real Fiber testnet nodes, driven by a Pa-Mine hub. A public hub runs until judging ends.</small></span></label>
    <input class="pop-hub" type="url" spellcheck="false" aria-label="Hub URL" placeholder="http://127.0.0.1:8790">
    <div class="pop-row"><button type="button" class="btn btn-primary apply">Apply</button><button type="button" class="btn btn-ghost cancel">Cancel</button></div>
  </div>`);
  document.body.append(pop);

  function openPop() {
    const r = pill.getBoundingClientRect();
    pop.style.top = `${r.bottom + 8}px`;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - 340, r.left))}px`;
    $$('input[name="pm-mode"]', pop).forEach((i) => { i.checked = i.value === app.adapter.mode; });
    $('.pop-hub', pop).value = app.settings.hub;
    const runs = app.runs || [];
    $('.pop-run', pop).innerHTML = runs.map((r) => `<option value="${esc(r.file)}" ${r.file === app.settings.run ? 'selected' : ''}>${esc(r.label || r.file)}${r.sample ? ' (sample data)' : ''}</option>`).join('');
    pop.hidden = false;
    $('input:checked', pop)?.focus();
  }
  pill.addEventListener('click', () => (pop.hidden ? openPop() : (pop.hidden = true)));
  $('.cancel', pop).addEventListener('click', () => { pop.hidden = true; });
  $('.apply', pop).addEventListener('click', () => {
    const mode = $('input[name="pm-mode"]:checked', pop)?.value || 'replay';
    app.applySettings({ mode, hub: $('.pop-hub', pop).value.trim() || app.settings.hub, run: $('.pop-run', pop).value || app.settings.run });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.hidden = true; });
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target) && !pill.contains(e.target)) pop.hidden = true; });

  $('.help', root).addEventListener('click', () => app.showIntro());

  if (isReplay) {
    $('.play', root).addEventListener('click', () => app.adapter.toggle());
    $('.restart', root).addEventListener('click', () => app.adapter.restart());
    // Clicking the active speed cycles 1x -> 2x -> 4x (on phones only the active one is shown).
    $$('.speed button', root).forEach((b) => b.addEventListener('click', () => {
      const s = +b.dataset.speed;
      app.setSpeed(s === app.speed() ? { 1: 2, 2: 4, 4: 1 }[s] : s);
    }));
    $('.auto input', root).addEventListener('change', (e) => app.setAutopilot(e.target.checked));
    $('.marks', root).addEventListener('click', (e) => {
      const m = e.target.closest('[data-seek]');
      if (m) app.adapter.seek(+m.dataset.seek);
    });
  }

  return {
    status(s) {
      if (s.mode === 'replay') {
        const play = $('.play', root);
        const showPlay = !s.playing || s.ended;
        play.innerHTML = icon(s.ended ? 'restart' : showPlay ? 'play' : 'pause');
        play.setAttribute('aria-label', s.ended ? 'Play again' : showPlay ? 'Play' : 'Pause');
        play.classList.toggle('attn', !!s.ended);
        $$('.speed button', root).forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.speed === s.speed)));
        const pct = s.total ? (s.idx / s.total) * 100 : 0;
        $('.progress .bar', root).style.width = `${pct}%`;
        $$('.marks [data-seek]', root).forEach((m) => m.classList.toggle('past', +m.dataset.seek < s.idx));
      } else {
        pill.dataset.state = s.connected ? 'ok' : s.error ? 'err' : 'wait';
        $('.mp-name', pill).textContent = 'Live';
        $('.mode-txt', pill).innerHTML = `<span class="md-long">${app.publicHub && s.hub === app.publicHub ? 'Public testnet hub' : esc(s.hub.replace(/^https?:\/\//, ''))} · </span>${s.connected ? 'connected' : s.error ? esc(s.error) : 'connecting…'}`;
      }
    },
    meta(m) {
      $('.rate', root).textContent = `1 CKB = ₱${perCkb(app.store.state.rate)} · demo rate`;
      if (app.adapter.mode !== 'replay') { pill.dataset.mode = 'live'; return; }
      pill.dataset.mode = m.sample ? 'sample' : 'replay';
      const d = m.recordedAt ? new Date(m.recordedAt) : null;
      const when = d && !Number.isNaN(d.getTime()) ? `${d.toUTCString().slice(5, 16)} · ${d.toUTCString().slice(17, 22)} UTC` : '';
      const net = esc(m.network || 'testnet');
      $('.mode-txt', pill).innerHTML = m.sample
        ? '<span class="md-long">Sample data, not a real run</span><span class="md-short">Sample data</span>'
        : `<span class="md-long">Real ${net} run${when ? ` · ${esc(when)}` : ''}</span><span class="md-short">Real ${net} run</span>`;
      pill.title = m.sample ? 'Hand-written sample in the recording format. Hashes are random, not from Fiber.' : `Recorded with the Pa-Mine hub on Fiber ${m.network || 'testnet'} (${m.file})`;
    },
    chapters(list) {
      const marks = $('.marks', root);
      if (!marks) return;
      marks.innerHTML = list.map((c) => `<button type="button" data-seek="${c.idx}" style="left:${c.pct}%" class="mk mk-${c.kind}" title="${esc(c.label)}" aria-label="Jump to: ${esc(c.label)}"></button>`).join('');
    },
    hint(html) {
      const h = $('.cue-hint', root);
      h.innerHTML = html || '';
      h.classList.toggle('on', !!html);
      root.classList.toggle('hinting', !!html);
    },
    setAutopilot(v) { const i = $('.auto input', root); if (i) i.checked = v; },
  };
}
