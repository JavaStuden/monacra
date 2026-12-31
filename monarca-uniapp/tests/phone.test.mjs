import test from 'node:test';
import assert from 'node:assert/strict';
import { joinPhone, splitPhone, phoneValid } from '../src/core/phone.js';

test('Iraqi numbers in any common form', () => {
  assert.equal(joinPhone('964', '07701234567'), '+964 7701234567');
  assert.equal(joinPhone('964', '7701234567'), '+964 7701234567');
  assert.equal(joinPhone('964', '009647701234567'), '+964 7701234567');
  assert.equal(joinPhone('964', '٠٧٧٠١٢٣٤٥٦٧'), '+964 7701234567');
  assert.equal(joinPhone('964', '12345'), null);
});

test('other countries', () => {
  assert.equal(joinPhone('965', '55123456'), '+965 55123456');
  assert.equal(joinPhone('44', '07911 123456'), '+44 7911123456');
  assert.equal(joinPhone('1', '12'), null);
});

test('saved numbers split back and validate', () => {
  assert.deepEqual(splitPhone('+965 55123456'), { dial: '965', local: '55123456' });
  assert.deepEqual(splitPhone('+964 7701234567'), { dial: '964', local: '7701234567' });
  assert.deepEqual(splitPhone('07701234567'), { dial: '964', local: '07701234567' });
  assert.equal(phoneValid('+971 501234567'), true);
  assert.equal(phoneValid('07701234567'), true);
  assert.equal(phoneValid('abc'), false);
});
