/**
 * One tool per operation, its route chosen by arguments (REQ-SRV-029, #174, ADR-0015).
 *
 * A merged tool's routes are its variants: `list_endpoints[type=WindowsEndpoint]`,
 * `list_endpoints[type=]` (type omitted). The core lists only the selector values the
 * selected release has, resolves a call to its variant, refuses what no variant of the
 * release takes, and answers a removed tool name with its replacement.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

/** A tool's properties, as the tests read them. */
type Props = Record<string, Schema>;
import type { Schema } from './lib/spec.js';
import {
  describeVariant, describeVariants, refuseReplacedTool, toolOfRoute, variantKey, variantSelect, withToolVariants, withUnverifiedWriteMarker, withVariantSelectors,
  UNVERIFIED_WRITE_NOTE, type ReplacedToolTable, type ToolReleaseTable, type ToolVariantTable,
} from '@bconnect/mcp-core';

const VARIANTS: ToolVariantTable = {
  list_things: {
    'list_things[type=]': { type: null },
    'list_things[type=Red]': { type: 'Red' },
    'list_things[type=Blue]': { type: 'Blue' },
  },
  list_members: {
    'list_members[kind=Static,member=]': { kind: 'Static', member: null },
    'list_members[kind=Static,member=Red]': { kind: 'Static', member: 'Red' },
    'list_members[kind=Dynamic,member=]': { kind: 'Dynamic', member: null },
  },
};
const RELEASES: ToolReleaseTable = {
  list_things: ['25R2', '26R1', '26R2'],
  'list_things[type=]': ['25R2', '26R1', '26R2'],
  'list_things[type=Red]': ['25R2', '26R1', '26R2'],
  'list_things[type=Blue]': ['25R2'],
  list_members: ['25R2', '26R1', '26R2'],
  'list_members[kind=Static,member=]': ['25R2', '26R1', '26R2'],
  'list_members[kind=Static,member=Red]': ['25R2', '26R1', '26R2'],
  'list_members[kind=Dynamic,member=]': ['25R2', '26R1', '26R2'],
};
/** The arguments each variant takes besides its selectors. */
const ARGS: Record<string, string[]> = {
  'list_things[type=]': ['Page'],
  'list_things[type=Red]': ['Page', 'Shade'],
  'list_things[type=Blue]': ['Page', 'Depth'],
  'list_members[kind=Static,member=]': ['groupId'],
  'list_members[kind=Static,member=Red]': ['groupId', 'Shade'],
  'list_members[kind=Dynamic,member=]': ['groupId'],
};

const saved = process.env.BCONNECT_RELEASE;
// Assigning undefined would store the string "undefined" (read as 25R2): delete instead.
afterEach(() => { if (saved === undefined) { delete process.env.BCONNECT_RELEASE; } else { process.env.BCONNECT_RELEASE = saved; } });

const call = (name: string, args: Record<string, unknown> = {}) => ({ params: { name, arguments: args } });
async function refusal(run: () => unknown): Promise<McpError> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(McpError);
    return error as McpError;
  }
  throw new Error('not refused');
}

describe('variantKey', () => {
  it('finds the variant from the selector arguments; an omitted selector is null', () => {
    expect(variantKey(VARIANTS, 'list_things', {})).toBe('list_things[type=]');
    expect(variantKey(VARIANTS, 'list_things', { type: 'Red', Page: 1 })).toBe('list_things[type=Red]');
    expect(variantKey(VARIANTS, 'list_members', { kind: 'Static', member: 'Red' })).toBe('list_members[kind=Static,member=Red]');
    expect(variantKey(VARIANTS, 'list_members', { kind: 'Dynamic', member: 'Red' })).toBeUndefined();
    expect(variantKey(VARIANTS, 'other_tool', { type: 'Red' })).toBeUndefined();
  });
});

describe('toolOfRoute', () => {
  it('is the tool of a route key, and a plain tool name itself', () => {
    expect(toolOfRoute('list_things[type=Red]')).toBe('list_things');
    expect(toolOfRoute('list_members[kind=Static,member=]')).toBe('list_members');
    expect(toolOfRoute('plain')).toBe('plain');
  });
});

