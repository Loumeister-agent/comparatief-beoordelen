// Draait de echte dienst (doorgeef/worker.js) in een test, met SQLite uit Node in plaats van bij Cloudflare.
import { DatabaseSync } from 'node:sqlite';
import worker, { Doos, Register } from '../../../doorgeef/worker.js';

type Sent = { method: string; path: string; body?: string };

export function makeService() {
  const sent: Sent[] = []; // alles wat de dienst te zien kreeg
  const objects = new Map<string, { object: InstanceType<typeof Doos>; alarm?: number }>();
  const state = { down: false };
  const namespace = (kind: typeof Doos | typeof Register) => ({
    jurisdiction: (place: string) => {
      if (place !== 'eu') throw new Error('Niet in de EU');
      return { idFromName: (name: string) => name, get: (name: string) => ({
        fetch: (input: Request | string, init?: RequestInit) => {
          const key = `${kind.name}/${name}`;
          if (!objects.has(key)) {
            const entry = {} as { object: InstanceType<typeof Doos>; alarm?: number };
            let sqlite = new DatabaseSync(':memory:');
            const sql = { exec: (query: string, ...values: unknown[]) => {
              const rows = sqlite.prepare(query).all(...values.map((v) => v instanceof ArrayBuffer ? new Uint8Array(v) : v) as never[]);
              return { toArray: () => rows };
            } };
            const storage = { sql, setAlarm: async (at: number) => { entry.alarm = at; }, deleteAll: async () => { sqlite = new DatabaseSync(':memory:'); entry.alarm = undefined; } };
            entry.object = new kind({ storage } as never, env as never) as InstanceType<typeof Doos>;
            objects.set(key, entry);
          }
          return objects.get(key)!.object.fetch(input instanceof Request ? input : new Request(input, init));
        },
      }) };
    },
  });
  const env: Record<string, unknown> = { DOOS: namespace(Doos), REGISTER: namespace(Register) };
  const fetchIt = async (url: string, init: RequestInit = {}) => {
    if (state.down) throw new TypeError('Failed to fetch');
    const body = init.body === undefined ? undefined : typeof init.body === 'string' ? new TextEncoder().encode(init.body) : new Uint8Array(init.body as Uint8Array);
    sent.push({ method: init.method ?? 'GET', path: new URL(url).pathname + new URL(url).search, body: body && Buffer.from(body).toString('latin1') });
    const headers = { ...init.headers as Record<string, string>, ...(body && { 'Content-Length': String(body.length) }) };
    return worker.fetch(new Request(url, { method: init.method, headers, body }), env as never) as Promise<Response>;
  };
  return { fetch: fetchIt, sent, state, objects };
}
