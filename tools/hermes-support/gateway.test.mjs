import assert from 'node:assert/strict';
import { test } from 'node:test';
import gateway from './worker.mjs';
import { assertion, claims, digest, env, origin, protocol, rpc, sendTo, token } from './test-http.mjs';

const send = (caller, body, options) => sendTo(gateway, caller, body, options);
const call = (name, args) => rpc('tools/call', { name, arguments: args });
const search = (args = { q: 'export', limit: 2 }) => call('search_public_help', args);
const draftId = '20000000-0000-4000-8000-000000000001';
const draft = { id: draftId, kind: 'reply', title: 'Draft', body: 'Not sent', sources: [{ postId: 1, revision: '1'.repeat(64) }] };

// If a denial reaches a database or external fetch, flag it even if the
// production code catches the exception and returns a generic tool error.
let io = 0;
const trap = () => { io++; throw new Error('Unexpected I/O'); };
globalThis.fetch = trap;
const forbiddenIO = { ...env, PUBLIC_DB: { prepare: trap }, STAGING_DB: { prepare: trap },
  HQ_APPROVED_FEEDBACK: '{"1":"' + '1'.repeat(64) + '"}', MAC_APPROVED_FEEDBACK: '{"1":"' + '1'.repeat(64) + '"}',
  HQ_APPROVED_ARTICLES: '{"1":"' + '1'.repeat(64) + '"}', MAC_APPROVED_ARTICLES: '{"1":"' + '1'.repeat(64) + '"}' };

