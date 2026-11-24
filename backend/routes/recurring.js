import express from 'express';
import { pool } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ownsCategory, validId } from '../validation.js';
import { recurringError, nextOccurrence, validToday } from '../recurring.js';

const router = express.Router();
router.use(requireAuth);
const columns = `r.id, r.name, r.amount, r.currency, r.type, r.category_id, r.note, r.frequency, r.paused, r.version,
  to_char(r.start_date, 'YYYY-MM-DD') AS start_date, to_char(r.end_date, 'YYYY-MM-DD') AS end_date,
  to_char(r.next_date, 'YYYY-MM-DD') AS next_date`;
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`SELECT ${columns}, c.name AS category_name FROM recurring_transactions r
      LEFT JOIN categories c ON c.id = r.category_id AND c.user_id = r.user_id
      WHERE r.user_id = $1 ORDER BY r.paused, r.next_date NULLS LAST, r.id`, [req.userId]);
    res.json(result.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: 'Could not load recurring transactions' }); }
});
router.post('/', async (req, res) => {
  const error = recurringError(req.body);
  if (error) return res.status(400).json({ error });
  const b = req.body;
  try {
    if (!await ownsCategory(pool, req.userId, b.categoryId)) return res.status(400).json({ error: 'Category not found' });
    const result = await pool.query(`INSERT INTO recurring_transactions
      (user_id, name, amount, currency, type, category_id, note, frequency, start_date, end_date, next_date)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$9) RETURNING id`,
      [req.userId, b.name.trim(), b.amount, b.currency, b.type, b.categoryId ?? null, b.note || null, b.frequency, b.startDate, b.endDate ?? null]);
    res.status(201).json(result.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: 'Could not create this schedule' }); }
});

// All changes use an optimistic version check under a row lock. A stale tab or
// repeated request cannot record/skip a second occurrence or overwrite an edit.
router.use('/:id', (req, res, next) => {
  if (!validId(req.params.id) || !Number.isInteger(req.body?.version) || req.body.version < 1) {
    return res.status(400).json({ error: 'A valid schedule ID and version are required' });
  }
  next();
});
async function change(req, res, work) {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const found = await client.query(`SELECT ${columns} FROM recurring_transactions r WHERE r.id=$1 AND r.user_id=$2 FOR UPDATE OF r`, [req.params.id, req.userId]);
    const rule = found.rows[0];
    if (!rule || rule.version !== req.body.version) {
      await client.query('ROLLBACK');
      return res.status(rule ? 409 : 404).json({ error: rule ? 'This schedule changed. Refresh and review it before trying again.' : 'Schedule not found' });
    }
    const result = await work(client, rule);
    if (result.error) { await client.query('ROLLBACK'); return res.status(400).json(result); }
    await client.query('COMMIT');
    res.json(result);
  } catch (err) {
    if (client) { try { await client.query('ROLLBACK'); } catch (rollbackError) { console.error(rollbackError); } }
    console.error(err); res.status(500).json({ error: 'Could not save this change. Refresh the schedule to check its status before retrying.' });
  } finally { client?.release(); }
}
router.put('/:id', (req, res) => {
  const error = recurringError(req.body, false);
  if (error) return res.status(400).json({ error });
  return change(req, res, async (client) => {
    const b = req.body;
    if (!await ownsCategory(client, req.userId, b.categoryId)) return { error: 'Category not found' };
    await client.query(`UPDATE recurring_transactions SET name=$1, amount=$2, currency=$3, type=$4,
      category_id=$5, note=$6, version=version+1 WHERE id=$7`,
      [b.name.trim(), b.amount, b.currency, b.type, b.categoryId ?? null, b.note || null, req.params.id]);
    return { updated: true };
  });
});
router.post('/:id/pause', (req, res) => {
  if (typeof req.body.paused !== 'boolean') return res.status(400).json({ error: 'Paused must be true or false' });
  return change(req, res, async (client) => {
    await client.query('UPDATE recurring_transactions SET paused=$1, version=version+1 WHERE id=$2', [req.body.paused, req.params.id]);
    return { updated: true };
  });
});
router.post('/:id/:action', (req, res) => {
  if (!['record', 'skip'].includes(req.params.action)) return res.status(404).json({ error: 'Not found' });
  if (req.params.action === 'record' && !validToday(req.body.today)) return res.status(400).json({ error: 'Refresh the page to use your current local date' });
  return change(req, res, async (client, rule) => {
    if (rule.paused || !rule.next_date) return { error: 'This schedule is paused or complete' };
    const recording = req.params.action === 'record';
    if (recording && rule.next_date > req.body.today) return { error: 'This occurrence is not due yet' };
    let transactionId = null;
    if (recording) {
      const result = await client.query(`INSERT INTO transactions (user_id, category_id, amount, currency, type, note, transaction_date)
        VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [req.userId, rule.category_id, rule.amount, rule.currency, rule.type, rule.note || rule.name, rule.next_date]);
      transactionId = result.rows[0].id;
    }
    await client.query(`INSERT INTO recurring_occurrences (recurring_id, occurrence_date, outcome, transaction_id) VALUES ($1,$2,$3,$4)`,
      [rule.id, rule.next_date, recording ? 'recorded' : 'skipped', transactionId]);
    const next = nextOccurrence(rule.next_date, rule.start_date, rule.frequency, rule.end_date);
    await client.query('UPDATE recurring_transactions SET next_date=$1, version=version+1 WHERE id=$2', [next, rule.id]);
    return { recorded: recording, date: rule.next_date, next_date: next, transaction_id: transactionId };
  });
});
router.delete('/:id', (req, res) => change(req, res, async (client) => {
  await client.query('DELETE FROM recurring_transactions WHERE id=$1', [req.params.id]);
  return { deleted: true };
}));
export default router;
