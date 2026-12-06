/* ED - PULSO — salvamento da sessão de PCR + botão "Desfazer".
   Carregado depois de script.js; usa o estado (state) e funções dele. */
(function () {
  const KEY = 'ed-pulso-session-v1';
  const MAX_AGE_MS = 12 * 60 * 60 * 1000;
  const FIELDS = ['outcomeSelect', 'deathTimeInput', 'physicianInput', 'otherOutcomeText', 'evolutionText'];
  const CHECKS = ['noRceConfirmed', 'socialWorkerContact', 'careDevices', 'careBag', 'careId', 'careMorgue'];
  const STATE_KEYS = ['elapsedMs', 'runningSince', 'cycleOffsetMs', 'events', 'started', 'lastReminderMinute', 'adrenalineAlertUntil', 'adrenalinePending', 'deathSeconds', 'deathTime', 'adrenalineDueAt', 'adrenalineDueMemo', 'sessionEnded'];
  let saving = false; // só salva depois de decidir retomar/descartar

  function store(fn) { try { return fn(); } catch { return undefined; } }

  function save() {
    if (!saving) return;
    store(() => {
      if (!state.started) { localStorage.removeItem(KEY); return; }
      const snap = { savedAt: Date.now(), state: {}, fields: {}, checks: {} };
      STATE_KEYS.forEach(k => { snap.state[k] = state[k]; });
      FIELDS.forEach(id => { snap.fields[id] = $(id).value; });
      CHECKS.forEach(id => { snap.checks[id] = $(id).checked; });
      localStorage.setItem(KEY, JSON.stringify(snap));
    });
  }

  function restore(snap) {
    STATE_KEYS.forEach(k => { if (k in snap.state && snap.state[k] !== undefined) state[k] = snap.state[k]; });
    FIELDS.forEach(id => { if (snap.fields[id] !== undefined) $(id).value = snap.fields[id]; });
    CHECKS.forEach(id => { $(id).checked = !!snap.checks[id]; });
    $('outcomeSelect').dispatchEvent(new Event('change'));
    if (snap.fields.deathTimeInput) $('deathTimeInput').value = snap.fields.deathTimeInput;
    const hasText = !!$('evolutionText').value.trim();
    $('shareEvolution').disabled = !hasText; $('nativeShareEvolution').disabled = !hasText;
    resizeEvolutionText(); renderEvents(); draw();
    if (state.runningSince !== null) requestWakeLock();
  }

  /* ---------- Desfazer ---------- */
  const toast = document.createElement('div');
  toast.className = 'undo-toast'; toast.hidden = true; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  const toastText = document.createElement('span');
  const undoBtn = document.createElement('button'); undoBtn.type = 'button'; undoBtn.textContent = 'DESFAZER';
  toast.append(toastText, undoBtn); document.body.append(toast);
  let undoFn = null, undoTimer = null;

  function hideToast() { toast.hidden = true; undoFn = null; clearTimeout(undoTimer); }
  function showUndo(text, fn, ms) {
    undoFn = fn; toastText.textContent = text; toast.hidden = false;
    clearTimeout(undoTimer); undoTimer = setTimeout(hideToast, ms || 8000);
  }
  window.pulsoShowUndo = showUndo;
  undoBtn.addEventListener('click', () => {
    const fn = undoFn; hideToast();
    if (fn) fn();
    renderEvents(); draw(); save();
  });

  const originalAddEvent = addEvent;
  addEvent = function (name, kind) {
    const before = { events: state.events.slice(), adrenalineDueAt: state.adrenalineDueAt, adrenalinePending: state.adrenalinePending, adrenalineAlertUntil: state.adrenalineAlertUntil };
    const count = state.events.length;
    originalAddEvent.apply(this, arguments);
    if (state.events.length > count && name !== 'Óbito') {
      showUndo(`${name} registrado`, () => {
        state.events = before.events; state.adrenalineDueAt = before.adrenalineDueAt;
        state.adrenalinePending = before.adrenalinePending; state.adrenalineAlertUntil = before.adrenalineAlertUntil;
      }, 8000);
    }
    save();
  };

  /* ---------- Salvamento ---------- */
  setInterval(save, 2000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  window.addEventListener('pagehide', save);
  document.addEventListener('click', () => setTimeout(save, 0), true);
  document.addEventListener('input', save, true);
  document.addEventListener('change', save, true);

  /* ---------- Retomar ao abrir ---------- */
  const raw = store(() => localStorage.getItem(KEY));
  let snap = null;
  if (raw) { snap = store(() => JSON.parse(raw)); }
  if (!snap || !snap.state || !snap.state.started || Date.now() - snap.savedAt > MAX_AGE_MS) {
    store(() => localStorage.removeItem(KEY)); saving = true; return;
  }
  const dlg = document.createElement('dialog'); dlg.className = 'resume-dialog';
  const minutes = Math.max(0, Math.round((Date.now() - snap.savedAt) / 60000));
  dlg.innerHTML = '<h2>Retomar sessão em andamento?</h2><p></p><div class="resume-actions"><button type="button" id="resumeDiscard">Descartar</button><button type="button" class="primary" id="resumeKeep">Retomar</button></div>';
  dlg.querySelector('p').textContent = `Há uma sessão de PCR salva (${snap.state.events.length} registro(s), último salvamento há ${minutes} min). O cronômetro considera o tempo real decorrido.`;
  document.body.append(dlg);
  dlg.addEventListener('cancel', e => e.preventDefault());
  dlg.querySelector('#resumeKeep').addEventListener('click', () => { restore(snap); saving = true; dlg.close(); save(); });
  dlg.querySelector('#resumeDiscard').addEventListener('click', () => { store(() => localStorage.removeItem(KEY)); saving = true; dlg.close(); });
  dlg.showModal();
})();