for (const caller of ['hq', 'mac']) {
  test(`${caller}: initializes, notifies, pings and advertises only the six restricted tools without touching data`, async () => {
    const config = forbiddenIO;
    const before = io;
    const init = await send(caller, rpc('initialize', { protocolVersion: protocol, capabilities: {}, clientInfo: { name: 'fixture', version: '1' } }, 'init'), { config });
    assert.equal(init.status, 200);
    assert.equal(init.headers.get('mcp-session-id'), null);
    assert.equal(init.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await init.json(), { jsonrpc: '2.0', id: 'init', result: {
      protocolVersion: protocol, capabilities: { tools: {} }, serverInfo: { name: 'restricted-openheard', version: '2.0.0' },
    } });
    const note = await send(caller, { jsonrpc: '2.0', method: 'notifications/initialized' }, { config });
    assert.equal(note.status, 202);
    assert.equal(await note.text(), '');
    const catalog = (await (await send(caller, rpc('tools/list'), { config })).json()).result.tools;
    assert.deepEqual(catalog.map(x => x.name), ['search_public_help', 'list_public_feedback', 'get_public_feedback',
      'suggest_feedback_duplicates', 'stage_draft', 'get_staged_draft']);
    for (const tool of catalog) {
      assert.equal(tool.annotations.readOnlyHint, tool.name !== 'stage_draft');
      assert.equal(tool.annotations.destructiveHint, false);
      assert.equal(tool.inputSchema.additionalProperties, false);
    }
    assert.deepEqual(await (await send(caller, rpc('ping'), { config })).json(), { jsonrpc: '2.0', id: 17, result: {} });
    assert.equal(io, before);
  });

  test(`${caller}: rejects invalid or mismatched caller credentials and alternate ingress before I/O`, async () => {
    const before = io;
    const now = Math.floor(Date.now() / 1000);
    const wrongCaller = caller === 'hq' ? 'mac' : 'hq';
    const signed = changes => assertion({ ...claims(caller), ...changes });
    const config = forbiddenIO;
    for (const auth of [null, 'Bearer', `Bearer ${token[caller].toUpperCase()}`, `Bearer ${'f'.repeat(64)}`]) {
      const res = await send(caller, call('stage_draft', draft), { config, headers: { Authorization: auth, 'x-caller': caller } });
      assert.equal(res.status, 401);
    }
    for (const options of [
      { headers: { Origin: 'https://other.test' } },
      { headers: { 'Cf-Access-Jwt-Assertion': null, 'CF-Access-Client-Id': env[`${caller.toUpperCase()}_ACCESS_CLIENT_ID`] } },
      ...[assertion(claims(wrongCaller)), signed({ exp: now - 1 }), signed({ nbf: now + 60 }),
        signed({ aud: ['other-audience'] }), signed({ iss: 'https://other.cloudflareaccess.com' }),
        signed({ type: 'org' }), signed({ sub: 'human' }), signed({ common_name: undefined }),
        signed({}).replace(/\.[^.]+$/, '.AAAA'), assertion(claims(caller), { alg: 'HS256', kid: 'fixture' }),
        assertion(claims(caller), { alg: 'RS256', kid: 'other' })].map(jwt => ({ headers: { 'Cf-Access-Jwt-Assertion': jwt } })),
      { config: { ...config, ACCESS_JWKS: '{}' } },
      { config: { ...config, MAC_ACCESS_CLIENT_ID: env.HQ_ACCESS_CLIENT_ID } },
      { config: { ...config, [`${caller.toUpperCase()}_ACCESS_CLIENT_ID`]: undefined } },
    ]) assert.equal((await send(caller, call('stage_draft', draft), { config, ...options })).status, 403);
    for (const url of [`${origin}/mcp?workspace=other`, `${origin}/api/mcp`, `${origin}/mcp/`, 'https://wrong.test/mcp']) {
      assert.equal((await send(caller, search(), { config, url })).status, 404);
    }
    for (const method of ['GET', 'DELETE', 'OPTIONS']) {
      const denied = await send(caller, null, { config, method });
      assert.equal(denied.status, 405);
      assert.equal(denied.headers.get('allow'), 'POST');
    }
    assert.equal(io, before);
  });

  test(`${caller}: no generic upstream, private reads or live operations; strict nested draft inputs`, async () => {
    const before = io;
    const config = forbiddenIO;
    for (const m of ['prompts/list', 'resources/list', 'tools/anything', 'tasks/get']) {
      assert.equal((await (await send(caller, rpc(m), { config })).json()).error.code, -32601);
    }
    for (const tool of ['get_post', 'list_posts', 'list_comments', 'list_members', 'list_help', 'get_help_article',
      'list_changelog', 'create_help_article', 'draft_changelog', 'publish_changelog', 'add_comment', 'update_help_article',
      'delete_post', 'merge_posts', 'vote', 'send_reply', 'update_draft', 'delete_draft', 'publish_draft', 'connect_webhook',
      'invite_member', 'create_post', 'list_workspaces', 'apply_branding', 'get_api_key', 'constructor', '__proto__']) {
      assert.equal((await (await send(caller, call(tool, { confirm: true }), { config })).json()).error.code, -32602);
    }
    const invalid = [
      ...['workspace', 'workspaceId', 'url', 'path', 'method', 'include_drafts', 'author_email', 'publish', 'headers']
        .flatMap(k => [search({ q: 'export', [k]: 'rejected' }), call('stage_draft', { ...draft, [k]: 'rejected' })]),
      search({ q: { nested: 'export' } }), search({ q: '   ' }), search({ q: 'x'.repeat(121) }), search({ q: 'a\nb' }),
      search({ q: 'export', limit: 0 }), search({ q: 'export', limit: 11 }), search({ q: 'export', limit: '2' }),
      rpc('tools/call', { ...search().params, task: {} }), rpc('tools/call', { ...search().params, workspace: 'other' }),
      rpc('tools/list', { cursor: 'unexpected' }), call('get_public_feedback', { postId: '1' }),
      call('suggest_feedback_duplicates', { postId: 1.1 }), call('get_staged_draft', { id: draftId, workspace: 'other' }),
      ...[
        { id: 'invalid' }, { kind: 'publish' }, { title: '   ' }, { body: 'x'.repeat(5001) }, { body: '\0not permitted' },
        { sources: [] }, { sources: [{ ...draft.sources[0], workspace: 'other' }] }, { sources: [null] },
        { sources: [{ postId: 1, revision: 'g'.repeat(64) }] }, { sources: [...draft.sources, ...draft.sources] },
        { kind: 'help', sources: [...draft.sources, ...draft.sources] }, { sources: [{ postId: '1', revision: '1'.repeat(64) }] },
      ].map(bad => call('stage_draft', { ...draft, ...bad })),
    ];
    for (const msg of invalid) assert.equal((await (await send(caller, msg, { config })).json()).error.code, -32602);
    const notification = call('stage_draft', draft);
    delete notification.id;
    assert.equal((await send(caller, notification, { config })).status, 202);
    assert.equal((await send(caller, [search(), search()], { config })).status, 400);
    assert.equal(io, before);
  });
}

