import { serveConsole } from '../gateway/console.js';
import { openStore, issueCredential } from '../gateway/store.js';
import { loadConfig, hash } from '../gateway/config.js';
import { createApp } from '../gateway/app.js';
import { demoUpstream } from '../demo/upstream.js';
const upstream = demoUpstream('browser-test-upstream').listen(0, '127.0.0.1');
await new Promise<void>(r => upstream.once('listening', r));
process.env.WZ_UPSTREAM_TOKEN = 'browser-test-upstream';
const config = loadConfig('config/tools.json');
for (const t of config.tools) t.url = t.url.replace('4001', String((upstream.address() as any).port));
const db = openStore(':memory:');
issueCredential(db, 'admin', 'admin'); issueCredential(db, 'demo-agent', 'agent');
db.prepare("UPDATE credentials SET digest=? WHERE id='admin'").run(hash('browser-test-admin'));
db.prepare("UPDATE credentials SET digest=? WHERE id='demo-agent'").run(hash('browser-test-agent'));
const { app } = createApp(db, config, 'browser-test-hmac');
serveConsole(app);
const server = app.listen(3310, '127.0.0.1');
function stop() { server.close(); upstream.close(); db.close(); process.exit(0); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
