/**
 * Write gate of the shared client (REQ-SRV-012, #449).
 *
 * The servers refuse a write tool while ALLOW_WRITE_OPERATIONS is not "true".
 * The client is the second layer: whatever tool sent it, a request with a method
 * other than GET, HEAD or OPTIONS is refused before it goes out, and the refusal
 * is audited. Only "true" opens the gate.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { type AuditLogEntry } from '../packages/mcp-core/src/audit-logger.js';
import { BConnectClientBase } from '../packages/mcp-core/src/bconnect-client-base.js';
import { assertWriteAllowed, isWriteMethod, WriteOperationsBlockedError } from '../packages/mcp-core/src/write-gate.js';

const ID = '00000000-0000-4000-8000-000000000001';
const THING = `/endpoints/v2.0/WindowsEndpoints/${ID}`;
const LAPS = `/defensecontrol/v2.0/LocalAdministrativeAccounts/WindowsEndpoints/${ID}`;

const sent: string[] = [];
const msw = setupServer(http.all('*', ({ request }) => {
  sent.push(`${request.method} ${new URL(request.url).pathname}`);
  return HttpResponse.json({ ok: true });
}));
const saved = { writes: process.env.ALLOW_WRITE_OPERATIONS, secrets: process.env.ALLOW_SECRET_READ };
const restore = (name: string, value: string | undefined): void => {
  if (value === undefined) {delete process.env[name];} else {process.env[name] = value;}
};

type Raw = { client: { request: (config: { method: string; url: string; data?: unknown }) => Promise<unknown> } };
function audited() {
  const entries: AuditLogEntry[] = [];
  const client = new BConnectClientBase({
    baseUrl: 'https://bms.write-gate.test/bconnect', username: 'u', password: 'p',
    auditLog: { level: 'security', logHandler: (entry) => entries.push(entry) },
  }) as unknown as Raw;
  return { client: client.client, entries };
}

beforeAll(() => msw.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  sent.length = 0;
  restore('ALLOW_WRITE_OPERATIONS', saved.writes);
  restore('ALLOW_SECRET_READ', saved.secrets);
});
afterAll(() => msw.close());

describe('assertWriteAllowed', () => {
  it('lets reads through, whatever the setting', () => {
    for (const method of ['GET', 'get', 'HEAD', 'OPTIONS']) {
      expect(isWriteMethod(method)).toBe(false);
      expect(() => assertWriteAllowed(method, THING, {})).not.toThrow();
    }
  });

  it('refuses every other method unless ALLOW_WRITE_OPERATIONS is exactly "true"', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'delete']) {
      for (const value of [undefined, '', 'false', 'TRUE', '1', ' true']) {
        expect(() => assertWriteAllowed(method, THING, { ALLOW_WRITE_OPERATIONS: value }), `${method} with ${value}`).toThrow(WriteOperationsBlockedError);
      }
      expect(() => assertWriteAllowed(method, THING, { ALLOW_WRITE_OPERATIONS: 'true' })).not.toThrow();
    }
  });

  it('names the method and the path, never the query', () => {
    expect(() => assertWriteAllowed('delete', `${THING}?token=abc#x`, {})).toThrow(
      `Refusing DELETE ${THING}: write operations are disabled. Set ALLOW_WRITE_OPERATIONS=true to enable write operations.`,
    );
  });
});

describe('the shared client with writes off', () => {
  it.each(['post', 'put', 'patch', 'delete'])('refuses %s before sending, and audits the refusal', async (method) => {
    process.env.ALLOW_WRITE_OPERATIONS = '';
    const { client, entries } = audited();
    await expect(client.request({ method, url: THING, data: {} })).rejects.toBeInstanceOf(WriteOperationsBlockedError);
    expect(sent).toEqual([]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ method: method.toUpperCase(), path: THING, level: 'warn', securitySensitive: true });
  });

  it('still sends a GET', async () => {
    process.env.ALLOW_WRITE_OPERATIONS = '';
    const { client } = audited();
    await client.request({ method: 'get', url: THING });
    expect(sent).toEqual([`GET /bconnect${THING}`]);
  });

  it('refuses a write to a secret route as a write, before the secret-route gate', async () => {
    process.env.ALLOW_WRITE_OPERATIONS = '';
    process.env.ALLOW_SECRET_READ = 'true';
    const { client } = audited();
    await expect(client.request({ method: 'patch', url: LAPS, data: [] })).rejects.toThrow(/ALLOW_WRITE_OPERATIONS=true/);
    expect(sent).toEqual([]);
  });
});

describe('the shared client with writes on', () => {
  it.each(['post', 'put', 'patch', 'delete'])('sends %s', async (method) => {
    process.env.ALLOW_WRITE_OPERATIONS = 'true';
    const { client } = audited();
    await client.request({ method, url: THING, data: {} });
    expect(sent).toEqual([`${method.toUpperCase()} /bconnect${THING}`]);
  });
});
