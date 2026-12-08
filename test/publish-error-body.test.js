// When the Web Store API rejects a request, its error body must reach the job
// log. The script captures responses with `x=$(request ...)`; under `set -e`
// a failing request exits before anything prints them, so a 400 showed only
// "curl: (22) ... error: 400" and the reason was lost.
//
// A stub curl on PATH answers like the API does on a rejected upload.
//
// Run: node test/publish-error-body.test.js

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'publish-chrome-store.sh');
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'cws-stub-'));
const zip = path.join(bin, 'x.zip');
fs.writeFileSync(zip, 'zip');
const BODY = '{"error":{"code":400,"message":"Item version must be greater than the published version"}}';
fs.writeFileSync(path.join(bin, 'curl'),
  `#!/bin/sh\nprintf '%s' '${BODY}'\necho "curl: (22) The requested URL returned error: 400" >&2\nexit 22\n`,
  { mode: 0o755 });

execFile('/bin/sh', [SCRIPT, zip], {
  env: { ...process.env, PATH: `${bin}:${process.env.PATH}`,
    CWS_ACCESS_TOKEN: 't', CWS_PUBLISHER_ID: 'p', CWS_ITEM_ID: 'i' },
}, (err, stdout, stderr) => {
  const failed = !!err;
  const showsReason = (stdout + stderr).includes('must be greater than the published version');
  console.log('script fails on API error :', failed ? 'PASS' : 'FAIL');
  console.log('API error body is printed :', showsReason ? 'PASS' : 'FAIL');
  const ok = failed && showsReason;
  console.log(ok ? '\n✅ ALL PASS' : '\n❌ FAILED');
  fs.rmSync(bin, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
});
