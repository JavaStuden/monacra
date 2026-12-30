import test from 'node:test';
import assert from 'node:assert/strict';
import { productWhatsAppUrl } from '../src/core/whatsapp.js';

test('WhatsApp link carries the product, colour, size and link', () => {
  const url = productWhatsAppUrl({ id: 5442, name: 'بلوزة صوف', color: 'رمادي', size: 'L' });
  assert.ok(url.startsWith('https://wa.me/9647502223313?text='));
  const text = decodeURIComponent(url.split('text=')[1]);
  assert.match(text, /بلوزة صوف/);
  assert.match(text, /اللون: رمادي/);
  assert.match(text, /المقاس: L/);
  assert.match(text, /#product\/5442/);
});

test('empty colour and size are left out', () => {
  const text = decodeURIComponent(productWhatsAppUrl({ id: 1, name: 'Bag', english: true }).split('text=')[1]);
  assert.doesNotMatch(text, /Colour|Size/);
});
