import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { world } from './world.mjs';

let w, s, dir;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-')); w = await world();
  // a pretend gh that writes down which secrets were set
  fs.writeFileSync(path.join(dir, 'gh'), `#!/bin/sh\nif [ "$2" = set ]; then cat > "${dir}/secret-$3"; elif [ "$2" = delete ]; then rm -f "${dir}/secret-$3"; fi\n`, { mode: 0o755 });
  Object.assign(process.env, { PATH: dir + ':' + process.env.PATH, SCHEDULER_HOME: path.join(dir, 'home'), SCHEDULER_TEST_REPO: 'me/code' });
  s = await (await import('../src/server.mjs')).serve(0);
});
after(() => { s.server.closeAllConnections(); s.server.close(); w.close(); fs.rmSync(dir, { recursive: true }); });
const raw = (method, p, { body, headers = {} } = {}) => new Promise((ok, no) => { const r = http.request({ port: s.port, host: '127.0.0.1', path: p, method, headers }, x => { let t = ''; x.on('data', d => t += d); x.on('end', () => ok({ status: x.statusCode, text: t, headers: x.headers })); }); r.on('error', no); r.end(body); });
const api = async (method, p, b, headers = {}) => { const r = await raw(method, '/api/' + p, { headers: { 'x-key': s.key, ...headers }, body: b === undefined ? undefined : Buffer.isBuffer(b) ? b : JSON.stringify(b) }); return { status: r.status, ...JSON.parse(r.text), list: r.text }; };
const secret = n => { try { return fs.readFileSync(path.join(dir, 'secret-' + n), 'utf8'); } catch { return null; } };

test('other websites and other hosts get nothing', async () => {
  assert.equal((await raw('GET', '/api/setup')).status, 403);
  assert.equal((await raw('GET', '/', { headers: { host: 'evil.example' } })).status, 403);
  assert.equal((await raw('GET', '/../package.json')).status, 404); assert.equal((await raw('GET', '/%2e%2e/package.json')).status, 404);
  const home = await raw('GET', '/'); assert.match(home.headers['content-security-policy'], /default-src 'none'/); assert.equal(home.headers['access-control-allow-origin'], undefined);
  assert.equal(s.server.address().address, '127.0.0.1');
});

test('setup: makes a private repo, refuses a public one, saves tokens only as secrets', async () => {
  assert.equal((await api('GET', 'posts')).status, 409);
  assert.match((await api('POST', 'data-repo', { name: 'code' })).error, /is public/);
  assert.equal((await api('POST', 'data-repo', { name: 'data' })).dataRepo, 'me/data'); assert.equal(secret('DATA_REPO'), 'me/data');
  assert.match((await api('POST', 'runner', { token: 'ghp_classic' })).error, /fine-grained/);
  assert.equal((await api('POST', 'runner', { token: 'github_pat_abc123' })).status, 200); assert.equal(secret('DATA_TOKEN'), 'github_pat_abc123');
});

test('accounts: connect Meta and YouTube; the page never gets a token back', async () => {
  const m = await api('POST', 'connect/meta', { appId: '1', appSecret: 'app-secret-9', token: 'short-token' });
  assert.equal(m.status, 200, m.error); assert.doesNotMatch(m.list, /page-token|app-secret/); assert.equal(secret('ACCOUNTS'), null, 'nothing is saved before the choice');
  assert.match((await api('POST', 'connect/meta/save', { pick: [] })).error, /at least one/); assert.doesNotMatch((await api('POST', 'connect/meta/save', { pick: [0, 1] })).list, /page-token/);
  const saved = () => JSON.parse(secret('ACCOUNTS')); assert.equal(saved().find(a => a.key === 'ACCOUNT_INSTAGRAM_IG').token, 'page-token-123456'); assert.doesNotMatch(JSON.stringify(w.files()), /page-token/, 'no login in the repo');
  const g = await api('POST', 'connect/google', { clientId: 'x.apps.googleusercontent.com', clientSecret: 'gsec-12345' }), u = new URL(g.url);
  assert.equal(u.searchParams.get('redirect_uri'), `http://127.0.0.1:${s.port}/oauth/google`); assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.match((await raw('GET', '/oauth/google?code=1&state=wrong')).headers.location, /problem=/);
  const g2 = new URL((await api('POST', 'connect/google', {})).url); assert.match((await raw('GET', `/oauth/google?code=1&state=${g2.searchParams.get('state')}`)).headers.location, /connected=My\+Channel/);
  const setup = await api('GET', 'setup'); assert.equal(setup.accounts.length, 3); assert.doesNotMatch(setup.list, /token-1|gsec|good/);
  assert.equal(fs.statSync(path.join(dir, 'home/accounts.json')).mode & 0o777, 0o600);
});

