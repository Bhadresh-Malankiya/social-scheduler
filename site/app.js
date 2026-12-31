const KEY = document.querySelector('meta[name=key]').content;
const $ = s => document.querySelector(s), view = $('#view');
// Everything is put on the page as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false)); return e;
}
const put = (e, ...kids) => e.replaceChildren(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
async function api(path, body) {
  let r; try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'x-key': KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); }
  catch { throw new Error('The scheduler on this computer is not running. Start it again with: npm start'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status }); return j;
}
let toastT; const toast = m => { $('#toast').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').textContent = '', 5000); };
// A button that can't be pressed twice and shows what went wrong.
const btn = (label, fn, cls = '') => h('button.btn' + cls, { type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await fn(b); } catch (x) { const box = b.closest('.panel, .compose')?.querySelector('.err'); if (box) { box.textContent = x.message; box.scrollIntoView({ block: 'nearest' }); } else toast(x.message); } finally { b.disabled = false; } } }, label);
const day = d => new Date(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), clock = d => new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const local = d => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }, iso = v => v ? new Date(v).toISOString() : '';
const ago = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const STATE = { waiting: 'waiting', publishing: 'posting now', live: 'live', failed: 'not posted', check: 'please check', skipped: 'skipped' };
let S = {}, P = {}, posts = null, draft = null, busy = 0;
const acc = k => S.accounts?.find(a => a.key === k), accName = k => { const a = acc(k); return a ? `${P[a.platform].name} ${a.name}` : k.replace('ACCOUNT_', '').split('_')[0].toLowerCase(); };
const ready = () => S.gh === 'ok' && S.mine && S.dataRepo && S.runner;

async function loadSetup() { S = await api('setup'); health(); }
function health() {
  const e = $('#health'), t = S.timer; e.className = '';
  if (!ready()) { e.replaceChildren('Setup is not finished'); return; }
  const old = t?.last && Date.now() - new Date(t.last) > 3 * 3600e3, bad = !t?.on || old || t.result === 'failure';
  e.classList.toggle('bad', bad);
  e.replaceChildren(!t?.on ? 'The timer is off' : !t.last ? 'The timer has not run yet' : `${old ? 'The timer is late. ' : ''}Timer ran ${ago(t.last)}${t.result === 'failure' ? ' and had an error' : ''}`);
}

