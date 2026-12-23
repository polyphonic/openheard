import { createHash, generateKeyPairSync, sign } from 'node:crypto';

export const origin = 'https://gateway.test';
export const issuer = 'https://team-test.cloudflareaccess.com';
// In-memory fixture identities; these are not usable credentials.
export const token = { hq: 'a'.repeat(64), mac: 'b'.repeat(64) };
export const digest = value => createHash('sha256').update(value).digest('hex');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = x => Buffer.from(JSON.stringify(x)).toString('base64url');
export const hq = 'hq';
export const mac = 'mac';
export const cn = { hq: '1'.repeat(32) + '.access', mac: '2'.repeat(32) + '.access' };
export const claims = (principal = hq) => ({ type: 'app', sub: '', common_name: cn[principal], iss: issuer, aud: ['preview-audience'], exp: Math.floor(Date.now() / 1000) + 60 });
export const assertion = (payload = claims(), header = { alg: 'RS256', kid: 'fixture' }) => {
  const bytes = `${b64(header)}.${b64(payload)}`;
  return `${bytes}.${sign('RSA-SHA256', Buffer.from(bytes), privateKey).toString('base64url')}`;
};
export const protocol = '2025-11-25';
export const env = {
  GATEWAY_ENV: 'preview', GATEWAY_ORIGIN: origin,
  ACCESS_ISSUER: issuer, ACCESS_AUDIENCE: 'preview-audience',
  ACCESS_JWKS: JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256' }] }),
  HQ_TOKEN_SHA256: digest(token.hq), MAC_TOKEN_SHA256: digest(token.mac),
  HQ_ACCESS_CLIENT_ID: cn.hq, MAC_ACCESS_CLIENT_ID: cn.mac,
  HQ_WORKSPACE: 'test-hq', MAC_WORKSPACE: 'test-mac',
};
export const rpc = (method, params, id = 17) => ({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
export function sendTo(gateway, principal, body, { url = `${origin}/mcp`, method = 'POST', headers = {}, config = env, raw = false } = {}) {
  const reqHeaders = new Headers({ Authorization: `Bearer ${token[principal]}`, 'Cf-Access-Jwt-Assertion': assertion(claims(principal)),
    'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': protocol });
  for (const [name, value] of Object.entries(headers)) value === null ? reqHeaders.delete(name) : reqHeaders.set(name, value);
  return gateway.fetch(new Request(url, { method, headers: reqHeaders,
    ...(method === 'POST' ? { body: raw ? body : JSON.stringify(body) } : {}),
  }), config);
}
