import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { accessSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import authRoutes from './routes/auth.js';
import categoryRoutes from './routes/categories.js';
import transactionRoutes from './routes/transactions.js';
import userRoutes from './routes/users.js';
import budgetRoutes from './routes/budgets.js';
import recurringRoutes from './routes/recurring.js';

dotenv.config();

const app = express();

app.use(cors());
app.use('/api/transactions/import', express.json({ limit: '2mb' }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/users', userRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/recurring', recurringRoutes);

if (process.env.NODE_ENV === 'production') {
  if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
    throw new Error('Set DATABASE_URL and JWT_SECRET before starting the production server.');
  }
  const dist = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
  const indexFile = join(dist, 'index.html');
  accessSync(indexFile);

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(express.static(dist, { index: false }));
  app.get('*', (req, res, next) => {
    // Browser navigation uses React Router. Missing asset URLs should still return 404.
    if (req.path.startsWith('/assets/') || extname(req.path) || !req.accepts('html')) return next();
    res.sendFile(indexFile);
  });
}

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Import request is too large. Use a smaller batch.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request' });
  console.error(err);
  res.status(500).json({ error: 'Unexpected server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
