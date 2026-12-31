// Building blocks of the page: elements, icons, and our own controls. No library.
export const KEY = document.querySelector('meta[name=key]').content;
const kids = l => l.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '');
// Everything is put on the page as text, never as HTML.
export function h(tag, props = {}, ...list) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && !['list', 'role', 'popover'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids(list)); return e;
}
export const put = (e, ...list) => { e.replaceChildren(...kids(list)); return e; };
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS = 'http://www.w3.org/2000/svg', svg = (n, a, ...c) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; };

const LINES = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z', calendar: 'M5 6h14v13H5zM5 10h14M9 4v3M15 4v3', layers: 'm12 4 8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4', people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.4-3 2.6-5 5.5-5s5.1 2 5.5 5M15.5 5.3a3 3 0 0 1 0 5.4M17 14.3c2 .6 3.2 2.3 3.5 4.7', gear: 'M5 7h9M18 7h1M5 17h1M10 17h9M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  plus: 'M12 5v14M5 12h14', down: 'm7 10 5 5 5-5', left: 'm14 7-5 5 5 5', right: 'm10 7 5 5-5 5', check: 'm5 12.5 4.5 4.5L19 7.5', x: 'm7 7 10 10M17 7 7 17', dots: 'M6 12h.01M12 12h.01M18 12h.01', clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4.3l3 1.7', upload: 'M12 16V5M8 9l4-4 4 4M5 16v3h14v-3', sound: 'M5 10v4h3l4 3.5v-11L8 10zM15.5 9.5a4 4 0 0 1 0 5M18 7a8 8 0 0 1 0 10', mute: 'M5 10v4h3l4 3.5v-11L8 10zM16 10l4 4M20 10l-4 4', music: 'M9 17V6l10-2v11M9 17a2.3 2.3 0 1 1-4.6 0A2.3 2.3 0 0 1 9 17zM19 15a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z', mix: 'M4 12h2l2-6 3 12 3-9 2 5h4', search: 'M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM15.5 15.5 20 20', link: 'M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1', edit: 'M5 19h3l10-10-3-3L5 16zM13 8l3 3', send: 'M20 4 4 11l6 2.5L13 20z', pause: 'M9 6v12M15 6v12', play: 'M8 5.5v13l10-6.5z', trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12', copy: 'M9 9h10v10H9zM5 15V5h10', again: 'M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5', warn: 'M12 5 3.5 19h17zM12 10v4M12 16.5h.01', key: 'M9 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12.5 11H20v3M16.5 11v2.5', external: 'M10 6H6v12h12v-4M13 5h6v6M19 5l-8 8'
};
export const icon = (n, size = 20) => svg('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'i', 'aria-hidden': 'true' }, svg('path', { d: LINES[n] }));
export function mark(p, size = 22) { // small signs so a platform is recognised at a glance
  const s = svg('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'mark ' + p, 'aria-hidden': 'true' }, svg('rect', { width: 24, height: 24, rx: 7 }));
  if (p === 'instagram') s.append(svg('rect', { x: 6, y: 6, width: 12, height: 12, rx: 4, class: 'l' }), svg('circle', { cx: 12, cy: 12, r: 2.8, class: 'l' }), svg('circle', { cx: 15.3, cy: 8.7, r: .9, class: 'd' }));
  else if (p === 'facebook') s.append(svg('path', { d: 'M13 19v-6h2.2l.4-2.6H13V8.9c0-.8.4-1.3 1.4-1.3h1.3V5.3c-.5-.1-1.2-.2-1.9-.2-2 0-3.3 1.2-3.3 3.4v1.9H8.3V13h2.2v6z', class: 'd' }));
  else s.append(svg('path', { d: 'M9.5 7.8v8.4l7-4.2z', class: 'd' }));
  return s;
}

export async function api(path, body) {
  let r; try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'x-key': KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); }
  catch { throw new Error('The scheduler on this computer is not running. Start it again with: npm start'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status }); return j;
}

