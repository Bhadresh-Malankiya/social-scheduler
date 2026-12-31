// The private data repo is the database: posts/ (waiting), done/ (finished), accounts.json, settings.json, state.json.
// Every write is one commit on top of the exact version that was read, so two writers can never overwrite each other.
import fs from 'node:fs';
import path from 'node:path';
import { ApiError, call, sleep } from './http.mjs';

const API = () => process.env.SCHEDULER_TEST_GITHUB || 'https://api.github.com';
const UPLOADS = () => process.env.SCHEDULER_TEST_GITHUB || 'https://uploads.github.com';
const TAG = 'media';
const enc = p => p.split('/').map(encodeURIComponent).join('/');

export class Conflict extends Error {}

export class GitHub {
  constructor(token, repo) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('The repo name should look like owner/name.');
    this.token = token; this.repo = repo; this.cache = new Map();
  }
  api(p, { method = 'GET', body, headers = {}, ...rest } = {}) {
    return call((p.startsWith('http') ? '' : API()) + p, {
      method, secrets: [this.token], body: body && !(body instanceof Blob) ? JSON.stringify(body) : body, ...rest,
      headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'social-scheduler', ...headers }
    });
  }
  r(p, o) { return this.api(`/repos/${this.repo}${p}`, o); }

  // --- files ---
  async head() {
    const commit = (await this.r('/git/ref/heads/main')).object.sha;
    const tree = (await this.r(`/git/commits/${commit}`)).tree.sha;
    return { commit, tree };
  }
  async files(head) {
    const h = head || await this.head();
    const t = await this.r(`/git/trees/${h.tree}?recursive=1`);
    if (t.truncated) throw new Error('The data repo has too many files to list. Delete old months in done/.');
    return new Map(t.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
  }
  async blob(sha) {
    if (this.cache.has(sha)) return structuredClone(this.cache.get(sha));
    const b = await this.r(`/git/blobs/${sha}`);
    const j = JSON.parse(Buffer.from(b.content, 'base64').toString('utf8'));
    this.cache.set(sha, j); return structuredClone(j);
  }
  async json(file, fallback, files) {
    const sha = (files || await this.files()).get(file);
    return sha ? this.blob(sha) : structuredClone(fallback);
  }
  // change(files, read) returns {path: object | null}; null deletes. It runs again if someone else wrote in between.
  async commit(message, change) {
    for (let i = 0; ; i++) {
      const head = await this.head(), files = await this.files(head);
      const changes = await change(files, p => files.has(p) ? this.blob(files.get(p)) : null);
      const list = Object.entries(changes || {}).filter(([p, v]) => v !== null || files.has(p));
      if (!list.length) return;
      const tree = await this.r('/git/trees', { method: 'POST', body: { base_tree: head.tree, tree: list.map(([p, v]) => ({ path: p, mode: '100644', type: 'blob', ...(v === null ? { sha: null } : { content: JSON.stringify(v, null, 2) + '\n' }) })) } });
      const c = await this.r('/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [head.commit] } });
      try { await this.r('/git/refs/heads/main', { method: 'PATCH', body: { sha: c.sha, force: false } }); return; }
      catch (e) {
        if (i >= 8) throw e;
        if (e.status && ![409, 422].includes(e.status) && e.status < 500) throw e;
        // No answer: the write may have worked. Only our own commit sitting in the history settles that.
        await sleep(process.env.SCHEDULER_TEST_FAST ? 5 : 500 * (i + 1));
        const now = await this.r('/git/ref/heads/main').catch(() => null);
        if (now?.object.sha === c.sha) return;
      }
    }
  }

  // --- media, kept as files of one release in the private repo ---
  async release() {
    if (this.rel) return this.rel;
    try { this.rel = await this.r(`/releases/tags/${TAG}`); }
    catch (e) {
      if (e.status !== 404) throw e;
      this.rel = await this.r('/releases', { method: 'POST', body: { tag_name: TAG, name: 'Media', body: 'Videos, pictures and songs of your posts. Private, like this repo.' } });
    }
    return this.rel;
  }
  async upload(file, name, type) {
    const rel = await this.release(), blob = await fs.openAsBlob(file, { type });
    const a = await this.api(`${UPLOADS()}/repos/${this.repo}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob, headers: { 'Content-Type': type } });
    return { asset: a.id, name: a.name, size: a.size };
  }
  // A private file's download address. GitHub signs it for a short time, so nothing has to be made public.
  async link(asset) {
    const r = await this.r(`/releases/assets/${asset}`, { raw: true, redirect: 'manual', headers: { Accept: 'application/octet-stream' } });
    const to = r.headers.get('location'); await r.body?.cancel();
    if (!to) throw new ApiError(r.status === 404 ? 'The media file is gone from the data repo.' : `GitHub gave no link for the media file (${r.status}).`, { status: r.status, retry: r.status !== 404 });
    return to;
  }
  async download(asset, to) { return download(await this.link(asset), to); }
  async removeAsset(asset) { const r = await this.r(`/releases/assets/${asset}`, { method: 'DELETE', raw: true }); await r.body?.cancel(); }
}

export async function download(url, to) {
  const r = await call(url, { raw: true });
  if (!r.ok) throw new ApiError(`Could not download the media (${r.status} from ${new URL(url).host}).`, { status: r.status });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const { Readable } = await import('node:stream'); const { pipeline } = await import('node:stream/promises');
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(to));
  return to;
}
export { enc };
