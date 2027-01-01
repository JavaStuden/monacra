/* Monarca web: invite iPhone / iPad visitors to install the App Store app.
   Shows a small card at the top of the page a moment after the site opens.
   Closing it hides it for 3 days; tapping "تحميل" opens the App Store. */
(function () {
  'use strict';
  var APP_ID = '6839518206';
  var STORE_URL = 'https://apps.apple.com/iq/app/monarca/id' + APP_ID;
  var KEY = 'monarca-app-banner-closed';
  var HIDE_DAYS = 3;

  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* private mode */ } }

  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Inside the native app or a home-screen web app there is nothing to install.
  var inApp = !!(window.Capacitor || window.cordova || window.plus || navigator.standalone
    || /MonarcaApp|uni-app|Html5Plus/i.test(ua) || location.protocol === 'file:');
  if (!isIOS || inApp) return;
  // Plain Safari already shows Apple's own banner (apple-itunes-app meta in index.html);
  // this card is for Instagram, Facebook, Snapchat, TikTok, Chrome and other in-app browsers.
  var plainSafari = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Instagram|FBAN|FBAV|FB_IAB|Snapchat|TikTok|musical_ly|BytedanceWebview|Line\/|WhatsApp|YaBrowser/i.test(ua);
  if (plainSafari) return;

  var closedAt = Number(read(KEY) || 0);
  if (closedAt && Date.now() - closedAt < HIDE_DAYS * 864e5) return;

  function english() {
    return (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0 || read('monarca-language') === 'en';
  }

  function storeLink() {
    // Carry the open product into the App Store link so ads can be measured per product.
    var m = /#product\/(\d+)/.exec(location.hash || '');
    return STORE_URL + (m ? '?ct=web-product-' + m[1] : '?ct=web');
  }

  function show() {
    if (document.getElementById('mq-app-banner')) return;
    var en = english();
    var box = document.createElement('div');
    box.id = 'mq-app-banner';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', en ? 'Get the Monarca app' : 'حمّل تطبيق Monarca');
    box.dir = en ? 'ltr' : 'rtl';
    box.innerHTML =
      '<button type="button" class="mq-ab-close" aria-label="' + (en ? 'Close' : 'إغلاق') + '">×</button>' +
      '<div class="mq-ab-icon" aria-hidden="true">M</div>' +
      '<div class="mq-ab-text">' +
        '<strong>' + (en ? 'Monarca for iPhone' : 'تطبيق Monarca للآيفون') + '</strong>' +
        '<span>' + (en ? 'Faster shopping, order tracking and app-only offers.' : 'تسوّق أسرع، تتبّع طلبك، وعروض حصرية للتطبيق.') + '</span>' +
      '</div>' +
      '<a class="mq-ab-get" target="_blank" rel="noopener">' + (en ? 'Get' : 'تحميل') + '</a>';
    box.querySelector('.mq-ab-get').href = storeLink();
    box.querySelector('.mq-ab-get').addEventListener('click', function () {
      write(KEY, String(Date.now()));
      setTimeout(hide, 400);
    });
    box.querySelector('.mq-ab-close').addEventListener('click', function () {
      write(KEY, String(Date.now()));
      hide();
    });
    document.body.appendChild(box);
    requestAnimationFrame(function () { box.classList.add('mq-ab-in'); });
  }

  function hide() {
    var box = document.getElementById('mq-app-banner');
    if (!box) return;
    box.classList.remove('mq-ab-in');
    setTimeout(function () { box.remove(); }, 350);
  }

  function start() { setTimeout(show, 1500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