// ---------- feedback ----------
let toastT;
export function toast(text, bad) {
  const t = document.getElementById('toast'); clearTimeout(toastT);
  if (t.matches(':popover-open')) t.hidePopover();
  put(t, icon(bad ? 'warn' : 'check'), h('span', {}, text)); t.classList.toggle('bad', !!bad); t.showPopover(); toastT = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), bad ? 8000 : 4500);
}
// Runs once at a time, shows that it is working, and shows what went wrong next to where you are.
export function btn(label, fn, { cls = '', ic, title } = {}) {
  return h('button.btn' + cls, { type: 'button', title, 'aria-label': label ? undefined : title, onclick: async e => {
    const b = e.currentTarget; if (b.dataset.busy) return; b.dataset.busy = 1; const was = b.closest('.card, .sheet, .compose, dialog')?.querySelector('.err'); if (was) put(was); const slow = setTimeout(() => b.classList.add('busy'), 150);
    try { await fn(b); } catch (x) { problem(b, x.message); } finally { clearTimeout(slow); b.classList.remove('busy'); delete b.dataset.busy; }
  } }, ic && icon(ic, 18), label && h('span', {}, label));
}
export function problem(near, text) {
  const box = near.closest('.card, .sheet, .compose, dialog')?.querySelector('.err'); if (!box) return toast(text, true);
  put(box, icon('warn', 18), h('span', {}, text)); box.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); if (!calm) box.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 220 });
}
export const err = () => h('p.err', { role: 'alert' });

// ---------- things that open ----------
function place(pop, at, wide) {
  const r = at.getBoundingClientRect(), g = 6; if (wide) pop.style.minWidth = r.width + 'px'; const w = pop.offsetWidth, k = pop.offsetHeight, up = r.bottom + g + k > innerHeight && r.top - g - k > 0;
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; pop.style.top = Math.max(8, Math.min(up ? r.top - g - k : r.bottom + g, innerHeight - k - 8)) + 'px'; pop.classList.toggle('up', up);
}
function open(at, pop, { wide, focus } = {}) {
  pop.setAttribute('popover', 'auto'); at.after(pop); pop.showPopover(); place(pop, at, wide); at.setAttribute('aria-expanded', 'true');
  const move = e => { if (!pop.contains(e.target)) place(pop, at, wide); }; addEventListener('scroll', move, true); addEventListener('resize', move);
  pop.addEventListener('toggle', e => { if (e.newState !== 'closed') return; removeEventListener('scroll', move, true); removeEventListener('resize', move); at.setAttribute('aria-expanded', 'false'); if (pop.contains(document.activeElement) || document.activeElement === document.body) at.focus({ preventScroll: true }); setTimeout(() => pop.remove(), 200); });
  (focus?.() || pop.querySelector('button, input'))?.focus({ preventScroll: true }); return pop;
}
const rove = (e, items, step = 1) => { const i = items.indexOf(document.activeElement), d = { ArrowDown: step, ArrowUp: -step, ArrowRight: 1, ArrowLeft: -1, Home: -i, End: items.length - 1 - i }[e.key]; if (d === undefined) return; e.preventDefault(); items[Math.max(0, Math.min(items.length - 1, i + d))]?.focus(); };

