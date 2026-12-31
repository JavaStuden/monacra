import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesDepartment, departmentOf, kidsSizeLabel } from '../src/core/commerce.js';

test('kids department shows girls, boys and baby only', () => {
  for (const gender of ['girls', 'boys', 'baby']) {
    assert.equal(matchesDepartment({ gender }, 'kids'), true);
    assert.equal(matchesDepartment({ gender }, 'women'), false);
    assert.equal(departmentOf({ gender }), 'kids');
  }
  assert.equal(matchesDepartment({ gender: 'unisex' }, 'kids'), false);
  assert.equal(matchesDepartment({ gender: 'women' }, 'kids'), false);
  assert.equal(matchesDepartment({}, 'women'), true);
});

test('kids heights read as centimetres, ages stay as typed', () => {
  assert.equal(kidsSizeLabel('110', { gender: 'girls' }), '110 سم');
  assert.equal(kidsSizeLabel('90', { gender: 'baby' }, true), '90 cm');
  assert.equal(kidsSizeLabel('4-5 سنة', { gender: 'boys' }), null);
  assert.equal(kidsSizeLabel('38', { gender: 'women' }), null);
});