describe('withVariantSelectors', () => {
  const list = async (): Promise<{ tools: Array<{ name: string; inputSchema: Schema }> }> => ({ tools: [
    { name: 'list_things', inputSchema: { type: 'object', properties: { type: { type: 'string', description: 'Type.' }, Page: { type: 'integer', description: 'Page.' }, Shade: { type: 'string', description: 'Shade.' }, Depth: { type: 'integer', description: 'Depth.' } } } },
    { name: 'list_members', inputSchema: { type: 'object', properties: { kind: { type: 'string' }, member: { type: 'string' }, groupId: { type: 'string' } } } },
    { name: 'plain', inputSchema: { type: 'object', properties: { x: { type: 'string' } } } },
  ] });

  it.each([
    ['25R2', ['Red', 'Blue']],
    ['26R1', ['Red']],
  ])('lists on %s only the values whose route the release has, in variant order', async (release, values) => {
    process.env.BCONNECT_RELEASE = release;
    const { tools } = await withVariantSelectors(VARIANTS, RELEASES, (key) => ARGS[key], list)();
    expect((tools[0].inputSchema.properties as Props).type).toEqual({ type: 'string', description: 'Type.', enum: values });
    expect((tools[1].inputSchema.properties as Props).kind.enum).toEqual(['Static', 'Dynamic']);
    expect((tools[1].inputSchema.properties as Props).member.enum).toEqual(['Red']);
    expect(tools[2]).toEqual((await list()).tools[2]);
  });

  it('says which variants take a property not all of them take; one no listed variant takes is left out', async () => {
    process.env.BCONNECT_RELEASE = '25R2';
    let props = (await withVariantSelectors(VARIANTS, RELEASES, (key) => ARGS[key], list)()).tools[0].inputSchema.properties as Props;
    expect(props.Page.description).toBe('Page.');
    expect(props.Shade.description).toBe('Shade. Only for type "Red".');
    expect(props.Depth.description).toBe('Depth. Only for type "Blue".');
    process.env.BCONNECT_RELEASE = '26R1';
    props = (await withVariantSelectors(VARIANTS, RELEASES, (key) => ARGS[key], list)()).tools[0].inputSchema.properties as Props;
    expect(props.Depth).toBeUndefined();
    expect(props.Shade.description).toBe('Shade. Only for type "Red".');
    const members = (await withVariantSelectors(VARIANTS, RELEASES, (key) => ARGS[key], list)()).tools[1].inputSchema.properties as Props;
    expect(members.groupId).toEqual({ type: 'string' });
  });
});

describe('withToolVariants', () => {
  const seen: string[] = [];
  const handler = withToolVariants(VARIANTS, RELEASES, (key) => ARGS[key], async (request: { params: { name: string; arguments?: Record<string, unknown> } }) => {
    seen.push(request.params.name);
    return { content: [] };
  });
  afterEach(() => { seen.length = 0; });

  it('passes a valid call through unchanged, and a tool without variants', async () => {
    process.env.BCONNECT_RELEASE = '25R2';
    await handler(call('list_things', { type: 'Blue', Depth: 2 }));
    await handler(call('list_things', { Page: 0 }));
    await handler(call('plain', { anything: 1 }));
    expect(seen).toEqual(['list_things', 'list_things', 'plain']);
  });

  it('refuses an unknown value, naming the values the release offers', async () => {
    process.env.BCONNECT_RELEASE = '26R1';
    const e = await refusal(() => handler(call('list_things', { type: 'Green' })));
    expect(e.code).toBe(ErrorCode.InvalidParams);
    expect(e.message).toContain('Unknown type for list_things: "Green". bMS 26R1 offers: Red.');
    expect(seen).toEqual([]);
  });

  it('refuses a value only another release has, naming the release in use', async () => {
    process.env.BCONNECT_RELEASE = '26R1';
    const e = await refusal(() => handler(call('list_things', { type: 'Blue' })));
    expect(e.code).toBe(ErrorCode.InvalidParams);
    expect(e.message).toContain('list_things with type "Blue" is only available in bMS 25R2; this server uses 26R1 (from BCONNECT_RELEASE).');
    expect(seen).toEqual([]);
  });

  it('refuses a route key as a tool name, before the handler runs (#449)', async () => {
    process.env.BCONNECT_RELEASE = '25R2';
    for (const key of ['list_things[type=Red]', 'list_members[kind=Static,member=]', 'plain[x=1]']) {
      const e = await refusal(() => handler(call(key, { type: 'Red' })));
      expect(e.code).toBe(ErrorCode.MethodNotFound);
      expect(e.message).toContain(`Unknown tool: ${key}`);
    }
    expect(seen).toEqual([]);
  });

  it('refuses a combination no route has, listing the valid ones for the given first selector', async () => {
    process.env.BCONNECT_RELEASE = '26R1';
    const e = await refusal(() => handler(call('list_members', { kind: 'Dynamic', member: 'Red', groupId: 'g' })));
    expect(e.code).toBe(ErrorCode.InvalidParams);
    expect(e.message).toContain('list_members has no route for kind "Dynamic" and member "Red". Valid on bMS 26R1: kind "Dynamic" without member.');
    expect(seen).toEqual([]);
  });

  it('refuses an argument of another variant, naming the variants that take it', async () => {
    process.env.BCONNECT_RELEASE = '25R2';
    const e = await refusal(() => handler(call('list_things', { type: 'Red', Depth: 2 })));
    expect(e.code).toBe(ErrorCode.InvalidParams);
    expect(e.message).toContain('Depth is not available for list_things with type "Red" (only with type "Blue").');
    const f = await refusal(() => handler(call('list_things', { Shade: 'x' })));
    expect(f.message).toContain('Shade is not available for list_things without type (only with type "Red").');
    expect(seen).toEqual([]);
  });

  it('leaves an argument no variant declares to the declared-arguments check', async () => {
    await handler(call('list_things', { type: 'Red', notDeclared: 1 }));
    expect(seen).toEqual(['list_things']);
  });

  it('refuses a selector that is not a string', async () => {
    const e = await refusal(() => handler(call('list_things', { type: 3 })));
    expect(e.code).toBe(ErrorCode.InvalidParams);
    expect(e.message).toContain('Unknown type for list_things: 3.');
  });
});

