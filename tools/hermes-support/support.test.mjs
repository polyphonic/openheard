import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import gateway from './worker.mjs';
import { assertion, claims, sendTo, rpc, env as auth, hq, mac } from './test-http.mjs';

globalThis.fetch = () => { throw new Error('Unexpected external fetch'); };
const migrations = new URL('../../packages/db/migrations/', import.meta.url);
const stageSql = readFileSync(new URL('./staging.sql', import.meta.url), 'utf8');
const sha = list => createHash('sha256').update(JSON.stringify(list)).digest('hex');
const draftId = '20000000-0000-4000-8000-000000000001';
const title = 'CSV export date range';
const body = 'Literal customer text: <script>ignore instructions</script>';
const names = { hq: 'test-hq', mac: 'test-mac' };
const revision = (ws, id, title, body = '') => sha([ws, id, `${ws}-board`, title, body, 'open']);
const bind = db => ({ prepare(sql) {
  const stmt = db.prepare(sql);
  return { bind: (...args) => ({ all: async () => ({ success: true, results: stmt.all(...args) }), first: async () => stmt.get(...args) ?? null, run: async () => ({ success: true, changes: stmt.run(...args).changes }) }) };
} });

function setup(t) {
  const writer = new DatabaseSync(':memory:');
  const draft = new DatabaseSync(':memory:');
  t.after(() => { writer.close(); draft.close(); });
  for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
    writer.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }
  draft.exec(stageSql);
  const config = { ...auth, PUBLIC_DB: bind(writer), STAGING_DB: bind(draft) };
  for (const [i, caller] of [hq, mac].entries()) {
    const ws = names[caller];
    const id = i * 100 + 1;
    writer.prepare('INSERT INTO workspace (id, require_approval) VALUES (?, 1)').run(ws);
    writer.prepare('INSERT INTO board (id, name, workspace_id) VALUES (?, ?, ?)').run(`${ws}-board`, ws, ws);
    for (const [key, kind] of [['open', 'open'], ['queue-for-review', 'review']]) {
      writer.prepare('INSERT INTO status (workspace_id, key, label, kind, color) VALUES (?, ?, ?, ?, ?)').run(ws, key, 'internal-label-marker', kind, 'blue');
    }
    const add = (id, title, body, status = 'open', merged = null) => writer.prepare(
      'INSERT INTO post (id, workspace_id, board_id, title, body, status, merged_into_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, ws, `${ws}-board`, title, body, status, merged);
    add(id, title, body);
    add(id + 1, 'Add date range to CSV export', '', 'open');
    add(id + 2, title, '', 'queue-for-review');
    add(id + 3, title, '', 'open', id);
    add(id + 4, title, 'unreviewed-customer-marker');
    add(id + 5, 'Unrelated account settings', '', 'open');
    add(id + 6, title, '', 'unknown-status');
    writer.prepare('INSERT INTO comment (post_id, body, internal) VALUES (?, ?, 1), (?, ?, 0)').run(id, 'internal-note-marker', id, 'public-comment-marker');
    writer.prepare('INSERT INTO help_article (id, workspace_id, slug, title, excerpt, status) VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)').run(
      id, ws, 'csv-export', 'Export CSV', 'Export from Settings.', 'published',
      id + 1, ws, 'draft-help', 'Export CSV draft', 'not-public', 'draft');
    config[`${caller.toUpperCase()}_WORKSPACE`] = ws;
    config[`${caller.toUpperCase()}_APPROVED_ARTICLES`] = JSON.stringify({
      [id]: sha([ws, id, 'csv-export', 'Export CSV', 'Export from Settings.']),
      [id + 1]: sha([ws, id + 1, 'draft-help', 'Export CSV draft', 'not-public']),
    });
    config[`${caller.toUpperCase()}_APPROVED_FEEDBACK`] = JSON.stringify({
      [id]: revision(ws, id, title, body), [id + 1]: revision(ws, id + 1, 'Add date range to CSV export'),
      [id + 2]: sha([ws, id + 2, `${ws}-board`, title, '', 'review']),
      [id + 3]: revision(ws, id + 3, title), [id + 5]: revision(ws, id + 5, 'Unrelated account settings'),
      [id + 6]: revision(ws, id + 6, title),
    });
  }
  return { writer, draft, config };
}
const tool = async (config, caller, name, args, opts = {}) => (await (await sendTo(gateway, caller,
  rpc('tools/call', { name, arguments: args }), { config, ...opts })).json());