export function menu(items, title = 'More') {
  const b = h('button.btn.ghost.sq', { type: 'button', title, 'aria-label': title, 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => {
    const list = kids(items).map(x => h('button.opt' + (x.bad ? '.bad' : ''), { type: 'button', role: 'menuitem', onclick: async () => { p.hidePopover(); try { await x.run(); } catch (e) { toast(e.message, true); } } }, icon(x.ic, 18), h('span', {}, x.label)));
    const p = h('div.pop.menu', { role: 'menu', onkeydown: e => rove(e, list) }, list); open(b, p);
  } }, icon('dots')); return b;
}
export function select({ label, options, value, on, sign }) {
  const norm = () => options.map(o => Array.isArray(o) ? { value: o[0], label: o[1] } : o), text = h('span.v'), id = 's' + Math.random().toString(36).slice(2);
  const paint = () => { const o = norm().find(x => x.value === value) || norm()[0]; put(text, o?.mark && mark(o.mark, 18), o?.label || 'Choose'); };
  const b = h('button.select', { type: 'button', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': label, 'aria-controls': id, onclick: show, onkeydown: e => { if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); show(); } } }, sign && icon(sign, 18), text, icon('down', 18));
  function show() {
    let typed = '', t; const list = norm().map(o => h('button.opt', { type: 'button', role: 'option', id: undefined, 'aria-selected': String(o.value === value), onclick: () => { value = o.value; paint(); p.hidePopover(); on(value); } }, o.mark && mark(o.mark, 18), h('span', {}, o.label, o.hint && h('small', {}, o.hint)), o.value === value && icon('check', 18)));
    const p = h('div.pop', { id, role: 'listbox', 'aria-label': label, onkeydown: e => { rove(e, list); if (e.key.length === 1 && e.key !== ' ') { typed += e.key.toLowerCase(); clearTimeout(t); t = setTimeout(() => typed = '', 600); norm().some((o, i) => o.label.toLowerCase().startsWith(typed) && (list[i].focus(), true)); } } }, list);
    open(b, p, { wide: true, focus: () => list[Math.max(0, norm().findIndex(o => o.value === value))] });
  }
  b.set = (o, v) => { options = o; value = v; paint(); }; paint(); return b;
}
export function toggle(label, checked, on, help) {
  return h('label.switch', {}, h('input', { type: 'checkbox', role: 'switch', checked, onchange: e => on(e.target.checked) }), h('i'), h('span', {}, label, help && h('small', {}, help)));
}
let glider; export const useGlide = f => glider = f;
export function seg({ label, options, value, on, big }) { // a row of choices; one is always on
  const name = 'g' + Math.random().toString(36).slice(2);
  const s = h('div.seg' + (big ? '.big' : ''), { role: 'radiogroup', 'aria-label': label }, options.map(o => h('label', {}, h('input', { type: 'radio', name, checked: o.value === value, onchange: () => on(o.value) }), o.ic && icon(o.ic), h('span', {}, o.label, o.hint && h('small', {}, o.hint)))));
  if (glider) { const move = glider(s, () => s.querySelector('label:has(:checked)')); s.addEventListener('change', move); } return s;
}
export function slider({ label, min = 0, max = 100, step = 1, value, show = v => v + '%', on }) {
  const out = h('output', {}, show(value)), i = h('input', { type: 'range', min, max, step, value, oninput: () => { value = +i.value; fill(); out.textContent = show(value); on(value); } }), fill = () => i.style.setProperty('--at', (100 * (i.value - min) / (max - min || 1)) + '%'); i.value = value; fill();
  return h('label.f', {}, h('span', {}, label, out), i);
}
export function chips({ label, value = [], on, sign = '', hint }) {
  const list = Array.isArray(value) ? [...value] : String(value).split(',').map(x => x.trim()).filter(Boolean), box = h('div.chipbox'), i = h('input', { 'aria-label': label, placeholder: list.length ? '' : hint });
  const paint = () => { put(box, list.map((x, n) => h('span.tag', {}, sign + x, h('button', { type: 'button', 'aria-label': 'Remove ' + x, onclick: () => { list.splice(n, 1); on([...list]); paint(); } }, icon('x', 14)))), i); i.placeholder = list.length ? '' : hint || ''; };
  const add = () => { const n = i.value.split(/[,\n]/).map(x => x.trim().replace(/^[@#]/, '')).filter(x => x && !list.includes(x)); i.value = ''; if (n.length) { list.push(...n); on([...list]); paint(); i.focus(); } };
  i.onkeydown = e => { if (['Enter', ','].includes(e.key)) { e.preventDefault(); add(); } else if (e.key === 'Backspace' && !i.value && list.length) { list.pop(); on([...list]); paint(); i.focus(); } }; i.onblur = add; box.onclick = e => e.target === box && i.focus(); paint(); return box;
}
export const field = (label, control, help) => h('div.f', {}, h('span', {}, label), control, help && h('small', {}, help));
export function input(props) { return h(props.rows ? 'textarea' : 'input', { autocomplete: 'off', ...props }); }
// Says what a thing is, before anyone has to make it, with links to the right pages.
export const web = (href, label) => h('a', { href, target: '_blank', rel: 'noreferrer' }, label, icon('external', 14));
export const what = (title, text, ...links) => h('div.what', {}, h('strong', {}, title), h('p', {}, text), links.length > 0 && h('div.links', {}, links.map(l => web(...l))));
export const named = (label, i, help) => h('label.f', {}, h('span', {}, label), i, help && h('small', {}, help));

// ---------- dates ----------
export const pad = n => String(n).padStart(2, '0'), key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const time = d => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export const dayName = d => { const n = Math.round((new Date(key(new Date(d)) + 'T12:00') - new Date(key(new Date()) + 'T12:00')) / 864e5), s = new Date(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(d).getFullYear() !== new Date().getFullYear() && Math.abs(n) > 60 ? { year: 'numeric' } : {}) }); return n === 0 ? 'Today, ' + s : n === 1 ? 'Tomorrow, ' + s : s; };
export const ago = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
export const until = d => { const s = Math.max(0, Math.round((new Date(d) - Date.now()) / 1000)), D = Math.floor(s / 86400), H = Math.floor(s / 3600) % 24, M = Math.floor(s / 60) % 60; return s <= 0 ? 'any moment' : D ? `${D} d ${H} h` : H ? `${H} h ${pad(M)} min` : `${M} min ${pad(s % 60)} s`; };
const first = (() => { try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() || l.weekInfo).firstDay % 7; } catch { return 1; } })();
export const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() - first + 7) % 7); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const weekdays = f => Array.from({ length: 7 }, (_, i) => addDays(weekStart(new Date()), i).toLocaleDateString(undefined, { weekday: f }));