// ---------- schedule ----------
async function queue() {
  if (!ready() || !S.accounts.length) return h('div', {}, h('h1', {}, 'Post everywhere, on time'), h('p', {}, 'Choose a video, write the text, pick the time. GitHub posts it for you, also when this computer is off.'), h('p', {}, ready() ? 'Connect your first account to begin.' : 'There are a few steps to do once.'), h('a.btn.main', { href: ready() ? '#accounts' : '#setup' }, ready() ? 'Connect an account' : 'Start the setup'));
  posts = await api('posts');
  const all = posts.done.concat(posts.waiting), need = all.filter(p => p.broken || p.targets.some(t => ['failed', 'check'].includes(t.status.state))), box = h('div');
  const failing = Object.entries(posts.problems);
  box.append(h('div.head', {}, h('div', {}, h('h1', {}, 'Schedule'), h('p.quiet', {}, `${posts.waiting.length} waiting. Times are in ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`)),
    h('div.row', {}, btn(posts.settings.paused ? 'Start posting again' : 'Pause everything', async () => { await api('settings', { paused: !posts.settings.paused }); show(); }), btn('Refresh', show))));
  if (posts.settings.paused) box.append(h('div.note', {}, h('p', {}, 'Everything is paused. Nothing goes out until you start it again.')));
  if (!S.timer?.on) box.append(h('div.note.bad', {}, h('p', {}, 'The timer on GitHub is off, so nothing goes out.'), btn('Turn the timer on', async () => { await api('timer', { action: 'on' }); await loadSetup(); show(); })));
  else if (S.publicRepo && S.quietDays > 40) box.append(h('div.note', {}, h('p', {}, `GitHub turns timers off after 60 quiet days. Yours has been quiet for ${S.quietDays}.`), btn('Keep it on', async () => { await api('timer', { action: 'keep' }); await loadSetup(); show(); })));
  for (const [k, why] of failing) box.append(h('div.note.bad', {}, h('p', {}, `${accName(k)} has to be connected again. Its posts are kept and go out afterwards.`), h('p', {}, h('small', {}, why)), h('a.btn', { href: '#accounts' }, 'Connect again')));
  for (const a of S.accounts) if (a.until && new Date(a.until) - Date.now() < 14 * 864e5) box.append(h('div.note', {}, h('p', {}, `The login of ${accName(a.key)} ends on ${day(a.until)}. Connect it again before that.`)));
  if (need.length) box.append(h('h2', {}, 'Needs you'), ...need.map(row));
  const rest = posts.waiting.filter(p => !need.includes(p)); let last;
  if (!rest.length) box.append(h('p', {}, 'Nothing is waiting. ', h('a', { href: '#new' }, 'Schedule a post')));
  for (const p of rest) { const d = day(p.at); if (d !== last) { const n = rest.filter(x => day(x.at) === d).length; box.append(h('div.day', {}, d, h('small', {}, `${n} post${n > 1 ? 's' : ''}`))); last = d; } box.append(row(p)); }
  const done = posts.done.filter(p => !need.includes(p)).reverse();
  if (done.length || posts.months.length) { const list = h('div', {}, done.map(row)); box.append(h('h2', {}, 'Already out'), list, h('div.row', {}, posts.months.filter(m => !posts.shown.includes(m)).map(m => btn(new Date(m + '-02').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), async b => { list.append(...(await api('posts?month=' + m)).done.reverse().map(row)); b.remove(); }, '.small')))); }
  return box;
}
const act = (p, action, say) => async () => { const r = await api('act', { path: p.path, action }); toast(r.started === false ? say + ' GitHub did not start at once; it goes out with the next timer run.' : say); show(); };
function row(p) {
  if (p.broken) return h('div.post', {}, h('time', {}, '?'), h('span.pic'), h('div', {}, 'This post can’t be read'), h('div.acts', {}, btn('Delete', act(p, 'delete', 'Deleted.'), '.small.bad')), h('p.why', {}, p.broken));
  const st = p.targets.map(t => t.status.state), waiting = st.every(s => s === 'waiting'), bad = st.some(s => ['failed', 'check', 'skipped'].includes(s)), past = !p.path.startsWith('posts/');
  const notes = p.targets.filter(t => t.status.note), when = bad || past ? new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' : '';
  const title = p.text.trim().split('\n')[0] || p.targets.find(t => t.options?.title)?.options.title || p.media[0]?.name || 'No text';
  return h('div.post' + (p.stopped ? '.off' : ''), { },
    h('time', { dateTime: p.at }, when, clock(p.at)), p.thumb ? h('img.pic', { src: p.thumb, alt: '' }) : h('span.pic', {}, p.media.length ? p.media[0].kind : 'text'),
    h('div', {}, h('div.t', { title: p.text }, title), h('div.chips', {}, p.stopped && h('span.chip.stopped', {}, 'stopped'), p.targets.map(t => t.status.link ? h('a.chip.' + t.status.state, { href: t.status.link, target: '_blank', rel: 'noreferrer' }, `${accName(t.account)}${t.type === 'story' ? ' story' : ''}: ${STATE[t.status.state]}`) : h('span.chip.' + t.status.state, {}, `${accName(t.account)}${t.type === 'story' ? ' story' : ''}: ${STATE[t.status.state]}`)))),
    h('div.acts', {},
      waiting && !past && [btn('Edit', () => { draft = fromPost(p, true); location.hash = '#new'; }, '.small'), btn('Post now', () => confirmBtn(`Post this now on ${p.targets.map(t => accName(t.account)).join(', ')}?`) && act(p, 'now', 'Going out in a minute or two.')(), '.small'), btn(p.stopped ? 'Resume' : 'Stop', act(p, p.stopped ? 'resume' : 'stop', p.stopped ? 'It will go out.' : 'Stopped.'), '.small')],
      bad && btn('Post again', () => confirmBtn(st.includes('check') ? 'Have you looked at the account, and the post is not there?' : 'Post it again now?') && act(p, 'again', 'Trying again in a minute or two.')(), '.small'),
      (bad || past) && btn('Copy', () => { draft = fromPost(p, false); location.hash = '#new'; }, '.small'),
      !st.includes('publishing') && btn('Delete', () => confirmBtn(st.includes('live') ? 'Remove this from the list? It stays on the account itself.' : 'Delete this post? Its video is deleted here too.') && act(p, 'delete', 'Deleted.')(), '.small.bad')),
    notes.map(t => h('p.why' + (['failed', 'check'].includes(t.status.state) || t.status.tries ? '' : '.mild'), {}, `${accName(t.account)}: ${t.status.note}`)));
}
const confirmBtn = m => window.confirm(m);

// ---------- one post ----------
const nextHour = () => { const d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0); return d; };
const blank = () => ({ at: nextHour().toISOString(), text: '', media: [], sound: { mode: 'keep' }, targets: {}, skipAfterHours: '' });
function fromPost(p, same) {
  const d = { ...blank(), at: same || new Date(p.at) > new Date() ? p.at : nextHour().toISOString(), text: p.text, media: structuredClone(p.media), sound: { ...p.sound }, thumb: p.thumb, skipAfterHours: p.skipAfterHours || '' };
  for (const t of p.targets) (d.targets[t.account] ??= []).push({ type: t.type, text: t.text, options: structuredClone(t.options || {}) });
  if (same) { d.path = p.path; d.sha = p.sha; } return d;
}
const toPost = d => ({ at: d.at, text: d.text, media: d.media.map(({ url0, file, ...m }) => m), sound: d.sound, thumb: d.thumb, skipAfterHours: d.skipAfterHours, targets: Object.entries(d.targets).flatMap(([account, list]) => list.map(t => ({ account, type: t.type, text: t.text, options: t.options }))) });