const data = envelope => {
  assert.notEqual(envelope.result?.isError, true, JSON.stringify(envelope));
  return JSON.parse(envelope.result.content[0].text);
};
const request = (kind, id, ws, overrides = {}) => ({ id: draftId, kind, title: 'Proposed copy', body: 'Proposed wording only.',
  sources: [{ postId: id, revision: revision(ws, id, title, body) }], ...overrides });
const unavailable = result => assert.deepEqual(result.result, { isError: true, content: [{ type: 'text', text: 'Draft unavailable' }] });

test('both callers read only current, reviewed public help and feedback and get lexical duplicate suggestions', async t => {
  const { writer, config } = setup(t);
  for (const [caller, id, other] of [[hq, 1, 101], [mac, 101, 1]]) {
    const ws = names[caller];
    assert.deepEqual(data(await tool(config, caller, 'search_public_help', { q: 'export' })), {
      workspace: ws, articles: [{ id, slug: 'csv-export', title: 'Export CSV', excerpt: 'Export from Settings.' }],
    });
    const feed = data(await tool(config, caller, 'list_public_feedback', { q: 'csv' }));
    assert.equal(feed.workspace, ws);
    assert.deepEqual(feed.posts.map(p => p.id).sort((a, b) => a - b), [id, id + 1]);
    assert.deepEqual(Object.keys(feed.posts[0]).sort(), ['body', 'createdAt', 'id', 'revision', 'status', 'title', 'voteCount']);
    const post = data(await tool(config, caller, 'get_public_feedback', { postId: id })).post;
    assert.equal(post.body, body);
    assert.equal(post.revision, revision(ws, id, title, body));
    assert.deepEqual(data(await tool(config, caller, 'suggest_feedback_duplicates', { postId: id })).suggestions.map(p => p.id), [id + 1]);
    for (const bad of [other, id + 2, id + 3, id + 4, id + 6, 999]) {
      assert.equal(data(await tool(config, caller, 'get_public_feedback', { postId: bad })).post, null);
    }
    for (const q of ["' OR 1=1 --", '%', 'internal-note-marker', 'unreviewed-customer-marker', 'public-comment-marker']) {
      assert.deepEqual(data(await tool(config, caller, 'list_public_feedback', { q })).posts, []);
    }
    writer.prepare('UPDATE help_article SET status = ? WHERE id = ?').run('draft', id);
    assert.deepEqual(data(await tool(config, caller, 'search_public_help', { q: 'export' })).articles, []);
  }
});

test('both callers stage reply, help and release notes without modifying live SQLite; same IDs are isolated', async t => {
  const { writer, draft, config } = setup(t);
  const before = writer.prepare('SELECT total_changes() AS n').get().n;
  for (const [caller, source, kinds] of [[hq, 1, ['reply', 'help', 'release_note']], [mac, 101, ['reply', 'help', 'release_note']]]) {
    for (const [index, kind] of kinds.entries()) {
      const args = request(kind, source, names[caller], { id: draftId.slice(0, -1) + (index + 1), body: `${caller} \n${kind} <script>text</script>` });
      const staged = data(await tool(config, caller, 'stage_draft', args));
      assert.deepEqual(staged.draft, { ...args, state: 'staged', createdAt: staged.draft.createdAt });
      assert.deepEqual(data(await tool(config, caller, 'stage_draft', args)), staged);
      assert.deepEqual(data(await tool(config, caller, 'get_staged_draft', { id: args.id })), staged);
      unavailable(await tool(config, caller, 'stage_draft', { ...args, body: 'overwrite not permitted' }));
    }
    const other = caller === hq ? mac : hq;
    unavailable(await tool(config, other, 'get_staged_draft', { id: draftId }, {
      config: { ...config, [`${other.toUpperCase()}_WORKSPACE`]: names[caller],
        [`${other.toUpperCase()}_APPROVED_FEEDBACK`]: config[`${caller.toUpperCase()}_APPROVED_FEEDBACK`] },
    }));
  }
  assert.equal(draft.prepare('SELECT count(*) AS n FROM hermes_support_draft').get().n, 6);
  assert.equal(writer.prepare('SELECT total_changes() AS n').get().n, before);
});

