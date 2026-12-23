// The only OpenHeard D1 queries in the connector. Intentionally do not query
// comments (even public ones), authors, attachments, activities or API tables.
// D1 queries outside the Sessions API are served from the primary.
const APPROVAL_LIMIT = 50;
const HEX = /^[a-f0-9]{64}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WORKSPACE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const encoder = new TextEncoder();
/** @typedef {{ id: number, slug: string, title: string, excerpt: string | null, head: string }} HelpRow */
/** @typedef {{ id: number, board: string, title: string, body: string, status: string, voteCount: number, createdAt: number }} FeedbackRow */
export const postId = n => Number.isSafeInteger(n) && n > 0;
export const revisionHash = x => typeof x === 'string' && x.length === 64 && HEX.test(x);
export const workspaceId = x => typeof x === 'string' && WORKSPACE.test(x);
const text = (s, min, max) => typeof s === 'string' && s.length >= min && s.length <= max && s.isWellFormed() && !s.includes('\0');

const FEEDBACK = `SELECT p.id, p.board_id AS board, p.title, p.body, s.kind AS status,
                         p.vote_count AS voteCount, p.created_at AS createdAt
  FROM post p
  JOIN workspace w ON w.id = p.workspace_id
  JOIN board b ON b.id = p.board_id AND b.workspace_id = p.workspace_id
  JOIN status s ON s.key = p.status AND s.workspace_id = p.workspace_id
  WHERE p.workspace_id = ? AND p.id IN (SELECT value FROM json_each(?))
    AND p.merged_into_id IS NULL
    AND s.kind IN ('open', 'review', 'planned', 'progress', 'done', 'closed')
    AND (w.require_approval = 0 OR s.kind <> 'review')
    AND length(p.title) BETWEEN 1 AND 140 AND length(p.body) <= 5000
    AND instr(p.title, char(0)) = 0 AND instr(p.body, char(0)) = 0
  ORDER BY p.created_at DESC, p.id DESC`;

const HELP = `SELECT h.id, h.slug, h.title, h.excerpt, substr(h.body, 1, 600) AS head
  FROM help_article h JOIN workspace w ON w.id = h.workspace_id
  WHERE h.workspace_id = ? AND h.id IN (SELECT value FROM json_each(?))
    AND h.status = 'published'
    AND length(h.slug) BETWEEN 1 AND 80 AND length(h.title) BETWEEN 1 AND 140
    AND (h.excerpt IS NULL OR length(h.excerpt) <= 240)
  ORDER BY h.position, h.title, h.id`;

function approvals(raw) {
  if (typeof raw !== 'string' || raw.length > 5000) throw new Error('Missing approvals');
  const value = JSON.parse(raw);
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) throw new Error('Invalid approvals');
  const entries = Object.entries(value);
  if (entries.length > APPROVAL_LIMIT || entries.some(([k, v]) => !postId(Number(k)) || String(Number(k)) !== k || !revisionHash(v))) {
    throw new Error('Invalid approvals');
  }
  return new Map(entries.map(([id, hash]) => [Number(id), hash]));
}

async function digest(fields) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(fields)));
  return [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
}

/**
 * @template {{ id: number }} Row
 * @template Item
 * @param {D1Database} db
 * @param {string} workspace
 * @param {string} sql
 * @param {string} raw
 * @param {(row: Row, workspace: string) => readonly [ReadonlyArray<string|number>, Item] | null} project
 * @param {number[]} [filterIds]
 */
async function reviewed(db, workspace, sql, raw, project, filterIds) {
  if (!db || typeof db.prepare !== 'function' || !workspaceId(workspace)) throw new Error('Missing public binding');
  const allowed = approvals(raw);
  const ids = filterIds ? filterIds.filter(id => allowed.has(id)) : [...allowed.keys()];
  if (!ids.length) return [];
  /** @type {D1Result<Row>} */
  const { success, results } = await db.prepare(sql).bind(workspace, JSON.stringify(ids)).all();
  if (!success || !Array.isArray(results) || results.length > ids.length) throw new Error('Public read failed');
  return (await Promise.all(results.map(async row => {
    const projection = project(row, workspace);
    if (!projection) return null;
    const [fields, item] = projection;
    const hash = await digest(fields);
    return hash === allowed.get(row.id) ? { item, hash } : null;
  }))).filter(row => row !== null);
}

