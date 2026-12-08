// The release workflow mints its Chrome Web Store token from the service-account
// key with a signed JWT (scripts/cws-access-token.js), instead of impersonation
// through the IAM Credentials API, which failed with
// "iam.serviceAccounts.getAccessToken denied".
//
// A local stand-in for the token endpoint checks what Google checks: an RS256
// signature by the account's key, issuer, scope and audience.
//
// Run: node test/cws-token.test.js

const crypto = require('crypto');
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'cws-access-token.js');
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

const b64urlDecode = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function run(env) {
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT], { env: { ...process.env, ...env } },
      (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
  });
}

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const p = new URLSearchParams(body);
    const [h, c, s] = (p.get('assertion') || '').split('.');
    const claims = JSON.parse(b64urlDecode(c || '').toString() || '{}');
    const sigOk = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${c}`), publicKey, b64urlDecode(s || ''));
    const ok = p.get('grant_type') === 'urn:ietf:params:oauth:grant-type:jwt-bearer' && sigOk &&
      claims.iss === 'publisher@example.iam.gserviceaccount.com' &&
      claims.scope === 'https://www.googleapis.com/auth/chromewebstore' &&
      claims.aud === tokenUri && claims.exp > claims.iat;
    res.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' });
    res.end(JSON.stringify(ok ? { access_token: 'ya29.test-token' } : { error: 'invalid_grant' }));
  });
});

let tokenUri;
server.listen(0, '127.0.0.1', async () => {
  tokenUri = `http://127.0.0.1:${server.address().port}/token`;
  const key = {
    client_email: 'publisher@example.iam.gserviceaccount.com',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    token_uri: tokenUri,
  };

  const good = await run({ CWS_SERVICE_ACCOUNT_JSON: JSON.stringify(key) });
  // A key that does not match the account: the endpoint must reject it, and
  // the script must fail rather than print an empty token.
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const bad = await run({ CWS_SERVICE_ACCOUNT_JSON: JSON.stringify({ ...key, private_key: other.export({ type: 'pkcs8', format: 'pem' }) }) });
  const missing = await run({ CWS_SERVICE_ACCOUNT_JSON: '' });

  const okToken = good.code === 0 && good.stdout.trim() === 'ya29.test-token';
  const okBad = bad.code !== 0 && !bad.stdout.trim();
  const okMissing = missing.code !== 0;
  console.log('signed JWT exchanged for a token :', okToken ? 'PASS' : `FAIL (${good.stderr.trim()})`);
  console.log('wrong key fails, prints nothing  :', okBad ? 'PASS' : 'FAIL');
  console.log('missing secret fails             :', okMissing ? 'PASS' : 'FAIL');
  const ok = okToken && okBad && okMissing;
  console.log(ok ? '\n✅ ALL PASS' : '\n❌ FAILED');
  server.close();
  process.exit(ok ? 0 : 1);
});