export function when({ value, on, count = () => 0, label = 'Date and time', dateOnly }) {
  let d = new Date(value), shown = new Date(d); const text = h('span.v'), paint = () => { text.textContent = dateOnly ? dayName(d) : `${new Date(d).toDateString() === new Date().toDateString() ? 'Today' : new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time(d)}`; };
  const b = h('button.select', { type: 'button', 'aria-label': label, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: () => {
    shown = new Date(d.getFullYear(), d.getMonth(), 1); const cal = h('div.cal'), pick = () => { paint(); on(d.toISOString()); };
    const grid = focus => {
      const start = weekStart(shown), days = Array.from({ length: 42 }, (_, i) => addDays(start, i)), today = key(new Date());
      const cells = days.map(x => { const n = count(key(x)), past = key(x) < today; return h('button.d' + (x.getMonth() !== shown.getMonth() ? '.out' : '') + (key(x) === today ? '.today' : '') + (key(x) === key(d) ? '.on' : ''), { type: 'button', disabled: past, tabIndex: key(x) === key(d) ? 0 : -1, 'aria-label': x.toLocaleDateString(undefined, { dateStyle: 'full' }) + (n ? `, ${n} planned` : ''), 'aria-pressed': String(key(x) === key(d)), onclick: () => { d.setFullYear(x.getFullYear(), x.getMonth(), x.getDate()); pick(); if (dateOnly) p.hidePopover(); else grid(true); } }, x.getDate(), n > 0 && h('i', {}, n > 9 ? '9+' : n)); });
      const turn = (n, ic, t) => h('button.btn.ghost.sq', { type: 'button', 'aria-label': t, onclick: () => { shown.setMonth(shown.getMonth() + n); grid(); } }, icon(ic));
      put(cal, h('div.calhead', {}, turn(-1, 'left', 'Month before'), h('strong', { 'aria-live': 'polite' }, shown.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })), turn(1, 'right', 'Next month')), h('div.days', { onkeydown: e => rove(e, cells, 7) }, weekdays('narrow').map(x => h('b', {}, x)), cells)); if (focus) cal.querySelector('.on')?.focus();
    };
    const col = (name, list, now, set) => { const items = list.map(([v, l]) => h('button.t' + (v === now ? '.on' : ''), { type: 'button', 'aria-pressed': String(v === now), onclick: e => { items.forEach(x => { x.classList.toggle('on', x === e.currentTarget); x.setAttribute('aria-pressed', String(x === e.currentTarget)); }); set(v); pick(); } }, l)); return h('div.col', { role: 'group', 'aria-label': name, onkeydown: e => rove(e, items) }, items); };
    const hours = Array.from({ length: 24 }, (_, i) => [i, new Date(2020, 0, 1, i).toLocaleTimeString(undefined, { hour: 'numeric' })]), mins = Array.from({ length: 12 }, (_, i) => [i * 5, ':' + pad(i * 5)]);
    const p = h('div.pop.when', { role: 'dialog', 'aria-label': label }, cal, !dateOnly && h('div.clock', {}, col('Hour', hours, d.getHours(), v => d.setHours(v)), col('Minute', mins, d.getMinutes(), v => d.setMinutes(v, 0, 0)), h('button.btn.main', { type: 'button', onclick: () => p.hidePopover() }, 'Done')));
    grid(); open(b, p, { focus: () => p.querySelector('.d.on') }); p.querySelectorAll('.t.on').forEach(x => x.parentNode.scrollTop = x.offsetTop - 70);
  } }, icon(dateOnly ? 'calendar' : 'clock', 18), text, icon('down', 18)); b.set = v => { d = new Date(v); paint(); }; paint(); return b;
}

