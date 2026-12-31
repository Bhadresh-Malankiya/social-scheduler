// The scheduling page. It runs on this computer only: nothing here is reachable from the internet.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { GitHub } from './github.mjs';
import { scrub, form } from './http.mjs';
import { dropSecret, ghToken, git, exec, myRepo, read, ROOT, setSecret, UPSTREAM, write } from './local.mjs';
import { build, doneFor, fileFor, upgrade } from './posts.mjs';
import { platforms } from './platforms/index.mjs';
import * as meta from './platforms/meta.mjs';
import * as youtube from './platforms/youtube.mjs';
import { DEFAULTS } from './run.mjs';

const SITE = path.join(ROOT, 'site'), KEY = randomBytes(24).toString('hex');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const MEDIA = { mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/mp4', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg' };
const WORKFLOW = 'post.yml';
let gh, port, oauth, offer;
const fail = (m, status = 400) => Object.assign(new Error(m), { status });

async function data() {
  const c = read('config.json', {});
  if (!c.dataRepo) throw fail('Finish the setup first.', 409);
  if (gh?.repo !== c.dataRepo) gh = new GitHub(await ghToken(), c.dataRepo);
  return gh;
}
const pageOf = a => a.platform === 'instagram' ? `https://www.instagram.com/${a.name.replace('@', '')}/` : a.platform === 'youtube' ? `https://www.youtube.com/channel/${a.id}` : `https://www.facebook.com/${a.id}`;
const publicAccount = a => ({ key: a.key, link: pageOf(a), platform: a.platform, id: a.id, name: a.name, until: a.until, unsure: a.unsure });
const accounts = () => read('accounts.json', []);

// ---- setup ----
export async function setup() {
  const s = { gh: 'ok', repo: null, dataRepo: null, runner: false, timer: null, accounts: accounts().map(publicAccount), google: read('config.json', {}).google?.clientId || null };
  let token; try { token = await ghToken(); } catch (e) { return { ...s, gh: e.step }; }
  s.repo = await myRepo();
  if (!s.repo) return { ...s, problem: 'This folder is not a copy from GitHub. Follow step 2.' };
  const code = new GitHub(token, s.repo), c = read('config.json', {});
  const info = await code.r('').catch(e => { throw fail(e.status === 404 ? `gh can't see ${s.repo}. Is it signed in to the right GitHub account?` : e.message); });
  s.owner = s.repo.split('/')[0]; s.mine = !!info.permissions?.push; s.publicRepo = !info.private;
  if (c.dataRepo) s.dataRepo = c.dataRepo;
  if (!s.mine) return s;
  const secrets = (await code.r('/actions/secrets?per_page=100').catch(() => ({ secrets: [] }))).secrets.map(x => x.name);
  s.runner = secrets.includes('DATA_TOKEN') && secrets.includes('DATA_REPO');
  if (s.accounts.length && s.dataRepo && !secrets.includes('ACCOUNTS')) { // first start after the version that kept one secret per account
    await saveAll(accounts()); secrets.push('ACCOUNTS'); for (const k of secrets.filter(k => k.startsWith('ACCOUNT_'))) await dropSecret(s.repo, k);
  }
  s.missing = secrets.includes('ACCOUNTS') ? [] : s.accounts.map(a => a.name);
  const w = await code.r(`/actions/workflows/${WORKFLOW}`).catch(() => null);
  const last = w && (await code.r(`/actions/workflows/${WORKFLOW}/runs?per_page=1`).catch(() => null))?.workflow_runs?.[0];
  s.timer = w ? { on: w.state === 'active', state: w.state, last: last?.run_started_at || null, result: last?.conclusion || last?.status || null, link: last?.html_url } : null;
  s.quietDays = Math.floor((Date.now() - Date.parse(info.pushed_at)) / 864e5);
  return s;
}
async function makeData(name) {
  const repo = await myRepo(), token = await ghToken(); if (!repo) throw fail('Step 2 comes first.');
  const owner = repo.split('/')[0], full = `${owner}/${name || 'social-scheduler-data'}`, g = new GitHub(token, full);
  let info = await g.r('').catch(e => { if (e.status === 404) return null; throw e; });
  if (!info) {
    const me = await g.api('/user');
    info = await g.api(me.login.toLowerCase() === owner.toLowerCase() ? '/user/repos' : `/orgs/${owner}/repos`, { method: 'POST', body: { name: full.split('/')[1], private: true, auto_init: true, description: 'Posts waiting for social-scheduler. Keep this private.' } });
    if (info.default_branch !== 'main') throw fail(`Name the main branch of ${full} "main", then press this again.`);
  }
  if (!info.private) throw fail(`${full} is public. It would show your unpublished posts to everyone. Make it private first.`);
  await setSecret(repo, 'DATA_REPO', full);
  write('config.json', { ...read('config.json', {}), dataRepo: full });
  return { dataRepo: full };
}
async function saveRunner(token) {
  token = String(token || '').trim(); const c = read('config.json', {});
  if (!c.dataRepo) throw fail('Make the private repo first.');
  if (!/^github_pat_\w+$/.test(token)) throw fail('This is not a fine-grained token. It should start with github_pat_');
  const g = new GitHub(token, c.dataRepo);
  try { await g.r(''); } catch { throw fail(`This token can't open ${c.dataRepo}. Under "Repository access" choose "Only select repositories" and tick it.`); }
  try { await g.r('/git/blobs', { method: 'POST', body: { content: 'ok', encoding: 'utf-8' } }); } catch { throw fail('This token can read but not write. Set "Contents" to "Read and write".'); }
  await setSecret(await myRepo(), 'DATA_TOKEN', token);
}