test('profile pictures come through this computer, and only with the key', async () => {
  const r = await raw('GET', `/face/ACCOUNT_INSTAGRAM_IG?k=${s.key}`); assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'image/png');
  assert.equal((await raw('GET', '/face/ACCOUNT_INSTAGRAM_IG')).status, 403); assert.equal((await raw('GET', `/face/ACCOUNT_NOBODY?k=${s.key}`)).status, 400);
  const n = w.hits.length; await raw('GET', `/face/ACCOUNT_INSTAGRAM_IG?k=${s.key}`); assert.equal(w.hits.length, n, 'asked for once');
});

test('posts: upload, add, edit, stop, post again, delete', async () => {
  const f = await api('POST', 'media', Buffer.from('video'), { 'x-name': 'my%20reel.mp4' }); assert.equal(f.kind, 'video');
  assert.match((await api('POST', 'media', Buffer.from('x'), { 'x-name': 'a.exe' })).error, /mp4/);
  const post = { at: '2027-06-01T07:30:00.000Z', text: 'Hi', media: [{ kind: 'video', asset: f.asset, name: f.name }], targets: [{ account: 'ACCOUNT_INSTAGRAM_IG', type: 'reel' }] };
  assert.match((await api('POST', 'posts', { posts: [post, { ...post, targets: [] }] })).error, /Post 2/); assert.equal(w.posts().length, 0);
  assert.equal((await api('POST', 'posts', { posts: [post, { ...post, text: 'Two' }] })).added, 2);
  let l = (await api('GET', 'posts')).waiting, one = l.find(p => p.text === 'Hi');
  assert.equal((await api('POST', 'edit', { path: one.path, sha: 'old', post })).status, 409);
  assert.equal((await api('POST', 'edit', { path: one.path, sha: one.sha, post: { ...post, at: '2027-06-02T07:30:00.000Z', text: 'Changed' } })).status, 200);
  l = (await api('GET', 'posts')).waiting; assert.equal(l.length, 2); one = l.find(p => p.text === 'Changed'); assert.match(one.path, /^posts\/20270602/);
  await api('POST', 'act', { path: one.path, action: 'stop' }); assert.equal((await api('GET', 'posts')).waiting.find(p => p.id === one.id).stopped, true);
  await api('POST', 'act', { path: one.path, action: 'delete' }); assert.ok(w.assets.has(f.asset), 'another post still uses the file');
  const two = (await api('GET', 'posts')).waiting[0]; const x = JSON.parse(w.files()[two.path]); x.targets[0].status = { state: 'failed', note: 'why' }; w.write(two.path, null); w.write(`done/2027-06/${x.id}.json`, x);
  assert.equal((await api('POST', 'act', { path: `done/2027-06/${x.id}.json`, action: 'again' })).started, true); assert.equal(w.workflows.runs, 1);
  const back = (await api('GET', 'posts')).waiting[0]; assert.equal(back.targets[0].status.state, 'waiting'); assert.ok(Date.parse(back.at) <= Date.now());
  await api('POST', 'act', { path: back.path, action: 'delete' }); assert.ok(!w.assets.has(f.asset)); assert.equal(w.posts().length, 0);
  assert.equal((await api('POST', 'act', { path: '../settings.json', action: 'delete' })).status, 400);
});

