import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, beforeEach, test } from 'node:test';
import { GitHub } from '../src/github.mjs';
import { build, fileFor } from '../src/posts.mjs';
import { runOnce } from '../src/run.mjs';
import { world } from './world.mjs';

const T0 = Date.parse('2027-01-05T12:00:00Z'), MIN = 60_000;
const ACC = [
  { key: 'ACCOUNT_INSTAGRAM_IG', platform: 'instagram', id: 'IG', name: '@myshop', token: 'page-token-123456', pageId: 'PAGE' },
  { key: 'ACCOUNT_FACEBOOK_PAGE', platform: 'facebook', id: 'PAGE', name: 'My Page', token: 'page-token-123456', pageId: 'PAGE' },
  { key: 'ACCOUNT_YOUTUBE_UC', platform: 'youtube', id: 'UCabc', name: 'My Channel', clientId: 'c', clientSecret: 'client-secret-1', refreshToken: 'good' }
];
const [IG, FB, YT] = ACC.map(a => a.key);
let w, clock, logs;
beforeEach(async () => { w = await world(); clock = T0; w.now = () => clock; logs = []; });
afterEach(() => w.close());
const go = (o = {}) => runOnce({ gh: new GitHub('gh-token-1', 'me/data'), accounts: ACC, now: () => clock, sleep: async ms => { clock += ms; }, log: m => logs.push(m), ...o });
const reel = (over = {}) => { const { minutes = -1, targets, ...rest } = over; return { at: new Date(T0 + minutes * MIN).toISOString(), text: 'Hello Surat #surat', media: [{ kind: 'video', asset: w.asset(Buffer.from('video-bytes')), name: 'a.mp4' }], targets: targets || [{ account: IG, type: 'reel' }], ...rest }; };
const save = (...list) => list.map(x => { const p = build(x, ACC, { now: T0 }); w.write(fileFor(p), p); return p.id; });
const status = (id, i = 0) => w.posts().find(p => p.id === id).targets[i].status;

test('posts one reel on all three platforms, with every option passed on', async () => {
  const [id] = save(reel({ targets: [
    { account: IG, type: 'reel', options: { collaborators: '@friend, other', coverMs: 1500, trial: 'MANUAL', ai: true, firstComment: 'First!', song: { id: '77', volume: 80, originalVolume: 20 } } },
    { account: FB, type: 'reel', options: { title: 'T' } },
    { account: YT, type: 'video', text: 'Description', options: { title: 'My Short', tags: 'a,b', privacy: 'unlisted', notify: false, playlist: 'PL1' } }] }));
  await go();
  const c = w.ig.media[0].c;
  assert.equal(c.media_type, 'REELS'); assert.equal(c.thumb_offset, '1500'); assert.deepEqual(JSON.parse(c.collaborators), ['friend', 'other']);
  assert.deepEqual(JSON.parse(c.audio_configuration), { audio_id: '77', audio_volume: 80, video_volume: 20 }); assert.deepEqual(JSON.parse(c.trial_params), { graduation_strategy: 'MANUAL' }); assert.equal(c.is_ai_generated, 'true');
  assert.deepEqual(w.ig.comments, ['First!']);
  assert.equal(w.fb.posts[0].title, 'T');
  const s = [...w.yt.sessions.values()][0]; assert.equal(s.q.notifySubscribers, 'false'); assert.equal(s.meta.status.privacyStatus, 'unlisted'); assert.deepEqual(s.meta.snippet.tags, ['a', 'b']);
  assert.deepEqual([0, 1, 2].map(i => status(id, i).state), ['live', 'live', 'live']);
  assert.ok(w.posts()[0].path.startsWith('done/2027-01/'));
  await go(); assert.equal(w.ig.media.length + w.fb.posts.length + w.yt.videos.length, 3);
});

test('waits for the exact minute when GitHub wakes up early, and leaves later posts alone', async () => {
  const [a, b] = save(reel({ minutes: 9 }), reel({ minutes: 60, text: 'Later' }));
  await go();
  assert.equal(Date.parse(w.ig.media[0].timestamp), T0 + 9 * MIN); assert.equal(status(a).state, 'live'); assert.equal(status(b).state, 'waiting');
});

