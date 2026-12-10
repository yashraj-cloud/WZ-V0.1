import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { demoUpstream } from './upstream.js';
const token = randomBytes(32).toString('hex');
const upstream = demoUpstream(token).listen(4001, '127.0.0.1');
const child = spawn(process.execPath, ['scripts/start.mjs'], { stdio: 'inherit', env: { ...process.env, WZ_UPSTREAM_TOKEN: token } });
console.log('Local demo: open http://127.0.0.1:3000. In another terminal run npm run demo:agent.');
console.log('Administrator and demo-agent credentials are in data/credentials.json.');
function stop() { child.kill(); upstream.close(); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
child.on('exit', () => upstream.close());