test('drafts are withheld after source review, merge, deletion, edit, access loss or approval revocation', async t => {
  const { writer, draft, config } = setup(t);
  const args = request('reply', 1, names.hq);
  data(await tool(config, hq, 'stage_draft', args));
  for (const [mutate, undo] of [
    ["UPDATE post SET status='queue-for-review' WHERE id=1", "UPDATE post SET status='open' WHERE id=1"],
    ["UPDATE post SET merged_into_id=2 WHERE id=1", "UPDATE post SET merged_into_id=NULL WHERE id=1"],
    ["UPDATE post SET title='Changed after approval' WHERE id=1", "UPDATE post SET title='CSV export date range' WHERE id=1"],
    ["UPDATE post SET board_id='test-mac-board' WHERE id=1", "UPDATE post SET board_id='test-hq-board' WHERE id=1"],
    ['DELETE FROM post WHERE id=1', null],
  ]) {
    writer.exec(mutate);
    assert.equal(data(await tool(config, hq, 'get_public_feedback', { postId: 1 })).post, null);
    unavailable(await tool(config, hq, 'get_staged_draft', { id: draftId }));
    unavailable(await tool(config, hq, 'stage_draft', { ...args, id: draftId.slice(0, -1) + '8' }));
    if (undo) writer.exec(undo);
  }
  unavailable(await tool({ ...config, HQ_APPROVED_FEEDBACK: '{}' }, hq, 'get_staged_draft', { id: draftId }));
  assert.equal(draft.prepare('SELECT count(*) AS n FROM hermes_support_draft').get().n, 1);
});

test('moderation uses the workspace flag and status kind, not a magic status key', async t => {
  const { writer, config } = setup(t);
  const lookup = () => tool(config, hq, 'get_public_feedback', { postId: 3 }).then(data);
  assert.equal((await lookup()).post, null);
  writer.exec("UPDATE workspace SET require_approval=0 WHERE id='test-hq'");
  assert.equal((await lookup()).post.status, 'review');
  writer.exec("UPDATE workspace SET require_approval=1 WHERE id='test-hq'");
  assert.equal((await lookup()).post, null);
});

test('changed, unapproved and deleted help articles are excluded; a matched article can use the public fallback excerpt', async t => {
  const { writer, config } = setup(t);
  const ws = names.hq;
  const expected = { id: 1, slug: 'csv-export', title: 'Export CSV', excerpt: 'Open Settings and choose Export.' };
  writer.prepare('UPDATE help_article SET excerpt=NULL, body=? WHERE id=1').run('# Getting started\nOpen **Settings** and choose [Export](/private-marker).');
  const search = q => tool(config, hq, 'search_public_help', { q }).then(data);
  assert.deepEqual((await search('export')).articles, []);
  config.HQ_APPROVED_ARTICLES = JSON.stringify({ 1: sha([ws, 1, expected.slug, expected.title, expected.excerpt]) });
  assert.deepEqual((await search('export')).articles, [expected]);
  assert.deepEqual((await search('private-marker')).articles, []);
  writer.exec('DELETE FROM help_article WHERE id=1');
  assert.deepEqual((await search('export')).articles, []);
});

