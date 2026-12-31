// A pretend GitHub, Meta and Google on this computer. Tests never touch a real account.
import http from 'node:http';
import { createHash } from 'node:crypto';

export async function world() {
  const w = { blobs: new Map(), trees: new Map(), commits: new Map(), main: null, assets: new Map(), rel: false, ig: { media: [], containers: new Map(), uploads: [], comments: [] }, fb: { posts: [], videos: new Map(), photos: 0, comments: [] }, yt: { videos: [], sessions: new Map(), refresh: 'good' }, hits: [], break: {}, secrets: {}, workflows: { state: 'active', runs: 0 }, repos: new Set(['me/data', 'me/code']), n: 1000 };
  const sha = s => createHash('sha1').update(s).digest('hex'), id = () => String(++w.n);
  const putBlob = c => { const s = sha('blob' + c); w.blobs.set(s, c); return s; };
  const putTree = m => { const s = sha(JSON.stringify([...m].sort())); w.trees.set(s, new Map(m)); return s; };
  const putCommit = (tree, parent) => { const s = sha(tree + parent + ++w.n); w.commits.set(s, { tree, parent }); return s; };
  w.main = putCommit(putTree(new Map([['README.md', putBlob('hi')]])), null);
  w.files = () => Object.fromEntries([...w.trees.get(w.commits.get(w.main).tree)].map(([p, s]) => [p, w.blobs.get(s)]));
  w.write = (p, v) => { const t = new Map(w.trees.get(w.commits.get(w.main).tree)); v === null ? t.delete(p) : t.set(p, putBlob(typeof v === 'string' ? v : JSON.stringify(v))); w.main = putCommit(putTree(t), w.main); };
  w.asset = (bytes, name = 'a.mp4') => { const i = ++w.n; w.assets.set(i, { bytes, name }); return i; };
  w.posts = () => Object.entries(w.files()).filter(([p]) => /^(posts|done)\//.test(p)).flatMap(([path, s]) => { try { return [{ path, ...JSON.parse(s) }]; } catch { return []; } });

  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const buf = Buffer.concat(chunks), u = new URL(req.url, 'http://x'), p = u.pathname, m = req.method;
    const json = (v, s = 200, h = {}) => { res.writeHead(s, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(v)); };
    const f = /urlencoded/.test(req.headers['content-type'] || '') ? Object.fromEntries(new URLSearchParams(buf.toString())) : {};
    w.hits.push({ m, p, f, q: Object.fromEntries(u.searchParams), auth: req.headers.authorization });
    const hit = Object.keys(w.break).find(k => new RegExp(k).test(`${m} ${p}`));
    if (hit) { const b = w.break[hit]; const r = typeof b === 'function' ? b({ f, u, w }) : b; if (r === 'drop-after') { w.break[hit] = undefined; delete w.break[hit]; handle(true); return req.socket.destroy(); } if (r) return json(r.body, r.status || 400); }
    handle(false);
    function handle(silent) {
      const json = (v, s = 200, h = {}) => { if (silent) return; res.writeHead(s, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(v)); };
      let x;
      // GitHub
      if ((x = /^\/repos\/(me\/[\w-]+)(.*)$/.exec(p))) {
        const r = x[2], b = /json|octet|video|image|audio/.test(req.headers['content-type'] || '') || !buf.length ? null : null; void b;
        const j = () => JSON.parse(buf.toString());
        if (!w.repos.has(x[1])) return json({ message: 'Not Found' }, 404);
        if (r === '') return json({ private: x[1] !== 'me/code', permissions: { push: true }, pushed_at: new Date().toISOString(), default_branch: 'main' });
        if (r === '/git/ref/heads/main') return json({ object: { sha: w.main } });
        if ((x = /^\/git\/commits\/(\w+)$/.exec(r))) return json({ tree: { sha: w.commits.get(x[1]).tree } });
        if ((x = /^\/git\/trees\/(\w+)$/.exec(r))) return json({ tree: [...w.trees.get(x[1])].map(([path, s]) => ({ path, sha: s, type: 'blob' })) });
        if ((x = /^\/git\/blobs\/(\w+)$/.exec(r))) return json({ content: Buffer.from(w.blobs.get(x[1])).toString('base64') });
        if (r === '/git/blobs') return json({ sha: 'x' }, 201);
        if (r === '/git/trees') { const b = j(), t = new Map(w.trees.get(b.base_tree)); for (const e of b.tree) { if (e.sha === null) { if (!t.delete(e.path)) return json({ message: 'missing path' }, 422); } else t.set(e.path, putBlob(e.content)); } return json({ sha: putTree(t) }, 201); }
        if (r === '/git/commits') { const b = j(); return json({ sha: putCommit(b.tree, b.parents[0]) }, 201); }
        if (r === '/git/refs/heads/main') { const b = j(); if (w.commits.get(b.sha).parent !== w.main) return json({ message: 'Update is not a fast forward' }, 422); w.main = b.sha; return json({}); }
        if (r === '/releases/tags/media') return w.rel ? json({ id: 1 }) : json({ message: 'Not Found' }, 404);
        if (r === '/releases') { w.rel = true; return json({ id: 1 }, 201); }
        if (r === '/releases/1/assets') return json({ id: w.asset(buf, u.searchParams.get('name')), name: u.searchParams.get('name'), size: buf.length }, 201);
        if ((x = /^\/releases\/assets\/(\d+)$/.exec(r))) { if (!w.assets.has(+x[1])) return json({}, 404); if (m === 'DELETE') { w.assets.delete(+x[1]); res.writeHead(204); return res.end(); } res.writeHead(302, { Location: `${w.url}/signed/${x[1]}` }); return res.end(); }
        if (r === '/actions/secrets') return json({ secrets: Object.keys(w.secrets).map(name => ({ name })) });
        if (r === '/actions/workflows/post.yml') return json({ state: w.workflows.state });
        if (r.endsWith('/runs')) return json({ workflow_runs: [{ run_started_at: new Date(Date.now() - 6 * 60e3).toISOString(), conclusion: 'success', html_url: 'https://github.com/x' }] });
        if (r.endsWith('/dispatches')) { w.workflows.runs++; res.writeHead(204); return res.end(); }
        if (r.endsWith('/enable')) { w.workflows.state = 'active'; res.writeHead(204); return res.end(); }
        if (r.endsWith('/commits/main')) return json({ sha: '0'.repeat(40) });
      }
      if ((x = /^\/signed\/(\d+)$/.exec(p))) { const a = w.assets.get(+x[1]); res.writeHead(200, { 'Content-Type': a.name.endsWith('.jpg') ? 'image/jpeg' : 'video/mp4', 'Content-Length': a.bytes.length }); return res.end(a.bytes); }
      if (p.startsWith('/pic/')) { const b = w.pic?.(p.slice(5)) || Buffer.from([137, 80, 78, 71]); res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(b); }
      if (p === '/user') return json({ login: 'me' });
      if (p === '/user/repos') { const n = 'me/' + JSON.parse(buf).name; w.repos.add(n); return json({ private: JSON.parse(buf).private, default_branch: 'main' }, 201); }
      // Meta
      if (p.startsWith('/v27.0/') || p.startsWith('/ig-api-upload') || p.startsWith('/video-upload')) {
        const q = p.replace('/v27.0', ''), now = new Date(w.now?.() ?? Date.now()).toISOString();
        if (/expired/.test(req.headers.authorization || '')) return json({ error: { code: 190, message: 'Session has expired' } }, 400);
        if (q === '/oauth/access_token') return json({ access_token: 'long-user-token' });
        if (q === '/debug_token') return json({ data: { expires_at: 0, data_access_expires_at: 1800000000 } });
        if (q === '/me/accounts') return json({ data: [{ id: 'PAGE', name: 'My Page', access_token: 'page-token-123456', instagram_business_account: { id: 'IG', username: 'myshop' } }] });
        if (u.searchParams.get('fields') === 'profile_picture_url') return json({ profile_picture_url: `${w.url}/pic/ig-${q.slice(1)}` });
        if (q.endsWith('/picture')) return json({ data: { url: `${w.url}/pic/fb-${q.split('/')[1]}` } });
        if (q === '/ig_audio') return json({ data: [{ audio_id: '77', title: 'Garba Night', display_artist: 'DJ', duration_in_ms: 60000 }] });
        if (q === '/IG/media' && m === 'GET') return json({ data: w.ig.media.slice().reverse() });
        if (q === '/IG/media') { const c = { id: id(), ...f }; w.ig.containers.set(c.id, c); return json({ id: c.id }); }
        if (q === '/IG/media_publish') { const c = w.ig.containers.get(f.creation_id); if (c.done) return json({ error: { code: 9007, message: 'already published' } }, 400); c.done = true; const g = { id: id(), caption: c.caption, permalink: 'https://www.instagram.com/reel/x' + w.n, timestamp: now, c }; w.ig.media.push(g); return json({ id: g.id }); }
        if ((x = /^\/ig-api-upload\/.*\/(\d+)$/.exec(p))) { w.ig.uploads.push(buf.length); return json({ success: true }); }
        if (q === '/PAGE/video_reels' && m === 'GET') return json({ data: w.fb.posts.filter(z => z.reel).reverse() });
        if (q === '/PAGE/published_posts') return json({ data: w.fb.posts.filter(z => !z.reel).reverse() });
        if (/^\/PAGE\/video_(reels|stories)$/.test(q)) { if (f.upload_phase === 'start') { const v = id(); w.fb.videos.set(v, {}); return json({ video_id: v }); } w.fb.videos.get(f.video_id).live = true; w.fb.posts.push({ reel: q.endsWith('reels'), story: q.endsWith('stories'), id: f.video_id, description: f.description, title: f.title, permalink_url: '/reel/' + f.video_id, created_time: now }); return json({ success: true, post_id: 'P' + f.video_id }); }
        if ((x = /^\/video-upload\/.*\/(\d+)$/.exec(p))) { w.fb.videos.get(x[1]).bytes = buf.length; return json({ success: true }); }
        if (q === '/PAGE/photos') { w.fb.photos++; return json({ id: id() }); }
        if (q === '/PAGE/photo_stories') { w.fb.posts.push({ story: true, id: id(), created_time: now }); return json({ success: true, post_id: 'S1' }); }
        if (q === '/PAGE/feed') { const g = { id: 'PAGE_' + id(), message: f.message, form: f, permalink_url: '/p', created_time: now }; w.fb.posts.push(g); return json({ id: g.id }); }
        if ((x = /^\/(\w+)\/comments$/.exec(q))) { (w.ig.media.some(z => z.id === x[1]) ? w.ig : w.fb).comments.push(f.message); return json({ id: id() }); }
        if ((x = /^\/(\w+)$/.exec(q))) { const c = w.ig.containers.get(x[1]); if (c) return json({ status_code: c.done ? 'PUBLISHED' : 'FINISHED' }); const v = w.fb.videos.get(x[1]); if (v) return json({ status: { publishing_phase: { status: v.live ? 'complete' : 'not_started' } } }); return json({ permalink: w.ig.media.find(z => z.id === x[1])?.permalink, permalink_url: '/p/' + x[1] }); }
      }
      // Google
      if (p === '/token') { if (f.refresh_token && f.refresh_token !== w.yt.refresh) return json({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, 400); return json({ access_token: 'yt-access', refresh_token: 'good', scope: 'https://www.googleapis.com/auth/youtube.force-ssl' }); }
      if (p === '/youtube/v3/channels') return json({ items: [{ id: w.yt.channel?.id || 'UCabc', snippet: { title: w.yt.channel?.title || 'My Channel', thumbnails: { medium: { url: `${w.url}/pic/yt-${w.yt.channel?.id || 'UCabc'}` } } } }] });
      if (p === '/youtube/v3/playlists') return json({ items: [{ id: 'PL1', snippet: { title: 'Reels' } }] });
      if (p === '/youtube/v3/playlistItems' && m === 'GET') return json({ items: w.yt.videos.map(v => ({ snippet: { title: v.snippet.title, publishedAt: v.at, resourceId: { videoId: v.id } } })) });
      if (p === '/upload/youtube/v3/videos') { const s = id(); w.yt.sessions.set(s, { meta: JSON.parse(buf), q: Object.fromEntries(u.searchParams) }); return json({}, 200, { Location: `${w.url}/yt-session/${s}` }); }
      if ((x = /^\/yt-session\/(\d+)$/.exec(p))) { const s = w.yt.sessions.get(x[1]); if (req.headers['content-range'] === 'bytes */*') { if (s.video) return json(s.video); res.writeHead(308); return res.end(); } s.video = { id: 'vid' + x[1], bytes: buf.length, at: new Date(w.now?.() ?? Date.now()).toISOString(), ...s.meta }; w.yt.videos.push(s.video); return json(s.video); }
      if (p.startsWith('/youtube/') || p.startsWith('/upload/')) { w.yt.videos.extra = [...(w.yt.videos.extra || []), p]; return json({ id: 'ok' }); }
      json({ message: 'no such page in the test world: ' + m + ' ' + p }, 404);
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  w.url = `http://127.0.0.1:${server.address().port}`; w.close = () => { server.closeAllConnections(); server.close(); };
  Object.assign(process.env, { SCHEDULER_TEST_GITHUB: w.url, SCHEDULER_TEST_META: w.url, SCHEDULER_TEST_GOOGLE: w.url, SCHEDULER_TEST_FAST: '1' });
  return w;
}
