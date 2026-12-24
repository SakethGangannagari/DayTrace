import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseMysqlUri(uri) {
  if (!uri) return null;
  try {
    const parsed = new URL(uri);
    const sslParam = (parsed.searchParams.get('ssl-mode') || parsed.searchParams.get('ssl') || '').toLowerCase();
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname.replace(/^\/+/, '') || '',
      requiresSsl: sslParam === 'required' || sslParam === 'true' || sslParam === '1',
    };
  } catch {
    return null;
  }
}

const uriDb = parseMysqlUri(process.env.MYSQL_URL || process.env.DATABASE_URL);
const dbHost = process.env.DB_HOST || uriDb?.host || process.env.MYSQLHOST || '127.0.0.1';
const isLocalOrInternalHost =
  dbHost === '127.0.0.1' ||
  dbHost === 'localhost' ||
  dbHost === '::1' ||
  dbHost.endsWith('.railway.internal');
const dbSslEnv = (process.env.DB_SSL || process.env.MYSQL_SSL || '').trim().toLowerCase();
const dbSslEnabled = dbSslEnv === 'true' || dbSslEnv === '1' || (dbSslEnv === '' && Boolean(uriDb?.requiresSsl));
const dbAllowPublicKeyEnv = (process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || '').trim().toLowerCase();
const dbAllowPublicKeyRetrieval =
  dbAllowPublicKeyEnv === 'true' || dbAllowPublicKeyEnv === '1'
    ? true
    : dbAllowPublicKeyEnv === 'false' || dbAllowPublicKeyEnv === '0'
    ? false
    : !dbSslEnabled && isLocalOrInternalHost;

export const env = {
  port: Number(process.env.PORT) || 5000,
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  frontendOrigins: (process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  db: {
    host: dbHost,
    port: Number(process.env.DB_PORT) || uriDb?.port || Number(process.env.MYSQLPORT) || 3306,
    user: process.env.DB_USER || uriDb?.user || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD ?? uriDb?.password ?? process.env.MYSQLPASSWORD ?? '',
    // Explicit DB_NAME takes precedence so Railway connects to daytrace_db even if MYSQL_URL ends in /railway
    database: process.env.DB_NAME || uriDb?.database || process.env.MYSQLDATABASE || 'daytrace_db',
    connectionLimit: Number(process.env.DB_POOL_LIMIT) || 10,
    ssl: dbSslEnabled
      ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
      : undefined,
    allowPublicKeyRetrieval: dbAllowPublicKeyRetrieval,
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
  // Supports ADMIN_UID (primary) and ADMIN_FIREBASE_UID (backwards-compatible alias)
  adminFirebaseUids: (process.env.ADMIN_UID || process.env.ADMIN_FIREBASE_UID || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
