// Writing one post, and adding many at once.
import { addDays, api, btn, chips, dayName, drop, err, field, h, icon, input, KEY, key, look, mark, named, problem, put, seg, select, send, slider, time, toast, toggle, when } from './ui.js';
import { takeoff } from './motion.js';
import { acc, accName, face, go, groups, loadPosts, st } from './store.js';

const nextHour = () => { const d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0); return d; };
export const blank = (at = nextHour()) => ({ at: new Date(at).toISOString(), text: '', media: [], sound: { mode: 'keep' }, targets: {}, skipAfterHours: '' });
export function fromPost(p, same) {
  const d = { ...blank(), at: same || new Date(p.at) > new Date() ? p.at : nextHour().toISOString(), text: p.text, media: structuredClone(p.media), sound: { ...p.sound }, thumb: p.thumb, skipAfterHours: p.skipAfterHours || '' };
  for (const t of p.targets) if (acc(t.account)) (d.targets[t.account] ??= []).push({ type: t.type, text: t.text, options: structuredClone(t.options || {}) });
  if (same) { d.path = p.path; d.sha = p.sha; } return d;
}
const toPost = d => ({ at: d.at, text: d.text, media: d.media.map(({ local, thumb0, pct, ...m }) => m), sound: d.sound, thumb: d.thumb, skipAfterHours: d.skipAfterHours, targets: Object.entries(d.targets).flatMap(([account, l]) => l.map(t => ({ account, type: t.type, text: t.text, options: t.options }))) });
const planned = () => { const m = {}; for (const p of st.posts?.waiting || []) if (p.at) { const k = key(new Date(p.at)); m[k] = (m[k] || 0) + 1; } return k => m[k] || 0; };

// Choosing accounts: a whole group with one press, or one by one.
function accountPicker(has, set, after) {
  const box = h('div'), paint = () => {
    const all = st.S.accounts, g = [...(all.length > 2 ? [{ name: 'All accounts', accounts: all.map(a => a.key) }] : []), ...groups()];
    put(box, g.length > 0 && h('div.pills', {}, g.map(x => { const on = x.accounts.every(has); return h('button.pill' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(on), onclick: () => { x.accounts.forEach(k => set(k, !on)); paint(); after(); } }, icon(on ? 'check' : 'people', 16), x.name, h('small', {}, x.accounts.length)); })),
      h('div.accs', {}, all.map(a => h('button.acct' + (has(a.key) ? '.on' : ''), { type: 'button', 'aria-pressed': String(has(a.key)), onclick: () => { set(a.key, !has(a.key)); paint(); after(); } }, face(a), h('span', {}, h('strong', {}, a.name), h('small', {}, st.P[a.platform].name)), h('i.tick', {}, icon('check', 14))))));
  }; paint(); return box;
}

