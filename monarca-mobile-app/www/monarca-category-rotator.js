(function () {
  'use strict';

  const ROTATION_INTERVAL = 3500;
  const CATEGORY_STAGGER = 700;
  const MAX_IMAGES_PER_CATEGORY = 8;
  const IMAGE_ORIGIN = 'https://itsmonarca.com';
  const PRODUCT_IMAGE_PATH = /^\/api\/v1\/product-images\/[0-9a-f-]{36}\.(?:jpg|png)$/i;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

  let currentNav = null;
  let currentDepartment = null;
  let timers = [];

  const style = document.createElement('style');
  style.textContent = `
    .round-categories button .mn-rot {
      position: relative;
      overflow: hidden;
      border-radius: 50%;
    }
    .mn-rot .mn-rot-image {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0;
      pointer-events: none;
      transition: opacity .9s ease;
    }
    .mn-rot .mn-rot-image.is-visible { opacity: 1; }
    @media (prefers-reduced-motion: reduce) {
      .mn-rot .mn-rot-image { transition: none; }
    }
  `;
  document.head.appendChild(style);

  function department() {
    const current = window.Monarca?.state?.department;
    if (current === 'women' || current === 'men' || current === 'kids') return current;

    const selected = document.querySelector(
      '[data-action="department"][aria-pressed="true"], [data-action="department"].selected'
    );
    return ['men', 'kids'].includes(selected?.dataset.value) ? selected.dataset.value : 'women';
  }

  function productsForDepartment(value) {
    const store = window.Monarca;
    const products = store?.listedProducts?.() || store?.products || [];

    return products.filter(product => {
      if (!product || product.catalogUnavailable) return false;
      if (product.stock != null && Number(product.stock) <= 0) return false;

      const gender = product.gender || 'women';
      if (value === 'kids') return ['girls', 'boys', 'baby'].includes(gender);
      return gender === value || gender === 'unisex';
    });
  }

  function safeImageUrls(product) {
    const candidates = [product.imageUrl, ...(Array.isArray(product.imageUrls) ? product.imageUrls : [])];
    const unique = new Set();
    const images = [];

    for (const candidate of candidates) {
      if (typeof candidate !== 'string' || !candidate.trim()) continue;

      try {
        const url = new URL(candidate, IMAGE_ORIGIN);
        if (url.origin === IMAGE_ORIGIN && PRODUCT_IMAGE_PATH.test(url.pathname) && !unique.has(url.href)) {
          unique.add(url.href);
          images.push(url.href);
        }
      } catch (_) {
        // Ignore malformed image addresses and keep checking the other product photos.
      }
    }

    return images;
  }

  function shuffledImages(products, category) {
    const unique = new Set();
    const images = [];

    products.forEach(product => {
      if ((product.cat || product.category) !== category) return;
      safeImageUrls(product).forEach(image => {
        if (unique.has(image)) return;
        unique.add(image);
        images.push(image);
      });
    });

    for (let index = images.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [images[index], images[swapIndex]] = [images[swapIndex], images[index]];
    }

    return images.slice(0, MAX_IMAGES_PER_CATEGORY);
  }

  function shuffleButtons(nav, products) {
    const images = Array.from(nav.querySelectorAll('button[data-value]'))
      .map(button => ({ button, urls: shuffledImages(products, button.dataset.value) }))
      .filter(item => item.urls.length > 0);

    images.forEach((item, index) => rotateCategoryImage(item.button, item.urls, index * CATEGORY_STAGGER));
  }

  function rotateCategoryImage(button, urls, stagger) {
    const imageBox = button.querySelector('.product-photo, .department-category-icon');
    if (!imageBox || !urls.length) return;

    const layers = [new Image(), new Image()];
    layers.forEach(image => {
      image.alt = '';
      image.decoding = 'async';
      image.className = 'mn-rot-image';
      imageBox.appendChild(image);
    });
    imageBox.classList.add('mn-rot');

    let currentIndex = -1;
    let activeLayer = 0;
    let nextIndex = -1;
    let nextReady = false;
    let initialImageShown = false;
    let alive = true;
    const failedImages = new Set();
    let intervalId = null;
    let startId = null;

    const clear = () => {
      alive = false;
      if (intervalId !== null) clearInterval(intervalId);
      if (startId !== null) clearTimeout(startId);
      layers.forEach(image => {
        image.onload = null;
        image.onerror = null;
      });
      imageBox.querySelectorAll('.mn-rot-image').forEach(image => image.remove());
      imageBox.classList.remove('mn-rot');
    };
    timers.push(clear);

    function nextAvailableIndex(after) {
      for (let offset = 1; offset < urls.length; offset++) {
        const candidate = (after + offset) % urls.length;
        if (!failedImages.has(urls[candidate])) return candidate;
      }
      return -1;
    }

    function prepareNextImage() {
      nextIndex = nextAvailableIndex(currentIndex);
      nextReady = false;
      if (nextIndex < 0) return;

      const backLayer = layers[1 - activeLayer];
      backLayer.onload = () => {
        if (alive) nextReady = true;
      };
      backLayer.onerror = () => {
        if (!alive) return;
        failedImages.add(urls[nextIndex]);
        prepareNextImage();
      };
      backLayer.src = urls[nextIndex];

      if (backLayer.complete && backLayer.naturalWidth > 0) nextReady = true;
    }

    function showInitialImage(index) {
      if (!alive || index >= urls.length) return;
      const firstLayer = layers[0];
      firstLayer.onload = () => {
        if (!alive || initialImageShown) return;
        initialImageShown = true;
        currentIndex = index;
        activeLayer = 0;
        firstLayer.classList.add('is-visible');
        prepareNextImage();
        if (urls.length > 1 && !reduceMotion) {
          startId = setTimeout(() => {
            intervalId = setInterval(advanceImage, ROTATION_INTERVAL);
          }, stagger);
        }
      };
      firstLayer.onerror = () => {
        if (!alive || initialImageShown) return;
        failedImages.add(urls[index]);
        showInitialImage(index + 1);
      };
      firstLayer.src = urls[index];

      if (firstLayer.complete && firstLayer.naturalWidth > 0) firstLayer.onload();
    }

    function advanceImage() {
      if (!alive || document.hidden || !imageBox.isConnected || !nextReady) return;

      const previousLayer = layers[activeLayer];
      activeLayer = 1 - activeLayer;
      currentIndex = nextIndex;
      nextReady = false;
      previousLayer.classList.remove('is-visible');
      layers[activeLayer].classList.add('is-visible');
      prepareNextImage();
    }

    showInitialImage(0);
  }

  function stopCurrentRotators() {
    timers.forEach(clear => clear());
    timers = [];
  }

  function syncCategoryImages() {
    const nav = document.querySelector('.round-categories');
    const activeDepartment = department();
    if (nav === currentNav && activeDepartment === currentDepartment) return;

    stopCurrentRotators();
    currentNav = nav;
    currentDepartment = activeDepartment;
    if (!nav) return;

    shuffleButtons(nav, productsForDepartment(activeDepartment));
  }

  const observer = new MutationObserver(syncCategoryImages);
  observer.observe(document.body, { childList: true, subtree: true });
  syncCategoryImages();
})();
