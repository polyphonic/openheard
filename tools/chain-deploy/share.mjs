import { Resvg, initWasm } from "./resvg.mjs";
import wasm from "./resvg.wasm";
import font from "./geist.ttf";
import mark from "./mark.svg";

let ready;
const escape = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const kinds = { bugs: "Issue", features: "Feature request", questions: "Question" };

// Wrap by approximate em widths. Bound long unbroken strings as well as prose.
function lines(title) {
  const text = Array.from(title.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim()).slice(0, 240);
  const rows = [];
  while (text.length && rows.length < 3) {
    let end = 0, space = 0, width = 0;
    for (const ch of text) {
      width += /[ilI .,'!:;|]/.test(ch) ? 0.32 : /[a-z0-9]/.test(ch) && !/[mw]/.test(ch) ? 0.59 : 1;
      if (width > 16) break;
      if (ch === " ") space = end;
      end++;
    }
    if (end < text.length && space > end / 2) end = space + 1;
    const row = text.splice(0, end).join("").trim();
    rows.push(rows.length === 2 && text.length ? row.slice(0, -1) + "…" : row);
  }
  return rows;
}

function render(post) {
  const label = post ? `${kinds[post.board]}  #${post.id}` : "Help center";
  const title = post ? post.title : "Chain Support";
  const detail = post ? `${post.votes} ${post.votes === 1 ? "vote" : "votes"}  ·  ${post.comments} ${post.comments === 1 ? "comment" : "comments"}` : "Guides, feedback and release notes";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="Geist" fill="#fafaf9">
    <rect width="1200" height="630" fill="#0e1013"/>
    <rect width="1200" height="8" fill="#c3a05d"/>
    ${mark.replace("<svg ", '<svg x="72" y="63" width="62" height="62" ')}
    <text x="156" y="106" font-size="36">Chain Support</text>
    <text x="1128" y="104" text-anchor="end" font-size="27" fill="#c6c8cf">support.chainpasswords.com</text>
    <text x="72" y="218" fill="#e9c882" font-size="32">${escape(label)}</text>
    ${lines(title).map((line, i) => `<text x="70" y="${303 + i * 72}" font-size="62" font-weight="600">${escape(line)}</text>`).join("")}
    <path d="M72 505H1128" stroke="#414349" stroke-width="2"/>
    <circle cx="83" cy="561" r="10" fill="#d5b36f"/>
    <text x="108" y="571" font-size="29">${escape(post?.label ?? "Chain")}</text>
    <text x="1128" y="571" text-anchor="end" fill="#c6c8cf" font-size="28">${escape(detail)}</text>
  </svg>`;
  const renderer = new Resvg(svg, { font: { fontBuffers: [new Uint8Array(font)], defaultFontFamily: "Geist" } });
  try {
    const image = renderer.render();
    try { return image.asPng(); } finally { image.free(); }
  } finally { renderer.free(); }
}

export async function shareImage(request, db, path) {
  const missing = () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  const id = /^\/og\/p\/([1-9]\d{0,14})\.png$/.exec(path)?.[1];
  if (!id && path !== "/og/support.png") return missing();
  // Never inherit the viewer's session, read private reports or trust URL text.
  // Require a known public status and board in this workspace on every request.
  const post = id && await db.prepare(`SELECT p.id, p.board_id AS board, p.title, s.label,
      p.vote_count AS votes, p.comment_count AS comments FROM post p
    JOIN status s ON s.workspace_id=p.workspace_id AND s.key=p.status
    JOIN board b ON b.workspace_id=p.workspace_id AND b.id=p.board_id
    WHERE p.workspace_id='default' AND p.id=? AND b.id IN ('features','bugs','questions')
      AND s.kind IN ('open','planned','progress','done','closed')`).bind(Number(id)).first();
  if (id && !post) return missing();
  const headers = { "content-type": "image/png", "x-content-type-options": "nosniff",
    "cache-control": id ? "no-store" : "public, max-age=3600" };
  if (request.method === "HEAD") return new Response(null, { headers });
  await (ready ??= initWasm(wasm));
  return new Response(render(post), { headers });
}
