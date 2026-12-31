#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GitHub } from './github.mjs';
import { scrub } from './http.mjs';
import { ghToken, read } from './local.mjs';
import { accountsFrom, maskSecrets, runOnce } from './run.mjs';

const [cmd, ...args] = process.argv.slice(2), opt = n => { const i = args.indexOf('--' + n); return i < 0 ? undefined : args[i + 1]; };
const MEDIA = { mp4: ['video', 'video/mp4'], mov: ['video', 'video/quicktime'], jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], png: ['image', 'image/png'], mp3: ['audio', 'audio/mpeg'], m4a: ['audio', 'audio/mp4'], wav: ['audio', 'audio/wav'] };

const commands = {
  async start() { // a small parent, so the page can restart itself after an update
    for (;;) {
      const code = await new Promise(ok => spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve', ...(args.includes('--no-open') ? ['--no-open'] : [])], { stdio: 'inherit' }).on('close', ok));
      if (code !== 75) process.exit(code ?? 0);
      if (!args.includes('--no-open')) args.push('--no-open');
      console.log('Updated. Starting again…');
    }
  },
  async serve() {
    const { serve } = await import('./server.mjs'), { port } = await serve(process.env.PORT ? +process.env.PORT : 4300), url = `http://127.0.0.1:${port}`;
    console.log(`\n  Social scheduler: ${url}\n  Leave this window open while you use the page. Posts go out from GitHub, also when it is closed.\n  Stop: Ctrl+C\n`);
    if (!args.includes('--no-open')) execFile(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [url], () => {});
  },
  async run() { // used by the GitHub timer
    const { DATA_REPO, DATA_TOKEN, ACCOUNTS } = process.env, secrets = { DATA_REPO, DATA_TOKEN, ACCOUNTS };
    for (const k in secrets) delete process.env[k]; // so programs started from here can't see them
    if (!secrets.DATA_TOKEN || !secrets.DATA_REPO) return console.log('Not set up yet: run "npm start" on your computer and follow the Setup page.');
    const accounts = accountsFrom(secrets); maskSecrets(accounts, [secrets.DATA_REPO]);
    await runOnce({ gh: new GitHub(secrets.DATA_TOKEN, secrets.DATA_REPO), accounts });
  },
  async 'run-here'() { // posts what is due from this computer, without GitHub's timer
    await runOnce({ gh: new GitHub(await ghToken(), read('config.json', {}).dataRepo), accounts: read('accounts.json', []), aheadMinutes: 0 });
  },
  async try() { // sends one waiting post to the platforms and checks that they accept it, without publishing it
    if (!/^[0-9a-f]{4,12}$/.test(args[0] || '')) throw new Error('Use: try POST-ID (the ids are in: list)');
    await runOnce({ gh: new GitHub(await ghToken(), read('config.json', {}).dataRepo), accounts: read('accounts.json', []), aheadMinutes: 1e9, only: args[0], dry: true });
  },
  async list() {
    const { posts } = await import('./server.mjs'), { waiting } = await posts();
    for (const p of waiting) console.log(`${p.id}  ${new Date(p.at).toLocaleString()}  ${p.stopped ? '[stopped] ' : ''}${(p.text || '').split('\n')[0].slice(0, 60)}  ${p.targets.map(t => t.account.split('_')[1].toLowerCase()).join(', ')}`);
    console.log(`${waiting.length} waiting.`);
  },
  async add() { // for scripts and AI assistants: node src/cli.mjs add --from posts.json
    const { addPosts } = await import('./server.mjs'), file = opt('from'); if (!file) throw new Error('Use: add --from posts.json');
    const list = [].concat(JSON.parse(fs.readFileSync(file, 'utf8'))), g = new GitHub(await ghToken(), read('config.json', {}).dataRepo), base = path.dirname(path.resolve(file)), known = read('accounts.json', []);
    const { build } = await import('./posts.mjs');
    const sent = new Map(), send = async m => {
      if (!m?.file) return m; const f = path.resolve(base, m.file), t = MEDIA[f.split('.').pop().toLowerCase()]; if (!t) throw new Error('Unknown kind of file: ' + m.file);
      if (!sent.has(f)) sent.set(f, await g.upload(f, `${Date.now()}-${sent.size}.${f.split('.').pop().toLowerCase()}`, t[1]));
      const { file: _, ...rest } = m; return { ...rest, kind: t[0], asset: sent.get(f).asset, size: sent.get(f).size, name: path.basename(f) };
    };
    const local = m => { if (!m?.file) return m; const f = path.resolve(base, m.file); if (!fs.existsSync(f)) throw new Error('File not found: ' + m.file); return { ...m, kind: MEDIA[f.split('.').pop().toLowerCase()]?.[0], asset: 1, size: fs.statSync(f).size }; };
    list.forEach((p, i) => { try { build({ ...p, media: (p.media || []).map(local), sound: local(p.sound) }, known); } catch (e) { throw new Error(`Post ${i + 1}: ${e.message}`); } }); // check all before uploading any
    for (const p of list) { p.media = await Promise.all((p.media || []).map(send)); p.sound = await send(p.sound); }
    console.log(`Added ${(await addPosts(list)).added}.`);
  },
  async 'data-repo'() { const { makeData } = await import('./server.mjs'); console.log(`${(await makeData(args[0])).dataRepo} is ready, and private.`); },
  async accounts() { for (const a of read('accounts.json', [])) console.log(`${a.key}  ${a.platform}  ${a.name}`); },
  async connect() { // node src/cli.mjs connect --env-file ~/keys.env   (META_APP_ID, META_APP_SECRET, META_TOKEN or META_PAGE_TOKEN)
    if (opt('google-file')) { // the client_secret….json that Google lets you download; each channel is then one press on the page
      const j = JSON.parse(fs.readFileSync(opt('google-file'), 'utf8')), g = j.installed;
      if (!g?.client_id || !g.client_secret) throw new Error('This is not the file of a "Desktop app" client.');
      const { write } = await import('./local.mjs'); write('config.json', { ...read('config.json', {}), google: { clientId: g.client_id, clientSecret: g.client_secret } });
      return console.log('Google app saved. Now press "Connect a YouTube channel" on the Accounts screen.');
    }
    const f = opt('env-file'); if (!f) throw new Error('Use: connect --env-file FILE or connect --google-file FILE');
    const e = Object.fromEntries(fs.readFileSync(f, 'utf8').split('\n').map(l => /^(\w+)=(.*)$/.exec(l.trim())).filter(Boolean).map(m => [m[1], m[2].replace(/^["']|["']$/g, '')]));
    const { connectMeta } = await import('./server.mjs'), page = !e.META_TOKEN && e.META_PAGE_TOKEN;
    for (const a of await connectMeta(page ? { token: page, appId: e.META_APP_ID, appSecret: e.META_APP_SECRET, lasting: true } : { appId: e.META_APP_ID, appSecret: e.META_APP_SECRET, token: e.META_TOKEN })) console.log(`Connected ${a.platform}: ${a.name}`);
  },
  async post() { // node src/cli.mjs post stop|resume|now|again|delete POST-ID
    const { act, posts } = await import('./server.mjs'), [action, id] = args, all = await posts(), p = /^[0-9a-f]{4,12}$/.test(id || '') && [...all.waiting, ...all.done].filter(x => x.id?.startsWith(id));
    if (!['stop', 'resume', 'now', 'again', 'delete'].includes(action) || p?.length !== 1) throw new Error('Use: post stop|resume|now|again|delete POST-ID (the ids are in: list)');
    await act({ path: p[0].path, action }); console.log('Done.');
  },
  async update() { const { update } = await import('./server.mjs'); console.log((await update()).changed ? 'Updated. Start it again with: npm start' : 'Already the newest version.'); }
};
if (!Object.hasOwn(commands, cmd || '')) { console.log('Commands: start, list, try POST-ID, add --from posts.json, post stop|resume|now|again|delete POST-ID, accounts, connect --env-file FILE, data-repo, run-here, update'); process.exit(cmd ? 1 : 0); }
try { await commands[cmd](); } catch (e) { console.error('✗ ' + scrub(e.message)); process.exitCode = 1; }
