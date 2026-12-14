/* Optional product clips. Uploaded media only; never an external embed or checkout action. */
(() => {
  'use strict';
  const M = window.Monarca;
  if (!M) return;
  const valid = /^https:\/\/itsmonarca\.com\/api\/v1\/product-videos\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.mp4$/;
  const closed = new Set(), positions = new Map();
  let active = null, queued = false, observer;
  const english = () => window.MonarcaI18n?.language() === 'en';
  const label = (ar, en) => english() ? en : ar;
  const automatic = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
  const stop = video => { if (video) { video.pause(); video.removeAttribute('src'); video.load(); } };
  function pauseOrPlay() {
    if (!active?.video) return;
    if (document.hidden || document.querySelector('.pd-viewer') || !automatic()) active.video.pause();
    else active.video.play()?.catch(() => {}); // iOS low-power mode can require a user gesture.
  }
  function sync() {
    queued = false;
    if (active && !active.host.isConnected) { stop(active.video); active = null; }
    const id = Number(/^product\/(\d+)$/.exec(M.ui.route || '')?.[1]);
    const product = M.products.find(p => p.id === id && !p.catalogUnavailable);
    const stage = document.querySelector('.pd-stage');
    if (!stage || !product || !valid.test(product.videoUrl || '')) return;
    if (stage.querySelector('.pd-video-widget')) { pauseOrPlay(); return; }
    const host = document.createElement('aside');
    host.className = 'pd-video-widget';
    host.setAttribute('aria-label', label('فيديو المنتج', 'Product video'));
    stage.append(host);
    active = { host, video: null };
    if (closed.has(id)) {
      const reopen = document.createElement('button'); reopen.type = 'button'; reopen.className = 'pd-video-reopen';
      reopen.textContent = label('▶ فيديو', '▶ Video');
      reopen.onclick = event => { event.stopPropagation(); closed.delete(id); host.remove(); schedule(); };
      host.append(reopen); return;
    }
    const video = document.createElement('video');
    video.src = product.videoUrl; video.muted = true; video.defaultMuted = true;
    video.loop = true; video.playsInline = true; video.preload = 'metadata';
    video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
    if (product.imageUrl) video.poster = product.imageUrl;
    video.onloadedmetadata = () => { const at = positions.get(id); if (at && at < video.duration) video.currentTime = at; pauseOrPlay(); };
    video.ontimeupdate = () => positions.set(id, video.currentTime);
    host.append(video); active.video = video;
    const open = document.createElement('button'); open.type = 'button'; open.className = 'pd-video-open';
    open.textContent = label('▶ مشاهدة', '▶ Watch');
    open.setAttribute('aria-label', label('مشاهدة الفيديو', 'Watch video'));
    function expand() {
      video.pause();
      const title = label('فيديو المنتج', 'Product video');
      const viewer = M.openMedia(title, `
        <video class="pd-video-large" controls autoplay muted playsinline preload="metadata" aria-label="${title}"></video>
        <div class="pd-viewer-bar" dir="ltr">
          <button type="button" class="pd-viewer-close" aria-label="${label('إغلاق الفيديو', 'Close video')}">×</button>
        </div>
        <button type="button" class="pd-media-retry" hidden>${label('إعادة تشغيل الفيديو', 'Retry video')}</button>`, () => {
          stop(player);
          pauseOrPlay();
        });
      const player = viewer.querySelector('video');
      const retry = viewer.querySelector('.pd-media-retry');
      player.muted = true;
      player.poster = video.poster;
      player.onloadedmetadata = () => {
        if (video.currentTime > 0 && video.currentTime < player.duration) player.currentTime = video.currentTime;
      };
      player.onerror = () => { retry.hidden = false; };
      retry.onclick = () => {
        retry.hidden = true;
        player.load();
        player.play().catch(() => { retry.hidden = false; });
      };
      player.src = product.videoUrl;
      player.play().catch(() => { /* Native play controls remain available. */ });
    }
    open.onclick = event => { event.stopPropagation(); expand(); };
    const close = document.createElement('button'); close.type = 'button'; close.className = 'pd-video-close';
    close.innerHTML = '<span aria-hidden="true">×</span>'; close.setAttribute('aria-label', label('إغلاق الفيديو', 'Close video'));
    close.onclick = event => { event.stopPropagation(); closed.add(id); stop(video); host.remove(); schedule(); };
    video.onerror = () => { open.textContent = label('إعادة المحاولة', 'Retry'); };
    host.append(open, close); pauseOrPlay();
  }
  function schedule() { if (!queued) { queued = true; setTimeout(sync, 0); } }
  observer = new MutationObserver(records => {
    if (records.some(r => !r.target.closest?.('.pd-video-widget'))) schedule();
  });
  observer.observe(document.getElementById('app'), { childList: true, subtree: true });
  observer.observe(document.getElementById('overlay-root'), { childList: true, subtree: true });
  observer.observe(document.body, { childList: true });
  window.addEventListener('hashchange', schedule);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) document.querySelectorAll('.pd-video-large').forEach(v => v.pause());
    pauseOrPlay();
  });
  window.addEventListener('pagehide', () => { active?.video?.pause(); document.querySelectorAll('.pd-video-large').forEach(v => v.pause()); });
  schedule();
})();
