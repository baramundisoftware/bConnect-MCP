/**
 * Write-gate regression (#190, REQ-SRV-012).
 *
 * These write tools were missing from their server's write gate and sent their
 * request with ALLOW_WRITE_OPERATIONS off. With writes off each must be refused
 * with the gate's message, and nothing may be sent. The general rule (no tool
 * sends anything but GET with writes off) is checked by the spec-conformance
 * guard for every tool.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorCode } from '@modelcontextprotocol/sdk/types.js';
import { GIVEN, type ToolVariantTable } from '@bconnect/mcp-core';
import { connect, createRecorder, guardEnv, ID, requiredArguments, SERVERS } from './lib/exerciser.js';
import { TOOL_VARIANTS as ENDPOINT_VARIANTS } from '../bconnect-endpoints-mcp/src/tool-variants.js';
import { TOOL_VARIANTS as GROUP_VARIANTS } from '../bconnect-groups-mcp/src/tool-variants.js';
import { TOOL_VARIANTS as UDG_VARIANTS } from '../bconnect-universaldynamicgroups-mcp/src/tool-variants.js';

const CASES: Array<[server: string, tool: string]> = [
  ['bconnect-jobs-mcp', 'withdraw_kiosk_release'],
  ['bconnect-endpoints-mcp', 'link_entra_id_data'],
  ['bconnect-endpoints-mcp', 'unlink_entra_id_data'],
  ['bconnect-software-mcp', 'replace_application_in_bundle'],
];

const recorder = createRecorder();
const savedEnv = { ...process.env };
beforeAll(() => recorder.listen());
afterAll(() => {
  recorder.close();
  process.env = savedEnv;
});

describe.each(CASES)('%s %s with writes off', (server, tool) => {
  it('is refused with the write-gate message, and sends nothing', async () => {
    // Listed with writes on (tools/list hides write tools while writes are off, REQ-SRV-026);
    // the gate reads the setting on each call.
    Object.assign(process.env, guardEnv('26R1', { writes: true, secretRead: false }));
    const conn = await connect(server);
    const schema = conn.tools.find((t) => t.name === tool)?.inputSchema;
    expect(schema, `${tool} is not registered`).toBeDefined();
    Object.assign(process.env, guardEnv('26R1', { writes: false, secretRead: false }));
    recorder.take();
    const result = await conn.call(tool, requiredArguments(schema!));
    const sent = recorder.take();
    await conn.close();
    expect(sent.map((r) => `${r.method} ${r.path}`)).toEqual([]);
    expect(result.isError).toBe(true);
    expect(result.text).toContain(`Write operation '${tool}' is disabled. Set ALLOW_WRITE_OPERATIONS=true`);
  });

  it('still works with writes on', async () => {
    Object.assign(process.env, guardEnv('26R1', { writes: true, secretRead: false }));
    const conn = await connect(server);
    const schema = conn.tools.find((t) => t.name === tool)!.inputSchema;
    recorder.take();
    await conn.call(tool, requiredArguments(schema));
    const sent = recorder.take();
    await conn.close();
    expect(sent.length).toBeGreaterThan(0);
  });
});

/**
 * A route key (`delete_endpoint[type=WindowsEndpoint]`) is the server's own, chosen from a
 * merged tool and its selector arguments (REQ-SRV-029). Sent as a tool name it is unknown:
 * refused with MethodNotFound before the write gate or the dispatch, and nothing is sent,
 * in every release and with writes off as well as on (#449).
 */
const ROUTE_KEYS: Array<[server: string, table: ToolVariantTable]> = [
  ['bconnect-endpoints-mcp', ENDPOINT_VARIANTS],
  ['bconnect-groups-mcp', GROUP_VARIANTS],
  ['bconnect-universaldynamicgroups-mcp', UDG_VARIANTS],
];

describe.each(ROUTE_KEYS)('%s route keys as tool names', (server, table) => {
  const keys = Object.entries(table).flatMap(([tool, variants]) => Object.entries(variants).map(([key, select]) => ({ tool, key, select })));

  describe.each([['26R2', false], ['26R2', true], ['25R2', false]] as const)('bMS %s, writes %s', (release, writes) => {
    it('are refused as unknown tools, and send nothing', async () => {
      // The merged tools' schemas, listed with writes on (REQ-SRV-026).
      Object.assign(process.env, guardEnv(release, { writes: true, secretRead: false }));
      const conn = await connect(server);
      Object.assign(process.env, guardEnv(release, { writes, secretRead: false }));
      try {
        for (const { tool, key, select } of keys) {
          const schema = conn.tools.find((t) => t.name === tool)?.inputSchema;
          // Arguments the route would take: the tool's required ones and the route's selector values.
          const selectors = Object.fromEntries(Object.entries(select).filter(([, v]) => v !== null).map(([n, v]) => [n, v === GIVEN ? ID : v]));
          const args = { ...(schema ? requiredArguments(schema) : { id: ID }), ...selectors };
          recorder.take();
          const result = await conn.call(key, args);
          const sent = recorder.take();
          expect(sent.map((r) => `${r.method} ${r.path}`), key).toEqual([]);
          expect(result.isError, key).toBe(true);
          expect(result.code, key).toBe(ErrorCode.MethodNotFound);
          expect(result.text, key).toContain(`Unknown tool: ${key}`);
        }
      } finally {
        await conn.close();
      }
    });
  });
});

/**
 * A name a server doesn't have in its catalog is unknown: refused with MethodNotFound
 * before validation, gates or dispatch, and nothing is sent, with writes off and on
 * (#449). Among the names: another server's write tool and an inherited property name.
 */
const UNKNOWN_TOOLS = ['zz_guard_unknown_tool', 'delete_endpoint_now', 'constructor', 'withdraw_kiosk_release', 'delete_endpoint'];

describe.each(SERVERS)('%s: names it does not have', (server) => {
  it.each([false, true])('are refused as unknown tools with writes %s, and send nothing', async (writes) => {
    // Listed with writes on, so a name the server has is not a test case; the gates are read per call.
    Object.assign(process.env, guardEnv('26R2', { writes: true, secretRead: false }));
    const conn = await connect(server);
    const own = new Set(conn.tools.map((t) => t.name));
    Object.assign(process.env, guardEnv('26R2', { writes, secretRead: false }));
    try {
      for (const name of UNKNOWN_TOOLS.filter((n) => !own.has(n))) {
        recorder.take();
        const result = await conn.call(name, { id: ID });
        const sent = recorder.take();
        expect(sent.map((r) => `${r.method} ${r.path}`), name).toEqual([]);
        expect(result.code, name).toBe(ErrorCode.MethodNotFound);
        expect(result.text, name).toContain(`Unknown tool: ${name}`);
      }
    } finally {
      await conn.close();
    }
  });
});