// ---- accounts ----
// GitHub gets all logins as one secret, because the timer may only ask for secrets by name.
// It can't be read back, so the private repo keeps the list of keys (no logins): another computer then can't drop accounts by mistake.
async function saveAll(all, gone = []) {
  const g = await data(), have = new Set(all.map(a => a.key)), settings = await g.json('settings.json', {}, await g.files());
  const other = (settings.connected || []).filter(k => !have.has(k) && !gone.includes(k));
  if (other.length) throw fail(`${other.length} account${other.length > 1 ? 's were' : ' was'} connected on another computer. Copy the folder ~/.social-scheduler from there to here first, or they would stop working.`);
  const value = JSON.stringify(all); if (Buffer.byteLength(value) > 47_000) throw fail('GitHub’s secret is full: about 80 accounts fit. Disconnect some first.');
  await setSecret(await myRepo(), 'ACCOUNTS', value); write('accounts.json', all);
  await g.commit('Accounts', async (f, r) => ({ 'settings.json': { ...DEFAULTS, ...await r('settings.json'), connected: all.map(a => a.key) } }));
}
async function saveAccounts(list) {
  const all = accounts();
  for (const a of list) {
    a.key = `ACCOUNT_${a.platform}_${a.id}`.toUpperCase().replace(/\W/g, '_');
    // YouTube ids can differ by letter case alone.
    if (a.platform === 'youtube') a.key += '_' + createHash('sha256').update(a.id).digest('hex').slice(0, 4).toUpperCase();
    const i = all.findIndex(x => x.key === a.key); if (i < 0) all.push(a); else all[i] = a;
  }
  await saveAll(all);
  await (await data()).commit('Accounts connected', async (f, r) => { const s = await r('state.json'); if (!s?.accounts) return null; for (const a of list) if (s.accounts[a.key]) delete s.accounts[a.key].problem; return { 'state.json': s }; });
  return list.map(publicAccount);
}
async function disconnect({ key }) {
  cred(key); await saveAll(accounts().filter(x => x.key !== key), [key]);
}
export async function connectMeta(b) {
  const found = await meta.connect({ appId: b.appId?.trim(), appSecret: b.appSecret?.trim(), token: b.token?.trim(), lasting: b.lasting === true });
  return saveAccounts(found);
}
// The page first shows what came with the token, so a person can leave Pages out.
async function metaFind(b) {
  const list = await meta.connect({ appId: b.appId?.trim(), appSecret: b.appSecret?.trim(), token: b.token?.trim() });
  offer = { list, ends: Date.now() + 15 * 60_000 };
  return { found: list.map((a, i) => ({ i, platform: a.platform, name: a.name, page: a.pageId, until: a.until, unsure: a.unsure })) };
}
async function metaSave(b) {
  const o = offer; if (!o || o.ends < Date.now()) throw fail('This took too long. Connect again.');
  const list = o.list.filter((a, i) => (b.pick || []).includes(i)); if (!list.length) throw fail('Choose at least one account.');
  const saved = await saveAccounts(list); offer = null; return saved;
}
async function saveGroups({ groups }) {
  if (!Array.isArray(groups) || groups.length > 50) throw fail('Groups are not readable.');
  const known = new Set(accounts().map(a => a.key)), names = new Set();
  const clean = groups.map(g => {
    const name = String(g.name || '').trim().slice(0, 40), keys = [...new Set(g.accounts || [])].filter(k => known.has(k));
    if (!name) throw fail('Give the group a name.'); if (names.has(name.toLowerCase())) throw fail(`There are two groups called "${name}".`); names.add(name.toLowerCase());
    if (!keys.length) throw fail(`Choose at least one account for "${name}".`);
    return { id: /^[0-9a-f]{8}$/.test(g.id || '') ? g.id : randomBytes(4).toString('hex'), name, accounts: keys };
  });
  await (await data()).commit('Groups', async (f, r) => ({ 'settings.json': { ...DEFAULTS, ...await r('settings.json'), groups: clean } }));
  return { groups: clean };
}
function googleStart(b) {
  const c = read('config.json', {}), g = b.clientId ? { clientId: b.clientId.trim(), clientSecret: (b.clientSecret || '').trim() } : c.google;
  if (!g?.clientId?.endsWith('.apps.googleusercontent.com') || !g.clientSecret) throw fail('Paste the client ID (it ends in .apps.googleusercontent.com) and the client secret.');
  write('config.json', { ...c, google: g });
  const verifier = randomBytes(48).toString('base64url');
  oauth = { state: randomBytes(24).toString('hex'), verifier, redirect: `http://127.0.0.1:${port}/oauth/google`, g, ends: Date.now() + 15 * 60_000 };
  return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + form({ client_id: g.clientId, redirect_uri: oauth.redirect, response_type: 'code', scope: youtube.SCOPE, access_type: 'offline', prompt: 'consent select_account', state: oauth.state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }) };
}
async function googleBack(q) {
  const o = oauth; oauth = null;
  if (!o || o.ends < Date.now() || q.get('state') !== o.state) throw fail('This sign-in is too old. Press Connect again.');
  if (q.get('error')) throw fail(q.get('error') === 'access_denied' ? 'You did not allow it, so nothing was connected.' : q.get('error'));
  const t = await youtube.tokenFrom({ grant_type: 'authorization_code', code: q.get('code'), client_id: o.g.clientId, client_secret: o.g.clientSecret, redirect_uri: o.redirect, code_verifier: o.verifier });
  if (!t.refresh_token) throw fail('Google gave no lasting login. Remove the app at myaccount.google.com/permissions and connect again.');
  if (!String(t.scope).includes(youtube.SCOPE)) throw fail('Tick the YouTube box on Google’s page, then connect again.');
  const cred = { platform: 'youtube', ...o.g, refreshToken: t.refresh_token }, ch = await youtube.channelOf(cred);
  await saveAccounts([{ ...cred, id: ch.id, name: ch.name, ...(t.refresh_token_expires_in ? { until: new Date(Date.now() + t.refresh_token_expires_in * 1000).toISOString() } : {}) }]);
  return ch;
}