test('missed posts are caught up oldest first, one per hour on an account', async () => {
  const ids = save(reel({ minutes: -300, text: 'one' }), reel({ minutes: -200, text: 'two' }), reel({ minutes: -100, text: 'three' }));
  await go(); assert.deepEqual(w.ig.media.map(m => m.caption), ['one']); assert.match(status(ids[1]).note, /60 minutes apart/);
  clock += 61 * MIN; await go(); clock += 61 * MIN; await go();
  assert.deepEqual(w.ig.media.map(m => m.caption), ['one', 'two', 'three']);
});

test('a post on time is not held back by the gap', async () => {
  save(reel({ minutes: -2, text: 'one' }), reel({ minutes: 5, text: 'two' })); await go(); assert.equal(w.ig.media.length, 2);
});

test('a post that would be too late is skipped', async () => {
  const [id] = save(reel({ minutes: -600, skipAfterHours: 3 })); await go(); assert.equal(w.ig.media.length, 0); assert.equal(status(id).state, 'skipped');
});

test('connection lost while publishing on Instagram: found live, never posted twice', async () => {
  w.break['POST /v27.0/IG/media_publish'] = () => 'drop-after';
  const [id] = save(reel()); await go(); await go();
  assert.equal(w.ig.media.length, 1); assert.equal(status(id).state, 'live'); assert.ok(status(id).link);
});

test('a run that died after the mark: the next one asks the platform first', async () => {
  for (const [published, state, count] of [[true, 'live', 1], [false, 'waiting', 0]]) {
    w.ig.media.length = 0; w.ig.containers.set('55', { id: '55', caption: 'Hello Surat #surat', done: published });
    if (published) w.ig.media.push({ id: '9', caption: 'Hello Surat #surat', permalink: 'https://i/9', timestamp: new Date(T0).toISOString() });
    const p = build(reel(), ACC, { now: T0 }); p.targets[0].status = { state: 'publishing', startedAt: new Date(T0).toISOString(), handle: { container: '55' } }; w.write(fileFor(p), p);
    await go(); assert.equal(status(p.id).state, state); assert.equal(w.ig.media.length, count);
    if (!published) { await go(); assert.equal(status(p.id).state, 'live'); assert.equal(w.ig.media.length, 1); }
  }
});

test('when Facebook cannot say what happened, a person is asked and nothing is repeated', async () => {
  w.break['POST /v27.0/PAGE/feed'] = { status: 500, body: { error: { message: 'unknown error' } } };
  const [id] = save(reel({ media: [], targets: [{ account: FB, type: 'text' }] })); await go(); delete w.break['POST /v27.0/PAGE/feed']; await go();
  assert.equal(status(id).state, 'check'); assert.equal(w.fb.posts.length, 0);
});

test('YouTube upload cut off half way is tried again, a finished one is not', async () => {
  let n = 0; w.break['PUT /yt-session'] = ({ w: x }) => { void x; return n++ === 0 ? { status: 503, body: { error: { message: 'backend' } } } : null; };
  const [id] = save(reel({ targets: [{ account: YT, type: 'video', options: { title: 'S' } }] })); await go(); assert.equal(status(id).state, 'waiting'); assert.match(status(id).note, /Try 1 of 5/);
  await go(); assert.equal(status(id).state, 'live'); assert.equal(w.yt.videos.length, 1);
});

test('two runs at the same time post once', async () => {
  save(reel()); await Promise.all([go(), go()]); assert.equal(w.ig.media.length, 1);
});

test('the same text already on the account is not posted again unless asked', async () => {
  w.ig.media.push({ id: '1', caption: 'Hello  Surat #surat ', permalink: 'https://i/1', timestamp: '2026-12-01T00:00:00Z' });
  const [a] = save(reel()); await go(); assert.equal(status(a).state, 'skipped'); assert.equal(status(a).link, 'https://i/1'); assert.equal(w.ig.media.length, 1);
  save(reel({ targets: [{ account: IG, type: 'reel', options: { repeat: true } }] })); await go(); assert.equal(w.ig.media.length, 2);
});

