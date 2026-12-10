import type { Store } from './store.js';
import type { Tool } from './config.js';

export function evaluate(db: Store, agent: string, tool: Tool | undefined, now: number): string | null {
  const identity = db.prepare('SELECT locked FROM credentials WHERE id=? AND role=\'agent\'').get(agent) as any;
  if (!identity || identity.locked) return 'AGENT_LOCKED';
  if (!tool) return 'UNKNOWN_TOOL';
  if (tool.denied || !tool.agents.includes(agent)) return 'TOOL_DENIED';
  const u = db.prepare('SELECT * FROM usage WHERE agent=? AND tool=?').get(agent, tool.name) as any;
  if (u && u.total >= tool.quota) return 'QUOTA_EXCEEDED';
  if (u && now - u.started < 60_000 && u.calls >= tool.callsPerMinute) return 'RATE_LIMIT_EXCEEDED';
  return null;
}
export function reserve(db: Store, agent: string, tool: string, now: number) {
  db.prepare(`INSERT INTO usage VALUES(?,?,?,1,1) ON CONFLICT(agent,tool) DO UPDATE SET
    calls=CASE WHEN ?-started>=60000 THEN 1 ELSE calls+1 END,
    started=CASE WHEN ?-started>=60000 THEN ? ELSE started END, total=total+1`).run(agent, tool, now, now, now, now);
}