function send(file, onstep) { // straight from the browser to this computer's scheduler, then into your private repo
  return new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('POST', '/api/media'); x.setRequestHeader('x-key', KEY); x.setRequestHeader('x-name', encodeURIComponent(file.name)); busy++;
    x.upload.onprogress = e => onstep?.(e.loaded / e.total); x.onloadend = () => { busy--; let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status === 200 ? ok(j) : no(new Error(j.error || 'The upload stopped. Try again.')); }; x.send(file); });
}
async function look(file) { // length, size and a small picture for the list
  const url = URL.createObjectURL(file), shrink = (el, w, hh) => { const c = document.createElement('canvas'); c.width = 132; c.height = 174; const s = Math.max(132 / w, 174 / hh); c.getContext('2d').drawImage(el, (132 - w * s) / 2, (174 - hh * s) / 2, w * s, hh * s); return c.toDataURL('image/jpeg', .72); };
  try {
    if (file.type.startsWith('image/')) { const i = new Image(); i.src = url; await i.decode(); return { url0: url, width: i.naturalWidth, height: i.naturalHeight, thumb: shrink(i, i.naturalWidth, i.naturalHeight) }; }
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url;
    const wait = n => new Promise((ok, no) => { v.addEventListener(n, ok, { once: true }); v.addEventListener('error', no, { once: true }); setTimeout(no, 8000); });
    await wait('loadeddata'); const info = { url0: url, seconds: v.duration, width: v.videoWidth, height: v.videoHeight }; v.currentTime = Math.min(1, v.duration / 3); await wait('seeked'); return { ...info, thumb: shrink(v, v.videoWidth, v.videoHeight) };
  } catch { return { url0: url }; }
}
const picker = (label, hint, accept, multiple, got) => { const i = h('input', { type: 'file', accept, multiple, onchange: () => { got([...i.files]); i.value = ''; } }), l = h('label.drop', {}, h('strong', {}, label), h('br'), h('small', {}, hint), i); l.ondragover = e => { e.preventDefault(); l.classList.add('over'); }; l.ondragleave = () => l.classList.remove('over'); l.ondrop = e => { e.preventDefault(); l.classList.remove('over'); got([...e.dataTransfer.files].slice(0, multiple ? 99 : 1)); }; return l; };
const field = (label, input, help) => h('label.f', {}, h('span', {}, label), input, help && h('small', {}, help));
const tick = (label, checked, on) => h('label.c', {}, h('input', { type: 'checkbox', checked, onchange: e => on(e.target.checked) }), label);
const pick = (list, value, on) => { const s = h('select', { onchange: () => on(s.value) }, list.map(([v, l]) => h('option', { value: v }, l))); s.value = value ?? list[0]?.[0] ?? ''; return s; };

