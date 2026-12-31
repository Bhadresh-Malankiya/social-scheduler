// The poster. GitHub starts it every 15 minutes; it posts what is due and what was missed.
//
// Never twice: before anything becomes public, the post is marked "publishing" in the data repo.
// If the run dies after that mark, the next run asks the platform what happened instead of posting again.
//
// The log of a public repo is public, so it only ever names post ids, never texts, links or tokens.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep as realSleep, scrub } from './http.mjs';
import { download } from './github.mjs';
import { jpeg, withSound } from './media.mjs';
import { platforms } from './platforms/index.mjs';
import { contentOf, doneFor, dueOf, FINAL, isDone, textFor, upgrade } from './posts.mjs';

const MIN = 60_000;
export const DEFAULTS = { paused: false, gapMinutes: 60 };

export async function runOnce({ gh, accounts, now = () => Date.now(), sleep = realSleep, log = console.log, aheadMinutes = 16, budgetMinutes = 40, only, dry = false }) {
  const started = now(), seen = new Set(), result = { live: 0, problems: 0 };
  const byKey = new Map(accounts.map(a => [a.key, a]));
  for (;;) {
    const files = await gh.files();
    const settings = { ...DEFAULTS, ...await gh.json('settings.json', {}, files) };
    if (settings.paused && !dry) { log('Posting is paused.'); return result; }
    if (now() - started > budgetMinutes * MIN) { log('Time is up; the next run continues.'); return result; }
    const next = [...files.keys()].map(f => ({ f, at: dueOf(f) })).filter(x => x.at !== null && x.at <= now() + aheadMinutes * MIN && (!only || x.f.includes(only)) && !seen.has(x.f + files.get(x.f))).sort((a, b) => a.at - b.at)[0];
    if (!next) { log(result.live || result.problems ? `Done: ${result.live} live, ${result.problems} with a problem.` : 'Nothing is due.'); return result; }
    seen.add(next.f + files.get(next.f));
    try { await handle(next.f); }
    catch (e) { log(`post ${idOf(next.f)}: ${e.name === 'ApiError' || e.status ? 'GitHub or network trouble' : 'unexpected problem'}, tried again next time`); result.problems++; if (process.env.SCHEDULER_DEBUG) console.error(e); }
    // Our own writes changed the file; don't open that same version again in this run.
    const after = await gh.files(); if (after.has(next.f) && !changedByOther.has(next.f)) seen.add(next.f + after.get(next.f));
    changedByOther.delete(next.f);
  }

  async function handle(file) {
    const files = await gh.files(); if (!files.has(file)) return;
    const post = upgrade(await gh.json(file, null, files)), tag = `post ${post.id.slice(0, 6)}`;
    if (post.stopped && !dry) return;
    const state = await gh.json('state.json', {}, files), settings = { ...DEFAULTS, ...await gh.json('settings.json', {}, files) };
    const late = now() - Date.parse(post.at), todo = [];

    for (const t of post.targets) {
      const key = `${t.account}:${t.type}`, acc = byKey.get(t.account), pf = acc && platforms[acc.platform];
      if (FINAL.includes(t.status.state)) continue;
      if (dry) { if (acc) todo.push({ t, acc, pf, key }); else log(`${tag}: account not connected`); continue; }
      const set = s => setStatus(file, key, s);
      if (!acc) { await set({ note: 'This account is not connected on GitHub. Connect it again; the post then goes out by itself.' }); log(`${tag}: account not connected`); result.problems++; continue; }
      if (t.status.state === 'publishing') { await settle(file, post, t, acc, pf, tag); continue; }
      if (post.skipAfterHours && late > post.skipAfterHours * 3600_000) { await set({ state: 'skipped', note: `More than ${post.skipAfterHours} hours late, so it was not posted.` }); log(`${tag} → ${acc.platform}: too late, skipped`); continue; }
      // Missed posts don't all go out in one burst.
      const last = Date.parse(state.accounts?.[t.account]?.lastLiveAt || 0);
      if (late > 20 * MIN && now() - last < settings.gapMinutes * MIN && !post.hurry) { await set({ note: `Late. Waiting so posts are ${settings.gapMinutes} minutes apart.` }); continue; }
      todo.push({ t, acc, pf, key });
    }
    if (todo.length) await publish(file, post, todo, tag);
    if (!dry) await finish(file);
  }

  async function publish(file, post, todo, tag) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scheduler-')), temp = [];
    try {
      const got = {};
      const fetchTo = async (m, name) => got[name] ??= await (m.asset ? gh.download(m.asset, path.join(dir, name)) : download(m.url, path.join(dir, name)));
      const load = async sound => { // files with their sound; made once, used by every account that wants the same
        const list = [];
        for (const [i, m] of post.media.entries()) {
          let p = await fetchTo(m, `m${i}`), same = true;
          if (m.kind === 'image') { const j = await jpeg(p); same = j === p; p = j; }
          else if (sound.mode !== 'keep') {
            const out = path.join(dir, `m${i}-${sound.mode}.mp4`);
            if (!fs.existsSync(out)) await withSound(p, sound, sound.mode === 'mute' ? null : await fetchTo(sound, 'song'), out);
            p = out; same = false;
          }
          list.push({ kind: m.kind, path: p, blob: await fs.openAsBlob(p), from: same ? m : null });
        }
        return list;
      };
      const links = new Map();
      const publicUrl = async f => { // a short-lived signed address that Instagram can fetch
        if (f.from?.url) return f.from.url;
        let asset = f.from?.asset || links.get(f.path);
        if (!asset) { asset = (await gh.upload(f.path, `ready-${post.id}-${Date.now()}${f.kind === 'video' ? '.mp4' : '.jpg'}`, f.kind === 'video' ? 'video/mp4' : 'image/jpeg')).asset; temp.push(asset); links.set(f.path, asset); }
        return gh.link(asset);
      };

      const ready = [];
      for (const x of todo) {
        const { t, acc, pf, key } = x, text = textFor(post, t), o = t.options || {};
        try {
          if (!o.repeat) {
            const old = await pf.find(acc, { type: t.type, text, options: o });
            if (old && dry) { log(`${tag} → ${acc.platform}: the same text is already on this account`); continue; }
            if (old) { await setStatus(file, key, { state: 'skipped', link: old.link, note: 'Not posted again: the same text is already on this account.' }); log(`${tag} → ${acc.platform}: already there, not posted again`); continue; }
          }
          // With a song from Instagram and the original sound at 0, the original sound is taken out first.
          const sound = o.song && o.song.originalVolume === 0 ? { mode: 'mute' } : post.sound || { mode: 'keep' };
          const list = await load(sound);
          let coverUrl, coverFile;
          if (o.cover) { const p = await jpeg(await fetchTo(o.cover, 'cover-' + o.cover.asset)); coverFile = { kind: 'image', path: p, blob: await fs.openAsBlob(p), from: null }; if (acc.platform === 'instagram') coverUrl = await publicUrl(coverFile); }
          ready.push({ ...x, text, made: await pf.prepare({ cred: acc, type: t.type, text, options: o, files: list, coverUrl, coverFile, publicUrl, sleep }) });
        } catch (e) { await failed(file, key, t, acc, e, tag); }
      }
      if (dry) for (const { acc, made } of ready) log(`${tag} → ${acc.platform}: accepted and ready${made.way ? ` (${made.way})` : ''}. This was a test, so it was not published.`);
      if (!ready.length || dry) return;

      // Early runs wait here, so a post goes out at its minute and not whenever GitHub woke up.
      const wait = Date.parse(post.at) - now(); if (wait > 0) await sleep(wait);
      const files = await gh.files(), fresh = files.has(file) ? upgrade(await gh.json(file, null, files)) : null;
      const paused = (await gh.json('settings.json', {}, files)).paused;
      if (!fresh || paused || fresh.stopped || contentOf(fresh) !== contentOf(post)) { log(`${tag}: changed or stopped while it was being prepared, not posted`); if (fresh && !paused) changedByOther.add(file); return; }

      for (const { t, acc, pf, key, text, made } of ready) {
        const since = now();
        const mine = await setStatus(file, key, { state: 'publishing', startedAt: new Date(since).toISOString(), handle: made.handle, note: undefined }, s => s.state === 'waiting');
        if (!mine) { log(`${tag} → ${acc.platform}: another run has it`); continue; }
        let r;
        try { r = await made.publish(); }
        catch (e) {
          if (e.notLive) { await failed(file, key, t, acc, e, tag); continue; }
          await sleep(5000);
          await settle(file, post, { ...t, status: { state: 'publishing', startedAt: new Date(since).toISOString(), handle: made.handle } }, acc, pf, tag, e);
          continue;
        }
        await wentLive(file, post, key, t, acc, pf, r, tag);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      for (const a of temp) await gh.removeAsset(a).catch(() => {});
    }
  }

  async function wentLive(file, post, key, t, acc, pf, r, tag) {
    const at = new Date(now()).toISOString();
    await setStatus(file, key, { state: 'live', at, id: r.id, link: r.link || '', note: r.note || undefined, handle: undefined, startedAt: undefined });
    await saveState(gh, s => { (s.accounts ??= {})[t.account] = { ...s.accounts[t.account], lastLiveAt: at, problem: undefined }; });
    result.live++; log(`${tag} → ${acc.platform}: live`);
    if (t.options?.firstComment && r.id) {
      try { await pf.comment(acc, r.id, t.options.firstComment); }
      catch (e) { await setStatus(file, key, { note: [r.note, 'The post is live, but the first comment did not go through: ' + scrub(e.message)].filter(Boolean).join(' ') }); }
    }
  }

  // Something broke at the very moment of publishing. Ask the platform; if it can't say, a person has to look.
  async function settle(file, post, t, acc, pf, tag, error) {
    const key = `${t.account}:${t.type}`, st = t.status;
    let r; try { r = await pf.recover(acc, { handle: st.handle || {}, type: t.type, text: textFor(post, t), options: t.options || {}, since: Date.parse(st.startedAt) - 2 * MIN }); }
    catch { r = { live: null }; }
    if (r.live) return wentLive(file, post, key, t, acc, pf, r, tag);
    if (r.live === false) return failed(file, key, t, acc, error || new Error('The last run stopped before the post went live.'), tag);
    await setStatus(file, key, { state: 'check', note: `It is not clear whether this went live${error ? ` (${scrub(error.message)})` : ''}. Look at the account first. If it is not there, press Post again.` });
    result.problems++; log(`${tag} → ${acc.platform}: unclear, a person has to look`);
  }

  async function failed(file, key, t, acc, e, tag) {
    const tries = (t.status.tries || 0) + 1, note = scrub(e.message, [acc.token, acc.refreshToken, acc.clientSecret]);
    result.problems++;
    if (dry) { log(`${tag} → ${acc.platform}: ${note}`); return; }
    if (e.auth) { // not the post's fault: keep it, and go on once the account is connected again
      await setStatus(file, key, { state: 'waiting', handle: undefined, startedAt: undefined, note: `${acc.name} needs to be connected again: ${note}` });
      await saveState(gh, s => { (s.accounts ??= {})[t.account] = { ...s.accounts[t.account], problem: note }; });
      log(`${tag} → ${acc.platform}: the login is no longer valid`); return;
    }
    const over = tries >= 5 || e.retry === false || e.notLive;
    await setStatus(file, key, { state: over ? 'failed' : 'waiting', tries, handle: undefined, startedAt: undefined, note: over ? note : `Try ${tries} of 5 did not work: ${note}` });
    log(`${tag} → ${acc.platform}: ${over ? 'failed' : `try ${tries} of 5 did not work`}`);
  }

  async function setStatus(file, key, change, when) {
    let ok = false;
    await gh.commit('Update post', async (files, read) => {
      ok = false;
      const p = await read(file); if (!p) return null;
      const t = p.targets.find(x => `${x.account}:${x.type}` === key); if (!t || (when && !when(t.status))) return null;
      const before = JSON.stringify(t.status); t.status = JSON.parse(JSON.stringify({ ...t.status, ...change })); ok = true;
      return JSON.stringify(t.status) === before ? null : { [file]: p };
    });
    return ok;
  }
  async function finish(file) {
    await gh.commit('Finish post', async (files, read) => {
      const p = await read(file); if (!p || !isDone(p)) return null;
      return { [file]: null, [doneFor(p)]: p };
    });
  }
}
const changedByOther = new Set();
const idOf = f => f.split('-').pop().slice(0, 6);
const saveState = (gh, f) => gh.commit('Update state', async (files, read) => { const s = await read('state.json') || {}; f(s); return { 'state.json': s }; });

// Accounts arrive as GitHub secrets named ACCOUNT_…; each holds one JSON line.
export function accountsFrom(secrets) {
  const out = [];
  for (const [k, v] of Object.entries(secrets)) {
    if (!k.startsWith('ACCOUNT_')) continue;
    try { const a = JSON.parse(v); if (platforms[a.platform]) out.push({ ...a, key: k }); else throw 0; }
    catch { console.log(`The secret ${k} can't be read. Connect that account again.`); }
  }
  return out;
}
export function maskSecrets(accounts, extra = []) {
  if (!process.env.GITHUB_ACTIONS) return;
  for (const v of [...extra, ...accounts.flatMap(a => [a.token, a.refreshToken, a.clientSecret])]) if (v) console.log(`::add-mask::${v}`);
}
