import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { openStore, issueCredential } from '../gateway/store.js';
const dir = process.env.WZ_DATA_DIR || 'data';
mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'credentials.json');
if (existsSync(file)) console.log('Already initialized: ' + file + '. Existing credentials preserved.');
else {
  const db = openStore(path.join(dir, 'workerzero.sqlite'));
  const adminToken = issueCredential(db, 'admin', 'admin');
  const agentToken = issueCredential(db, 'demo-agent', 'agent');
  writeFileSync(file, JSON.stringify({ adminToken, agentToken, fingerprintKey: randomBytes(32).toString('hex') }, null, 2), { mode: 0o600, flag: 'wx' });
  db.close();
  console.log('Created ' + file + '. Copy adminToken into the local dashboard. Keep this file private.');
}