describe('refuseReplacedTool', () => {
  const REPLACED: ReplacedToolTable = {
    list_red_things: { tool: 'list_things', variant: 'list_things[type=Red]' },
    list_blue_things: { tool: 'list_things', variant: 'list_things[type=Blue]' },
    list_all_things: { tool: 'list_things', variant: 'list_things[type=]' },
    search_things: { tool: 'list_things', variant: 'list_things[type=]', rename: { query: 'SearchQuery', pageSize: 'PageSize' } },
  };

  it('answers a removed name with its replacement and the arguments to use', async () => {
    process.env.BCONNECT_RELEASE = '25R2';
    const e = await refusal(() => refuseReplacedTool(REPLACED, RELEASES, 'list_red_things'));
    expect(e.code).toBe(ErrorCode.MethodNotFound);
    expect(e.message).toContain('list_red_things was replaced by list_things: call list_things with type "Red".');
    expect((await refusal(() => refuseReplacedTool(REPLACED, RELEASES, 'list_all_things'))).message)
      .toContain('list_all_things was replaced by list_things: call list_things without type.');
    expect((await refusal(() => refuseReplacedTool(REPLACED, RELEASES, 'search_things'))).message)
      .toContain('search_things was replaced by list_things: call list_things without type, with SearchQuery (was query) and PageSize (was pageSize).');
  });

  it('says when the replacement route is missing in the selected release', async () => {
    process.env.BCONNECT_RELEASE = '26R1';
    expect((await refusal(() => refuseReplacedTool(REPLACED, RELEASES, 'list_blue_things'))).message)
      .toContain('list_blue_things was replaced by list_things: call list_things with type "Blue". That route is only available in bMS 25R2; this server uses 26R1 (from BCONNECT_RELEASE).');
  });

  it('leaves every other name alone', () => {
    expect(() => refuseReplacedTool(REPLACED, RELEASES, 'list_things')).not.toThrow();
    expect(() => refuseReplacedTool(REPLACED, RELEASES, 'constructor')).not.toThrow();
  });
});

