// One small wrapper around fetch. Errors never carry a token.
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export class ApiError extends Error {
  constructor(message, { status, code, auth = false, retry = true } = {}) {
    super(message);
    this.status = status; this.code = code;
    this.auth = auth;   // the login is no longer valid
    this.retry = retry; // trying again later may help
  }
}

export function scrub(text, secrets = []) {
  let s = String(text ?? '');
  for (const x of secrets) if (x && x.length > 7) s = s.replaceAll(x, '[hidden]');
  return s.replace(/(access_token|client_secret|refresh_token|upload_id|sig|jwt)=[^&\s"']+/gi, '$1=[hidden]').slice(0, 600);
}

export const form = o => new URLSearchParams(
  Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]));

export async function call(url, { method = 'GET', headers = {}, body, raw = false, redirect, timeout = 20 * 60_000, secrets = [] } = {}) {
  let r;
  try { r = await fetch(url, { method, headers, body, redirect, signal: AbortSignal.timeout(timeout), ...(body?.getReader ? { duplex: 'half' } : {}) }); }
  catch (e) { throw new ApiError(scrub(`No answer from ${new URL(url).host}: ${e.cause?.code || e.message}`, secrets), { status: 0 }); }
  if (raw) return r;
  const text = await r.text();
  let j; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text.slice(0, 300) }; }
  if (!r.ok || j.error || j.success === false) {
    const e = typeof j.error === 'object' ? j.error : {};
    const message = e.error_user_msg || e.message || j.error_description || (typeof j.error === 'string' && j.error) || j.debug_info?.message || j.message || j.raw || `HTTP ${r.status}`;
    throw new ApiError(scrub(message, secrets), { status: r.status, code: e.code ?? j.error });
  }
  return j;
}
