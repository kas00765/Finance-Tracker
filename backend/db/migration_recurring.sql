-- Apply after migration_integrity.sql, on both new and existing databases.
BEGIN;
CREATE TABLE IF NOT EXISTS recurring_transactions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name VARCHAR(100) NOT NULL CHECK (length(trim(name)) > 0),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0 AND amount < 10000000000),
  currency VARCHAR(3) NOT NULL CHECK (currency IN ('USD','EUR','GBP','INR','JPY','AUD','CAD','CHF','CNY','SGD')),
  type VARCHAR(10) NOT NULL CHECK (type IN ('income','expense')),
  note VARCHAR(2000),
  frequency VARCHAR(10) NOT NULL CHECK (frequency IN ('weekly','monthly','yearly')),
  start_date DATE NOT NULL,
  end_date DATE CHECK (end_date >= start_date),
  next_date DATE,
  paused BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id, category_id) REFERENCES categories(user_id, id),
  CHECK (next_date IS NULL OR (next_date >= start_date AND (end_date IS NULL OR next_date <= end_date)))
);
CREATE INDEX IF NOT EXISTS recurring_by_user ON recurring_transactions(user_id);
CREATE TABLE IF NOT EXISTS recurring_occurrences (
  recurring_id INTEGER NOT NULL REFERENCES recurring_transactions(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  outcome VARCHAR(10) NOT NULL CHECK (outcome IN ('recorded','skipped')),
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  PRIMARY KEY (recurring_id, occurrence_date)
);
COMMIT;
