#!/usr/bin/env node
// Mint a Chrome Web Store OAuth access token straight from the service-account
// key (OAuth 2.0 JWT-bearer grant), and print it on stdout.
//
// The auth action's `token_format: access_token` instead impersonates the
// account through the IAM Credentials API, which needs an extra IAM role
// (Service Account Token Creator on itself) and fails with
// "iam.serviceAccounts.getAccessToken denied" without it. A key holder can sign
// its own assertion, so no extra role is needed here.
//
// Input: CWS_SERVICE_ACCOUNT_JSON (the key file's JSON). Output: the token.

const crypto = require('crypto');

const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const b64url = (buf) => Buffer.from(buf).toString('base64')
  .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function main() {
  const raw = process.env.CWS_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('CWS_SERVICE_ACCOUNT_JSON is required');
  const key = JSON.parse(raw);
  const tokenUri = key.token_uri || 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: key.client_email, scope: SCOPE, aud: tokenUri, iat: now, exp: now + 3600,
  }));
  const signature = b64url(crypto.sign('RSA-SHA256', Buffer.from(`${header}.${claims}`), key.private_key));
  const assertion = `${header}.${claims}.${signature}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`token request failed (${res.status}): ${body.error || ''} ${body.error_description || ''}`.trim());
  }
  process.stdout.write(body.access_token + '\n');
}

main().catch((e) => { console.error(e.message); process.exit(1); });