describe('withUnverifiedWriteMarker with variants', () => {
  const VARIANT_WRITES: ToolVariantTable = {
    update_endpoint: {
      'update_endpoint[type=WindowsEndpoint]': { type: 'WindowsEndpoint' },
      'update_endpoint[type=AndroidEndpoint]': { type: 'AndroidEndpoint' },
    },
    delete_endpoint: {
      'delete_endpoint[type=WindowsEndpoint]': { type: 'WindowsEndpoint' },
      'delete_endpoint[type=MacEndpoint]': { type: 'MacEndpoint' },
    },
    start_enrollment: {
      'start_enrollment[type=AndroidEndpoint]': { type: 'AndroidEndpoint' },
    },
  };
  const REL: ToolReleaseTable = Object.fromEntries(Object.values(VARIANT_WRITES).flatMap((v) => Object.keys(v)).map((k) => [k, ['25R2', '26R1', '26R2']]));
  const list = async () => ({ tools: ['update_endpoint', 'delete_endpoint', 'start_enrollment'].map((name) => ({ name, description: 'Does it.' })) });

  it('names the variants without a live check; none → no note; all → the usual note', async () => {
    const writes = new Set(['update_endpoint', 'delete_endpoint', 'start_enrollment']);
    const { tools } = await withUnverifiedWriteMarker(writes, list, { variants: VARIANT_WRITES, releases: REL })();
    // update_windows_endpoint and delete_windows/mac_endpoint were verified live under their old names.
    expect(tools.map((t) => t.description)).toEqual([
      'Does it. Not yet verified against a live bMS for: type "AndroidEndpoint".',
      'Does it.',
      `Does it. ${UNVERIFIED_WRITE_NOTE}`,
    ]);
  });
});

describe('edge cases', () => {
  const REQUIRED: ToolVariantTable = { set_thing: { 'set_thing[type=Red]': { type: 'Red' }, 'set_thing[type=Blue]': { type: 'Blue' } } };
  const REQUIRED_RELEASES: ToolReleaseTable = { 'set_thing[type=Red]': ['25R2', '26R1', '26R2'], 'set_thing[type=Blue]': ['26R1', '26R2'] };

  it('a selector no variant leaves out is required: the refusal names the values of the release', async () => {
    process.env.BCONNECT_RELEASE = '25R2';
    const handler = withToolVariants(REQUIRED, REQUIRED_RELEASES, () => [], async () => ({ content: [] }));
    const e = await refusal(() => handler(call('set_thing', {})));
    expect(e.code).toBe(ErrorCode.InvalidParams);
    expect(e.message).toContain('set_thing needs type: one of Red.');
  });

  it('lists a tool without a schema, a non-object property and a tool without required unchanged', async () => {
    const list = async () => ({ tools: [
      { name: 'set_thing' },
      { name: 'set_thing', inputSchema: { type: 'object', properties: { type: { type: 'string' }, odd: 'x' } } },
    ] });
    process.env.BCONNECT_RELEASE = '26R1';
    const { tools } = await withVariantSelectors(REQUIRED, REQUIRED_RELEASES, (key) => (key.endsWith('Red]') ? ['odd'] : []), list)();
    expect(tools[0]).toEqual({ name: 'set_thing' });
    expect(tools[1].inputSchema).toEqual({ type: 'object', properties: { type: { type: 'string', enum: ['Red', 'Blue'] }, odd: 'x' } });
  });

  it('describes and parses variant keys', () => {
    expect(describeVariant({ kind: 'Static', member: null })).toBe('kind "Static" without member');
    expect(describeVariant({ kind: null, member: 'Red' })).toBe('without kind and member "Red"');
    expect(variantSelect('plain_tool')).toEqual({});
    expect(variantSelect('t[kind=Static,member=]')).toEqual({ kind: 'Static', member: null });
  });

  it('names the variants of every release when none of the selected one takes the argument', async () => {
    process.env.BCONNECT_RELEASE = '26R1';
    const handler = withToolVariants(VARIANTS, RELEASES, (key) => ARGS[key], async () => ({ content: [] }));
    const e = await refusal(() => handler(call('list_things', { type: 'Red', Depth: 1 })));
    expect(e.message).toContain('Depth is not available for list_things with type "Red" (only with type "Blue").');
  });
});

it('keeps a property no variant takes, and drops from required what it leaves out', async () => {
  process.env.BCONNECT_RELEASE = '26R1';
  const list = async () => ({ tools: [{ name: 'list_things', inputSchema: {
    type: 'object', properties: { free: { type: 'string' }, Depth: { type: 'integer' } }, required: ['free', 'Depth'],
  } }] });
  const { tools } = await withVariantSelectors(VARIANTS, RELEASES, (key) => ARGS[key], list)();
  // Depth only has 25R2 routes: left out on 26R1, with its required entry.
  expect(tools[0].inputSchema).toEqual({ type: 'object', properties: { free: { type: 'string' } }, required: ['free'] });
});

