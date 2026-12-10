import { randomUUID } from 'node:crypto';
export type Execution = { id: string; state: string; reason: string; result: Record<string, unknown> | null; [key: string]: unknown };
export class WorkerZero {
  constructor(private url: string, private token: string) {}
  private async request(path: string, options: RequestInit = {}): Promise<Execution> {
    const r = await fetch(this.url + path, { ...options, headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json', ...options.headers }, signal: AbortSignal.timeout(15000) });
    const data = await r.json();
    if (!r.ok && !data.id) throw Error(data.error || 'WorkerZero request failed');
    return data;
  }
  execute(tool: string, args: Record<string, unknown>, key = randomUUID()) {
    return this.request('/v1/executions', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ tool, arguments: args }) });
  }
  get(id: string) { return this.request('/v1/executions/' + encodeURIComponent(id)); }
  async wait(id: string, timeoutMs = 300000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const e = await this.get(id);
      if (!['pending', 'running'].includes(e.state)) return e;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw Error('Wait timed out; execution remains pending. Inspect its ID before taking another action.');
  }
}
