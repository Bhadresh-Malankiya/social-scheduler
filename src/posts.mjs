// What a post looks like, and every rule that can be checked before it is saved.
import { randomBytes } from 'node:crypto';
import { platforms } from './platforms/index.mjs';

export const VERSION = 1;
export const FINAL = ['live', 'failed', 'check', 'skipped'];
export const newId = () => randomBytes(6).toString('hex');
export const fileFor = p => `posts/${new Date(p.at).toISOString().replace(/[-:]|\.\d+/g, '')}-${p.id}.json`;
export const doneFor = p => `done/${new Date(p.at).toISOString().slice(0, 7)}/${p.id}.json`;
export const dueOf = file => { // the time is in the file name, so the timer opens only the posts that are due
  const m = /^posts\/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-[0-9a-f]+\.json$/.exec(file);
  return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) : null;
};
export const isDone = p => p.targets.every(t => FINAL.includes(t.status.state));
export const textFor = (p, t) => (t.text ?? p.text ?? '').trim();
// Everything except progress. If this changes while a post is being prepared, preparing starts again.
export const contentOf = p => JSON.stringify([p.at, p.text, p.media, p.sound, p.skipAfterHours, p.stopped, p.targets.map(({ status, ...t }) => t)]);

// Posts saved by older versions are lifted to today's shape here. Add a step per version; never remove one.
export function upgrade(p) {
  if ((p.v || 1) > VERSION) throw new Error('This post was saved by a newer version of the scheduler. Update this copy first.');
  return { v: VERSION, ...p };
}

export function build(input, accounts, { now = Date.now(), old } = {}) {
  const errors = [], bad = m => errors.push(m);
  const at = Date.parse(input.at);
  if (!at || !/(Z|[+-]\d\d:\d\d)$/.test(input.at || '')) bad('Choose a date and time.');
  else if (at > now + 3 * 366 * 864e5) bad('The date is more than three years away.');
  const media = (input.media || []).map(m => ({ kind: m.kind, ...(m.asset ? { asset: Number(m.asset) } : { url: m.url }), name: String(m.name || '').slice(0, 200), size: m.size || 0, ...(m.seconds ? { seconds: m.seconds } : {}), ...(m.width ? { width: m.width, height: m.height } : {}) }));
  for (const m of media) {
    if (!['video', 'image'].includes(m.kind)) bad(`${m.name || 'A file'} is not a video or picture.`);
    if (!m.asset && !/^https:\/\/[^\s]+$/.test(m.url || '')) bad('A media link has to start with https://');
  }
  let sound = input.sound || { mode: 'keep' };
  if (!['keep', 'mute', 'replace', 'mix'].includes(sound.mode)) bad('Unknown sound option.');
  if (['replace', 'mix'].includes(sound.mode)) {
    if (!sound.asset && !/^https:\/\//.test(sound.url || '')) bad('Choose the song file.');
    const v = (x, d) => Math.min(200, Math.max(0, Number.isFinite(+x) && x !== '' && x != null ? +x : d));
    sound = { mode: sound.mode, ...(sound.asset ? { asset: Number(sound.asset) } : { url: sound.url }), name: String(sound.name || '').slice(0, 200), start: Math.max(0, +sound.start || 0), volume: v(sound.volume, 100), originalVolume: v(sound.originalVolume, 100), fade: sound.fade !== false };
  } else sound = { mode: sound.mode };
  if (sound.mode !== 'keep' && !media.some(m => m.kind === 'video')) sound = { mode: 'keep' };

  const targets = [];
  if (!(input.targets || []).length) bad('Choose at least one account.');
  for (const t of input.targets || []) {
    const acc = accounts.find(a => a.key === t.account), pf = acc && platforms[acc.platform];
    if (!pf) { bad(`The account ${t.account} is not connected.`); continue; }
    if (targets.some(x => x.account === t.account && x.type === t.type)) { bad(`${acc.name} is chosen twice.`); continue; }
    const type = pf.types[t.type] ? t.type : null;
    if (!type) { bad(`${acc.name}: choose what kind of post it is.`); continue; }
    const target = { account: t.account, type, ...(t.text != null && t.text !== '' ? { text: String(t.text) } : {}), options: cleanOptions(pf, t.options) };
    const text = textFor({ text: input.text }, target);
    for (const e of [...mediaErrors(pf, type, media), ...pf.check({ type, text, media, options: target.options, sound })]) bad(`${pf.name}, ${acc.name}: ${e}`);
    const before = old?.targets.find(x => x.account === t.account && x.type === type)?.status;
    targets.push({ ...target, status: before && before.state !== 'waiting' ? before : { state: 'waiting' } });
  }
  if (errors.length) { const e = new Error(errors.join('\n')); e.errors = errors; throw e; }
  const thumb = /^data:image\/jpeg;base64,[\w+/=]{1,40000}$/.test(input.thumb || '') ? input.thumb : undefined;
  return { v: VERSION, id: old?.id || newId(), at: new Date(at).toISOString(), text: String(input.text || ''), media, sound, targets,
    ...(+input.skipAfterHours > 0 ? { skipAfterHours: +input.skipAfterHours } : {}), ...(input.stopped ? { stopped: true } : {}), ...(thumb ? { thumb } : {}), createdAt: old?.createdAt || new Date(now).toISOString() };
}

function mediaErrors(pf, type, media) {
  const { media: [min, max], kinds, label } = pf.types[type], out = [];
  if (media.length < min) out.push(min === 1 ? `a ${label.toLowerCase()} needs ${kinds.length === 1 ? `a ${kinds[0] === 'image' ? 'picture' : 'video'}` : 'a video or picture'}.` : `a ${label.toLowerCase()} needs at least ${min} files.`);
  if (media.length > max) out.push(max === 0 ? `a ${label.toLowerCase()} can't carry files.` : `a ${label.toLowerCase()} takes at most ${max} file${max > 1 ? 's' : ''}.`);
  for (const m of media) if (!kinds.includes(m.kind)) { out.push(`a ${label.toLowerCase()} can't carry a ${m.kind === 'image' ? 'picture' : 'video'}.`); break; }
  return out;
}

function cleanOptions(pf, given = {}) {
  const out = {};
  for (const [k, o] of Object.entries(pf.options)) {
    let v = given?.[k];
    if (v === undefined || v === null || v === '') continue;
    if (o.kind === 'yesno') v = v === true || v === 'true';
    else if (o.kind === 'number') { v = Number(v); if (!Number.isFinite(v) || v < 0) continue; }
    else if (o.kind === 'list') { v = (Array.isArray(v) ? v : String(v).split(/[,\n]/)).map(x => String(x).trim().replace(/^[@#]/, '')).filter(Boolean); if (!v.length) continue; }
    else if (o.kind === 'choice') { if (!o.choices.some(c => c[0] === v)) continue; }
    else if (o.kind === 'file') { if (!v.asset) continue; v = { asset: Number(v.asset), name: String(v.name || '') }; }
    else if (o.kind === 'song') { if (!v.id) continue; v = { id: String(v.id), title: String(v.title || ''), volume: Math.min(100, Math.max(1, +v.volume || 100)), originalVolume: Math.min(100, Math.max(0, v.originalVolume === 0 || v.originalVolume === '0' ? 0 : +v.originalVolume || 100)) }; }
    else v = String(v);
    out[k] = v;
  }
  return out;
}