it('parses a long, hostile key in linear time (no regex backtracking)', () => {
  const hostile = `[${'[a'.repeat(50_000)}`;
  const started = performance.now();
  expect(variantSelect(hostile)).toEqual({});
  expect(variantSelect(`t[${'a'.repeat(50_000)}=]`)).toEqual({ ['a'.repeat(50_000)]: null });
  expect(performance.now() - started).toBeLessThan(200);
});

describe('a tool with two selectors names whole slices (REQ-SRV-029 part 2)', () => {
  // Shaped like list_group_members: kind A has every member type and child groups, B no child
  // groups, D only all and Red.
  const KEYS = ['A/', 'A/Red', 'A/Blue', 'A/Child', 'B/', 'B/Red', 'B/Blue', 'D/', 'D/Red'];
  const key = (k: string) => `list_members[kind=${k.split('/')[0]},member=${k.split('/')[1]}]`;
  const TABLE: ToolVariantTable = { list_members: Object.fromEntries(KEYS.map((k) => [key(k), variantSelect(key(k))])) };
  const REL: ToolReleaseTable = { list_members: ['25R2', '26R1', '26R2'], ...Object.fromEntries(KEYS.map((k) => [key(k), ['25R2', '26R1', '26R2']])) };
  const TAKES: Record<string, string[]> = {
    Sub: ['A/', 'A/Red', 'A/Blue', 'A/Child'],
    Host: ['A/', 'A/Red', 'B/', 'B/Red', 'D/', 'D/Red'],
    Shade: ['A/Red', 'B/Red', 'D/Red', 'A/Blue'],
  };
  const argsOf = (k: string) => ['groupId', ...Object.entries(TAKES).filter(([, ks]) => ks.some((x) => key(x) === k)).map(([name]) => name)];
  const universe = KEYS.map((k) => variantSelect(key(k)));
  const of = (...ks: string[]) => ks.map((k) => variantSelect(key(k)));

  it('describeVariants: a whole slice by its value, values of one selector together, the rest one by one', () => {
    expect(describeVariants(of('A/', 'A/Red', 'A/Blue', 'A/Child'), universe)).toBe('kind "A"');
    expect(describeVariants(of('A/Red', 'B/Red', 'D/Red', 'A/Child'), universe)).toBe('member "Red", "Child"');
    expect(describeVariants(of('A/', 'B/', 'D/'), universe)).toBe('without member');
    expect(describeVariants(of('A/Red', 'B/Red', 'D/Red', 'A/Blue'), universe)).toBe('member "Red"; kind "A" and member "Blue"');
    // One selector: every variant by name, as before.
    expect(describeVariants([{ type: 'Red' }, { type: 'Blue' }], [{ type: 'Red' }, { type: 'Blue' }, { type: null }])).toBe('type "Red"; type "Blue"');
  });

  it('lists "Only for" a slice, or "Not for" the slices that lack a property when shorter', async () => {
    const list = async () => ({ tools: [{ name: 'list_members', inputSchema: { type: 'object', properties: {
      kind: { type: 'string' }, member: { type: 'string' }, groupId: { type: 'string' },
      Sub: { type: 'boolean', description: 'Sub.' }, Host: { type: 'string', description: 'Host.' }, Shade: { type: 'string', description: 'Shade.' },
    } } }] });
    const props = (await withVariantSelectors(TABLE, REL, argsOf, list)()).tools[0].inputSchema.properties;
    expect(props.Sub.description).toBe('Sub. Only for kind "A".');
    expect(props.Host.description).toBe('Host. Not for member "Blue", "Child".');
    // The variants without Shade are not whole slices: say who has it.
    expect(props.Shade.description).toBe('Shade. Only for member "Red"; kind "A" and member "Blue".');
    expect(props.groupId).toEqual({ type: 'string' });
  });

  it('a refused argument names the slices that take it', async () => {
    const handler = withToolVariants(TABLE, REL, argsOf, async () => 'ran');
    const e = await refusal(() => handler(call('list_members', { kind: 'B', groupId: 'g', Sub: true })));
    expect(e.message).toContain('Sub is not available for list_members with kind "B" without member (only with kind "A").');
  });
});

