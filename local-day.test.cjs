const {test} = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('./pwa.js');
const {localDay} = window.PWA;

test('formats local dates for calendar inputs', () => {
  assert.match(localDay(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(localDay(new Date(2028, 1, 29)), '2028-02-29');
  assert.throws(() => localDay(new Date(NaN)), RangeError);
});

test('uses the local calendar on both sides of UTC midnight', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.equal(localDay(new Date('2027-01-01T02:00:00Z')), '2026-12-31');
    process.env.TZ = 'Asia/Tokyo';
    assert.equal(localDay(new Date('2026-12-31T18:00:00Z')), '2027-01-01');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