export function compose() {
  const { P } = st, d = st.draft ||= blank(); let tab = null;
  const files = h('div.files'), sound = h('section.card'), opts = h('div'), side = h('aside.side'), wrong = err(), bar = h('div.bar');
  const video = () => d.media.find(m => m.kind === 'video'), src = m => m && (m.local || m.url || (m.asset && `/media/${m.asset}?k=${KEY}`));

  // --- preview, shaped like a phone ---
  const cap = h('p'), clip = h('div.clip'); let shownSrc;
  const paintSide = () => {
    const keys = Object.keys(d.targets); if (!keys.includes(tab)) tab = keys[0] || null; const a = acc(tab), t = tab && d.targets[tab][0], m = d.media[0], s = src(m);
    if (s !== shownSrc || !clip.firstChild) { shownSrc = s; put(clip, m ? m.kind === 'video' ? h('video', { src: s, controls: true, playsInline: true, loop: true }) : h('img', { src: s, alt: '' }) : h('div.none', {}, icon('play', 34), 'Your video or picture')); }
    put(side, keys.length > 1 && h('div.tabs', {}, keys.map(k => h('button' + (k === tab ? '.on' : ''), { type: 'button', title: accName(k), 'aria-label': 'Preview for ' + accName(k), 'aria-pressed': String(k === tab), onclick: () => { tab = k; paintSide(); } }, mark(acc(k).platform, 20)))),
      h('div.phone', {}, clip, h('div.over', {}, h('div.who', {}, a ? face(a, '.s') : h('span.face.s', {}, h('b', {}, '?')), h('strong', {}, a?.name || 'Your account')), cap))); words();
    side.classList.toggle('light', !m);
  };
  const words = () => { const t = tab && d.targets[tab]?.[0]; cap.textContent = (acc(tab)?.platform === 'youtube' ? t?.options.title || 'Title' : t?.text || d.text) || 'Your text'; };

  // --- files ---
  const paintFiles = () => put(files, d.media.map((m, i) => h('div.file', {}, m.thumb0 || (i === 0 && d.thumb) ? h('img', { src: m.thumb0 || d.thumb, alt: '' }) : h('span.ph', {}, icon(m.kind === 'video' ? 'play' : 'copy', 18)), h('span.grow', {}, h('strong', {}, m.name || m.url), h('small', {}, [m.kind === 'video' && m.seconds && `${Math.round(m.seconds)} s`, m.width && `${m.width} × ${m.height}`, m.size && `${(m.size / 1e6).toFixed(1)} MB`].filter(Boolean).join(', ')), m.pct != null && h('progress', { value: m.pct, max: 1, 'aria-label': 'Upload' })),
    i > 0 && btn('', () => { d.media.splice(i - 1, 0, d.media.splice(i, 1)[0]); d.thumb = d.media[0].thumb0 || d.thumb; all(); }, { cls: '.ghost.sq', ic: 'left', title: 'Move earlier' }), btn('', () => { d.media.splice(i, 1); if (!i) d.thumb = d.media[0]?.thumb0; all(); }, { cls: '.ghost.sq', ic: 'x', title: 'Remove' }))));
  const add = async list => { put(wrong); await Promise.all(list.map(async f => { const m = { kind: f.type.split('/')[0], name: f.name, pct: 0 }; d.media.push(m); all(); const { thumb, ...info } = await look(f); Object.assign(m, info); m.thumb0 = thumb; if (d.media[0] === m) d.thumb = thumb; all();
    try { const r = await send(f, x => { m.pct = x; const b = files.children[d.media.indexOf(m)]?.querySelector('progress'); if (b) b.value = x; }); Object.assign(m, { asset: r.asset, size: r.size, kind: r.kind }); } catch (e) { d.media.splice(d.media.indexOf(m), 1); problem(wrong, `${f.name}: ${e.message}`); } delete m.pct; all(); })); };
  const link = input({ type: 'url', placeholder: 'https://…/video.mp4', 'aria-label': 'Link to the file' });

  // --- sound ---
  const modes = seg({ label: 'Sound', big: true, value: d.sound.mode, on: v => { d.sound.mode = v; paintSound(); }, options: [{ value: 'keep', label: 'Original', ic: 'sound' }, { value: 'mute', label: 'Mute', ic: 'mute' }, { value: 'replace', label: 'My song', ic: 'music' }, { value: 'mix', label: 'Both', ic: 'mix' }] });
  const paintSound = () => {
    const s = d.sound; sound.hidden = !video(); if (sound.hidden) return;
    put(sound, h('h2', {}, 'Sound'), modes,
      s.mode === 'mute' && h('p.hint', {}, 'Good when you want to add a song by hand in the app afterwards.'),
      ['replace', 'mix'].includes(s.mode) && h('div.sub', {}, s.asset ? h('div.file', {}, h('span.ph', {}, icon('music', 18)), h('span.grow', {}, h('strong', {}, s.name)), btn('', () => { delete s.asset; paintSound(); }, { cls: '.ghost.sq', ic: 'x', title: 'Remove the song' })) : drop({ title: 'Choose the song', hint: 'mp3, m4a or wav. Only music you are allowed to use.', accept: 'audio/*,.mp3,.m4a,.wav', small: true, got: async ([f]) => { const p = h('progress', { max: 1, value: 0 }); sound.querySelector('.drop').replaceWith(p); try { const r = await send(f, x => p.value = x); Object.assign(s, { asset: r.asset, name: f.name }); } catch (e) { problem(wrong, e.message); } paintSound(); } }),
        h('div.two', {}, slider({ label: 'Song starts at', max: 180, step: .5, value: s.start || 0, show: v => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`, on: v => s.start = v }), slider({ label: 'Song volume', max: 200, step: 5, value: s.volume ?? 100, on: v => s.volume = v }), s.mode === 'mix' && slider({ label: 'Video volume', max: 200, step: 5, value: s.originalVolume ?? 100, on: v => s.originalVolume = v })), toggle('Fade out at the end', s.fade !== false, v => s.fade = v)));
  };

  // --- accounts and their options ---
  const fits = T => d.media.length >= T.media[0] && d.media.length <= T.media[1] && d.media.every(m => T.kinds.includes(m.kind));
  const fit = () => { for (const [k, l] of Object.entries(d.targets)) { const T = P[acc(k)?.platform]?.types; if (!T) { delete d.targets[k]; continue; } for (const t of l) if (!T[t.type] || !fits(T[t.type])) { const y = Object.keys(T).find(x => fits(T[x])); if (y && !l.some(z => z !== t && z.type === y)) t.type = y; } } };
  const setAcc = (k, on) => { if (on) d.targets[k] ??= [{ type: Object.keys(P[acc(k).platform].types)[0], options: {} }]; else delete d.targets[k]; };
  const paintOpts = () => { put(opts, Object.keys(d.targets).map(k => { const a = acc(k), pf = P[a.platform], l = d.targets[k];
    return h('section.card', {}, h('h2.with', {}, face(a), h('span', {}, a.name, h('small', {}, pf.name))), l.map((t, i) => h('div.kind', {}, Object.keys(pf.types).length > 1 && h('div.row', {}, seg({ label: 'Kind of post', value: t.type, on: v => { t.type = v; paintOpts(); }, options: Object.entries(pf.types).map(([value, x]) => ({ value, label: x.label })) }), l.length > 1 && i > 0 && btn('', () => { l.splice(i, 1); paintOpts(); }, { cls: '.ghost.sq', ic: 'x', title: 'Remove' })), options(a, pf, t))),
      pf.types.story && !l.some(t => t.type === 'story') && d.media.length === 1 && btn('Also post it as a story', () => { l.push({ type: 'story', options: {} }); paintOpts(); }, { cls: '.ghost', ic: 'plus' })); })); paintSide(); };
  function options(a, pf, t) {
    const o = t.options, mine = Object.entries(pf.options).filter(([, x]) => !x.types || x.types.includes(t.type));
    const one = ([k, x]) => {
      const set = v => { o[k] = v; words(); };
      if (x.kind === 'yesno') return toggle(x.label, o[k] ?? x.start ?? false, set, x.help);
      if (x.kind === 'choice') return field(x.label, select({ label: x.label, options: x.choices, value: o[k] ?? x.start ?? '', on: set }), x.help);
      if (x.kind === 'list') return field(x.label, chips({ label: x.label, value: o[k], on: set, sign: /tag people|collab/i.test(x.label) ? '@' : '', hint: 'Type and press Enter' }), x.help);
      if (x.kind === 'long') return named(x.label, input({ rows: 3, value: o[k] || '', oninput: e => set(e.target.value) }), x.help);
      if (k === 'coverMs') return cover(o, k, x);
      if (x.kind === 'number') return named(x.label, input({ type: 'number', min: 0, value: o[k] ?? '', oninput: e => set(e.target.value === '' ? undefined : +e.target.value) }), x.help);
      if (x.kind === 'file') { const b = h('div'), paint = () => put(b, o[k] ? h('div.file', {}, h('span.ph', {}, icon('check', 18)), h('span.grow', {}, o[k].name), btn('', () => { delete o[k]; paint(); }, { cls: '.ghost.sq', ic: 'x', title: 'Remove' })) : drop({ title: 'Choose a picture', accept: 'image/*', small: true, got: async ([f]) => { try { const r = await send(f); o[k] = { asset: r.asset, name: r.name }; paint(); } catch (e) { problem(wrong, e.message); } } })); paint(); return field(x.label, b, x.help); }
      if (x.kind === 'playlist') { const s = select({ label: x.label, options: [['', 'None'], ...(o[k] ? [[o[k], 'Chosen playlist']] : [])], value: o[k] || '', on: set }); api('playlists?account=' + a.key).then(l => s.set([['', 'None'], ...Object.values(l).map(p => [p.id, p.name])], o[k] || '')).catch(() => {}); return field(x.label, s); }
      if (x.kind === 'song') return song(a, o, k, x);
      return named(x.label, input({ value: o[k] || '', maxLength: k === 'title' ? 100 : 500, oninput: e => set(e.target.value) }), x.help);
    };
    const more = mine.filter(([, x]) => !x.needed), small = more.filter(([, x]) => x.kind === 'yesno'), rest = more.filter(([, x]) => x.kind !== 'yesno');
    return h('div', {}, mine.filter(([, x]) => x.needed).map(one), h('details', { open: t.open, ontoggle: e => t.open = e.target.open }, h('summary', {}, icon('down', 18), 'More options'), h('div.more', {}, named('Different text for this account', input({ rows: 3, value: t.text || '', placeholder: 'Empty: the text above is used', oninput: e => { t.text = e.target.value; words(); } })), h('div.two', {}, rest.map(one)), h('div.switches', {}, small.map(one)))));
  }
  function cover(o, k, x) { // move through the video and see the frame that becomes the cover
    const v = video(), s = src(v), max = v?.seconds || 60, c = s && h('video.frame', { src: s, muted: true, preload: 'auto' }); if (c) c.onloadeddata = () => c.currentTime = (o[k] || 0) / 1000;
    return h('div.f.cover', {}, c, slider({ label: 'Cover from the video', max: Math.floor(max * 10) / 10, step: .1, value: (o[k] || 0) / 1000, show: n => n.toFixed(1) + ' s', on: n => { o[k] = Math.round(n * 1000); if (c) c.currentTime = n; } }));
  }
  function song(a, o, k, x) {
    const b = h('div'), paint = found => {
      const s = o[k], q = input({ type: 'search', placeholder: 'Song or artist', 'aria-label': 'Search a song' }), find = async () => paint(Object.values(await api(`songs?account=${a.key}&q=${encodeURIComponent(q.value)}`)));
      const search = btn('Search', find, { ic: 'search' }); q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search.click(); } };
      put(b, s ? [h('div.file', {}, h('span.ph', {}, icon('music', 18)), h('span.grow', {}, h('strong', {}, s.title)), btn('', () => { delete o[k]; paint(); }, { cls: '.ghost.sq', ic: 'x', title: 'Remove the song' })), h('div.two', {}, slider({ label: 'Song volume', min: 1, value: s.volume, on: v => s.volume = v }), slider({ label: 'Video volume', value: s.originalVolume, on: v => s.originalVolume = v }))] : h('div.row.tight', {}, q, search),
        found && !s && h('div.songs', {}, found.length ? found.map(m => h('div', {}, h('span.grow', {}, h('strong', {}, m.title), h('small', {}, m.artist)), m.preview && h('audio', { src: m.preview, controls: true, preload: 'none' }), btn('Use', () => { o[k] = { id: m.id, title: `${m.title}${m.artist ? ', ' + m.artist : ''}`, volume: 100, originalVolume: 0 }; paint(); }))) : h('p.hint', {}, 'Nothing found. Instagram gives apps only part of its music.')));
    }; paint(); return h('div.f.wide', {}, h('span', {}, x.label), b, h('small', {}, x.help));
  }

  const all = () => { fit(); paintFiles(); paintSound(); paintOpts(); };
  const save = async another => {
    if (d.media.some(m => m.pct != null)) throw new Error('Wait until the upload is finished.');
    const p = toPost(d); if (d.path) await api('edit', { path: d.path, sha: d.sha, post: p }); else await api('posts', { posts: [p] });
    takeoff(d.path ? 'Saved' : 'Scheduled', new Date(d.at) < new Date() ? 'The time has passed, so it goes out with the next run.' : `${dayName(d.at)}, ${time(d.at)}`);
    const keep = ['privacy', 'category', 'shareToFeed', 'notify', 'kids', 'ai'];
    st.draft = another ? { ...blank(addDays(d.at, 1)), targets: Object.fromEntries(Object.entries(d.targets).map(([k, l]) => [k, l.map(t => ({ type: t.type, options: Object.fromEntries(keep.filter(x => t.options[x] !== undefined).map(x => [x, t.options[x]])) }))])) } : null;
    await loadPosts(); if (another) dispatchEvent(new Event('hashchange')); else go('schedule');
  };
  const count = h('small.count'), counted = () => count.textContent = `${d.text.length} of 2,200`; counted();
  const text = input({ rows: 7, value: d.text, placeholder: 'What do you want to say?', 'aria-label': 'Text', oninput: e => { d.text = e.target.value; words(); counted(); } });
  put(bar, wrong, h('div.row', {}, when({ value: d.at, count: planned(), on: v => d.at = v }), btn('Cancel', () => { st.draft = null; go('home'); }, { cls: '.ghost' }), !d.path && btn('Save and add another', () => save(true)), btn(d.path ? 'Save changes' : 'Schedule', () => save(false), { cls: '.main', ic: 'send' })));
  all();
  return h('div', {}, h('header', {}, h('h1', {}, d.path ? 'Change this post' : 'New post')), h('div.compose', {}, h('div', {},
    h('section.card', {}, h('h2', {}, 'Video or pictures'), drop({ title: 'Drop your files here, or press to choose', hint: 'mp4, mov, jpg, png or webp. Several pictures become a carousel.', accept: 'video/mp4,video/quicktime,image/jpeg,image/png,image/webp', multiple: true, got: add }), files,
      h('details', {}, h('summary', {}, icon('down', 18), 'Use a link instead'), h('div.more', {}, h('div.row.tight', {}, link, btn('Add', () => { if (!/^https:\/\/\S+/.test(link.value)) throw new Error('The link has to start with https://'); d.media.push({ kind: /\.(jpe?g|png|webp)(\?|$)/i.test(link.value) ? 'image' : 'video', url: link.value, name: link.value.split('/').pop().slice(0, 80) }); link.value = ''; all(); })), h('p.hint', {}, 'It has to open the file itself, and still work on the day of posting.')))),
    h('section.card', {}, h('h2', {}, 'Text', count), text), sound,
    h('section.card', {}, h('h2', {}, 'Where'), accountPicker(k => !!d.targets[k], setAcc, () => { fit(); paintOpts(); })), opts,
    h('section.card', {}, h('h2', {}, 'If it is missed'), h('p.hint', {}, 'When GitHub is late, the post goes out as soon as possible. For something like New Year you may not want that.'), select({ label: 'If it is missed', value: String(d.skipAfterHours || ''), options: [['', 'Post it anyway'], ...[1, 3, 6, 12, 24].concat(d.skipAfterHours && ![1, 3, 6, 12, 24].includes(+d.skipAfterHours) ? [+d.skipAfterHours] : []).map(n => [String(n), `Not after ${n} hour${n > 1 ? 's' : ''}`])], on: v => d.skipAfterHours = v })), bar), side));
}

export function many() {
  const { P } = st, b = st.bulk ||= { times: ['13:00', '19:00'], from: addDays(new Date(), 1).toISOString(), items: [], on: {} }, list = h('div.manylist'), wrong = err(), times = h('div'), foot = h('div.bar');
  const taken = () => new Set((st.posts?.waiting || []).map(p => p.at?.slice(0, 16)));
  const spread = () => { const used = taken(), s = []; if (!b.times.length) { problem(wrong, 'Add at least one time.'); return; } put(wrong); for (let i = 0; s.length < b.items.length && i < 3000; i++) for (const t of [...b.times].sort()) { const x = addDays(b.from, i); x.setHours(...t.split(':'), 0, 0); if (s.length < b.items.length && x > new Date() && !used.has(x.toISOString().slice(0, 16))) s.push(x.toISOString()); } b.items.forEach((x, i) => x.at = s[i]); paint(); };
  const hasYT = () => Object.keys(b.on).some(k => acc(k)?.platform === 'youtube');
  const paint = () => { put(list, b.items.map((x, i) => h('div.card.many', {}, x.thumb ? h('img', { src: x.thumb, alt: '' }) : h('span.ph', {}, icon('play')), h('div', {}, h('small', {}, x.name), hasYT() && input({ value: x.title || '', maxLength: 100, placeholder: 'YouTube title', 'aria-label': 'YouTube title', oninput: e => x.title = e.target.value }), input({ rows: 3, value: x.text, placeholder: 'Text', 'aria-label': 'Text for ' + x.name, oninput: e => x.text = e.target.value }), x.pct != null && h('progress', { value: x.pct, max: 1, 'aria-label': 'Upload' }), x.error && h('p.bad', {}, x.error)), h('div', {}, x.at && when({ value: x.at, count: planned(), on: v => x.at = v })), btn('', () => { b.items.splice(i, 1); spread(); }, { cls: '.ghost.sq', ic: 'x', title: 'Remove' }))));
    const n = b.items.filter(x => !x.error).length; put(foot, wrong, h('div.row', {}, h('span.grow', {}, n ? `${n} post${n > 1 ? 's' : ''}, until ${dayName(b.items.at(-1).at || Date.now())}` : 'No videos chosen yet'), btn(n ? `Schedule ${n} post${n > 1 ? 's' : ''}` : 'Schedule', save, { cls: '.main', ic: 'send' }))); };
  const paintTimes = () => { const v = pickTime(t => { if (!b.times.includes(t)) b.times.push(t); b.times.sort(); paintTimes(); spread(); }); put(times, h('div.pills', {}, b.times.map(t => h('span.tag', {}, time(`2020-01-01T${t}`), h('button', { type: 'button', 'aria-label': 'Remove ' + t, onclick: () => { b.times = b.times.filter(x => x !== t); paintTimes(); spread(); } }, icon('x', 14)))), v)); };
  const pickTime = on => select({ label: 'Add a time', sign: 'plus', value: '', options: [['', 'Add a time'], ...Array.from({ length: 48 }, (_, i) => { const t = `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`; return [t, time(`2020-01-01T${t}`)]; })], on: v => v && on(v) });
  const add = async f => { const fresh = f.filter(x => x.type.startsWith('video/')).map(x => ({ f: x, name: x.name, text: '', pct: 0 })); b.items.push(...fresh); spread(); for (const x of fresh) { const { local, thumb, ...info } = await look(x.f); if (local) setTimeout(() => URL.revokeObjectURL(local), 3000); x.thumb = thumb; paint(); try { const r = await send(x.f, v => { x.pct = v; const p = list.children[b.items.indexOf(x)]?.querySelector('progress'); if (p) p.value = v; }); x.media = { kind: 'video', asset: r.asset, size: r.size, name: x.name, ...info }; } catch (e) { x.error = e.message; } delete x.pct; delete x.f; if (!list.contains(document.activeElement)) paint(); else list.children[b.items.indexOf(x)]?.querySelector('progress')?.remove(); } };
  const save = async () => { const x = b.items.filter(i => !i.error); if (!x.length) throw new Error('Choose your videos first.'); if (x.some(i => i.pct != null)) throw new Error('Wait until all uploads are finished.'); const r = await api('posts', { posts: x.map(i => ({ at: i.at, text: i.text, media: [i.media], thumb: i.thumb, targets: Object.keys(b.on).map(k => ({ account: k, type: Object.keys(P[acc(k).platform].types)[0], options: acc(k).platform === 'youtube' ? { title: i.title } : {} })) })) }); st.bulk = null; takeoff(`${r.added} posts scheduled`, 'They go out by themselves.'); await loadPosts(); go('schedule'); };
  paintTimes(); paint();
  return h('div', {}, h('header', {}, h('h1', {}, 'Add many'), h('p.hint', {}, 'Choose all your videos at once. Each one takes the next free time. Add as many as you like.')), h('div.compose.one', {}, h('div', {},
    h('section.card', {}, h('h2', {}, 'When'), h('div.two', {}, field('Start on', when({ value: b.from, dateOnly: true, label: 'Start on', count: planned(), on: v => { b.from = v; spread(); } })), field('Times on each day', times))),
    h('section.card', {}, h('h2', {}, 'Where'), accountPicker(k => !!b.on[k], (k, v) => { v ? b.on[k] = 1 : delete b.on[k]; }, paint)),
    h('section.card', {}, h('h2', {}, 'Videos'), drop({ title: 'Drop your videos here, or press to choose', hint: 'mp4 or mov', accept: 'video/mp4,video/quicktime', multiple: true, got: add })), list, foot)));
}