test('stopped, deleted or edited while it was being prepared: the old version never goes out', async () => {
  for (const change of ['stop', 'delete', 'edit']) {
    w.ig.media.length = 0; const [id] = save(reel({ minutes: 10, text: 'old ' + change })), f = Object.keys(w.files()).find(x => x.includes(id));
    await go({ sleep: async ms => { if (ms > MIN) { const p = JSON.parse(w.files()[f]); if (change === 'stop') p.stopped = true; if (change === 'edit') p.text = 'new'; w.write(f, change === 'delete' ? null : p); } clock += ms; } });
    assert.deepEqual(w.ig.media.map(m => m.caption), change === 'edit' ? ['new'] : [], change);
    clock = T0; w.write(f, null);
  }
});

test('try: the platforms check the post, nothing is published or changed', async () => {
  const [id] = save(reel({ minutes: 5000, stopped: true, targets: [{ account: IG, type: 'reel' }, { account: FB, type: 'reel' }] })), before = JSON.stringify(w.files());
  await go({ dry: true, only: id, aheadMinutes: 1e9 });
  assert.equal(w.ig.containers.size, 1); assert.equal(w.ig.media.length + w.fb.posts.length, 0); assert.equal(JSON.stringify(w.files()), before); assert.match(logs.join(), /not published/);
});

test('paused: nothing goes out', async () => { w.write('settings.json', { paused: true }); save(reel()); await go(); assert.equal(w.ig.media.length, 0); });

test('an ended login keeps the post, other accounts go on, and reconnecting sends it', async () => {
  const [id] = save(reel({ targets: [{ account: IG, type: 'reel' }, { account: YT, type: 'video', options: { title: 'S' } }] }));
  const old = ACC.map(a => a.platform === 'instagram' ? { ...a, token: 'expired-token-1' } : a);
  for (let i = 0; i < 7; i++) await go({ accounts: old });
  assert.equal(status(id).state, 'waiting'); assert.match(status(id).note, /connected again/); assert.equal(status(id, 1).state, 'live'); assert.ok(JSON.parse(w.files()['state.json']).accounts[IG].problem);
  await go(); assert.equal(status(id).state, 'live'); assert.equal(w.yt.videos.length, 1);
});

test('a real refusal ends as failed with the reason, after five tries at most', async () => {
  w.break['POST /v27.0/IG/media$'] = { body: { error: { code: 9004, message: 'The video could not be fetched' } } };
  const [id] = save(reel()); for (let i = 0; i < 6; i++) await go();
  assert.equal(status(id).state, 'failed'); assert.equal(status(id).note, 'The video could not be fetched'); assert.ok(w.posts()[0].path.startsWith('done/'));
});

test('if Instagram cannot fetch the link, the video is sent directly', async () => {
  w.break['POST /v27.0/IG/media$'] = ({ f }) => f.video_url ? { body: { error: { code: 9004, message: 'no' } } } : null;
  const [id] = save(reel()); await go(); assert.equal(status(id).state, 'live'); assert.deepEqual(w.ig.uploads, [11]);
});

test('photos, carousels, stories and text posts', async () => {
  const jpg = () => ({ kind: 'image', asset: w.asset(Buffer.from([0xff, 0xd8, 0xff, 0, 1]), 'p.jpg'), name: 'p.jpg' }), vid = () => ({ kind: 'video', asset: w.asset(Buffer.from('v')), name: 'v.mp4' });
  const ids = save(
    reel({ text: 'photo', media: [jpg()], targets: [{ account: IG, type: 'photo', options: { altText: 'alt', tags: 'x' } }, { account: FB, type: 'photo' }] }),
    reel({ text: 'many', media: [jpg(), vid()], targets: [{ account: IG, type: 'carousel' }] }),
    reel({ text: '', media: [jpg()], targets: [{ account: IG, type: 'story' }, { account: FB, type: 'story' }] }),
    reel({ text: '', media: [vid()], targets: [{ account: FB, type: 'story' }] }),
    reel({ text: 'words', media: [], targets: [{ account: FB, type: 'text', options: { link: 'https://ascendxi.com' } }] }));
  await go(); for (const id of ids) for (const t of w.posts().find(p => p.id === id).targets) assert.equal(t.status.state, 'live', JSON.stringify(t));
  assert.equal(w.ig.media.find(m => m.caption === 'many').c.children.split(',').length, 2); assert.equal(w.fb.posts.find(p => p.message === 'words').form.link, 'https://ascendxi.com');
});

