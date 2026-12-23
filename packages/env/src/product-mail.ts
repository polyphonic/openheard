// The website never gets AWS credentials or a general-purpose sending API.
const origin = "https://support.chainpasswords.com";

type MailBindings = {
  BETTER_AUTH_URL?: string;
  SUPPORT_STAGE?: string;
  SUPPORT_MAIL_ENABLED?: string;
  SUPPORT_SES?: { fetch(request: Request): Promise<Response> };
};

type Mail = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };
export type MailResult = { ok: true } | { ok: false; code: string };

export function mailReady(env: MailBindings) {
  return env.SUPPORT_STAGE === "production" && env.BETTER_AUTH_URL === origin &&
    env.SUPPORT_MAIL_ENABLED === "true" && typeof env.SUPPORT_SES?.fetch === "function";
}

function validHeaders(h: Mail["headers"]) {
  if (h === undefined) return true;
  if (!h || Object.keys(h).length !== 2 || h["List-Unsubscribe-Post"] !== "List-Unsubscribe=One-Click") return false;
  const value = h["List-Unsubscribe"];
  return typeof value === "string" && value.length <= 2048 &&
    /^<https:\/\/support\.chainpasswords\.com\/api\/unsubscribe\?t=[A-Za-z0-9._~-]+>$/.test(value);
}

export async function deliverProductMail(env: MailBindings, mail: Mail): Promise<MailResult> {
  const relay = env.SUPPORT_SES;
  if (!mailReady(env) || !relay) return { ok: false, code: "E_MAIL_DISABLED" };
  const { to, subject, text, html, headers } = mail;
  if (typeof to !== "string" || to.length > 254 || !/^[^\s,;<>@\x00-\x1f\x7f]+@[^\s,;<>@\x00-\x1f\x7f]+\.[^\s,;<>@\x00-\x1f\x7f]+$/.test(to) ||
      typeof subject !== "string" || !subject.trim() || subject.length > 256 || /[\x00-\x1f\x7f]/.test(subject) ||
      typeof html !== "string" || !html || typeof text !== "string" || !text || !validHeaders(headers)) {
    return { ok: false, code: "E_MAIL_INVALID" };
  }
  try {
    const response = await relay.fetch(new Request("https://ses.internal/v1/support", {
      method: "POST", redirect: "manual", headers: { "content-type": "application/json" },
      body: JSON.stringify({ to, subject, html, text, headers }),
    }));
    if (response.status === 204) return { ok: true };
    // Only a definitive pre-send throttle is retryable. Never log response bodies.
    if (response.status === 429) return { ok: false, code: "E_RATE_LIMIT_EXCEEDED" };
    return { ok: false, code: "E_MAIL_REJECTED" };
  } catch {
    return { ok: false, code: "E_MAIL_UNCONFIRMED" };
  }
}
