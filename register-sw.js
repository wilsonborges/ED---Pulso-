/* Registra o service worker e avisa quando existe versão nova. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;

  function offerUpdate(worker) {
    if (document.getElementById('updateBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'updateBanner'; bar.className = 'update-banner'; bar.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = 'Nova versão disponível. Uma sessão em andamento será mantida.';
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'primary'; ok.textContent = 'Atualizar';
    const later = document.createElement('button'); later.type = 'button'; later.textContent = 'Depois';
    ok.addEventListener('click', () => worker.postMessage({ type: 'SKIP_WAITING' }));
    later.addEventListener('click', () => bar.remove());
    bar.append(text, ok, later); document.body.prepend(bar);
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); });
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    }).catch(() => {});
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true; location.reload();
  });
})();
