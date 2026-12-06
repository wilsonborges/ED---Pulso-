/* ED - PULSO — metrônomo de compressões (100–120 bpm). Desligado por padrão.
   Toca apenas enquanto o cronômetro roda e fora da checagem de pulso. */
(function () {
  'use strict';
  const KEY = 'ed-pulso-metronome';
  let prefs = { on: false, bpm: 110 };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* sem armazenamento */ }
  if (![100, 103, 110, 115, 120].includes(Number(prefs.bpm))) prefs.bpm = 110;
  prefs.bpm = Number(prefs.bpm);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignora */ } };

  const bar = document.createElement('div');
  bar.className = 'metronome-bar';
  bar.innerHTML = '<button type="button" id="metronomeBtn" aria-pressed="false"><span aria-hidden="true">♪</span> <span id="metronomeLabel"></span></button>' +
    '<button type="button" id="metronomeTest">Testar som</button>' +
    '<label class="metronome-bpm">Ritmo <select id="metronomeBpm" aria-label="Batidas por minuto do metrônomo"><option value="100">100/min</option><option value="103">103/min — ritmo de Stayin\' Alive</option><option value="110">110/min</option><option value="115">115/min — ritmo de Baby Shark</option><option value="120">120/min</option></select></label>';
  document.querySelector('.timer-actions').after(bar);
  const status = document.createElement('p');
  status.id = 'metronomeStatus'; status.className = 'metronome-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  bar.after(status);
  const btn = document.getElementById('metronomeBtn'), label = document.getElementById('metronomeLabel'), sel = document.getElementById('metronomeBpm');
  sel.value = String(prefs.bpm);

  let ctx = null, nextTime = 0, scheduled = [];
  let keepAlive = null;
  function silentWavUrl() {
    const rate = 8000, n = rate / 2, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    new Uint8Array(buf, 44).fill(128);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  // iPhone: o som da Web Audio some com o botão de silencioso ligado; tocar um áudio mudo em laço muda a categoria de áudio.
  function unlockAudio() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* sem suporte */ }
    try {
      if (!keepAlive) { keepAlive = new Audio(silentWavUrl()); keepAlive.loop = true; keepAlive.setAttribute('playsinline', ''); }
      keepAlive.play().catch(() => {});
    } catch { /* sem suporte */ }
  }
  function getCtx() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) { status.textContent = 'Este navegador não tem suporte a som. Use outro navegador.'; return null; }
    if (!ctx) ctx = new C();
    unlockAudio();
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
  function click(time, isTest) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'square'; osc.frequency.value = 1500;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.35, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(time); osc.stop(time + 0.06);
    if (!isTest) { scheduled.push(osc); osc.onended = () => { scheduled = scheduled.filter(o => o !== osc); }; }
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
    if (prefs.on) { getCtx(); nextTime = 0; status.textContent = 'Metrônomo ligado. Toca com o cronômetro rodando, fora da checagem de pulso. Use "Testar som" para conferir.'; }
    else { stopScheduled(); status.textContent = ''; }
  });
  document.getElementById('metronomeTest').addEventListener('click', () => {
    const c = getCtx(); if (!c) return;
    status.textContent = 'Tocando 4 cliques de teste…';
    const go = () => {
      if (c.state !== 'running') { status.textContent = 'O navegador bloqueou o som. Toque em "Testar som" de novo. Se continuar, confira o volume de mídia e, no iPhone, o botão lateral de silencioso.'; return; }
      const t0 = c.currentTime + 0.1, gap = 60 / prefs.bpm;
      for (let i = 0; i < 4; i++) click(t0 + i * gap, true);
      setTimeout(() => { status.textContent = 'Se você ouviu os 4 cliques, o som está funcionando. Se não, aumente o volume de mídia e, no iPhone, desligue o modo silencioso.'; }, 4 * gap * 1000 + 300);
    };
    if (c.state === 'running') go(); else c.resume().then(go, go);
  });
  sel.addEventListener('change', () => { prefs.bpm = Number(sel.value); save(); stopScheduled(); nextTime = 0; });
  // Navegadores só liberam o som depois de um toque do usuário.
  document.addEventListener('click', () => { if (prefs.on) getCtx(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && prefs.on) getCtx(); });
  render();
})();
