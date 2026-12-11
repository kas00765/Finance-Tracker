# Finance Guard

A full-stack app to log income/expenses, categorize them, and see spending trends.

**Stack:** React (Vite) · Node/Express · PostgreSQL · JWT auth

## Project structure
```
finance-tracker/
  backend/     Express API (auth, transactions, recurring schedules, categories)
  frontend/    React app (Vite)
```

## Setup

### 1. Database
Create a Postgres database, then run the schema:
```bash
createdb finance_tracker
psql -d finance_tracker -f backend/db/schema.sql
psql -d finance_tracker -f backend/db/migration_integrity.sql
psql -d finance_tracker -f backend/db/migration_recurring.sql
```

### 2. Backend
```bash
cd backend
npm install
cp .env.example .env   # then edit DATABASE_URL and JWT_SECRET
npm run dev
```
Runs on http://localhost:4000

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```
Runs on http://localhost:5173 and proxies `/api` calls to the backend.

## Deploy on Render Free with Neon Free

The [Render Blueprint](render.yaml) builds the React frontend and starts one Express web service. The frontend, client-side routes such as `/recurring`, and the API share the same HTTPS address.

1. Create a Free PostgreSQL project in [Neon](https://console.neon.tech/). For a new, empty database, run [schema.sql](backend/db/schema.sql), then [migration_integrity.sql](backend/db/migration_integrity.sql), then [migration_recurring.sql](backend/db/migration_recurring.sql) in the Neon SQL Editor. Use the upgrade instructions below for an existing Finance Guard database.
2. In Neon, choose **Connect**, select the database you initialized, and copy the pooled connection string including its SSL parameters.
3. In the [Render dashboard](https://dashboard.render.com/), choose **New → Blueprint**, connect this GitHub repository, and select a branch containing `render.yaml`. Use `deploy/render-neon` to deploy this setup before merge, or `main` once it contains the setup.
4. Enter the Neon connection string for **DATABASE_URL** when prompted and apply the Blueprint. Render generates **JWT_SECRET** and provides the port. Keep the connection string in Render's environment settings.
5. Open the service URL after the deploy succeeds. Visit `/api/health` for the server status, then sign up and create a transaction to verify database access. Refresh `/recurring` directly to check client-side routing.

The free web service sleeps after 15 idle minutes. Allow about a minute for the first visit to wake it. See [Render's free limits](https://render.com/docs/free) and [Neon's free allowances](https://neon.com/pricing).

## What's built
- [x] Auth: signup/login with JWT, bcrypt password hashing
- [x] Recurring schedules: weekly/monthly/yearly bills and income, due dates, recording, skipping, pause/resume, and editing
- [x] Transactions: labeled add/edit dialogs with currency selection, pending states, and confirmation before deletion
- [x] Categories: default categories seeded on signup, custom categories (add/delete on the Settings page)
- [x] Overview: net cash flow, income, expenses, savings rate, average monthly spending, largest expense, monthly cash-flow chart, and category breakdown
- [x] Transaction search, type/category filters, sorting by date or converted amount, and 10-row client-side pagination
- [x] CSV import with column mapping, validation preview, record selection, and duplicate detection
- [x] CSV exports of filtered transactions and reports, preserving original amounts/currencies and escaping spreadsheet formulas in notes/category names
- [x] Budgets: saved currencies, remaining amounts, near-limit/over-budget warnings, and spending outside budgeted categories
- [x] Reports: applied date/category filters, daily cumulative net cash flow, category totals, and CSV export
- [x] Settings page: choose your home currency; live rates fetched from the Frankfurter API
- [x] Responsive dark/light layouts, keyboard focus, accessible labels/dialogs, and loading/error/empty states
- [x] Lazy-loaded routes/charts, deduplicated exchange-rate requests with a five-minute cache, and protection against stale responses

Exchange-rate failures do not block original transactions or same-currency summaries. Mixed-currency combined totals are hidden until valid rates are available. Charts use the latest available rates, not historical transaction-date rates. Transaction dates are calendar strings (`YYYY-MM-DD`) on the API and use the local calendar for defaults.

Pagination currently limits rendered rows, not database queries; all records in the selected range are fetched. Large-scale server pagination remains future work.

## Importing transactions

Choose **Import CSV** on the Overview page. Select a UTF-8 CSV or TSV file (up to 1 MB and 500 records, with a header row), map its columns, then preview and select the records to save. Comma, semicolon, and tab delimiters are supported, including quoted and multiline notes. The original file stays in your browser; only mapped transaction fields are sent to the API.

- Date and amount columns are required. Choose `YYYY-MM-DD`, `DD/MM/YYYY`, or `MM/DD/YYYY` explicitly, and either decimal-point or decimal-comma amounts. Amounts allow two decimal places and optional thousands separators, but no currency symbols.
- Type can come from a column (`income`/`credit`/`deposit` or `expense`/`debit`/`withdrawal`), the amount sign, or one fixed type for the file. With sign-based mapping, positive means income and negative means expense. Negative income conflicts are rejected.
- Currency defaults to your home currency when unmapped or blank. Category names match your own existing categories, ignoring case and surrounding spaces. Add missing categories in Settings or ignore the category column to import as uncategorized. Ambiguous category names must be resolved first. Notes are limited to 2,000 characters.
- Preview does not save anything. Invalid records show a reason and cannot be selected. Exact matches on date, amount, type, currency, resolved category, and note are skipped both within the file and against saved transactions. Identical legitimate transactions can be added manually.
- Saving rechecks the selected records and duplicates against current data. The batch is atomic: any validation or database failure saves none of it. Repeated imports skip matching saved records; imports for the same account are serialized. Records outside the current Overview date range can be found using **All time**.

Finance Guard transaction exports can be imported with the default mappings. Formula-protection apostrophes in exported notes/category names are preserved as literal text, so those fields may require editing before reimporting. The importer does not alter existing transactions or create categories. No database migration is needed for this feature.

## Recurring transactions

Open **Recurring** to save a bill or income schedule with an amount, original currency, category, first date, and optional inclusive end date. Choose weekly, monthly, or yearly. Creating a schedule does not create a transaction or move money.

- Review a due schedule and choose **Record occurrence** to add one transaction dated on that scheduled day. Missed dates are handled one at a time. **Skip next** advances without recording and requires confirmation.
- Monthly schedules retain their original day: January 31 becomes February 28/29, then March 31. Yearly February 29 schedules use February 28 in ordinary years and return to February 29 in leap years.
- Pause keeps the next date unchanged. Resume leaves missed dates available to record or skip. A schedule becomes complete after its final occurrence is handled.
- Edit the name, amount, currency, type, category, or note for subsequent recordings. Previously recorded transactions stay unchanged. To change cadence or date boundaries, create a replacement schedule and pause or delete the old one.
- Recording, skipping, edits, and deletion use version checks and a database transaction. Repeated or stale actions cannot advance another occurrence. Deleting a recorded transaction does not reset its schedule. Deleting a schedule keeps previously recorded transactions.

Run `backend/db/migration_recurring.sql` after the integrity migration before starting this version. It adds schedule and occurrence tables without changing existing financial records. The recurring screen does not require exchange rates. No background scheduler or notification service is included.

## If you already had the app running (upgrading)
Run these migrations in order against your existing database before starting the updated backend (safe to rerun):
```bash
psql -d finance_tracker -f backend/db/migration_currency.sql
psql -d finance_tracker -f backend/db/migration_budgets.sql
psql -d finance_tracker -f backend/db/migration_integrity.sql
psql -d finance_tracker -f backend/db/migration_recurring.sql
```
The integrity migration records each budget's currency, adds category ownership constraints, and checks transaction amounts, budget amounts, and budget months. Existing budgets are assigned their owner's **current home currency** because the old schema did not save their original currency. Review those budgets if you changed your home currency previously; the original currency cannot be recovered automatically. New budgets retain their saved currency when home currency changes, and the Budgets page converts both limits and spending for comparison. Editing a budget displays its original amount and currency.

Existing rows are preserved. New check and ownership constraints are added as `NOT VALID`: they protect new writes without rejecting the migration for unrelated legacy data. Audit and correct legacy invalid amounts, months, or category links before validating those constraints. The migration does not apply exchange rates or rewrite historical amounts.

## Verification

Use Node.js 24 and run:
```bash
cd backend
npm ci
npm test
cd ../frontend
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run format:check
```
Backend tests run the Express routes against a temporary in-memory PostgreSQL engine (PGlite), including actual constraints, migrations, calendar dates, and signup rollback. They do not connect to your configured database. Frontend unit tests cover sessions, filters, summaries, CSV escaping, date boundaries, and budget/currency math.

Playwright starts the production Express server on port 5173 to serve the built frontend. Browser flows mock API and exchange-rate responses. The hosting check exercises the real HTTP routes without connecting to a database. Install dependencies in both directories and run `npm run build` again after frontend edits before browser tests. To use installed Edge on Windows, set `$env:PLAYWRIGHT_CHANNEL='msedge'` in PowerShell before running `npm run test:e2e`. Use `npm run format` after editing frontend files. GitHub Actions runs all checks on pushes and pull requests.

## Not built yet (your next steps)
- Automatic background posting and recurring notifications

## A note on getting it running
Running the app requires a PostgreSQL database, the schema/migrations above, and backend environment variables. Currency conversion uses the Frankfurter API. The regression tests use an isolated database and mocked network responses; they do not require your database or exchange-rate service.
