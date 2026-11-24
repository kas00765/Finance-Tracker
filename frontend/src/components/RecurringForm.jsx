import { useRef, useState } from 'react';
import { api } from '../api.js';
import { SUPPORTED_CURRENCIES } from '../utils/currency.js';
import { localDate } from '../utils/finance.js';
import Modal from './Modal.jsx';

export default function RecurringForm({ schedule, categories, homeCurrency, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: schedule?.name || '',
    amount: schedule?.amount || '',
    currency: schedule?.currency || homeCurrency,
    type: schedule?.type || 'expense',
    categoryId: schedule?.category_id || '',
    note: schedule?.note || '',
    frequency: 'monthly',
    startDate: localDate(),
    endDate: '',
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const pending = useRef(false);
  const field = (name) => ({
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });
  async function submit(e) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const { frequency, startDate, endDate, ...details } = form;
      const data = { ...details, categoryId: form.categoryId || null };
      if (schedule) await api.updateRecurring(schedule.id, { ...data, version: schedule.version });
      else await api.createRecurring({ ...data, frequency, startDate, endDate: endDate || null });
      onSaved(
        schedule
          ? 'Schedule updated. Existing transactions are unchanged.'
          : 'Schedule created. Record each occurrence when it is due.',
      );
    } catch (err) {
      setError(err.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title={schedule ? 'Edit schedule' : 'Add recurring transaction'}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="form-grid">
          <label className="span-all">
            Name
            <input
              autoFocus
              required
              maxLength={100}
              placeholder="e.g. Rent or monthly salary"
              {...field('name')}
            />
          </label>
          <label>
            Amount
            <input
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              required
              {...field('amount')}
            />
          </label>
          <label>
            Currency
            <select {...field('currency')}>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select {...field('type')}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </label>
          <label>
            Category
            <select {...field('categoryId')}>
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {!schedule && (
            <>
              <label>
                Repeat
                <select {...field('frequency')}>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
              <label>
                First date
                <input type="date" required {...field('startDate')} />
              </label>
              <label>
                End date (optional)
                <input type="date" min={form.startDate} {...field('endDate')} />
              </label>
            </>
          )}
          <label className="span-all">
            Note (optional)
            <input
              maxLength={2000}
              placeholder="Uses the schedule name when blank"
              {...field('note')}
            />
          </label>
        </fieldset>
        <p className="muted small recurring-help">
          {schedule
            ? 'Edits apply to future recordings. To change timing, create a new schedule and pause or delete this one.'
            : 'Nothing is recorded automatically. Monthly and yearly schedules use the last day of shorter months, then return to the original day.'}
        </p>
        <p className="error" role={error ? 'alert' : undefined}>
          {error}
        </p>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button disabled={busy}>{busy ? 'Saving…' : 'Save schedule'}</button>
        </div>
      </form>
    </Modal>
  );
}
