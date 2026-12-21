import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';
import { env } from './env.js';

let initialized = false;
let hasServiceAccount = false;

function ensureAdminApp() {
  if (!initialized) {
    if (admin.apps.length === 0) {
      if (env.firebase.serviceAccountPath && fs.existsSync(path.resolve(env.firebase.serviceAccountPath))) {
        const raw = fs.readFileSync(path.resolve(env.firebase.serviceAccountPath), 'utf8');
        const serviceAccount = JSON.parse(raw);
        admin.initializeApp({
          credential: admin.credential.cert(serviceAccount),
          projectId: env.firebase.projectId || serviceAccount.project_id,
        });
        hasServiceAccount = true;
      } else if (env.firebase.clientEmail && env.firebase.privateKey) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: env.firebase.projectId,
            clientEmail: env.firebase.clientEmail,
            privateKey: env.firebase.privateKey,
          }),
          projectId: env.firebase.projectId,
        });
        hasServiceAccount = true;
      } else {
        // verifyIdToken works with public Google Auth certificates using just projectId
        admin.initializeApp({
          projectId: env.firebase.projectId || undefined,
        });
        hasServiceAccount = false;
      }
    }
    initialized = true;
  }
}

export function getFirebaseAdminAuth() {
  ensureAdminApp();
  return admin.auth();
}

export function hasMessagingCredentials() {
  ensureAdminApp();
  return hasServiceAccount;
}

export function getFirebaseAdminMessaging() {
  ensureAdminApp();
  if (!hasServiceAccount) return null;
  return admin.messaging();
}
