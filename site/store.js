import { api, h, KEY, mark } from './ui.js';
export const st = { S: {}, P: {}, posts: null, draft: null, bulk: null };
export const acc = k => st.S.accounts?.find(a => a.key === k);
export const ready = () => st.S.gh === 'ok' && st.S.mine && st.S.dataRepo && st.S.runner;
export const groups = () => (st.posts?.settings.groups || []).map(g => ({ ...g, accounts: g.accounts.filter(acc) })).filter(g => g.accounts.length);
export const accName = k => { const a = acc(k); return a ? `${st.P[a.platform].name} ${a.name}` : k.replace('ACCOUNT_', '').split('_')[0].toLowerCase() + ' (not connected)'; };
export const platformOf = k => acc(k)?.platform || k.replace('ACCOUNT_', '').split('_')[0].toLowerCase();
// Tells the page when something has gone live since it last looked.
let live;
export const loadPosts = async () => {
  st.posts = await api('posts'); const now = new Set(), fresh = [];
  for (const p of st.posts.done.concat(st.posts.waiting)) for (const t of p.targets) if (t.status.state === 'live') { const k = p.id + t.account + t.type; now.add(k); if (live && !live.has(k)) fresh.push(p); }
  live = now; if (fresh.length) dispatchEvent(new CustomEvent('posted', { detail: [...new Set(fresh)] })); return st.posts;
};
export const loadSetup = async () => { st.S = await api('setup'); dispatchEvent(new Event('setup')); };
export const face = (a, size = '') => h('span.face' + size, {}, h('b', {}, (a.name.replace('@', '')[0] || '?').toUpperCase()), h('img', { src: `/face/${a.key}?k=${KEY}`, alt: '', onerror: e => e.target.remove() }), mark(a.platform, 16));
export const titleOf = p => p.text?.trim().split('\n')[0] || p.targets.find(t => t.options?.title)?.options.title || p.media?.[0]?.name || 'No text';
export const STATE = { waiting: 'waiting', publishing: 'posting now', live: 'live', failed: 'not posted', check: 'please check', skipped: 'skipped' };
export const broken = p => p.broken || p.targets.some(t => ['failed', 'check'].includes(t.status.state));
export const go = v => { location.hash = '#' + v; };
