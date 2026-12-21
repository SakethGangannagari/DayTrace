import { getFirebaseAdminAuth } from '../config/firebaseAdmin.js';

/**
 * Verifies Firebase ID token from Authorization: Bearer <token>.
 * Attaches req.user = { uid, email, name, picture } strictly from the verified token.
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header.' });
  }

  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    return res.status(401).json({ error: 'Empty authentication token.' });
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
    req.user = {
      uid: decoded.uid,
      email: decoded.email || '',
      name: decoded.name || '',
      picture: decoded.picture || '',
    };
    return next();
  } catch (err) {
    console.warn('[auth] Token verification failed:', err.code || err.message);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}