function compose() {
  if (!S.accounts?.length) return queue();
  const d = draft ||= blank(), files = h('div'), sound = h('div'), accs = h('div'), err = h('p.err', { role: 'alert' }), side = h('div.side');
  const paintSide = () => { const m = d.media[0], src = m && (m.url0 || m.url || (m.asset && `/media/${m.asset}?k=${KEY}`)); put(side, h('h3', {}, 'Preview'), m ? (m.kind === 'video' ? h('video.preview', { src, controls: true, playsInline: true }) : h('img.preview', { src, alt: '' })) : h('p.quiet', {}, 'Your video or picture shows here.'), h('div.cap', {}, d.text)); };
  const cap = () => { const c = side.querySelector('.cap'); if (c) c.textContent = d.text; };
  const paintFiles = () => { files.replaceChildren(...d.media.map((m, i) => h('div.file', {}, h('span', {}, m.name || m.url), m.pct != null && h('progress', { value: m.pct, max: 1 }), i > 0 && btn('Move up', () => { d.media.splice(i - 1, 0, d.media.splice(i, 1)[0]); paintFiles(); }, '.small'), btn('Remove', () => { d.media.splice(i, 1); if (!i) d.thumb = d.media[0]?.thumb0; all(); }, '.small')))); };
  const add = async list => { err.textContent = ''; await Promise.all(list.map(async f => { const m = { kind: f.type.split('/')[0], name: f.name, pct: 0 }; d.media.push(m); all(); const { thumb, ...info } = await look(f); Object.assign(m, info); m.thumb0 = thumb; if (d.media[0] === m) d.thumb = thumb; paintSide(); fit(); try { const r = await send(f, x => { m.pct = x; const bar = files.querySelectorAll('progress')[d.media.filter(z => z.pct != null).indexOf(m)]; if (bar) bar.value = x; }); Object.assign(m, { asset: r.asset, size: r.size, kind: r.kind }); } catch (e) { d.media.splice(d.media.indexOf(m), 1); err.textContent = `${f.name}: ${e.message}`; } delete m.pct; paintFiles(); })); all(); };
  const link = h('input', { type: 'url', placeholder: 'https://…/video.mp4' });

  const paintSound = () => {
    const s = d.sound, video = d.media.some(m => m.kind === 'video'); sound.hidden = !video; if (!video) return;
    const vol = (label, k) => h('label.f', {}, h('span', {}, `${label}: `, h('output', {}, `${s[k] ?? 100}%`)), h('input', { type: 'range', min: 0, max: 200, step: 5, value: s[k] ?? 100, oninput: e => { s[k] = +e.target.value; e.target.previousSibling.querySelector('output').textContent = e.target.value + '%'; } }));
    put(sound, h('h2', {}, 'Sound'), field('What should people hear?', pick([['keep', 'The video’s own sound'], ['mute', 'No sound (mute)'], ['replace', 'My song instead of the video’s sound'], ['mix', 'My song together with the video’s sound']], s.mode, v => { s.mode = v; paintSound(); })),
      s.mode === 'mute' && h('p', {}, h('small', {}, 'Good when you want to add a song by hand in the app afterwards.')),
      ['replace', 'mix'].includes(s.mode) && h('div.panel', {}, s.asset ? h('div.file', {}, h('span', {}, s.name), btn('Change', () => { delete s.asset; paintSound(); }, '.small')) : picker('Choose the song', 'mp3, m4a or wav', 'audio/*,.mp3,.m4a,.wav', false, async ([f]) => { if (!f) return; const bar = h('progress', { max: 1, value: 0 }); sound.querySelector('.drop').replaceWith(bar); try { const r = await send(f, x => bar.value = x); Object.assign(s, { asset: r.asset, name: f.name }); } catch (e) { err.textContent = e.message; } paintSound(); }),
        h('p', {}, h('small', {}, 'Use only music you are allowed to use. The platforms can mute or block a post with someone else’s song.')),
        field('Start the song at second', h('input', { type: 'number', min: 0, step: .5, value: s.start || 0, oninput: e => s.start = +e.target.value })), vol('Song volume', 'volume'), s.mode === 'mix' && vol('Video volume', 'originalVolume'), tick('Fade out at the end', s.fade !== false, v => s.fade = v)));
  };
  const fit = () => { // choose the kind of post that suits the files
    const v = d.media.filter(m => m.kind === 'video').length, n = d.media.length;
    for (const [k, list] of Object.entries(d.targets)) for (const t of list) { const T = P[acc(k)?.platform]?.types; if (!T) continue; const ok = x => n >= x.media[0] && n <= x.media[1] && d.media.every(m => x.kinds.includes(m.kind)); if (!T[t.type] || !ok(T[t.type])) { const y = Object.keys(T).find(x => ok(T[x])); if (y) t.type = y; } } void v;
  };
  const paintAccs = () => accs.replaceChildren(h('h2', {}, 'Where'), ...S.accounts.map(a => {
    const pf = P[a.platform], list = d.targets[a.key];
    return h('div.acc', {}, tick(`${pf.name} ${a.name}`, !!list, v => { if (v) { d.targets[a.key] = [{ type: Object.keys(pf.types)[0], options: {} }]; fit(); } else delete d.targets[a.key]; paintAccs(); }),
      list && h('div.in', {}, list.map((t, i) => h('div', {}, h('div.row', {}, Object.keys(pf.types).length > 1 && field('Kind of post', pick(Object.entries(pf.types).map(([k, x]) => [k, x.label]), t.type, v => { t.type = v; paintAccs(); })), list.length > 1 && btn('Remove', () => { list.splice(i, 1); paintAccs(); }, '.small')), options(a, pf, t))),
        pf.types.story && !list.some(t => t.type === 'story') && d.media.length === 1 && btn('Also post it as a story', () => { list.push({ type: 'story', options: {} }); paintAccs(); }, '.small')));
  }));
  function options(a, pf, t) {
    const o = t.options, mine = Object.entries(pf.options).filter(([, x]) => !x.types || x.types.includes(t.type)), first = mine.filter(([, x]) => x.needed), more = mine.filter(([, x]) => !x.needed);
    const one = ([k, x]) => {
      if (x.kind === 'yesno') return tick(x.label, o[k] ?? x.start ?? false, v => o[k] = v);
      if (x.kind === 'choice') return field(x.label, pick(x.choices, o[k] ?? x.start, v => o[k] = v), x.help);
      if (x.kind === 'long') return field(x.label, h('textarea', { value: o[k] || '', oninput: e => o[k] = e.target.value }), x.help);
      if (x.kind === 'number') return field(x.label, h('input', { type: 'number', min: 0, step: .1, value: o[k] !== undefined ? o[k] / (x.scale || 1) : '', oninput: e => o[k] = e.target.value === '' ? undefined : Math.round(e.target.value * (x.scale || 1)) }), x.help);
      if (x.kind === 'file') { const b = h('div.f', {}, h('span', {}, x.label)), paint = () => put(b, h('span', {}, x.label), o[k] ? h('div.file', {}, h('span', {}, o[k].name), btn('Remove', () => { delete o[k]; paint(); }, '.small')) : h('input', { type: 'file', accept: 'image/*', onchange: async e => { try { const r = await send(e.target.files[0]); o[k] = { asset: r.asset, name: r.name }; paint(); } catch (y) { err.textContent = y.message; } } }), x.help && h('small', {}, x.help)); paint(); return b; }
      if (x.kind === 'playlist') { const s = h('select', { onchange: () => o[k] = s.value }, h('option', { value: '' }, 'None'), o[k] && h('option', { value: o[k] }, 'Chosen playlist')); s.value = o[k] || ''; api('playlists?account=' + a.key).then(l => { s.replaceChildren(h('option', { value: '' }, 'None'), ...Object.values(l).map(p => h('option', { value: p.id }, p.name))); s.value = o[k] || ''; }).catch(() => {}); return field(x.label, s); }
      if (x.kind === 'song') return song(a, o, k, x);
      return field(x.label, h('input', { value: Array.isArray(o[k]) ? o[k].join(', ') : o[k] || '', oninput: e => o[k] = e.target.value }), x.help);
    };
    return h('div', {}, first.map(one), h('details', { open: t.open, ontoggle: e => t.open = e.target.open }, h('summary', {}, 'More options'), field('Different text for this account', h('textarea', { value: t.text || '', placeholder: 'Leave empty to use the text above', oninput: e => t.text = e.target.value })), more.map(one)));
  }
  function song(a, o, k, x) {
    const b = h('div.f'), paint = found => {
      const s = o[k], q = h('input', { type: 'search', placeholder: 'Song or artist' });
      const find = async () => { const list = Object.values(await api(`songs?account=${a.key}&q=${encodeURIComponent(q.value)}`)); paint(list); };
      q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); find().catch(y => err.textContent = y.message); } };
      put(b, h('span', {}, x.label), s ? h('div', {}, h('div.file', {}, h('span', {}, s.title), btn('Remove', () => { delete o[k]; paint(); }, '.small')), h('div.two', {}, field('Song volume, 1 to 100', h('input', { type: 'number', min: 1, max: 100, value: s.volume, oninput: e => s.volume = +e.target.value })), field('Video volume, 0 to 100', h('input', { type: 'number', min: 0, max: 100, value: s.originalVolume, oninput: e => s.originalVolume = +e.target.value })))) : h('div.row', {}, h('div', {}, q), btn('Search', find, '.small')),
        found && !s ? h('div.songs', {}, found.length ? found.map(m => h('div', {}, h('span', {}, m.title, h('br'), h('small', {}, m.artist)), m.preview && h('audio', { src: m.preview, controls: true, preload: 'none' }), btn('Use', () => { o[k] = { id: m.id, title: `${m.title}${m.artist ? ', ' + m.artist : ''}`, volume: 100, originalVolume: 0 }; paint(); }, '.small'))) : h('div', {}, 'Nothing found. Instagram gives apps only part of its music.')) : '', h('small', {}, x.help));
    }; paint(); return b;
  }
  const all = () => { fit(); paintFiles(); paintSound(); paintAccs(); paintSide(); };
  all();
  const save = async stay => { err.textContent = ''; if (d.media.some(m => m.pct != null)) throw new Error('Wait until the upload is finished.'); const p = toPost(d); if (d.path) await api('edit', { path: d.path, sha: d.sha, post: p }); else await api('posts', { posts: [p] }); toast(new Date(d.at) < new Date() ? 'Saved. The time has passed, so it goes out with the next timer run.' : `Scheduled for ${day(d.at)}, ${clock(d.at)}.`); draft = stay ? { ...blank(), at: d.at, targets: Object.fromEntries(Object.entries(d.targets).map(([k, l]) => [k, l.map(t => ({ type: t.type, options: Object.fromEntries(['privacy', 'category', 'shareToFeed', 'notify', 'kids', 'ai'].filter(x => t.options[x] !== undefined).map(x => [x, t.options[x]])) }))])) } : null; if (stay) show(); else location.hash = '#queue'; };
  return h('div', {}, h('div.head', {}, h('h1', {}, d.path ? 'Change this post' : 'New post')), h('div.compose', {}, h('div', {},
    picker('Drop a video or pictures here', 'or press to choose. mp4, mov, jpg, png, webp. Several pictures become a carousel.', 'video/mp4,video/quicktime,image/jpeg,image/png,image/webp', true, add), files,
    h('details', {}, h('summary', {}, 'Use a link instead'), h('div.row', {}, h('div', {}, link), btn('Add link', () => { if (!/^https:\/\/\S+/.test(link.value)) throw new Error('The link has to start with https://'); d.media.push({ kind: /\.(jpe?g|png|webp)(\?|$)/i.test(link.value) ? 'image' : 'video', url: link.value, name: link.value.split('/').pop().slice(0, 80) }); link.value = ''; all(); }, '.small')), h('small', {}, 'It has to open the file itself, and still work on the day of posting.')),
    h('br'), field('Text', h('textarea', { value: d.text, rows: 7, oninput: e => { d.text = e.target.value; cap(); } })), sound, accs,
    h('h2', {}, 'When'), h('div.two', {}, field('Date and time', h('input', { type: 'datetime-local', value: local(d.at), onchange: e => d.at = iso(e.target.value) })), field('If it is missed, don’t post after this many hours', h('input', { type: 'number', min: 1, placeholder: 'Post it anyway', value: d.skipAfterHours, oninput: e => d.skipAfterHours = e.target.value }), 'Useful for things like New Year.')),
    err, h('div.row', {}, btn(d.path ? 'Save changes' : 'Schedule', () => save(false), '.main'), !d.path && btn('Schedule and add another', () => save(true)), btn('Cancel', () => { draft = null; location.hash = '#queue'; }))), side));
}