test('one broken post does not stop the next one', async () => {
  const [a, b] = save(reel({ minutes: -5, text: 'a', media: [{ kind: 'video', asset: 424242, name: 'gone.mp4' }] }), reel({ text: 'b' }));
  w.write('posts/20270105T115000Z-abcdef.json', '{broken'); await go(); assert.equal(status(b).state, 'live');
  assert.match(status(a).note, /gone from the data repo/);
});

test('the public log never shows texts, links or tokens', async () => {
  w.break['POST /v27.0/PAGE/video_reels'] = { body: { error: { message: 'bad page-token-123456 https://x/?access_token=abc' } } };
  const [id] = save(reel({ targets: [{ account: IG, type: 'reel' }, { account: FB, type: 'reel' }] })); await go();
  assert.doesNotMatch(logs.join('\n'), /Surat|http|token-|myshop/); assert.doesNotMatch(status(id, 1).note, /123456|=abc/);
});

test('mute, replace and mix really change the sound', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't-')), ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
  ff('-f', 'lavfi', '-i', 'color=c=red:s=108x192:d=4', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', dir + '/v.mp4');
  ff('-f', 'lavfi', '-i', 'sine=frequency=2000:duration=3', dir + '/s.mp3');
  const v = fs.readFileSync(dir + '/v.mp4'), s = fs.readFileSync(dir + '/s.mp3');
  const level = (f, hz) => { const r = execFileSync('sh', ['-c', `ffmpeg -hide_banner -i ${f} -af "bandpass=f=${hz}:width_type=h:w=100,atrim=0:2.4,volumedetect" -f null - 2>&1`]).toString(); return +(/mean_volume: ([-\d.]+)/.exec(r)?.[1] ?? -99); };
  const info = f => execFileSync('sh', ['-c', `ffmpeg -hide_banner -i ${f} 2>&1 || true`]).toString();
  const out = {};
  for (const mode of ['mute', 'replace', 'mix']) {
    let sent; const [id] = save(reel({ text: mode, media: [{ kind: 'video', asset: w.asset(v), name: 'v.mp4' }], sound: { mode, asset: w.asset(s, 's.mp3'), start: 1 } })), before = w.assets.size;
    w.break['POST /v27.0/IG/media$'] = ({ f }) => { sent = w.assets.get(+f.video_url.split('/').pop()).bytes; return null; };
    await go(); assert.equal(status(id).state, 'live'); assert.equal(w.assets.size, before, 'the temporary file is removed');
    out[mode] = `${dir}/${mode}.mp4`; fs.writeFileSync(out[mode], sent);
  }
  assert.doesNotMatch(info(out.mute), /Audio:/);
  assert.ok(level(out.replace, 2000) > -35 && level(out.replace, 300) < -50, 'only the song'); assert.ok(level(out.mix, 2000) > -35 && level(out.mix, 300) > -35, 'both');
  assert.match(info(out.replace), /Duration: 00:00:0[34]\.[09]/);
  fs.rmSync(dir, { recursive: true });
});

test('wrong posts are refused before they are saved', () => {
  const no = (x, re) => assert.throws(() => build(x, ACC, { now: T0 }), re);
  no(reel({ targets: [{ account: YT, type: 'video' }] }), /add a title/); no(reel({ text: 'x'.repeat(2201) }), /2,200/); no(reel({ targets: [] }), /at least one account/);
  no({ ...reel(), at: '2027-01-01T10:00' }, /date and time/); no(reel({ media: [] }), /needs a video/); no(reel({ media: [{ kind: 'video', url: 'http://x/a.mp4' }] }), /https/); no(reel({ targets: [{ account: 'NOPE', type: 'reel' }] }), /not connected/);
  no(reel({ media: [{ kind: 'video', asset: 1, seconds: 120 }], targets: [{ account: FB, type: 'reel' }] }), /90 at most/);
});
