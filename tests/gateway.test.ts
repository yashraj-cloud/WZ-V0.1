import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { openStore, issueCredential } from '../gateway/store.js';
import { createApp } from '../gateway/app.js';
import { validateConfig, type Config } from '../gateway/config.js';
import { Engine } from '../gateway/engine.js';

async function fixture(options: { rate?: number; quota?: number } = {}) {
  let hits = 0; const bodies: any[] = [];
  const up = express(); up.use(express.json());
  up.post('/tool', (req, res) => { hits++; bodies.push(req.body); res.json({ accepted: true, secret: 'UPSTREAM_PRIVATE' }); });
  up.post('/redirect', (_req, res) => { res.redirect(307, '/tool'); });
  up.post('/large', (_req, res) => { hits++; res.json({ data: 'x'.repeat(300000) }); });
  up.post('/error', (_req, res) => { hits++; res.status(500).json({ secret: 'PRIVATE_ERROR' }); });
  const us = up.listen(0, '127.0.0.1'); await new Promise<void>(r => us.once('listening', r));
  const url = 'http://127.0.0.1:' + (us.address() as any).port;
  const tool = { name: 'read', url: url + '/tool', method: 'POST' as const, agents: ['a'], fields: { email: { type: 'string' as const }, query: { type: 'string' as const } }, redact: ['email'], resultFields: ['accepted'], callsPerMinute: options.rate ?? 20, quota: options.quota ?? 100 };
  const config: Config = validateConfig({ version: 1, retentionDays: 30, tools: [tool, { ...tool, name: 'send', approval: true }, { ...tool, name: 'export', denied: true }, { ...tool, name: 'redirect', url: url + '/redirect' }, { ...tool, name: 'large', url: url + '/large' }, { ...tool, name: 'error', url: url + '/error' }] });
  const dir = mkdtempSync(path.join(tmpdir(), 'wz-test-')); const file = path.join(dir, 'db.sqlite');
  const db = openStore(file);
  const admin = issueCredential(db, 'admin', 'admin'); const agent = issueCredential(db, 'a', 'agent'); const other = issueCredential(db, 'b', 'agent');
  let clock = Date.now();
  const { app, engine } = createApp(db, config, 'test-hmac-key', () => clock);
  const server = app.listen(0, '127.0.0.1'); await new Promise<void>(r => server.once('listening', r));
  const base = 'http://127.0.0.1:' + (server.address() as any).port;
  const call = async (route: string, body?: unknown, token = agent, key = randomUUID()) => {
    const r = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Idempotency-Key': key }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: r.status, data: await r.json() };
  };
  const submit = (tool = 'read', args: any = {}, key = randomUUID()) => call('/v1/executions', { tool, arguments: args }, agent, key);
  return { db, file, engine, config, admin, agent, other, call, submit, bodies, hits: () => hits, advance: (ms: number) => { clock += ms; }, cleanup: async () => { await Promise.all([new Promise<void>(r => server.close(() => r())), new Promise<void>(r => us.close(() => r()))]); db.close(); rmSync(dir, { recursive: true }); } };
}
test('gateway executes allowed tools, blocks restricted/unknown/invalid calls, sanitizes arguments and results', async () => {
  const f = await fixture();
  try {
    const allowed = await f.submit('read', { email: 'PRIVATE_EMAIL', query: 'hello' });
    assert.equal(allowed.data.state, 'succeeded'); assert.deepEqual(f.bodies[0], { email: '[REDACTED]', query: 'hello' });
    assert.deepEqual(allowed.data.result, { upstreamStatus: 200, accepted: true });
    for (const [name, args] of [['export', {}], ['missing', {}], ['read', { unexpected: true }], ['read', { query: 7 }]] as any[]) assert.equal((await f.submit(name, args)).data.state, 'blocked');
    assert.equal(f.hits(), 1);
    assert(!JSON.stringify(f.db.prepare('SELECT * FROM executions').all()).includes('PRIVATE_EMAIL'));
    assert(!JSON.stringify(f.db.prepare('SELECT * FROM executions').all()).includes('UPSTREAM_PRIVATE'));
    assert.equal((await f.call('/v1/admin/audit', undefined, f.admin)).status, 200);
  } finally { await f.cleanup(); }
});
test('authentication and ownership protect admin and execution APIs', async () => {
  const f = await fixture();
  try {
    for (const route of ['/v1/admin/agents', '/v1/admin/audit', '/v1/admin/policies']) {
      assert.equal((await f.call(route, undefined, '')).status, 401);
      assert.equal((await f.call(route)).status, 403);
    }
    const e = await f.submit();
    assert.equal((await f.call('/v1/executions/' + e.data.id, undefined, f.other)).status, 404);
    assert.equal((await f.call('/v1/admin/agents/a/unlock', {})).status, 403);
    assert.equal((await f.call('/v1/executions', { tool: 'read', arguments: {}, agentId: 'admin' })).status, 400);
    assert.equal((await f.call('/v1/executions', { tool: 'read', arguments: {} }, f.admin)).status, 403);
  } finally { await f.cleanup(); }
});
test('concurrent duplicates execute once and changed payload conflicts', async () => {
  const f = await fixture();
  try {
    const key = randomUUID();
    const responses = await Promise.all(Array.from({ length: 10 }, () => f.submit('read', {}, key)));
    assert.equal(new Set(responses.map(r => r.data.id)).size, 1); assert.equal(f.hits(), 1);
    assert.equal((await f.submit('read', { query: 'different' }, key)).status, 409);
  } finally { await f.cleanup(); }
});
test('concurrent redacted requests cannot exceed quota; lock survives database reopen', async () => {
  const f = await fixture({ quota: 2 });
  try {
    const results = await Promise.all(Array.from({ length: 8 }, () => f.submit('read', { email: 'SECRET_VALUE' })));
    assert.equal(results.filter(r => r.data.state === 'succeeded').length, 2); assert.equal(f.hits(), 2);
    const reopened = openStore(f.file);
    assert.equal((reopened.prepare("SELECT locked FROM credentials WHERE id='a'").get() as any).locked, 1);
    assert.equal((reopened.prepare("SELECT total FROM usage WHERE agent='a'").get() as any).total, 2);
    reopened.close();
  } finally { await f.cleanup(); }
});
test('rate limits cover redacted requests and do not automatically unlock agents', async () => {
  const f = await fixture({ rate: 1 });
  try {
    await f.submit('read', { email: 'private' });
    assert.equal((await f.submit('read', { email: 'private' })).data.reason, 'RATE_LIMIT_EXCEEDED');
    f.advance(61000);
    assert.equal((await f.submit()).data.reason, 'AGENT_LOCKED');
    await f.call('/v1/admin/agents/a/unlock', {}, f.admin);
    assert.equal((await f.submit()).data.state, 'succeeded');
  } finally { await f.cleanup(); }
});
test('pending actions are bound, sanitized, approved once, denied and expired without upstream calls', async () => {
  const f = await fixture();
  try {
    const e = await f.submit('send', { email: 'SECRET_VALUE' });
    assert.equal(e.data.state, 'pending'); assert.equal(f.hits(), 0);
    assert.equal((await f.call('/v1/admin/approvals/' + e.data.id + '/approve', {})).status, 403);
    const approve = '/v1/admin/approvals/' + e.data.id + '/approve';
    const results = await Promise.all([f.call(approve, {}, f.admin), f.call(approve, {}, f.admin)]);
    assert(results.some(r => r.status === 409)); assert.equal(f.hits(), 1);
    const denied = await f.submit('send');
    assert.equal((await f.call('/v1/admin/approvals/' + denied.data.id + '/deny', {}, f.admin)).data.state, 'denied');
    const expired = await f.submit('send'); f.advance(1800001);
    assert.equal((await f.call('/v1/admin/approvals/' + expired.data.id + '/approve', {}, f.admin)).data.state, 'expired');
    assert.equal(f.hits(), 1);
  } finally { await f.cleanup(); }
});
test('approvals recheck agent locks and policy versions; interrupted dispatch becomes unknown', async () => {
  const f = await fixture();
  try {
    const pending = await f.submit('send');
    await f.call('/v1/admin/agents/a/lock', {}, f.admin);
    assert.equal((await f.call('/v1/admin/approvals/' + pending.data.id + '/approve', {}, f.admin)).data.reason, 'AGENT_LOCKED');
    await f.call('/v1/admin/agents/a/unlock', {}, f.admin);
    const changed = await f.submit('send');
    const config = structuredClone(f.config); config.tools[0].quota++;
    const restarted = new Engine(f.db, config, 'test-hmac-key');
    assert.equal((await restarted.resolve(changed.data.id, true)).reason, 'POLICY_CHANGED');
    const e = await f.submit(); f.db.prepare("UPDATE executions SET state='running' WHERE id=?").run(e.data.id);
    const recovered = new Engine(f.db, config, 'test-hmac-key');
    assert.equal(recovered.get(e.data.id).state, 'unknown');
    assert.equal(f.hits(), 1);
  } finally { await f.cleanup(); }
});
test('redirects, oversized responses and upstream errors never retry or leak response bodies', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.submit('redirect')).data.reason, 'UPSTREAM_REDIRECT_REJECTED');
    assert.equal(f.hits(), 0);
    assert.equal((await f.submit('large')).data.state, 'unknown');
    const e = await f.submit('error');
    assert.equal(e.data.state, 'unknown'); assert(!JSON.stringify(e).includes('PRIVATE_ERROR'));
    assert.equal(f.hits(), 2);
  } finally { await f.cleanup(); }
});
test('policy validation rejects unsafe destinations and malformed rule configuration', () => {
  assert.throws(() => validateConfig({ version: 1, retentionDays: 30, tools: [{ name: 'x', method: 'POST', url: 'file:///secret' }] }));
});
test('restart preserves pending approvals and idempotency; approval uses its original sanitized payload', async () => {
  const f = await fixture();
  try {
    const key = randomUUID();
    const e = await f.submit('send', { email: 'ORIGINAL_PRIVATE', query: 'original' }, key);
    const restarted = new Engine(f.db, f.config, 'test-hmac-key');
    assert.equal(restarted.get(e.data.id).state, 'pending');
    const duplicate = await restarted.submit('a', { tool: 'send', arguments: { email: 'ORIGINAL_PRIVATE', query: 'original' } }, key);
    assert.equal(duplicate.id, e.data.id);
    await f.call('/v1/admin/approvals/' + e.data.id + '/approve', { arguments: { query: 'changed' } }, f.admin);
    assert.deepEqual(f.bodies[0], { email: '[REDACTED]', query: 'original' });
    const again = await restarted.submit('a', { tool: 'send', arguments: { email: 'ORIGINAL_PRIVATE', query: 'original' } }, key);
    assert.equal(again.state, 'succeeded'); assert.equal(f.hits(), 1);
  } finally { await f.cleanup(); }
});
test('delayed approval obeys current rate window even when lifetime quota is exactly reserved', async () => {
  const f = await fixture({ rate: 1, quota: 2 });
  try {
    const old = await f.submit('send'); f.advance(61000);
    const current = await f.submit('send');
    assert.equal(current.data.state, 'pending');
    const r = await f.call('/v1/admin/approvals/' + old.data.id + '/approve', {}, f.admin);
    assert.equal(r.data.reason, 'RATE_LIMIT_EXCEEDED'); assert.equal(f.hits(), 0);
    assert.equal((await f.call('/v1/admin/approvals/' + current.data.id + '/approve', {}, f.admin)).data.state, 'succeeded');
  } finally { await f.cleanup(); }
});
test('advisory policy testing never executes or consumes quota; credential rotation revokes old token', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.call('/intercept', { toolName: 'read', toolArgs: {} })).data.advisoryOnly, true);
    assert.equal((await f.call('/v1/admin/policies/test', { agent: 'a', tool: 'read', arguments: {} }, f.admin)).data.decision, 'ALLOW');
    assert.equal(f.hits(), 0); assert.equal((f.db.prepare('SELECT COUNT(*) AS n FROM usage').get() as any).n, 0);
    const rotation = await f.call('/v1/admin/agents/a/rotate', {}, f.admin);
    assert.equal((await f.submit()).status, 401);
    assert.equal((await f.call('/v1/executions', { tool: 'read', arguments: {} }, rotation.data.token)).data.state, 'succeeded');
  } finally { await f.cleanup(); }
});