// ---------- many posts ----------
let bulk;
function many() {
  if (!S.accounts?.length) return queue();
  const b = bulk ||= { times: '13:00, 19:00', from: local(Date.now() + 864e5).slice(0, 10), items: [], on: {} }, list = h('div'), err = h('p.err', { role: 'alert' });
  const taken = new Set((posts?.waiting || []).map(p => local(p.at)));
  const slots = n => { const t = b.times.split(/[,\s]+/).filter(x => /^\d{1,2}:\d\d$/.test(x)).map(x => x.padStart(5, '0')).sort(), out = []; if (!t.length) throw new Error('Write the times like 13:00, 19:00'); for (let i = 0; out.length < n && i < 1500; i++) { const d = new Date(b.from + 'T12:00'); d.setDate(d.getDate() + i); for (const x of t) { const v = local(d).slice(0, 10) + 'T' + x; if (out.length < n && new Date(v) > new Date() && !taken.has(v)) out.push(v); } } return out; };
  const spread = () => { try { const s = slots(b.items.length); b.items.forEach((x, i) => x.at = s[i]); err.textContent = ''; } catch (e) { err.textContent = e.message; } paint(); };
  const paint = () => list.replaceChildren(...b.items.map((x, i) => h('div.many', {}, x.thumb ? h('img.pic', { src: x.thumb, alt: '' }) : h('span.pic'), h('div', {}, h('small', {}, x.name), h('textarea', { value: x.text, placeholder: 'Text', 'aria-label': 'Text for ' + x.name, oninput: e => x.text = e.target.value }), Object.keys(b.on).some(k => acc(k)?.platform === 'youtube') && h('input', { value: x.title || '', placeholder: 'YouTube title', 'aria-label': 'YouTube title', oninput: e => x.title = e.target.value })), h('input', { type: 'datetime-local', value: x.at, 'aria-label': 'Time', onchange: e => x.at = e.target.value }), x.pct != null ? h('progress', { value: x.pct, max: 1 }) : x.error ? h('span.err', {}, x.error) : btn('Remove', () => { b.items.splice(i, 1); paint(); }, '.small'))));
  const add = async files => { const fresh = files.filter(f => f.type.startsWith('video/')).map(f => ({ f, name: f.name, text: '', pct: 0 })); b.items.push(...fresh); spread(); for (const x of fresh) { const { url0, thumb, ...info } = await look(x.f); URL.revokeObjectURL(url0); Object.assign(x, { thumb, info }); paint(); try { const r = await send(x.f, v => { x.pct = v; const bar = list.children[b.items.indexOf(x)]?.querySelector('progress'); if (bar) bar.value = v; }); x.media = { kind: 'video', asset: r.asset, size: r.size, name: x.name, ...info }; } catch (e) { x.error = e.message; } delete x.pct; delete x.f; paint(); } };
  paint();
  return h('div', {}, h('h1', {}, 'Add many'), h('p.quiet', {}, 'Choose all your videos at once. Each becomes its own post and takes the next free time. There is no limit on how many you add.'),
    h('div.two', {}, field('Start on', h('input', { type: 'date', value: b.from, onchange: e => { b.from = e.target.value; spread(); } })), field('Times on each day', h('input', { value: b.times, onchange: e => { b.times = e.target.value; spread(); } }), 'With commas, 24 hour clock.')),
    h('h2', {}, 'Where'), S.accounts.map(a => tick(`${P[a.platform].name} ${a.name}`, !!b.on[a.key], v => { v ? b.on[a.key] = 1 : delete b.on[a.key]; paint(); })), h('br'),
    picker('Drop your videos here', 'or press to choose', 'video/mp4,video/quicktime', true, add), list, h('div.compose', {}, h('div', {}, err, btn('Schedule all', async () => { err.textContent = ''; const x = b.items.filter(i => !i.error); if (!x.length) throw new Error('Choose your videos first.'); if (x.some(i => i.pct != null)) throw new Error('Wait until all uploads are finished.'); const r = await api('posts', { posts: x.map(i => ({ at: iso(i.at), text: i.text, media: [i.media], thumb: i.thumb, targets: Object.keys(b.on).map(k => ({ account: k, type: Object.keys(P[acc(k).platform].types)[0], options: acc(k).platform === 'youtube' ? { title: i.title } : {} })) })) }); bulk = null; toast(`${r.added} posts scheduled.`); location.hash = '#queue'; }, '.main'))));
}

