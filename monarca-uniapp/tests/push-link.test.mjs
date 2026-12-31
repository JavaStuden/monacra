import test from 'node:test';
import assert from 'node:assert/strict';
import { pushLinkTarget } from '../src/core/push-link.js';

test('notification links open the right page', () => {
  assert.deepEqual(pushLinkTarget('product/5512'), { page: 'product', query: { id: '5512' } });
  assert.deepEqual(pushLinkTarget('department/kids'), { page: 'home', department: 'kids' });
  assert.deepEqual(pushLinkTarget('search/جاكيت'), { page: 'catalog', query: { q: 'جاكيت' } });
  assert.deepEqual(pushLinkTarget(''), { page: 'home' });
  assert.deepEqual(pushLinkTarget('https://evil.example'), { page: 'home' });
});
