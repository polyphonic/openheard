import { feedback, postId, revisionHash } from './public-content.mjs';

const DRAFT_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const KINDS = ['reply', 'help', 'release_note'];
export const draftId = x => typeof x === 'string' && x.length === 36 && DRAFT_ID.test(x);
const draftText = (s, max, multiline) => typeof s === 'string' && s.length <= max && !!s.trim() && s.isWellFormed() &&
  !(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(s);
const validSources = (sources, kind) => Array.isArray(sources) && sources.length >= 1 && sources.length <= (kind === 'reply' ? 1 : 8) &&
  sources.every(s => s && typeof s === 'object' && Object.keys(s).length === 2 && Object.hasOwn(s, 'postId') &&
    Object.hasOwn(s, 'revision') && postId(s.postId) && revisionHash(s.revision)) &&
  new Set(sources.map(s => s.postId)).size === sources.length;
export const validDraft = ({ id, kind, title, body, sources }) => draftId(id) && KINDS.includes(kind) &&
  draftText(title, 140, false) && draftText(body, 5000, true) && validSources(sources, kind);

// Refuse both reads and writes if a mixed/live schema is bound for staging,
// even if someone accidentally applied the staging migration to it.
const PRIVATE_SCHEMA = `NOT EXISTS (SELECT 1 FROM sqlite_master WHERE name IN ('workspace', 'post', 'help_article', 'changelog_entry'))`;
const READ = `SELECT id, kind, title, body, sources, created_at AS createdAt FROM hermes_support_draft
  WHERE stage = ? AND principal = ? AND workspace = ? AND id = ? AND ${PRIVATE_SCHEMA}`;
const INSERT = `INSERT INTO hermes_support_draft (stage, principal, workspace, id, kind, title, body, sources, created_at)
  SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${PRIVATE_SCHEMA}
  ON CONFLICT (stage, principal, workspace, id) DO NOTHING`;
const canonicalSources = sources => sources.map(({ postId, revision }) => ({ postId, revision })).sort((a, b) => a.postId - b.postId);

async function current(env, principal, workspace, sources) {
  const rows = await feedback(env, principal, workspace, sources.map(s => s.postId));
  const byId = new Map(rows.map(p => [p.id, p.revision]));
  return sources.every(s => byId.get(s.postId) === s.revision);
}

/** @returns {D1Database} */
function staging(env) {
  if (!env.STAGING_DB || env.STAGING_DB === env.PUBLIC_DB) throw new Error('Invalid staging binding');
  return env.STAGING_DB;
}

export async function getDraft(env, principal, workspace, id) {
  /** @type {{ id: string, kind: string, title: string, body: string, sources: string, createdAt: number } | null} */
  const row = await staging(env).prepare(READ).bind(env.GATEWAY_ENV, principal, workspace, id).first();
  if (!row) return null;
  const { kind, title, body, createdAt } = row;
  const sources = JSON.parse(row.sources);
  if (!validDraft({ id, kind, title, body, sources }) || !await current(env, principal, workspace, sources)) return null;
  return { id, kind, title, body, sources, createdAt, state: 'staged' };
}

export async function stageDraft(env, principal, workspace, { id, kind, title, body, sources }) {
  const db = staging(env);
  const canonical = canonicalSources(sources);
  if (!await current(env, principal, workspace, canonical)) return null;
  const sourceJson = JSON.stringify(canonical);
  const { success } = await db.prepare(INSERT)
    .bind(env.GATEWAY_ENV, principal, workspace, id, kind, title, body, sourceJson, Date.now()).run();
  if (!success) return null;
  // Same ID and identical payload is safe to retry; conflicting payloads cannot
  // overwrite. Recheck live sources after writing and on every subsequent read.
  const saved = await getDraft(env, principal, workspace, id);
  return saved && saved.kind === kind && saved.title === title && saved.body === body &&
    JSON.stringify(saved.sources) === sourceJson ? saved : null;
}
