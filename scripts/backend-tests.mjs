/** Runs the backend test files at the same time against the same emulators; each uses its own people and Wedding. */
import { spawn } from 'node:child_process';
const run = (file) => new Promise((done) => {
  let out = '';
  const p = spawn(process.execPath, [`scripts/${file}`], { env: process.env });
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { console.log(`\n== ${file}\n${out}`); done(code === 0); });
});
const results = await Promise.all(['backend-test.mjs', 'backend-test-website.mjs'].map(run));
process.exit(results.every(Boolean) ? 0 : 1);
