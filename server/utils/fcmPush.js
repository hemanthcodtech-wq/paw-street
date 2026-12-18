const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let cachedServiceAccount = null;
let cachedAccessToken = '';
let cachedTokenExpiryMs = 0;

function loadServiceAccount() {
  if (cachedServiceAccount) return cachedServiceAccount;

  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawEnv && rawEnv.trim()) {
    try {
      const jsonStr = rawEnv.trim().startsWith('{')
        ? rawEnv.trim()
        : Buffer.from(rawEnv.trim(), 'base64').toString('utf8');
      const parsed = JSON.parse(jsonStr);
      if (parsed?.client_email && parsed?.private_key && parsed?.project_id) {
        cachedServiceAccount = parsed;
        return cachedServiceAccount;
      }
    } catch (e) {
      console.warn('Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', e.message);
    }
  }

  const candidateDirs = [
    path.resolve(__dirname, '../..'),
    path.resolve(__dirname, '..'),
  ];
  const explicitPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const candidateFiles = [];
  if (explicitPath) candidateFiles.push(explicitPath);

  for (const dir of candidateDirs) {
    try {
      const entries = fs.readdirSync(dir);
      for (const name of entries) {
        if (/firebase-adminsdk.*\.json$/i.test(name)) {
          candidateFiles.push(path.join(dir, name));
        }
      }
    } catch (_) {}
  }

  for (const filePath of candidateFiles) {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed?.client_email && parsed?.private_key && parsed?.project_id) {
        cachedServiceAccount = parsed;
        return cachedServiceAccount;
      }
    } catch (_) {}
  }

  return null;
}

async function getFcmAccessToken() {
  const sa = loadServiceAccount();
  if (!sa) return null;

  if (cachedAccessToken && Date.now() < cachedTokenExpiryMs - 60000) {
    return { token: cachedAccessToken, projectId: sa.project_id };
  }

  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    })
  ).toString('base64url');

  const signature = crypto
    .createSign('RSA-SHA256')
    .update(`${header}.${claim}`)
    .sign(sa.private_key, 'base64url');

  const assertion = `${header}.${claim}.${signature}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${assertion}`,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.access_token) {
    console.warn('FCM OAuth token error:', json?.error_description || json?.error || res.status);
    return null;
  }

  cachedAccessToken = json.access_token;
  cachedTokenExpiryMs = Date.now() + Number(json.expires_in || 3600) * 1000;
  return { token: cachedAccessToken, projectId: sa.project_id };
}

function toStringMap(obj = {}) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    out[String(k)] = v === undefined || v === null ? '' : String(v);
  }
  return out;
}

async function sendFcmV1Messages(tokens = [], { title, body = '', data = {}, channelId = 'order-updates' } = {}) {
  const validTokens = [...new Set((tokens || []).filter((t) => typeof t === 'string' && t.trim().length > 20))];
  if (validTokens.length === 0 || !title) {
    return { sentCount: 0, attempted: 0 };
  }

  const auth = await getFcmAccessToken().catch(() => null);
  if (!auth?.token || !auth?.projectId) {
    return { sentCount: 0, attempted: 0 };
  }

  let sentCount = 0;
  const endpoint = `https://fcm.googleapis.com/v1/projects/${auth.projectId}/messages:send`;
  const stringData = toStringMap(data);

  for (const deviceToken of validTokens) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            notification: {
              title: String(title),
              body: String(body || ''),
            },
            data: stringData,
            android: {
              priority: 'HIGH',
              notification: {
                channel_id: channelId,
                sound: 'default',
                default_vibrate_timings: true,
                notification_priority: 'PRIORITY_MAX',
                visibility: 'PUBLIC',
              },
            },
          },
        }),
      });
      if (res.ok) {
        sentCount += 1;
      } else {
        const errJson = await res.json().catch(() => null);
        console.warn('Direct FCM v1 error:', errJson?.error?.message || res.status);
      }
    } catch (err) {
      console.warn('Direct FCM v1 request failed:', err.message);
    }
  }

  return { sentCount, attempted: validTokens.length };
}

module.exports = {
  sendFcmV1Messages,
  hasFcmServiceAccount: () => Boolean(loadServiceAccount()),
};
