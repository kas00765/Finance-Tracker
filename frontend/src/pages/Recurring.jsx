import { useEffect, useRef, useState } from 'react';
import { Plus, Repeat2 } from 'lucide-react';
import { useAuth } from '../App.jsx';
import { api } from '../api.js';
import { useResource } from '../hooks/useResource.js';
import { formatMoney } from '../utils/currency.js';
import { localDate, displayDate } from '../utils/finance.js';
import { EmptyState, ErrorNotice, Loading } from '../components/Feedback.jsx';
import Modal from '../components/Modal.jsx';
import RecurringForm from '../components/RecurringForm.jsx';

export default function Recurring() {
  const { homeCurrency } = useAuth();
  const { data, loading, error, reload } = useResource('recurring', async () => {
    const [schedules, categories] = await Promise.all([api.getRecurring(), api.getCategories()]);
    return { schedules, categories };
  });
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [editor, setEditor] = useState(null),
    [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState(''),
    [message, setMessage] = useState('');
  const pending = useRef(false);
  function ask(rule, action) {
    setActionError('');
    setConfirm({ rule, action });
  }
  async function act() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError('');
    setMessage('');
    const { rule, action } = confirm;
    try {
      if (action === 'delete') await api.deleteRecurring(rule.id, rule.version);
      else
        await api.recurringAction(rule.id, action === 'resume' ? 'pause' : action, {
          version: rule.version,
          today: localDate(),
          ...(action === 'pause' || action === 'resume' ? { paused: action === 'pause' } : {}),
        });
      setConfirm(null);
      reload();
      setMessage(
        action === 'record'
          ? 'Transaction recorded. Find it in Overview under its scheduled date.'
          : action === 'skip'
            ? 'Occurrence skipped. No transaction was created.'
            : action === 'delete'
              ? 'Schedule deleted. Recorded transactions are kept.'
              : action === 'pause'
                ? 'Schedule paused.'
                : 'Schedule resumed. Any missed occurrences remain available to record or skip.',
      );
    } catch (err) {
      if (err.status === 409 || err.status === 404) {
        setConfirm(null);
        reload();
      }
      setActionError(err.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const rule = confirm?.rule,
    action = confirm?.action;
  const titles = {
    record: 'Record this occurrence?',
    skip: 'Skip this occurrence?',
    pause: 'Pause this schedule?',
    resume: 'Resume this schedule?',
    delete: 'Delete this schedule?',
  };
  return (
    <div>
      <header className="page-header">
        <div>
          <p className="eyebrow">PLAN THE REGULARS</p>
          <h1>Recurring transactions</h1>
          <p className="page-greeting">Keep bills and income ready for their next date.</p>
        </div>
        <button disabled={!data} onClick={() => setEditor({})}>
          <Plus size={18} />
          Add schedule
        </button>
      </header>
      <p className="notice recurring-explainer">
        <Repeat2 size={20} />
        <span>
          Schedules are reminders. Review and record each due occurrence to add it to your
          transactions. No money is moved.
        </span>
      </p>
      {message && (
        <p className="notice positive" role="status">
          {message}
        </p>
      )}
      {!confirm && <ErrorNotice message={actionError} />}
      {loading && <Loading />}
      <ErrorNotice message={error} onRetry={reload} />
      {data && (
        <>
          <div className="row between recurring-summary">
            <span className="muted">
              {
                data.schedules.filter((r) => !r.paused && r.next_date && r.next_date <= today)
                  .length
              }{' '}
              schedules due · {data.schedules.length} total
            </span>
            <button className="btn-secondary btn-small" onClick={reload}>
              Refresh schedules
            </button>
          </div>
          {!data.schedules.length ? (
            <EmptyState
              title="Make room for the regulars"
              description="Save rent, subscriptions, salary, or other repeating transactions."
              action="Add your first schedule"
              onAction={() => setEditor({})}
            />
          ) : (
            <div className="recurring-grid">
              {data.schedules.map((r) => {
                const due = !r.paused && r.next_date && r.next_date <= today;
                return (
                  <article className="card recurring-card" key={r.id} aria-label={r.name}>
                    <div className="row between">
                      <h2>{r.name}</h2>
                      <span className={`badge ${due ? 'warning' : ''}`}>
                        {!r.next_date ? 'Complete' : r.paused ? 'Paused' : due ? 'Due' : 'Upcoming'}
                      </span>
                    </div>
                    <p className="recurring-amount">
                      {formatMoney(Number(r.amount), r.currency)}{' '}
                      <span className="muted small">
                        {r.currency} · {r.type}
                      </span>
                    </p>
                    <p className="muted">
                      {r.frequency[0].toUpperCase() + r.frequency.slice(1)} ·{' '}
                      {r.category_name || 'Uncategorized'}
                    </p>
                    <p>
                      {r.next_date
                        ? `Next: ${displayDate(r.next_date)}`
                        : 'All occurrences have been handled.'}
                    </p>
                    {r.end_date && <p className="muted small">Ends {displayDate(r.end_date)}</p>}
                    {r.note && <p className="muted recurring-note">{r.note}</p>}
                    <div className="recurring-actions">
                      {r.next_date && !r.paused && (
                        <>
                          <button disabled={!due} onClick={() => ask(r, 'record')}>
                            Record occurrence
                          </button>
                          <button className="btn-secondary" onClick={() => ask(r, 'skip')}>
                            Skip next
                          </button>
                        </>
                      )}
                      {r.next_date && (
                        <button
                          className="btn-secondary"
                          onClick={() => ask(r, r.paused ? 'resume' : 'pause')}
                        >
                          {r.paused ? 'Resume' : 'Pause'}
                        </button>
                      )}
                      <button className="btn-secondary" onClick={() => setEditor({ schedule: r })}>
                        Edit
                      </button>
                      <button className="btn-secondary" onClick={() => ask(r, 'delete')}>
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
      {editor && data && (
        <RecurringForm
          schedule={editor.schedule}
          categories={data.categories}
          homeCurrency={homeCurrency}
          onClose={() => setEditor(null)}
          onSaved={(text) => {
            setEditor(null);
            setMessage(text);
            setActionError('');
            reload();
          }}
        />
      )}
      {confirm && (
        <Modal title={titles[action]} onClose={() => setConfirm(null)} busy={busy}>
          <p>
            <strong>{rule.name}</strong> · {formatMoney(Number(rule.amount), rule.currency)}{' '}
            {rule.currency} · {rule.type}
          </p>
          <p className="recurring-help">
            {action === 'record'
              ? `Adds one transaction dated ${displayDate(rule.next_date)}. Older missed dates are handled one at a time.`
              : action === 'skip'
                ? `Skips ${displayDate(rule.next_date)} without creating a transaction. This cannot be undone.`
                : action === 'delete'
                  ? 'Removes this schedule permanently. Previously recorded transactions stay in your history.'
                  : action === 'pause'
                    ? 'Keeps the next date unchanged until you resume.'
                    : 'Missed dates remain due. Record or skip them after resuming.'}
          </p>
          <ErrorNotice message={actionError} />
          <div className="modal-actions">
            <button className="btn-secondary" disabled={busy} onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button disabled={busy} onClick={act}>
              {busy
                ? 'Saving…'
                : action === 'record'
                  ? 'Record transaction'
                  : action === 'skip'
                    ? 'Skip occurrence'
                    : action === 'delete'
                      ? 'Delete schedule'
                      : action === 'pause'
                        ? 'Pause schedule'
                        : 'Resume schedule'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