// ---------- windows ----------
function win(cls, ...content) { const d = h('dialog.' + cls, { onclose: () => setTimeout(() => d.remove(), 250), onclick: e => { if (e.target === d) d.close(); } }, ...content); document.body.append(d); d.showModal(); return d; }
export const ask = ({ title, text, yes, bad }) => new Promise(ok => { let r = false; const d = win('ask', h('h2', {}, title), text && h('p', {}, text), h('div.row.end', {}, h('button.btn', { type: 'button', onclick: () => d.close() }, 'Cancel'), h('button.btn.main' + (bad ? '.danger' : ''), { type: 'button', autofocus: true, onclick: () => { r = true; d.close(); } }, yes))); d.addEventListener('close', () => ok(r)); });
export function sheet(title, ...content) { const d = win('sheet', h('div.sheethead', {}, h('h2', {}, title), h('button.btn.ghost.sq', { type: 'button', 'aria-label': 'Close', onclick: () => d.close() }, icon('x'))), h('div.sheetbody', {}, ...content)); return d; }

// ---------- files ----------
export const uploads = { n: 0 };
export function send(file, step) { // from the browser to this computer's scheduler, then into your private repo
  return new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('POST', '/api/media'); x.setRequestHeader('x-key', KEY); x.setRequestHeader('x-name', encodeURIComponent(file.name)); uploads.n++;
    x.upload.onprogress = e => step?.(e.loaded / e.total); x.onloadend = () => { uploads.n--; let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status === 200 ? ok(j) : no(new Error(j.error || 'The upload stopped. Try again.')); }; x.send(file); });
}
export async function look(file) { // length, size and a small picture for the lists
  const url = URL.createObjectURL(file), shrink = (el, w, k) => { const c = document.createElement('canvas'); c.width = 162; c.height = 216; const s = Math.max(162 / w, 216 / k); c.getContext('2d').drawImage(el, (162 - w * s) / 2, (216 - k * s) / 2, w * s, k * s); return c.toDataURL('image/jpeg', .74); };
  try {
    if (file.type.startsWith('image/')) { const i = new Image(); i.src = url; await i.decode(); return { local: url, width: i.naturalWidth, height: i.naturalHeight, thumb: shrink(i, i.naturalWidth, i.naturalHeight) }; }
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url; const wait = n => new Promise((ok, no) => { v.addEventListener(n, ok, { once: true }); v.addEventListener('error', no, { once: true }); setTimeout(no, 8000); });
    await wait('loadeddata'); const i = { local: url, seconds: v.duration, width: v.videoWidth, height: v.videoHeight }; v.currentTime = Math.min(1, v.duration / 3); await wait('seeked'); return { ...i, thumb: shrink(v, v.videoWidth, v.videoHeight) };
  } catch { return { local: url }; }
}
export function drop({ title, hint, accept, multiple, got, small }) {
  const i = h('input', { type: 'file', accept, multiple, onchange: () => { const f = [...i.files]; i.value = ''; if (f.length) got(f); } }), l = h('label.drop' + (small ? '.small' : ''), {}, i, h('span.dropic', {}, icon('upload', small ? 18 : 26)), h('span', {}, h('strong', {}, title), hint && h('small', {}, hint)));
  l.ondragover = e => { e.preventDefault(); l.classList.add('over'); }; l.ondragleave = () => l.classList.remove('over'); l.ondrop = e => { e.preventDefault(); l.classList.remove('over'); const f = [...e.dataTransfer.files].slice(0, multiple ? 500 : 1); if (f.length) got(f); }; return l;
}