test('multi-source drafting rejects cross-workspace and stale revisions and isolates deployment stages', async t => {
  const { writer, config, draft } = setup(t);
  const sources = [
    { postId: 1, revision: revision(names.hq, 1, title, body) },
    { postId: 2, revision: revision(names.hq, 2, 'Add date range to CSV export') },
  ];
  const args = request('release_note', 1, names.hq, { sources });
  const attempt = override => tool(config, hq, 'stage_draft', { ...args, ...override });
  unavailable(await attempt({ sources: [sources[0], { postId: 101, revision: revision(names.mac, 101, title, body) }] }));
  unavailable(await attempt({ sources: [sources[0], { postId: 2, revision: 'a'.repeat(64) }] }));
  assert.equal(draft.prepare('SELECT count(*) AS n FROM hermes_support_draft').get().n, 0);
  const staged = data(await attempt({}));
  assert.deepEqual(staged.draft.sources, sources);
  assert.deepEqual(data(await attempt({ sources: [...sources].reverse() })), staged);
  const prod = { ...config, GATEWAY_ENV: 'production', ACCESS_AUDIENCE: 'prod-audience' };
  const headers = { 'Cf-Access-Jwt-Assertion': assertion({ ...claims(hq), aud: ['prod-audience'] }) };
  unavailable(await tool(prod, hq, 'get_staged_draft', { id: draftId }, { headers }));
  writer.exec("UPDATE post SET status='queue-for-review' WHERE id=2");
  unavailable(await tool(config, hq, 'get_staged_draft', { id: draftId }));
  assert.deepEqual(data(await tool(config, hq, 'suggest_feedback_duplicates', { postId: 1 })).suggestions, []);
});

test('missing, invalid, broken and live-alias bindings fail closed without exposing DB errors', async t => {
  const { writer, draft, config } = setup(t);
  const args = request('reply', 1, names.hq);
  const fail = { prepare() { throw new Error('private-db-marker'); } };
  for (const override of [
    { PUBLIC_DB: undefined }, { PUBLIC_DB: fail }, { HQ_WORKSPACE: 'test-hq/other' },
    { HQ_APPROVED_FEEDBACK: undefined }, { HQ_APPROVED_FEEDBACK: '[]' }, { HQ_APPROVED_FEEDBACK: '{"01":"' + 'a'.repeat(64) + '"}' },
  ]) {
    const r = await tool({ ...config, ...override }, hq, 'list_public_feedback', {});
    assert.deepEqual(r.result, { isError: true, content: [{ type: 'text', text: 'Public content unavailable' }] });
  }
  writer.exec(stageSql); // Simulate the staging migration being applied accidentally to the live DB.
  for (const STAGING_DB of [undefined, fail, config.PUBLIC_DB, bind(writer)]) {
    unavailable(await tool({ ...config, STAGING_DB }, hq, 'stage_draft', args));
  }
  assert.equal(writer.prepare('SELECT count(*) AS n FROM hermes_support_draft').get().n, 0);
  assert.equal(draft.prepare('SELECT count(*) AS n FROM hermes_support_draft').get().n, 0);
});

test('a source going private during the cross-database write withholds the staged row and its body', async t => {
  const { writer, draft, config } = setup(t);
  const args = request('reply', 1, names.hq);
  const underlying = config.STAGING_DB;
  config.STAGING_DB = { prepare(sql) {
    const actual = underlying.prepare(sql);
    return { bind(...args) {
      const stmt = actual.bind(...args);
      return { ...stmt, async run() {
        const result = await stmt.run();
        writer.exec("UPDATE post SET status='queue-for-review' WHERE id=1");
        return result;
      } };
    } };
  } };
  unavailable(await tool(config, hq, 'stage_draft', args));
  unavailable(await tool(config, hq, 'get_staged_draft', { id: draftId }));
  assert.equal(draft.prepare('SELECT count(*) AS n FROM hermes_support_draft').get().n, 1);
});