test('each caller can be rotated or independently revoked without affecting the other', async () => {
  for (const name of ['hq', 'mac']) {
    const other = name === 'hq' ? 'mac' : 'hq';
    const variable = `${name.toUpperCase()}_TOKEN_SHA256`;
    const revoked = { ...env, [variable]: undefined };
    assert.equal((await send(name, rpc('tools/list'), { config: revoked })).status, 401);
    assert.equal((await send(other, rpc('tools/list'), { config: revoked })).status, 200);
    const replacement = 'e'.repeat(64);
    const rotated = { ...env, [variable]: digest(replacement) };
    assert.equal((await send(name, rpc('tools/list'), { config: rotated })).status, 401);
    assert.equal((await send(name, rpc('tools/list'), { config: rotated, headers: { Authorization: `Bearer ${replacement}` } })).status, 200);
    assert.equal((await send(other, rpc('tools/list'), { config: rotated })).status, 200);
  }
  const shared = { ...env, MAC_TOKEN_SHA256: env.HQ_TOKEN_SHA256 };
  assert.equal((await send('hq', rpc('tools/list'), { config: shared })).status, 401);
  assert.equal((await send('mac', rpc('tools/list'), { config: shared })).status, 401);
});

test('production requires its own Access audience; invalid stages never fall back', async () => {
  const production = { ...forbiddenIO, GATEWAY_ENV: 'production', ACCESS_AUDIENCE: 'prod-audience' };
  assert.equal((await send('hq', search(), { config: production })).status, 403);
  const goodAccess = { 'Cf-Access-Jwt-Assertion': assertion({ ...claims('hq'), aud: ['prod-audience'] }) };
  assert.equal((await send('hq', rpc('tools/list'), { config: production, headers: goodAccess })).status, 200);
  for (const stage of ['local', '', undefined]) assert.equal((await send('hq', search(), { config: { ...env, GATEWAY_ENV: stage } })).status, 404);
});

test('protocol disallows oversized or invalid transport and negotiates a supported revision', async () => {
  for (const name of ['hq', 'mac']) {
    assert.equal((await send(name, search(), { headers: { 'Content-Type': 'text/plain' } })).status, 415);
    assert.equal((await send(name, search(), { headers: { Accept: 'text/event-stream, application/json;q=0.0' } })).status, 406);
    assert.equal((await send(name, search(), { headers: { 'MCP-Protocol-Version': 'unsupported' } })).status, 400);
    assert.equal((await send(name, 'x'.repeat(8193), { raw: true })).status, 413);
    const malformed = await send(name, '{', { raw: true });
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json()).error.code, -32700);
    const init = rpc('initialize', { protocolVersion: '1900-01-01', capabilities: {}, clientInfo: { name: 'fixture', version: '1' } });
    const negotiated = await send(name, init, { headers: { 'MCP-Protocol-Version': null } });
    assert.equal((await negotiated.json()).result.protocolVersion, protocol);
    const previous = { 'MCP-Protocol-Version': '2025-03-26' };
    assert.equal((await send(name, rpc('tools/list'), { headers: previous })).status, 200);
    assert.equal((await send(name, rpc('ping'), { headers: { Origin: origin } })).status, 200);
  }
});