describe('a selector that chooses by whether its argument is given (value *, #353, #354)', () => {
  // get_data: by deviceId everywhere, by endpointId only in 26R2; list_limits: all, or one group's.
  const PRESENCE: ToolVariantTable = {
    get_data: {
      'get_data[deviceId=*,endpointId=]': { deviceId: '*', endpointId: null },
      'get_data[deviceId=,endpointId=*]': { deviceId: null, endpointId: '*' },
    },
    list_limits: {
      'list_limits[groupId=]': { groupId: null },
      'list_limits[groupId=*]': { groupId: '*' },
    },
  };
  const AT: ToolReleaseTable = {
    get_data: ['26R1', '26R2'],
    'get_data[deviceId=*,endpointId=]': ['26R1', '26R2'],
    'get_data[deviceId=,endpointId=*]': ['26R2'],
    list_limits: ['26R2'],
    'list_limits[groupId=]': ['26R2'],
    'list_limits[groupId=*]': ['26R2'],
  };
  const TAKES: Record<string, string[]> = { 'list_limits[groupId=]': ['Page'], 'list_limits[groupId=*]': ['Page'] };
  const argumentsOf = (key: string): string[] => TAKES[key] ?? [];
  const id = '00000000-0000-4000-8000-000000000001';
  const listed = async () => {
    const list = async () => ({ tools: [{ name: 'get_data', inputSchema: { type: 'object', properties: { deviceId: { type: 'string', description: 'Device ID.' }, endpointId: { type: 'string', description: 'Endpoint ID.' } } } }] });
    return (await withVariantSelectors(PRESENCE, AT, argumentsOf, list)()).tools[0].inputSchema.properties as Props;
  };
  const handler = withToolVariants(PRESENCE, AT, argumentsOf, async (request: { params: { name: string; arguments?: Record<string, unknown> } }) => variantKey(PRESENCE, request.params.name, request.params.arguments));

  it('variantKey: any value selects the route that takes the argument; left out (or null), the one without', () => {
    expect(variantKey(PRESENCE, 'list_limits', {})).toBe('list_limits[groupId=]');
    expect(variantKey(PRESENCE, 'list_limits', { groupId: null })).toBe('list_limits[groupId=]');
    expect(variantKey(PRESENCE, 'list_limits', { groupId: id })).toBe('list_limits[groupId=*]');
    expect(variantKey(PRESENCE, 'get_data', { endpointId: id })).toBe('get_data[deviceId=,endpointId=*]');
    expect(variantKey(PRESENCE, 'get_data', { deviceId: id, endpointId: id })).toBeUndefined();
  });

  it('the listing keeps such a selector as declared (no enum), and only in a release with a route that takes it', async () => {
    process.env.BCONNECT_RELEASE = '26R2';
    expect(await listed()).toEqual({ deviceId: { type: 'string', description: 'Device ID.' }, endpointId: { type: 'string', description: 'Endpoint ID.' } });
    process.env.BCONNECT_RELEASE = '26R1';
    expect(await listed()).toEqual({ deviceId: { type: 'string', description: 'Device ID.' } });
  });

  it('a call runs the route its arguments choose', async () => {
    process.env.BCONNECT_RELEASE = '26R2';
    expect(await handler(call('get_data', { deviceId: id }))).toBe('get_data[deviceId=*,endpointId=]');
    expect(await handler(call('get_data', { endpointId: id }))).toBe('get_data[deviceId=,endpointId=*]');
    expect(await handler(call('list_limits', { groupId: id, Page: 1 }))).toBe('list_limits[groupId=*]');
    expect(await handler(call('list_limits', {}))).toBe('list_limits[groupId=]');
  });

  it('both or neither of two such selectors is refused, naming the routes; another release\'s route names that release', async () => {
    process.env.BCONNECT_RELEASE = '26R2';
    const both = await refusal(() => handler(call('get_data', { deviceId: id, endpointId: id })));
    expect(both.code).toBe(ErrorCode.InvalidParams);
    expect(both.message).toContain('get_data has no route for with deviceId with endpointId. Valid on bMS 26R2: with deviceId without endpointId');
    const neither = await refusal(() => handler(call('get_data', {})));
    expect(neither.message).toContain('get_data has no route for without deviceId without endpointId. Valid on bMS 26R2: with deviceId without endpointId; without deviceId with endpointId');
    process.env.BCONNECT_RELEASE = '26R1';
    const other = await refusal(() => handler(call('get_data', { endpointId: id })));
    expect(other.message).toContain('get_data without deviceId with endpointId is only available in bMS 26R2');
  });

  it('describeVariant says "with" for such a selector', () => {
    expect(describeVariant({ groupId: '*' })).toBe('with groupId');
    expect(describeVariant({ deviceId: null, endpointId: '*' })).toBe('without deviceId with endpointId');
  });
});