test('several channels from one Google app, groups, and moving a post', async () => {
  w.yt.channel = { id: 'UCsecond', title: 'Second Channel' };
  const g = new URL((await api('POST', 'connect/google', {})).url); await raw('GET', `/oauth/google?code=1&state=${g.searchParams.get('state')}`);
  const acc = (await api('GET', 'setup')).accounts, yt = acc.filter(a => a.platform === 'youtube').map(a => a.key); assert.equal(yt.length, 2);
  assert.match((await api('POST', 'groups', { groups: [{ name: 'A', accounts: [] }] })).error, /at least one/); assert.match((await api('POST', 'groups', { groups: [{ name: 'A', accounts: yt }, { name: 'a', accounts: yt }] })).error, /two groups/);
  assert.equal((await api('POST', 'groups', { groups: [{ name: 'Channels', accounts: [...yt, 'ACCOUNT_NOPE'] }] })).groups[0].accounts.length, 2);
  await api('POST', 'settings', { paused: false }); assert.equal((await api('GET', 'posts')).settings.groups[0].name, 'Channels', 'other settings keep the groups');
  await api('POST', 'posts', { posts: [{ at: '2027-06-01T07:30:00Z', text: 'Move me', media: [], targets: [{ account: 'ACCOUNT_FACEBOOK_PAGE', type: 'text' }] }] });
  const p = (await api('GET', 'posts')).waiting[0]; assert.match((await api('POST', 'act', { path: p.path, action: 'move', at: '2020-01-01T00:00:00Z' })).error, /passed/);
  await api('POST', 'act', { path: p.path, action: 'move', at: '2027-07-01T07:30:00.000Z' }); const n = (await api('GET', 'posts')).waiting; assert.equal(n.length, 1); assert.match(n[0].path, /20270701/);
  await api('POST', 'act', { path: n[0].path, action: 'delete' }); await api('POST', 'disconnect', { key: yt[1] });
});

test('songs, playlists, settings, timer, disconnect', async () => {
  assert.match((await api('GET', 'songs?account=ACCOUNT_INSTAGRAM_IG&q=garba')).list, /Garba Night/);
  await api('POST', 'settings', { gapMinutes: 30 }); assert.deepEqual((await api('GET', 'posts')).settings, { paused: false, gapMinutes: 30, connected: (await api('GET', 'posts')).settings.connected, groups: (await api('GET', 'posts')).settings.groups });
  w.workflows.state = 'disabled_inactivity'; assert.equal((await api('GET', 'setup')).timer.on, false); await api('POST', 'timer', { action: 'on' }); assert.equal((await api('GET', 'setup')).timer.on, true);
  await api('POST', 'disconnect', { key: 'ACCOUNT_FACEBOOK_PAGE' }); assert.ok(!secret('ACCOUNTS').includes('ACCOUNT_FACEBOOK_PAGE')); assert.equal((await api('GET', 'setup')).accounts.length, 2);
});

test('an older setup moves to one secret by itself, and a second computer can not drop accounts', async () => {
  const f = path.join(dir, 'home', 'accounts.json'), keep = fs.readFileSync(f, 'utf8'); fs.rmSync(path.join(dir, 'secret-ACCOUNTS')); w.secrets = { ACCOUNT_OLD: 1 };
  assert.deepEqual((await api('GET', 'setup')).missing, []); assert.equal(JSON.parse(secret('ACCOUNTS')).length, JSON.parse(keep).length);
  fs.writeFileSync(f, '[]'); await api('POST', 'connect/meta', { appId: '1', appSecret: 'app-secret-9', token: 't' });
  assert.match((await api('POST', 'connect/meta/save', { pick: [0] })).error, /another computer/); assert.equal(JSON.parse(secret('ACCOUNTS')).length, JSON.parse(keep).length); fs.writeFileSync(f, keep);
});

test('the timer asks for secrets by name only', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/post.yml', import.meta.url), 'utf8'); assert.doesNotMatch(y, /toJSON\(secrets\)/); for (const k of ['DATA_REPO', 'DATA_TOKEN', 'ACCOUNTS']) assert.match(y, new RegExp(`secrets\\.${k} `));
});
