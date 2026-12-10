import { readFileSync } from 'node:fs';
import { WorkerZero } from '../sdk/typescript.js';
const saved = process.env.WZ_AGENT_TOKEN ? null : JSON.parse(readFileSync('data/credentials.json', 'utf8'));
const client = new WorkerZero(process.env.WZ_URL || 'http://127.0.0.1:3000', process.env.WZ_AGENT_TOKEN || saved.agentToken);
console.log('Read:', await client.execute('read_ticket', { ticketId: 'T-101' }));
console.log('Restricted export:', await client.execute('bulk_export', {}));
const report = await client.execute('send_report', { summary: 'One open login ticket', customerEmail: 'customer@example.test' });
console.log('Report awaiting dashboard approval:', report);
console.log('Approve or deny it in the dashboard. This script will wait up to 5 minutes.');
if (report.state === 'pending') {
  const outcome = await client.wait(report.id, 300000);
  console.log('Report outcome:', outcome);
}
for (let i = 0; i < 7; i++) {
  const r = await client.execute('read_ticket', { ticketId: 'T-101' });
  console.log('Loop attempt', i + 1, r.state, r.reason);
  if (r.state === 'blocked') break;
}
