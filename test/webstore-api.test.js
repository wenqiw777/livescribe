const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const workflowPath = path.join(root, '.github', 'workflows', 'publish-chrome-store.yml');
const scriptPath = path.join(root, 'scripts', 'publish-chrome-store.sh');

assert(fs.existsSync(workflowPath), 'Chrome Web Store publish workflow exists');
assert(fs.existsSync(scriptPath), 'Chrome Web Store publish script exists');

const workflow = fs.readFileSync(workflowPath, 'utf8');
const script = fs.readFileSync(scriptPath, 'utf8');

assert(/workflow_dispatch:/.test(workflow), 'publishing requires an explicit manual dispatch');
assert(/CWS_SERVICE_ACCOUNT_JSON/.test(workflow), 'service account credential comes from a GitHub Secret');
// The token is minted from the key with a signed JWT (no IAM impersonation,
// which needs an extra role and was denied), and masked in the job log.
assert(/node scripts\/cws-access-token\.js/.test(workflow), 'workflow mints a short-lived access token from the key');
assert(/::add-mask::\$token/.test(workflow), 'the minted token is masked in logs');
assert(!/token_format:\s*access_token/.test(workflow), 'workflow does not use IAM impersonation for the token');
assert(/chromewebstore\.googleapis\.com/.test(script) && /\/upload\/v2\//.test(script),
  'script uses the Web Store V2 upload endpoint');
assert(/:fetchStatus/.test(script), 'script verifies the uploaded revision');
assert(/SUCCEEDED/.test(script), 'script accepts the Web Store V2 successful upload state');
assert(/:publish/.test(script), 'script submits the revision for review');
assert(!/(client_secret|refresh_token)\s*[:=]\s*["'][^"']+/i.test(workflow + script),
  'no OAuth client secret or refresh token is committed');

console.log('Chrome Web Store API publishing configuration: PASS');
