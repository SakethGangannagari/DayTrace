import { auth } from './firebase';

const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE = RAW_API_URL || (import.meta.env.DEV ? 'http://127.0.0.1:5000' : '');

async function getAuthHeaders() {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('You must be signed in to access DayTrace.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  if (!API_BASE) {
    throw new Error('VITE_API_URL is not configured. Set your Railway backend URL in Vercel Environment Variables.');
  }
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE}/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const message = data?.error || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.code = data?.code || '';
    throw err;
  }

  return data;
}