// ---------- accounts ----------
function accountsView() {
  const inp = (type = 'text', ph = '') => h('input', { type, placeholder: ph, autocomplete: 'off', spellcheck: false }), id = inp(), sec = inp('password'), tok = inp('password'), cid = inp(), cs = inp('password');
  if (!ready()) return h('div', {}, h('h1', {}, 'Accounts'), h('p', {}, 'Finish the first steps of the setup, then connect your accounts here.'), h('a.btn.main', { href: '#setup' }, 'Open the setup'));
  return h('div', {}, h('h1', {}, 'Accounts'), h('p', {}, 'Connect as many as you like. Each login is kept in two places only: this computer, and GitHub’s locked secrets, which nobody can read back.'),
    S.accounts.map(a => h('div.panel', {}, h('div.row', {}, h('strong', {}, `${P[a.platform].name} ${a.name}`), a.until && h('small', {}, `login ends ${day(a.until)}`), S.missing?.includes(a.name) && h('span.chip.failed', {}, 'missing on GitHub, connect again'), btn('Disconnect', async () => { if (!confirmBtn(`Disconnect ${a.name}? Its waiting posts stay, but don't go out.`)) return; await api('disconnect', { key: a.key }); await loadSetup(); show(); }, '.small.bad')), a.unsure && h('p', {}, h('small', {}, 'Connected without the app secret, so the end date of the login is not known.')), h('p.err'))),
    h('h2', {}, 'Instagram and Facebook'), h('div.panel', {}, h('p', {}, 'Your Instagram has to be a professional account that is linked to a Facebook Page. You make a small app at Meta once; no review is needed for your own accounts.'),
      h('details', {}, h('summary', {}, 'Show me the steps'), h('ol', {}, h('li', {}, 'Open ', h('a', { href: 'https://developers.facebook.com/apps', target: '_blank', rel: 'noreferrer' }, 'Meta for Developers'), ', press Create app, and choose the use cases for managing your Page and for Instagram with Facebook login.'), h('li', {}, 'Under App settings, Basic, copy the App ID and the App secret into the boxes below.'), h('li', {}, 'Open the ', h('a', { href: 'https://developers.facebook.com/tools/explorer/', target: '_blank', rel: 'noreferrer' }, 'Graph API Explorer'), ', choose your app, and add these permissions:'), h('pre', {}, 'pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement, instagram_basic, instagram_content_publish, instagram_manage_comments'), h('li', {}, 'Press Generate access token, tick your Page and its Instagram account, and copy the token into the third box.'), h('li', {}, 'Publish the app (App mode: Live). Until then only you can see what it posts.'))),
      field('App ID', id), field('App secret', sec, 'With it, the login lasts. Without it, it ends within hours.'), field('Access token', tok), h('p.err', { role: 'alert' }), btn('Connect Instagram and Facebook', async () => { const l = await api('connect/meta', { appId: id.value, appSecret: sec.value, token: tok.value }); id.value = sec.value = tok.value = ''; toast(`Connected: ${Object.values(l).map(a => a.name).join(', ')}`); await loadSetup(); show(); }, '.main')),
    h('h2', {}, 'YouTube'), h('div.panel', {}, h('p', {}, S.google ? 'Your Google app is saved. Press Connect and choose the channel; do it once for each channel.' : 'You make a small app at Google once. After that, each channel is one press.'),
      h('details', { open: !S.google }, h('summary', {}, S.google ? 'Use another Google app' : 'Steps'), h('ol', {}, h('li', {}, 'In the ', h('a', { href: 'https://console.cloud.google.com/projectcreate', target: '_blank', rel: 'noreferrer' }, 'Google Cloud console'), ', make a project.'), h('li', {}, 'Turn on the ', h('a', { href: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com', target: '_blank', rel: 'noreferrer' }, 'YouTube Data API v3'), '.'), h('li', {}, 'Under ', h('a', { href: 'https://console.cloud.google.com/auth/overview', target: '_blank', rel: 'noreferrer' }, 'Google Auth Platform'), ', choose External, fill in the names, and add your own email as a test user.'), h('li', {}, 'Under Audience, press Publish app. If you leave it in Testing, Google ends the login every 7 days. If the button is grey, fill in the home page and privacy policy links under Branding first.'), h('li', {}, 'Under Clients, create a client of the kind Desktop app, and copy its two values here.')), field('Client ID', cid), field('Client secret', cs), h('p', {}, h('small', {}, 'Google will warn that the app is not verified. It is your own app: press Advanced, then continue.'))),
      h('p.err', { role: 'alert' }), btn('Connect a YouTube channel', async () => { location.href = (await api('connect/google', { clientId: cid.value, clientSecret: cs.value })).url; }, '.main')));
}

// ---------- setup ----------
function setupView() {
  const s = S, owner = s.owner || 'you', tok = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' });
  const done = [s.gh === 'ok', s.gh === 'ok' && !!s.mine, !!s.dataRepo, s.runner, s.accounts.length > 0, !!s.timer?.on && !!s.timer.last], next = done.indexOf(false);
  const step = (i, title, ...kids) => h('div.panel.step' + (done[i] ? '.done' : ''), {}, h('b', {}, done[i] ? '✓' : i + 1), h('div', {}, h('h3', {}, title), done[i] || i === next ? kids : null, h('p.err', { role: 'alert' })));
  const again = btn('Check again', async () => { await loadSetup(); show(); }, '.small'), pat = `https://github.com/settings/personal-access-tokens/new?name=social-scheduler&description=${encodeURIComponent('Lets the timer read your posts')}&target_name=${owner}&expires_in=366&contents=write`;
  return h('div', {}, h('h1', {}, 'Setup'), h('p.quiet', {}, next < 0 ? 'All done.' : `Step ${next + 1} of 6. You do this once.`),
    step(0, 'Sign in to GitHub on this computer', !done[0] && [s.gh === 'install' ? h('p', {}, 'Install the GitHub tool from ', h('a', { href: 'https://cli.github.com', target: '_blank', rel: 'noreferrer' }, 'cli.github.com'), ', then run this in the Terminal:') : h('p', {}, 'Run this in the Terminal:'), h('pre', {}, 'gh auth login -s workflow'), again]),
    step(1, 'Your own copy of the scheduler', done[1] ? h('p', {}, s.repo) : [h('p', {}, s.problem || `${s.repo} belongs to someone else. Make your own copy (a fork) and start from there:`), h('pre', {}, 'gh repo fork Bhadresh-Malankiya/social-scheduler --clone\ncd social-scheduler\nnpm start'), again]),
    step(2, 'A private place for your posts', done[2] ? h('p', {}, s.dataRepo, '. Private: only you can open it.') : [h('p', {}, 'Your texts, videos and dates are kept in a second repo that only you can see. The public one never holds them.'), btn('Make the private repo', async () => { await api('data-repo', {}); await loadSetup(); show(); }, '.main')]),
    step(3, 'Let the timer open that private place', h('ol', {}, h('li', {}, 'Open ', h('a', { href: pat, target: '_blank', rel: 'noreferrer' }, 'this GitHub page'), '. Most of it is filled in.'), h('li', {}, 'Under Repository access choose Only select repositories, and pick ', h('code', {}, s.dataRepo?.split('/')[1] || 'social-scheduler-data'), '. Nothing else.'), h('li', {}, 'Check that Permissions shows Contents: Read and write. Press Generate token and paste it here.')), field(done[3] ? 'New token, when the old one ends' : 'Token', tok), btn('Save the token', async () => { await api('runner', { token: tok.value }); tok.value = ''; toast('Saved in GitHub’s secrets.'); await loadSetup(); show(); }, done[3] ? '' : '.main')),
    step(4, 'Connect your accounts', h('p', {}, s.accounts.length ? s.accounts.map(a => `${P[a.platform].name} ${a.name}`).join(', ') : 'Instagram, Facebook and YouTube.'), h('a.btn', { href: '#accounts' }, 'Open Accounts')),
    step(5, 'Turn on the timer', s.publicRepo === false && h('p.note', {}, `${s.repo} is private. A timer every 15 minutes uses more than the free minutes GitHub gives private repos. Public repos are free.`), h('p', {}, s.timer?.on ? `It is on${s.timer.last ? `, and last ran ${ago(s.timer.last)}` : ''}. ` : 'In a copy, GitHub leaves timers off until you allow them. ', s.repo && h('a', { href: `https://github.com/${s.repo}/actions`, target: '_blank', rel: 'noreferrer' }, 'Open it on GitHub')), h('div.row', {}, !s.timer?.on && btn('Turn on', async () => { await api('timer', { action: 'on' }); await loadSetup(); show(); }, '.main'), s.timer?.on && btn('Run it now', async () => { await api('timer', { action: 'run' }); toast('Started. Press Check again in a minute.'); }), again)),
    h('h2', {}, 'Settings'), settingsPanel(), h('h2', {}, 'Updates'), updatePanel());
}
function settingsPanel() {
  const gap = h('input', { type: 'number', min: 0, max: 1440, value: posts?.settings.gapMinutes ?? 60 });
  if (S.dataRepo && !posts) api('posts').then(p => { posts = p; gap.value = p.settings.gapMinutes; }).catch(() => {});
  return h('div.panel', {}, field('Minutes between missed posts', gap, 'If the timer was off for a while, missed posts go out one after another with this pause on each account. Posts that are on time are never held back.'), h('p.err'), btn('Save', async () => { await api('settings', { gapMinutes: gap.value }); toast('Saved.'); }));
}
function updatePanel() {
  const box = h('div.panel', {}, h('p', {}, 'New versions keep your posts, accounts and settings.'), h('p.err', { role: 'alert' }), btn('Look for a new version', async b => {
    const u = await api('update'); if (!u.available) { toast('You have the newest version.'); return; }
    b.replaceWith(btn('Update and restart', async () => { await api('update', {}); toast('Updated. Starting again…'); for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 700)); if (await fetch('/icon.svg').then(r => r.ok, () => false)) return location.reload(); } throw new Error('It did not come back. Run npm start in the Terminal.'); }, '.main')); toast('There is a new version.');
  })); return box;
}

// ---------- pages ----------
const views = { queue, new: compose, many, accounts: accountsView, setup: setupView };
let turn = 0;
async function show() {
  const v = location.hash.slice(1) || 'queue', mine = ++turn; for (const a of document.querySelectorAll('nav [data-v]')) { a.classList.toggle('on', a.dataset.v === v); a.toggleAttribute('aria-current', a.dataset.v === v); }
  try { const page = await (views[v] || queue)(); if (mine === turn) view.replaceChildren(page); } catch (e) { if (mine === turn) view.replaceChildren(h('div.note.bad', {}, h('p', {}, e.message), btn('Try again', () => location.reload()))); }
}
addEventListener('hashchange', () => { show(); scrollTo(0, 0); });
addEventListener('beforeunload', e => { if (busy || draft?.media.length || bulk?.items.length) e.preventDefault(); });
try { P = await api('platforms'); await loadSetup(); await show(); } catch (e) { view.replaceChildren(h('div.note.bad', {}, h('p', {}, e.message), h('button.btn', { onclick: () => location.reload() }, 'Try again'))); }
setInterval(() => { if (!document.hidden) loadSetup().catch(() => {}); if (!document.hidden && !busy && ['', '#queue'].includes(location.hash)) show(); }, 90_000);