// Profile pictures come through this computer, are kept in memory only, and are asked for again after 12 hours.
const faces = new Map();
async function face(k) {
  const a = /^offer-\d+$/.test(k) ? offer?.list[+k.slice(6)] : accounts().find(x => x.key === k); if (!a) throw fail('No picture', 404);
  const id = `${a.platform} ${a.id}`, old = faces.get(id); if (old && old.ends > Date.now()) return old.pic;
  const pic = (async () => {
    const url = await (a.platform === 'youtube' ? youtube : meta).picture(a); if (!url || (!/^https:\/\//.test(url) && !process.env.SCHEDULER_TEST_REPO)) return null;
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }), type = r.headers.get('content-type') || ''; if (!r.ok || !/^image\/(jpeg|png|webp|gif)/.test(type)) return null;
    const bytes = Buffer.from(await r.arrayBuffer()); return bytes.length < 3e6 ? { type, bytes } : null;
  })().catch(() => null);
  faces.set(id, { pic, ends: Date.now() + 12 * 3600e3 }); if (!await pic) faces.set(id, { pic, ends: Date.now() + 5 * 60e3 }); return pic;
}

// ---- posts ----
async function readPosts(files, g, test) {
  const paths = [...files.keys()].filter(test), out = []; let i = 0;
  await Promise.all(Array.from({ length: 12 }, async () => { while (i < paths.length) { const p = paths[i++]; try { out.push({ ...upgrade(await g.blob(files.get(p))), path: p, sha: files.get(p) }); } catch (e) { out.push({ path: p, broken: scrub(e.message), targets: [], at: null }); } } }));
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
async function posts(month) {
  const g = await data(), files = await g.files();
  const months = [...new Set([...files.keys()].map(f => /^done\/(\d{4}-\d\d)\//.exec(f)?.[1]).filter(Boolean))].sort().reverse();
  const wanted = month ? [month] : months.slice(0, 2);
  const [waiting, done, state, settings] = await Promise.all([
    month ? [] : readPosts(files, g, f => /^posts\/.*\.json$/.test(f)), readPosts(files, g, f => wanted.some(m => f.startsWith(`done/${m}/`))), g.json('state.json', {}, files), g.json('settings.json', {}, files)]);
  return { waiting, done, months, shown: wanted, problems: Object.fromEntries(Object.entries(state.accounts || {}).filter(([, v]) => v.problem).map(([k, v]) => [k, v.problem])), settings: { ...DEFAULTS, ...settings } };
}
async function addPosts(list) {
  if (!Array.isArray(list) || !list.length) throw fail('Nothing to add.');
  const acc = accounts(), made = list.map((x, i) => { try { return build(x, acc); } catch (e) { throw fail(list.length > 1 ? `Post ${i + 1}: ${e.message}` : e.message); } });
  await (await data()).commit(`Add ${made.length} post${made.length > 1 ? 's' : ''}`, async () => Object.fromEntries(made.map(p => [fileFor(p), p])));
  return { added: made.length };
}
const goneMsg = 'This post has changed in the meantime. The list has been refreshed; try again.';
const checkPath = p => { if (!/^(posts\/\d{8}T\d{6}Z-[0-9a-f]+|done\/\d{4}-\d\d\/[0-9a-f]+)\.json$/.test(p || '')) throw fail('Unknown post.'); return p; };
async function edit(b) {
  const g = await data(), at = checkPath(b.path);
  await g.commit('Edit post', async (files, r) => {
    const old = await r(at); if (!old || files.get(at) !== b.sha) throw fail(goneMsg, 409);
    if (old.targets.some(t => t.status.state !== 'waiting')) throw fail('This post has already gone out somewhere, so it can’t be changed. Make a copy instead.');
    const p = build({ ...b.post, stopped: old.stopped }, accounts(), { old }); return { [at]: null, [fileFor(p)]: p };
  });
}
async function act({ path: p, action, at: when }) {
  const g = await data(), at = checkPath(p); let assets = [];
  await g.commit(`${action} post`, async (files, r) => {
    const x = await r(at); if (!x) throw fail(goneMsg, 409);
    if (x.targets.some(t => t.status.state === 'publishing')) throw fail('It is being posted right now. Wait a minute.');
    if (action === 'delete') { assets = assetsOf(x); return { [at]: null }; }
    if (action === 'stop') { x.stopped = true; return { [at]: x }; }
    if (action === 'resume') { delete x.stopped; return { [at]: x }; }
    if (action === 'now') { x.at = new Date().toISOString(); x.hurry = true; delete x.stopped; delete x.skipAfterHours; return { [at]: null, [fileFor(x)]: x }; }
    if (action === 'move') {
      if (x.targets.some(t => t.status.state !== 'waiting')) throw fail('This post has already gone out somewhere, so it can’t be moved.');
      const t = Date.parse(when); if (!t || !/Z$/.test(when)) throw fail('Choose a date and time.'); if (t < Date.now()) throw fail('That time has passed.');
      x.at = new Date(t).toISOString(); delete x.hurry; return { [at]: null, [fileFor(x)]: x };
    }
    if (action === 'again') {
      let n = 0;
      for (const t of x.targets) if (['failed', 'check', 'skipped'].includes(t.status.state)) { if (t.status.state === 'skipped') t.options = { ...t.options, repeat: true }; t.status = { state: 'waiting' }; n++; }
      if (!n) throw fail('Nothing to post again.');
      x.at = new Date().toISOString(); x.hurry = true; delete x.skipAfterHours; delete x.stopped;
      return { [at]: null, [fileFor(x)]: x };
    }
    throw fail('Unknown action.');
  });
  if (assets.length) { // remove files no other post uses
    const files = await g.files(), rest = new Set((await readPosts(files, g, f => /^(posts|done)\//.test(f))).flatMap(assetsOf));
    for (const a of assets) if (!rest.has(a)) await g.removeAsset(a).catch(() => {});
  }
  if (['now', 'again'].includes(action)) return { started: await dispatch() };
}
const assetsOf = p => [...(p.media || []), p.sound, ...(p.targets || []).map(t => t.options?.cover)].map(x => x?.asset).filter(Boolean);
async function dispatch() {
  const code = new GitHub(await ghToken(), await myRepo());
  try { await code.r(`/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: { ref: 'main' } }); return true; } catch { return false; }
}
async function timer({ action }) {
  const code = new GitHub(await ghToken(), await myRepo());
  if (action === 'on') return void await code.r(`/actions/workflows/${WORKFLOW}/enable`, { method: 'PUT' });
  if (action === 'run') { if (!await dispatch()) throw fail('GitHub did not start it. Is the timer on?'); return; }
  if (action === 'keep') { // GitHub switches timers off in public repos nobody has touched for 60 days
    const f = '/contents/.github/still-used.txt', old = await code.r(f).catch(() => null);
    return void await code.r(f, { method: 'PUT', body: { message: 'Still in use', content: Buffer.from(new Date().toISOString().slice(0, 10) + '\n').toString('base64'), ...(old ? { sha: old.sha } : {}) } });
  }
  throw fail('Unknown action.');
}
async function takeFile(req) {
  const name = decodeURIComponent(req.headers['x-name'] || 'file'), ext = name.split('.').pop().toLowerCase(), type = MEDIA[ext];
  if (!type) throw fail('Use mp4, mov, jpg, png, webp, mp3, m4a or wav.');
  if (+req.headers['content-length'] > 2e9) throw fail('The file is bigger than 2 GB.');
  const g = await data(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scheduler-up-')), tmp = path.join(dir, 'f');
  try {
    await pipeline(req, fs.createWriteStream(tmp));
    if (!fs.statSync(tmp).size) throw fail('The file is empty.');
    const a = await g.upload(tmp, `${randomBytes(8).toString('hex')}.${ext}`, type);
    return { asset: a.asset, size: a.size, name, kind: type.split('/')[0] };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---- updates ----
async function updateInfo() {
  const repo = await myRepo(), code = new GitHub(await ghToken(), UPSTREAM);
  const newest = (await code.r('/commits/main')).sha;
  const have = await git('merge-base', '--is-ancestor', newest, 'HEAD').then(() => true, () => false);
  return { available: !have, repo, dirty: !!(await git('status', '--porcelain')) };
}
export async function update() {
  if (await git('status', '--porcelain')) throw fail('Files in this folder were changed by hand. Commit or undo that first, then update.');
  if (await git('branch', '--show-current') !== 'main') throw fail('Switch this folder to the main branch first.');
  const repo = await myRepo(), before = await git('rev-parse', 'HEAD');
  await git('fetch', '--quiet', 'origin', 'main'); await git('merge', '--ff-only', 'FETCH_HEAD');
  if (repo !== UPSTREAM) {
    await git('fetch', '--quiet', `https://github.com/${UPSTREAM}.git`, 'main');
    await git('merge', '--no-edit', 'FETCH_HEAD').catch(async () => { await git('merge', '--abort').catch(() => {}); throw fail('Your own changes and the new version touch the same lines. Ask Claude Code: "merge upstream main and keep my changes".'); });
    await exec('gh', ['auth', 'setup-git']).catch(() => {});
    await git('push', '--quiet', 'origin', 'main').catch(() => { throw fail('Updated here, but GitHub refused the push. Run: gh auth refresh -s workflow, then update again.'); });
  }
  return { changed: before !== await git('rev-parse', 'HEAD') };
}

// ---- http ----
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
async function body(req) {
  let s = ''; for await (const c of req) { s += c; if (s.length > 5e6) throw fail('Too much at once.'); }
  try { return s ? JSON.parse(s) : {}; } catch { throw fail('Not readable.'); }
}
const cred = k => accounts().find(a => a.key === k) || (() => { throw fail('This account is not connected on this computer.'); })();
const routes = {
  'GET /api/setup': setup,
  'GET /api/posts': (b, q) => posts(q.get('month')),
  'GET /api/platforms': () => Object.fromEntries(Object.entries(platforms).map(([k, p]) => [k, { name: p.name, types: p.types, options: p.options }])),
  'GET /api/songs': async (b, q) => meta.searchSongs(cred(q.get('account')), q.get('q'), q.get('kind') === 'original_sound' ? 'original_sound' : 'music'),
  'GET /api/playlists': async (b, q) => youtube.playlists(cred(q.get('account'))),
  'GET /api/update': updateInfo,
  'POST /api/posts': b => addPosts(b.posts), 'POST /api/edit': edit, 'POST /api/act': act, 'POST /api/timer': timer,
  'POST /api/check': b => { build(b.post, accounts()); },
  'POST /api/data-repo': b => makeData(b.name), 'POST /api/runner': b => saveRunner(b.token),
  'POST /api/connect/meta': metaFind, 'POST /api/connect/meta/save': metaSave, 'POST /api/groups': saveGroups, 'POST /api/connect/google': googleStart,
  'POST /api/disconnect': disconnect,
  'POST /api/settings': async b => (await data()).commit('Settings', async (f, r) => ({ 'settings.json': { ...DEFAULTS, ...await r('settings.json'), ...(typeof b.paused === 'boolean' ? { paused: b.paused } : {}), ...(b.gapMinutes >= 0 && b.gapMinutes <= 1440 && b.gapMinutes !== '' ? { gapMinutes: Math.round(b.gapMinutes) } : {}) } })),
  'POST /api/update': async () => { const r = await update(); setTimeout(() => process.exit(75), 400); return r; }
};

export function serve(wanted = 4300) {
  const server = http.createServer(async (req, res) => {
    const send = (status, v, type = 'application/json') => { res.writeHead(status, { 'Content-Type': type }); res.end(type === 'application/json' ? JSON.stringify(v ?? {}) : v); };
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    try {
      // Another website open in the same browser must not be able to use this page.
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(403, { error: 'Open http://127.0.0.1:' + port });
      const u = new URL(req.url, `http://${req.headers.host}`), name = `${req.method} ${u.pathname}`;
      if (name === 'GET /oauth/google') {
        const back = q => { res.writeHead(302, { Location: `/#accounts?${new URLSearchParams(q)}` }); res.end(); };
        try { return back({ connected: (await googleBack(u.searchParams)).name }); } catch (e) { return back({ problem: scrub(e.message) }); }
      }
      if (/^\/(api|media|face)\//.test(u.pathname)) {
        if (!same(req.headers['x-key'] || (/^\/(media|face)\//.test(u.pathname) && u.searchParams.get('k')) || '', KEY)) return send(403, { error: 'Reload this page.' });
        if (u.pathname.startsWith('/media/')) { res.writeHead(302, { Location: await (await data()).link(Number(u.pathname.slice(7))) }); return res.end(); }
        if (u.pathname.startsWith('/face/')) { const p = await face(u.pathname.slice(6)); if (!p) return send(404, { error: 'No picture' }); res.writeHead(200, { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=3600' }); return res.end(p.bytes); }
        if (name === 'POST /api/media') return send(200, await takeFile(req));
        const r = Object.hasOwn(routes, name) && routes[name]; if (!r) return send(404, { error: 'Not found' });
        return send(200, await r(req.method === 'POST' ? await body(req) : {}, u.searchParams));
      }
      if (req.method !== 'GET') return send(405, { error: 'Not allowed' });
      const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
      if (!/^[\w-]+\.(html|js|css|svg|woff2)$/.test(f) || !fs.existsSync(path.join(SITE, f))) return send(404, 'Not found', 'text/plain');
      let s = fs.readFileSync(path.join(SITE, f)); if (f === 'index.html') s = s.toString('utf8').replace('%KEY%', KEY);
      send(200, s, TYPES[path.extname(f)]);
    } catch (e) {
      const known = e.status || e.errors; if (!known && process.env.SCHEDULER_DEBUG) console.error(e);
      if (!res.headersSent) send(e.status >= 400 && e.status < 600 ? (e.status === 401 || e.status === 404 ? 400 : e.status) : 400, { error: scrub(e.message) }); else res.end();
    }
  });
  return new Promise((ok, no) => {
    server.on('error', e => e.code === 'EADDRINUSE' && wanted && wanted < 4310 ? (wanted++, server.listen(wanted, '127.0.0.1')) : no(e));
    server.on('listening', () => { port = server.address().port; ok({ server, port, key: KEY }); });
    server.listen(wanted, '127.0.0.1');
  });
}
export { act, addPosts, makeData, posts };