// Same fallback excerpt as apps/web/src/lib/help.ts + help-db.ts: first
// 600 Unicode code points of body, stripped to plain text, 140 JS characters.
function summary(md) {
  const prose = md.replace(/^\s{0,3}#{1,6}\s.*$/gm, '')
    .replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_`~]/g, '').replace(/\s+/g, ' ').trim();
  if (prose.length <= 140) return prose;
  const cut = prose.slice(0, 140);
  const space = cut.lastIndexOf(' ');
  return cut.slice(0, space > 84 ? space : 140).replace(/[,.;:]$/, '') + '…';
}

const STOP = new Set('a am an and are as at be but by can could do does doing for from get has have how if in into is it its me my no not of off on or our out own so the then there this that to us we what when where which who why will with would you your add feature request please'.split(' '));
const normalize = s => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
const words = s => normalize(s).match(/[\p{L}\p{N}]+/gu) ?? [];
const significant = tokens => [...new Set(tokens.filter(w => w.length >= 2 && !STOP.has(w)))];

export async function searchHelp(env, principal, workspace, q, limit) {
  const tokens = words(q);
  const useful = significant(tokens).slice(0, 6);
  if (!useful.length && tokens.length) useful.push(tokens.sort((a, b) => b.length - a.length)[0]);
  /** @param {HelpRow} row @param {string} ws */
  const project = (row, ws) => {
    const { id, slug, title } = row;
    const excerpt = row.excerpt || summary(row.head);
    if (!postId(id) || !text(slug, 1, 80) || !SLUG.test(slug) || !text(title, 1, 140) || !text(excerpt, 0, 240)) return null;
    return /** @type {const} */ ([[ws, id, slug, title, excerpt], { id, slug, title, excerpt }]);
  };
  const articles = await reviewed(env.PUBLIC_DB, workspace, HELP, env[`${principal}_APPROVED_ARTICLES`], project);
  return articles.map(({ item }) => {
    const title = normalize(item.title), excerpt = normalize(item.excerpt);
    return { item, score: useful.reduce((n, w) => n + (title.includes(w) ? 3 : 0) + (excerpt.includes(w) ? 2 : 0), 0) };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.item);
}

export async function feedback(env, principal, workspace, ids) {
  /** @param {FeedbackRow} row @param {string} ws */
  const project = (row, ws) => {
    const { id, board, title, body, status, voteCount, createdAt } = row;
    if (!postId(id) || !text(board, 1, 128) || !text(title, 1, 140) || !text(body, 0, 5000) ||
      !Number.isSafeInteger(voteCount) || voteCount < 0 || !Number.isSafeInteger(createdAt) || createdAt < 0) return null;
    return /** @type {const} */ ([[ws, id, board, title, body, status], { id, title, body, status, voteCount, createdAt }]);
  };
  const rows = await reviewed(env.PUBLIC_DB, workspace, FEEDBACK, env[`${principal}_APPROVED_FEEDBACK`], project, ids);
  return rows.map(({ item, hash }) => ({ ...item, revision: hash }));
}

export function triage(posts, q, limit) {
  const term = normalize(q);
  return posts.filter(post => !term || normalize(`${post.title}\n${post.body}`).includes(term)).slice(0, limit);
}

// A deterministic, bounded title heuristic. This is not a merge or judgement
// that two reports are equivalent. Never use unreviewed candidates as signals.
export function duplicates(posts, targetId, limit) {
  const target = posts.find(p => p.id === targetId);
  if (!target) return [];
  const canonical = words(target.title).join(' ');
  const base = new Set(significant(words(target.title)));
  const suggestions = [];
  for (const { id, title, voteCount } of posts) {
    if (id === targetId) continue;
    const tokens = words(title);
    const comparable = significant(tokens);
    const shared = comparable.filter(w => base.has(w));
    const score = canonical && canonical === tokens.join(' ') ? 100 :
      shared.length >= 2 ? Math.round(200 * shared.length / (base.size + comparable.length)) : 0;
    if (score >= 40) suggestions.push({ id, title, score, voteCount });
  }
  return suggestions.sort((a, b) => b.score - a.score || b.voteCount - a.voteCount || a.id - b.id)
    .slice(0, limit).map(({ id, title, score }) => ({ id, title, score }));
}
