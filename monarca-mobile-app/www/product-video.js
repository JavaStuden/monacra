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
    const id = Number(/^product\/(\d+)$/.exec(M.ui.route || '')?.[1]);
    const product = M.products.find(p => p.id === id && !p.catalogUnavailable);
    const stage = document.querySelector('.pd-stage');
    // The catalogue replaces the page markup on every selection. Reattach the same
    // media element so that its buffer and playback position survive that render.
    if (active && stage && active.id === id && active.src === product?.videoUrl &&
        active.collapsed === closed.has(id) && active.en === english()) {
      if (active.host.parentElement !== stage) stage.append(active.host);
      pauseOrPlay();
      return;
    }
    if (active) {
      stop(active.video);
      active.host.remove();
      active = null;
    }
    if (!stage || !product || !valid.test(product.videoUrl || '')) return;
    const host = document.createElement('aside');
    host.className = 'pd-video-widget';
    host.setAttribute('aria-label', label('فيديو المنتج', 'Product video'));
    stage.append(host);
    active = { host, video: null, id, src: product.videoUrl, collapsed: closed.has(id), en: english() };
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
        <span class="pd-media-loading" role="status" hidden>${label('جارٍ تحميل الفيديو…', 'Loading video…')}</span>
        <button type="button" class="pd-media-retry" hidden>${label('إعادة تشغيل الفيديو', 'Retry video')}</button>`, () => {
          clearTimeout(stallTimer);
          stop(player);
          pauseOrPlay();
        });
      const player = viewer.querySelector('video');
      const retry = viewer.querySelector('.pd-media-retry');
      const loading = viewer.querySelector('.pd-media-loading');
      let stallTimer;
      function ready() {
        clearTimeout(stallTimer);
        loading.hidden = true;
        if (player.readyState >= 3) retry.hidden = true;
      }
      function failed() {
        if (!viewer.isConnected) return;
        ready();
        retry.hidden = false;
      }
      function waiting() {
        if (!viewer.isConnected || !retry.hidden) return;
        loading.hidden = false;
        clearTimeout(stallTimer);
        stallTimer = setTimeout(failed, 25000);
      }
      player.onwaiting = waiting;
      player.onplaying = player.oncanplay = player.onpause = ready;
      player.muted = true;
      player.poster = video.poster;
      player.onloadedmetadata = () => {
        if (video.currentTime > 0 && video.currentTime < player.duration) player.currentTime = video.currentTime;
      };
      player.onerror = failed;
      retry.onclick = () => {
        retry.hidden = true;
        player.load();
        waiting();
        player.play().catch(() => { if (player.error) failed(); else ready(); });
      };
      player.src = product.videoUrl;
      waiting();
      player.play().catch(() => { if (player.error) failed(); else ready(); });
    }
    open.onclick = event => { event.stopPropagation(); expand(); };
    const close = document.createElement('button'); close.type = 'button'; close.className = 'pd-video-close';
    close.innerHTML = '<span aria-hidden="true">×</span>'; close.setAttribute('aria-label', label('إغلاق الفيديو', 'Close video'));
    close.onclick = event => { event.stopPropagation(); closed.add(id); host.remove(); schedule(); };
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
