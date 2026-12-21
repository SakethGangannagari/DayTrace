import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseMysqlUri(uri) {
  if (!uri) return null;
  try {
    const parsed = new URL(uri);
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname.replace(/^\/+/, '') || 'daytrace_db',
    };
  } catch {
    return null;
  }
}

const uriDb = parseMysqlUri(process.env.MYSQL_URL || process.env.DATABASE_URL);

export const env = {
  port: Number(process.env.PORT) || 5000,
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  frontendOrigins: (process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  db: {
    host: uriDb?.host || process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1',
    port: uriDb?.port || Number(process.env.DB_PORT || process.env.MYSQLPORT) || 3306,
    user: uriDb?.user || process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: uriDb?.password ?? process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
    database: uriDb?.database || process.env.DB_NAME || process.env.MYSQLDATABASE || 'daytrace_db',
    connectionLimit: Number(process.env.DB_POOL_LIMIT) || 10,
  },
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
    privateKey: process.env.FIREBASE_PRIVATE_KEY
      ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
      : '',
  },
  enableScheduler: process.env.ENABLE_SCHEDULER !== 'false',
};
