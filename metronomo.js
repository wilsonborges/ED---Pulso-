/* ED - PULSO — metrônomo de compressões (100–120 bpm). Desligado por padrão.
   Toca apenas enquanto o cronômetro roda e fora da checagem de pulso. */
(function () {
  'use strict';
  const KEY = 'ed-pulso-metronome';
  let prefs = { on: false, bpm: 110 };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* sem armazenamento */ }
  if (![100, 110, 120].includes(Number(prefs.bpm))) prefs.bpm = 110;
  prefs.bpm = Number(prefs.bpm);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignora */ } };

  const bar = document.createElement('div');
  bar.className = 'metronome-bar';
  bar.innerHTML = '<button type="button" id="metronomeBtn" aria-pressed="false"><span aria-hidden="true">♪</span> <span id="metronomeLabel"></span></button>' +
    '<label class="metronome-bpm">Ritmo <select id="metronomeBpm" aria-label="Batidas por minuto do metrônomo"><option value="100">100/min</option><option value="110">110/min</option><option value="120">120/min</option></select></label>';
  document.querySelector('.timer-actions').after(bar);
  const btn = document.getElementById('metronomeBtn'), label = document.getElementById('metronomeLabel'), sel = document.getElementById('metronomeBpm');
  sel.value = String(prefs.bpm);

  let ctx = null, nextTime = 0, scheduled = [];
  function getCtx() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!ctx) ctx = new C();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function render() {
    btn.setAttribute('aria-pressed', String(prefs.on));
    btn.classList.toggle('on', prefs.on);
    label.textContent = prefs.on ? 'Metrônomo ligado' : 'Metrônomo desligado';
  }
  function stopScheduled() {
    scheduled.forEach(o => { try { o.stop(); } catch { /* já parou */ } });
    scheduled = [];
  }
  function click(time) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'square'; osc.frequency.value = 1500;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.35, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(time); osc.stop(time + 0.06);
    scheduled.push(osc);
    osc.onended = () => { scheduled = scheduled.filter(o => o !== osc); };
  }
  function shouldPlay() {
    return prefs.on && state.runningSince !== null && !state.sessionEnded && !cycleInfo().checking;
  }
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    if (!shouldPlay()) { if (scheduled.length) stopScheduled(); nextTime = 0; return; }
    const interval = 60 / prefs.bpm;
    const lookahead = document.hidden ? 2.5 : 0.5;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + lookahead) { click(nextTime); nextTime += interval; }
  }
  setInterval(tick, 100);

  btn.addEventListener('click', () => {
    prefs.on = !prefs.on; save(); render();
    if (prefs.on) { getCtx(); nextTime = 0; } else stopScheduled();
  });
  sel.addEventListener('change', () => { prefs.bpm = Number(sel.value); save(); stopScheduled(); nextTime = 0; });
  // Navegadores só liberam o som depois de um toque do usuário.
  document.addEventListener('click', () => { if (prefs.on) getCtx(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && prefs.on) getCtx(); });
  render();
})();
