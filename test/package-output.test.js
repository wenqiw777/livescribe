// The publish workflow runs `archive=$(./scripts/package-store.sh)` and writes
// `archive=$archive` into GITHUB_OUTPUT. Anything else the script prints on
// stdout becomes a second line there, which GitHub rejects ("Invalid format"),
// and the release stops before upload. stdout must be exactly the zip path.
//
// Run: node test/package-output.test.js

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const script = path.join(__dirname, '..', 'scripts', 'package-store.sh');
const out = execFileSync(script, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const lines = out.split('\n').filter(l => l.length);

console.log('stdout lines:', JSON.stringify(lines));
const oneLine = lines.length === 1;
const isZip = oneLine && /\.zip$/.test(lines[0]) && fs.existsSync(lines[0]);
console.log('stdout is a single line :', oneLine ? 'PASS' : 'FAIL');
console.log('that line is the zip    :', isZip ? 'PASS' : 'FAIL');
const ok = oneLine && isZip;
console.log(ok ? '\n✅ ALL PASS' : '\n❌ FAILED');
process.exit(ok ? 0 : 1);
