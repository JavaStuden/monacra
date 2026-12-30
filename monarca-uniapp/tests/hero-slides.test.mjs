import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { heroSlides } from '../src/core/hero-slides.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = (id, gender, extra = {}) => ({ id, gender, stock: 3, images: [`https://itsmonarca.com/api/v1/product-images/${id}.jpg`], ...extra });

test('Home banner rotates through the newest in-stock products of the department with real photos', () => {
  const list = [p(1, 'women'), p(5, 'women'), p(3, 'men'), p(4, 'women', { stock: 0 }), p(6, 'women', { images: ['/static/product-placeholder.png'] }), p(2, 'unisex')];
  assert.deepEqual(heroSlides(list, null, 'women').map(s => s.id), [5, 2, 1]);
  assert.deepEqual(heroSlides(list, {}, 'men').map(s => s.id), [3, 2]);
  assert.equal(heroSlides([], null, 'women').length, 0);
});

test('Products picked in the admin config come first, in their order, and at most five', () => {
  const list = [1, 2, 3, 4, 5, 6, 7].map(id => p(id, 'women'));
  assert.deepEqual(heroSlides(list, { 'home.hero.women.productIds': '3, 1, 99' }, 'women').map(s => s.id), [3, 1]);
  assert.equal(heroSlides(list, null, 'women').length, 5);
});

test('Both departments use the rotating banner on the home page', () => {
  const page = fs.readFileSync(path.join(root, 'src', 'pages', 'home', 'index.vue'), 'utf8');
  assert.match(page, /<swiper[^>]*hero-men-photo[^>]*autoplay/);
  assert.match(page, /heroSlides\(state\.products/);
});
