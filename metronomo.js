/* ED - PULSO — metrônomo de compressões (100–120 bpm). Desligado por padrão.
   Toca apenas enquanto o cronômetro roda e fora da checagem de pulso. */
(function () {
  'use strict';
  const KEY = 'ed-pulso-metronome';
  let prefs = { on: false, bpm: 110, music: false, musicStart: 0 };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* sem armazenamento */ }
  if (![100, 103, 110, 115, 120].includes(Number(prefs.bpm))) prefs.bpm = 110;
  prefs.bpm = Number(prefs.bpm); prefs.music = prefs.music === true; prefs.musicStart = Math.max(0, Number(prefs.musicStart) || 0);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignora */ } };

  const bar = document.createElement('div');
  bar.className = 'metronome-bar';
  bar.innerHTML = '<button type="button" id="metronomeBtn" aria-pressed="false"><span aria-hidden="true">♪</span> <span id="metronomeLabel"></span></button>' +
    '<button type="button" id="metronomeTest">Testar som</button>' +
    '<button type="button" id="musicPick" hidden>Escolher música do aparelho</button><input type="file" id="musicFile" accept="audio/*" hidden>' +
    '<label class="metronome-bpm" id="musicStartLabel" hidden>Começar em <input id="musicStart" inputmode="numeric" maxlength="5" size="5" placeholder="00:00" aria-label="Começar a música em minutos e segundos"></label>' +
    '<label class="metronome-bpm">Ritmo <select id="metronomeBpm" aria-label="Batidas por minuto do metrônomo"><option value="100">100/min</option><option value="103">103/min — ritmo de Stayin\' Alive</option><option value="110">110/min</option><option value="115">115/min — ritmo de Baby Shark</option><option value="120">120/min</option><option value="music">Minha música (arquivo do aparelho)</option></select></label>';
  document.querySelector('.timer-actions').after(bar);
  const status = document.createElement('p');
  status.id = 'metronomeStatus'; status.className = 'metronome-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  bar.after(status);
  const btn = document.getElementById('metronomeBtn'), label = document.getElementById('metronomeLabel'), sel = document.getElementById('metronomeBpm');
  sel.value = prefs.music ? 'music' : String(prefs.bpm);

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
    if (prefs.music) { musicTick(); return; }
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
    if (prefs.on) { getCtx(); nextTime = 0; if (prefs.music) unlockMusic(); status.textContent = 'Metrônomo ligado. Toca com o cronômetro rodando, fora da checagem de pulso. Use "Testar som" para conferir.'; }
    else { stopScheduled(); pauseMusic(); status.textContent = ''; }
  });
  document.getElementById('metronomeTest').addEventListener('click', () => {
    const c = getCtx(); if (!c) return;
    if (prefs.music) {
      if (!musicEl) { status.textContent = 'Escolha primeiro a música do aparelho.'; return; }
      try { musicEl.currentTime = prefs.musicStart; } catch { /* carregando */ }
      musicEl.play().then(() => { status.textContent = 'Tocando a música por 6 segundos…'; setTimeout(() => { if (!shouldPlay()) pauseMusic(); status.textContent = 'Se você ouviu a música, o som está funcionando. Se não, aumente o volume de mídia e, no iPhone, desligue o modo silencioso.'; }, 6000); })
        .catch(() => { status.textContent = 'O navegador bloqueou a música. Toque em "Testar som" de novo.'; });
      return;
    }
    status.textContent = 'Tocando 4 cliques de teste…';
    const go = () => {
      if (c.state !== 'running') { status.textContent = 'O navegador bloqueou o som. Toque em "Testar som" de novo. Se continuar, confira o volume de mídia e, no iPhone, o botão lateral de silencioso.'; return; }
      const t0 = c.currentTime + 0.1, gap = 60 / prefs.bpm;
      for (let i = 0; i < 4; i++) click(t0 + i * gap, true);
      setTimeout(() => { status.textContent = 'Se você ouviu os 4 cliques, o som está funcionando. Se não, aumente o volume de mídia e, no iPhone, desligue o modo silencioso.'; }, 4 * gap * 1000 + 300);
    };
    if (c.state === 'running') go(); else c.resume().then(go, go);
  });
  sel.addEventListener('change', () => {
    stopScheduled(); nextTime = 0; pauseMusic();
    if (sel.value === 'music') { prefs.music = true; if (prefs.on) unlockMusic(); } else { prefs.music = false; prefs.bpm = Number(sel.value); }
    save(); renderMusicUi();
  });
  // Navegadores só liberam o som depois de um toque do usuário.
  document.addEventListener('click', () => { if (prefs.on) { getCtx(); if (prefs.music && musicEl && musicEl.paused && shouldPlay()) musicTick(); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && prefs.on) getCtx(); });

  /* ---------- Música do próprio aparelho (nenhuma gravação vem no app) ---------- */
  const pickBtn = document.getElementById('musicPick'), fileInput = document.getElementById('musicFile');
  const startLabel = document.getElementById('musicStartLabel'), startInput = document.getElementById('musicStart');
  let musicEl = null, musicUrl = null, musicName = '', musicPlaying = false;
  const fmt = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  startInput.value = fmt(prefs.musicStart);

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('sem IndexedDB'));
      const req = indexedDB.open('ed-pulso-music', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('file');
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
  }
  async function storeFile(blob, name) {
    try { const db = await openDb(); db.transaction('file', 'readwrite').objectStore('file').put({ blob, name }, 'current'); } catch { /* sem armazenamento: vale só nesta abertura */ }
  }
  async function readStoredFile() {
    try {
      const db = await openDb();
      return await new Promise(resolve => { const r = db.transaction('file').objectStore('file').get('current'); r.onsuccess = () => resolve(r.result || null); r.onerror = () => resolve(null); });
    } catch { return null; }
  }
  function loadMusic(blob, name) {
    pauseMusic(); if (musicUrl) URL.revokeObjectURL(musicUrl);
    musicUrl = URL.createObjectURL(blob); musicName = name || 'música';
    musicEl = new Audio(musicUrl); musicEl.preload = 'auto';
    musicEl.setAttribute('playsinline', '');
    musicEl.addEventListener('ended', () => { musicEl.currentTime = prefs.musicStart; if (shouldPlay()) musicEl.play().catch(() => {}); });
    renderMusicUi();
  }
  function pauseMusic() { if (musicEl && !musicEl.paused) musicEl.pause(); musicPlaying = false; }
  function unlockMusic() { // precisa acontecer dentro de um toque do usuário
    if (!musicEl) return;
    musicEl.play().then(() => musicEl.pause()).catch(() => {});
    unlockAudio();
  }
  function musicTick() {
    if (!musicEl) return;
    if (shouldPlay()) {
      if (musicEl.paused) {
        if (!musicPlaying) { try { musicEl.currentTime = prefs.musicStart; } catch { /* ainda carregando */ } }
        musicPlaying = true;
        musicEl.play().catch(() => { status.textContent = 'O navegador bloqueou a música. Toque em "Testar som" ou em qualquer botão para liberar.'; });
      }
    } else if (musicPlaying || !musicEl.paused) { pauseMusic(); }
  }
  function renderMusicUi() {
    pickBtn.hidden = !prefs.music; startLabel.hidden = !prefs.music;
    pickBtn.textContent = musicName ? `Música: ${musicName} (trocar)` : 'Escolher música do aparelho';
    if (prefs.music && !musicEl) status.textContent = 'Escolha no seu aparelho o arquivo de áudio da música que você tem e defina em que minuto ela começa (a parte do ritmo certo).';
  }
  pickBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0]; if (!f) return;
    loadMusic(f, f.name); storeFile(f, f.name);
    status.textContent = `Música "${f.name}" carregada. Ela toca com o cronômetro rodando, fora da checagem de pulso, a partir do minuto definido. Use "Testar som".`;
    if (prefs.on) unlockMusic();
  });
  startInput.addEventListener('change', () => {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(startInput.value.trim());
    if (!m) { startInput.value = fmt(prefs.musicStart); status.textContent = 'Use o formato mm:ss, por exemplo 00:45.'; return; }
    prefs.musicStart = Number(m[1]) * 60 + Number(m[2]); save(); musicPlaying = false; status.textContent = `A música vai começar em ${fmt(prefs.musicStart)}.`;
  });
  readStoredFile().then(rec => { if (rec && rec.blob) loadMusic(rec.blob, rec.name); });
  renderMusicUi();
  render();
})();
