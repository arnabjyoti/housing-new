'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseDob } = require('./dateHelper');

test('parseDob returns null for empty values unless required is true', () => {
  assert.deepEqual(parseDob(undefined), { valid: true, value: null });
  assert.deepEqual(parseDob(null), { valid: true, value: null });
  assert.deepEqual(parseDob('   '), { valid: true, value: null });

  const missing = parseDob('', { required: true });
  assert.equal(missing.valid, false);
  assert.match(missing.message, /required/i);
  assert.equal(parseDob(null, { required: true }).valid, false);
});

test('parseDob accepts valid past YYYY-MM-DD dates', () => {
  assert.deepEqual(parseDob('1988-05-14'), { valid: true, value: '1988-05-14' });
  assert.deepEqual(parseDob(' 1995-12-31 '), { valid: true, value: '1995-12-31' });
});

test('parseDob rejects malformed, impossible calendar, and future dates', () => {
  assert.equal(parseDob('14-05-1988').valid, false);
  assert.equal(parseDob('2020-02-30').valid, false);
  assert.equal(parseDob('not-a-date').valid, false);

  const futureYear = new Date().getUTCFullYear() + 2;
  const futureRes = parseDob(`${futureYear}-01-01`);
  assert.equal(futureRes.valid, false);
  assert.match(futureRes.message, /future/i);
});
