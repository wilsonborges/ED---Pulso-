/* ED - PULSO — melhorias: alerta de adrenalina atrasada, acessibilidade,
   edição da linha do tempo e desfazer óbito. Carregado depois de session-extras.js. */
(function () {
  'use strict';
  const BASE_TITLE = document.title;

  /* ================= 2. Adrenalina atrasada ================= */
  const overdue = document.createElement('div');
  overdue.id = 'adrenalineOverdue'; overdue.className = 'overdue-banner'; overdue.hidden = true;
  overdue.setAttribute('role', 'status'); overdue.setAttribute('aria-live', 'assertive');
  const adrCard = $('adrenalineCircleAlert').closest('.circle-timer-card');
  (adrCard || document.body).append(overdue);

  function overdueSeconds() {
    if (!state.adrenalinePending || state.sessionEnded) return 0;
    const due = state.adrenalineDueMemo || (state.adrenalineAlertUntil ? state.adrenalineAlertUntil - 5000 : Date.now());
    return Math.max(0, Math.floor((Date.now() - due) / 1000));
  }
  function overdueText(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return m > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`;
  }
  function tickOverdue() {
    if (state.adrenalineDueAt !== null) state.adrenalineDueMemo = state.adrenalineDueAt;
    const sec = overdueSeconds();
    const show = state.adrenalinePending && !state.sessionEnded && sec >= 1;
    overdue.hidden = !show;
    if (show) overdue.textContent = `Adrenalina atrasada há ${overdueText(sec)}`;
    document.title = show ? `⚠ Adrenalina atrasada — ${BASE_TITLE}` : BASE_TITLE;
  }
  setInterval(tickOverdue, 500);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { draw(); tickOverdue(); }
  });
  window.addEventListener('pageshow', () => { draw(); tickOverdue(); });

  /* ================= 5. Acessibilidade ================= */
  function setAttrs(el, attrs) { if (el) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); }
  setAttrs($('totalTime'), { role: 'timer', 'aria-live': 'off', 'aria-label': 'Tempo total de PCR' });
  setAttrs($('sessionStatus'), { role: 'status', 'aria-live': 'polite' });
  setAttrs($('eventCount'), { 'aria-live': 'polite' });
  setAttrs($('timelineBody'), { role: 'list', 'aria-label': 'Registros da linha do tempo' });
  document.querySelectorAll('.drug-icon, .kicker-icon, .button-icon, .action-plus, .other-icon, .other-plus').forEach(el => el.setAttribute('aria-hidden', 'true'));
  document.querySelectorAll('dialog').forEach(d => {
    if (!d.hasAttribute('aria-label') && !d.hasAttribute('aria-labelledby')) {
      const h = d.querySelector('h2, .dialog-top span');
      if (h) d.setAttribute('aria-label', h.textContent.trim());
    }
  });

  /* ================= helpers de tempo ================= */
  function parseMmSs(text) {
    const m = /^(\d{1,3}):([0-5]\d)$/.exec(String(text).trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function cycleAt(seconds) { return Math.floor((seconds * 1000 + state.cycleOffsetMs) / 1000 / cyclePhaseSeconds()) + 1; }
  function sortEvents() { state.events.sort((a, b) => b.seconds - a.seconds); }
  function nowSeconds() { return Math.floor(elapsedMs() / 1000); }

  /* ================= 7. Editar linha do tempo ================= */
  function makeDialog(id, html) {
    const d = document.createElement('dialog'); d.id = id; d.innerHTML = html; document.body.append(d); return d;
  }
  const editDlg = makeDialog('editEventDialog',
    '<form method="dialog" id="editEventForm"><div class="dialog-top"><span>EDITAR REGISTRO</span><button type="button" data-close aria-label="Fechar">×</button></div>' +
    '<h2 id="editEventName"></h2><p>Corrija o horário (tempo de PCR) ou exclua o registro.</p>' +
    '<label for="editEventTime">Tempo de PCR (mm:ss)</label><input id="editEventTime" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="00:00" />' +
    '<p class="dialog-error" id="editEventError" role="alert"></p>' +
    '<div class="dialog-actions"><button type="button" id="editEventDelete" class="danger">Excluir</button><button type="button" data-close>Cancelar</button><button type="submit" id="editEventSave">Salvar</button></div></form>');
  const addDlg = makeDialog('lateEventDialog',
    '<form method="dialog" id="lateEventForm"><div class="dialog-top"><span>REGISTRO ESQUECIDO</span><button type="button" data-close aria-label="Fechar">×</button></div>' +
    '<h2>Adicionar registro</h2><p>Use para algo que foi feito e não foi registrado. Não altera os cronômetros. Fica marcado como "registrado depois".</p>' +
    '<label for="lateEventName">O que foi feito</label><select id="lateEventName"></select>' +
    '<label for="lateEventCustom" id="lateEventCustomLabel" hidden>Descreva</label><input id="lateEventCustom" maxlength="50" autocomplete="off" hidden />' +
    '<label for="lateEventTime">Tempo de PCR (mm:ss)</label><input id="lateEventTime" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="00:00" />' +
    '<p class="dialog-error" id="lateEventError" role="alert"></p>' +
    '<div class="dialog-actions"><button type="button" data-close>Cancelar</button><button type="submit">Adicionar</button></div></form>');
  [editDlg, addDlg].forEach(d => d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => d.close())));

  let editing = null, confirmDelete = false;
  function openEdit(index) {
    const ev = state.events[index];
    if (!ev || ev.name === 'Óbito') return;
    editing = ev; confirmDelete = false;
    $('editEventName').textContent = ev.name;
    $('editEventTime').value = formatTime(ev.seconds);
    $('editEventError').textContent = '';
    $('editEventDelete').textContent = 'Excluir';
    editDlg.showModal();
    $('editEventTime').focus();
  }
  $('editEventDelete').addEventListener('click', () => {
    if (!editing) return;
    if (!confirmDelete) { confirmDelete = true; $('editEventDelete').textContent = 'Confirmar exclusão'; return; }
    const i = state.events.indexOf(editing);
    if (i >= 0) state.events.splice(i, 1);
    editing = null; editDlg.close(); renderEvents(); draw();
  });
  $('editEventForm').addEventListener('submit', event => {
    event.preventDefault();
    const sec = parseMmSs($('editEventTime').value);
    if (sec === null) { $('editEventError').textContent = 'Use o formato mm:ss, por exemplo 04:30.'; return; }
    if (sec > nowSeconds()) { $('editEventError').textContent = `O tempo não pode passar do tempo atual de PCR (${formatTime(nowSeconds())}).`; return; }
    if (editing) {
      if (sec !== editing.seconds) { editing.seconds = sec; editing.cycle = cycleAt(sec); editing.edited = true; }
      sortEvents();
    }
    editing = null; editDlg.close(); renderEvents(); draw();
  });

  function fillLateOptions() {
    const sel = $('lateEventName'); sel.replaceChildren();
    const seen = new Set();
    document.querySelectorAll('[data-event]').forEach(b => {
      const name = b.dataset.event; if (seen.has(name)) return; seen.add(name);
      const o = document.createElement('option'); o.value = name; o.textContent = name; o.dataset.kind = b.dataset.kind || 'action'; sel.append(o);
    });
    const other = document.createElement('option'); other.value = '__other'; other.textContent = 'Outro (digitar)'; other.dataset.kind = 'action'; sel.append(other);
  }
  function syncCustom() {
    const other = $('lateEventName').value === '__other';
    $('lateEventCustom').hidden = !other; $('lateEventCustomLabel').hidden = !other;
  }
  $('lateEventName').addEventListener('change', syncCustom);
  const addBtn = document.createElement('button');
  addBtn.type = 'button'; addBtn.id = 'addLateEvent'; addBtn.className = 'add-late'; addBtn.textContent = '+ Registro esquecido';
  $('eventCount').before(addBtn);
  addBtn.addEventListener('click', () => {
    if (!state.started) return;
    fillLateOptions(); syncCustom();
    $('lateEventCustom').value = ''; $('lateEventTime').value = formatTime(nowSeconds()); $('lateEventError').textContent = '';
    addDlg.showModal();
  });
  $('lateEventForm').addEventListener('submit', event => {
    event.preventDefault();
    const sel = $('lateEventName'); const opt = sel.selectedOptions[0];
    const name = sel.value === '__other' ? $('lateEventCustom').value.trim() : sel.value;
    if (!name) { $('lateEventError').textContent = 'Descreva o que foi feito.'; return; }
    const sec = parseMmSs($('lateEventTime').value);
    if (sec === null) { $('lateEventError').textContent = 'Use o formato mm:ss, por exemplo 04:30.'; return; }
    if (sec > nowSeconds()) { $('lateEventError').textContent = `O tempo não pode passar do tempo atual de PCR (${formatTime(nowSeconds())}).`; return; }
    const kind = opt?.dataset.kind || 'action';
    state.events.push({ name: doseName(name, kind), kind, seconds: sec, cycle: cycleAt(sec), late: true });
    sortEvents(); addDlg.close(); renderEvents(); draw();
  });

  const originalRender = renderEvents;
  renderEvents = function () {
    originalRender.apply(this, arguments);
    const rows = $('timelineBody').querySelectorAll('.event-row');
    if (rows.length !== state.events.length) return;
    rows.forEach((row, i) => {
      const ev = state.events[i];
      row.setAttribute('role', 'listitem');
      row.querySelector('.event-indicator')?.setAttribute('aria-hidden', 'true');
      const small = row.querySelector('small');
      if (small) small.textContent += (ev.late ? ' · registrado depois' : '') + (ev.edited ? ' · editado' : '');
      if (ev.name === 'Óbito') return;
      row.classList.add('editable'); row.tabIndex = 0;
      row.setAttribute('aria-label', `${ev.name}, ${formatTime(ev.seconds)}. Tocar para editar.`);
      row.addEventListener('click', () => openEdit(state.events.indexOf(ev)));
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(state.events.indexOf(ev)); } });
    });
  };
  renderEvents();

  setInterval(() => { addBtn.disabled = !state.started; }, 500);
  addBtn.disabled = !state.started;
  $('startPauseBtn').addEventListener('click', () => { addBtn.disabled = !state.started; });

  /* ================= 8. Desfazer óbito ================= */
  let deathSnap = null;
  $('confirmDeath').addEventListener('click', () => {
    deathSnap = {
      elapsedMs: state.elapsedMs, runningSince: state.runningSince, adrenalineDueAt: state.adrenalineDueAt,
      adrenalineDueMemo: state.adrenalineDueMemo, adrenalinePending: state.adrenalinePending, adrenalineAlertUntil: state.adrenalineAlertUntil,
      deathTimeInput: $('deathTimeInput').value, feedback: $('evolutionFeedback').textContent
    };
  }, true);
  $('confirmDeath').addEventListener('click', () => {
    setTimeout(() => {
      if (!state.sessionEnded || !deathSnap || !window.pulsoShowUndo) return;
      const snap = deathSnap;
      window.pulsoShowUndo('Óbito registrado', () => {
        const i = state.events.findIndex(e => e.name === 'Óbito');
        if (i >= 0) state.events.splice(i, 1);
        Object.assign(state, {
          elapsedMs: snap.elapsedMs, runningSince: snap.runningSince, adrenalineDueAt: snap.adrenalineDueAt,
          adrenalineDueMemo: snap.adrenalineDueMemo, adrenalinePending: snap.adrenalinePending,
          adrenalineAlertUntil: snap.adrenalineAlertUntil, deathSeconds: null, deathTime: null, sessionEnded: false
        });
        $('deathTimeInput').value = snap.deathTimeInput; $('evolutionFeedback').textContent = snap.feedback;
        if (state.runningSince !== null) requestWakeLock();
      }, 20000);
    }, 0);
  });

  /* ================= Novas intervenções ================= */
  const KIND_LABEL = { medication: 'Medicamento', procedure: 'Procedimento', rhythm: 'Ritmo', rosc: 'RCE', action: 'Intervenção' };
  const KIND_ICON = { procedure: '⚙', rhythm: '〰', rosc: '❤' };

  function doseName(name, kind) {
    if (kind === 'medication' && /^amiodarona$/i.test(String(name).trim())) {
      const n = state.events.filter(e => /^amiodarona\b/i.test(e.name)).length + 1;
      return `Amiodarona (${n}ª dose)`;
    }
    return name;
  }

  const chainedAddEvent = addEvent;
  addEvent = function (name, kind) {
    const finalName = doseName(name, kind);
    if (kind !== 'rosc') return chainedAddEvent.call(this, finalName, kind);
    // RCE: registra, pausa o cronômetro e limpa o alerta de adrenalina (Desfazer devolve tudo).
    const before = {
      events: state.events.slice(), elapsedMs: state.elapsedMs, runningSince: state.runningSince,
      adrenalineDueAt: state.adrenalineDueAt, adrenalineDueMemo: state.adrenalineDueMemo,
      adrenalinePending: state.adrenalinePending, adrenalineAlertUntil: state.adrenalineAlertUntil
    };
    const count = state.events.length;
    chainedAddEvent.call(this, finalName, kind);
    if (state.events.length === count) return;
    if (state.runningSince !== null) { state.elapsedMs = elapsedMs(); state.runningSince = null; releaseWakeLock(); }
    state.adrenalineDueAt = null; state.adrenalineDueMemo = null; state.adrenalinePending = false; state.adrenalineAlertUntil = 0;
    draw();
    if (window.pulsoShowUndo) window.pulsoShowUndo('RCE registrado (cronômetro pausado)', () => {
      Object.assign(state, before);
      if (state.runningSince !== null) requestWakeLock();
    }, 15000);
  };

  // Ícone e rótulo certos para os novos tipos na linha do tempo.
  const renderWithKinds = renderEvents;
  renderEvents = function () {
    renderWithKinds.apply(this, arguments);
    const rows = $('timelineBody').querySelectorAll('.event-row');
    if (rows.length !== state.events.length) return;
    rows.forEach((row, i) => {
      const kind = state.events[i].kind;
      if (KIND_ICON[kind]) row.querySelector('.event-indicator').textContent = KIND_ICON[kind];
      const small = row.querySelector('small');
      if (small && KIND_LABEL[kind] && kind !== 'action' && kind !== 'medication') small.textContent = small.textContent.replace('Intervenção', KIND_LABEL[kind]);
    });
  };
  renderEvents();
})();
