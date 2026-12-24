import mysql from 'mysql2/promise';
import { env } from './env.js';

export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: env.db.connectionLimit,
  queueLimit: 0,
  dateStrings: true, // Keep DATE/DATETIME as exact strings (prevents UTC midnight shift!)
  timezone: '+00:00',
  charset: 'utf8mb4',
  ...(env.db.ssl ? { ssl: env.db.ssl } : {}),
  ...(env.db.allowPublicKeyRetrieval ? { allowPublicKeyRetrieval: true } : {}),
});

export async function testDbConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}
