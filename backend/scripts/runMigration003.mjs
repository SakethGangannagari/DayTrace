import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(
  path.resolve(__dirname, '../migrations/003_financial_transactions.sql'),
  'utf8'
);

try {
  // Execute CREATE TABLE statement directly (skip USE statement on pooled connection)
  const createMatch = sql.match(/CREATE TABLE IF NOT EXISTS[\s\S]+;/i);
  if (!createMatch) throw new Error('Could not locate CREATE TABLE statement.');
  await pool.execute(createMatch[0]);

  const [cols] = await pool.execute('DESCRIBE financial_transactions');
  console.log(
    JSON.stringify(
      {
        migration: '003_financial_transactions',
        columns: cols.map((c) => `${c.Field} (${c.Type}, Null:${c.Null})`),
      },
      null,
      2
    )
  );
} finally {
  await pool.end();
}
