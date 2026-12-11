import { transactionError, validDate } from './validation.js';

export function recurringError(body, creating = true) {
  const error = transactionError(body);
  if (error) return error;
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) return 'Name must contain 1–100 characters';
  if (!('currency' in body)) return 'Currency is required';
  if (body.note && body.note.length > 2000) return 'Note must be at most 2,000 characters';
  if (creating) {
    if (!['weekly', 'monthly', 'yearly'].includes(body.frequency)) return 'Choose weekly, monthly, or yearly';
    if (!validDate(body.startDate)) return 'Choose a valid start date';
    if (body.endDate != null && (!validDate(body.endDate) || body.endDate < body.startDate)) return 'End date must be on or after the start date';
  } else if (['frequency', 'startDate', 'endDate'].some(key => key in body)) {
    return 'To change timing, create a new schedule and pause or delete the old one';
  }
  return null;
}

// Use the original start date as the anchor, so Jan 31 -> Feb 28 -> Mar 31
// and Feb 29 yearly schedules recover their leap-day date in leap years.
export function nextOccurrence(current, start, frequency, end = null) {
  const date = new Date(`${current}T00:00:00Z`);
  const anchor = new Date(`${start}T00:00:00Z`);
  if (frequency === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  else {
    date.setUTCDate(1);
    if (frequency === 'monthly') date.setUTCMonth(date.getUTCMonth() + 1);
    else { date.setUTCFullYear(date.getUTCFullYear() + 1); date.setUTCMonth(anchor.getUTCMonth()); }
    const last = new Date(date);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(anchor.getUTCDate(), last.getUTCDate()));
  }
  if (date.getUTCFullYear() > 9999) return null;
  const next = date.toISOString().slice(0, 10);
  return end && next > end ? null : next;
}

// The client supplies its local calendar date. Allow all real-world time zones,
// but reject arbitrary future dates that would prematurely record transactions.
export function validToday(value, now = new Date()) {
  if (!validDate(value)) return false;
  const utcDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.abs(new Date(`${value}T00:00:00Z`).getTime() - utcDay) <= 86400000;
}
