import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextOccurrence, validToday } from '../recurring.js';

test('monthly schedules return to the original day after shorter months', () => {
  assert.equal(nextOccurrence('2025-01-31', '2025-01-31', 'monthly'), '2025-02-28');
  assert.equal(nextOccurrence('2025-02-28', '2025-01-31', 'monthly'), '2025-03-31');
  assert.equal(nextOccurrence('2024-01-30', '2024-01-30', 'monthly'), '2024-02-29');
  assert.equal(nextOccurrence('2024-02-29', '2024-01-30', 'monthly'), '2024-03-30');
});
test('yearly leap-day anchors recover and weekly dates cross year boundaries', () => {
  assert.equal(nextOccurrence('2024-02-29', '2024-02-29', 'yearly'), '2025-02-28');
  assert.equal(nextOccurrence('2027-02-28', '2024-02-29', 'yearly'), '2028-02-29');
  assert.equal(nextOccurrence('2025-12-28', '2025-12-28', 'weekly'), '2026-01-04');
  assert.equal(nextOccurrence('9999-12-31', '9999-12-31', 'weekly'), null);
});
test('end dates are inclusive and local today is bounded by real-world timezones', () => {
  assert.equal(nextOccurrence('2026-01-01', '2026-01-01', 'weekly', '2026-01-08'), '2026-01-08');
  assert.equal(nextOccurrence('2026-01-08', '2026-01-01', 'weekly', '2026-01-08'), null);
  const now = new Date('2026-11-23T00:30:00Z');
  assert.ok(validToday('2026-11-22', now)); assert.ok(validToday('2026-11-24', now));
  assert.equal(validToday('2026-11-25', now), false); assert.equal(validToday('2026-02-30', now), false);
});
