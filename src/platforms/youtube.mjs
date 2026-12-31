import { ApiError, call, form } from '../http.mjs';

const API = () => process.env.SCHEDULER_TEST_GOOGLE || 'https://www.googleapis.com';
const OAUTH = () => process.env.SCHEDULER_TEST_GOOGLE || 'https://oauth2.googleapis.com';
export const SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl';
const norm = s => (s || '').replace(/\s+/g, ' ').trim();

export async function tokenFrom(body) {
  try { return await call(`${OAUTH()}/token`, { method: 'POST', body: form(body), secrets: [body.client_secret, body.refresh_token, body.code] }); }
  catch (e) {
    if (e.code === 'invalid_grant') { e.auth = true; e.message = 'Google no longer accepts this login. Connect the channel again.'; }
    if (['invalid_client', 'unauthorized_client'].includes(e.code)) e.auth = true;
    throw e;
  }
}
const access = async c => (await tokenFrom({ grant_type: 'refresh_token', client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken })).access_token;
async function yt(url, token, { headers = {}, ...o } = {}) {
  try { return await call(url.startsWith('http') ? url : API() + url, { ...o, secrets: [token], headers: { Authorization: `Bearer ${token}`, ...headers } }); }
  catch (e) { if (e.status === 401) e.auth = true; if (e.status === 400) e.retry = false; throw e; }
}
const watch = v => `https://www.youtube.com/watch?v=${v}`;

export async function channelOf(cred) {
  const r = await yt('/youtube/v3/channels?part=snippet&mine=true', await access(cred));
  const c = r.items?.[0]; if (!c) throw new Error('This Google account has no YouTube channel.');
  return { id: c.id, name: c.snippet.title };
}
export async function picture(cred) {
  const t = (await yt('/youtube/v3/channels?part=snippet&mine=true', await access(cred))).items?.[0]?.snippet.thumbnails;
  return (t?.medium || t?.default)?.url;
}
export async function playlists(cred) {
  const r = await yt('/youtube/v3/playlists?part=snippet&mine=true&maxResults=50', await access(cred));
  return (r.items || []).map(p => ({ id: p.id, name: p.snippet.title }));
}

export default {
  name: 'YouTube',
  types: { video: { label: 'Video or Short', media: [1, 1], kinds: ['video'] } },
  options: {
    title: { label: 'Title', kind: 'text', needed: true, help: 'Up to 100 characters. An upright video of up to 3 minutes becomes a Short.' },
    privacy: { label: 'Who can see it', kind: 'choice', start: 'public', choices: [['public', 'Everyone'], ['unlisted', 'Only people with the link'], ['private', 'Only me']] },
    tags: { label: 'Tags', kind: 'list', help: 'With commas.' },
    category: { label: 'Category', kind: 'choice', start: '22', choices: [['22', 'People and blogs'], ['24', 'Entertainment'], ['23', 'Comedy'], ['27', 'Education'], ['28', 'Science and technology'], ['26', 'How-to and style'], ['10', 'Music'], ['1', 'Film and animation'], ['25', 'News and politics'], ['19', 'Travel and events'], ['17', 'Sports'], ['20', 'Gaming'], ['15', 'Pets and animals'], ['2', 'Cars and vehicles'], ['29', 'Nonprofits']] },
    kids: { label: 'Made for kids', kind: 'yesno' },
    ai: { label: 'Has realistic AI-made or altered scenes', kind: 'yesno' },
    notify: { label: 'Tell subscribers', kind: 'yesno', start: true },
    playlist: { label: 'Playlist', kind: 'playlist' },
    cover: { label: 'Thumbnail picture', kind: 'file', help: 'Needs a channel with a verified phone number.' },
    firstComment: { label: 'First comment', kind: 'long' },
    repeat: { label: 'Upload even if this exact title is already on the channel', kind: 'yesno' }
  },
  check({ text, options: o }) {
    const out = [];
    if (!norm(o.title)) out.push('add a title.');
    if ((o.title || '').length > 100) out.push(`the title is ${o.title.length} characters; YouTube allows 100.`);
    if (/[<>]/.test((o.title || '') + text)) out.push('YouTube does not allow < or > in the title or description.');
    if (Buffer.byteLength(text) > 5000) out.push('the description is longer than YouTube allows (5,000 bytes).');
    if ((o.tags || []).join(',').length > 480) out.push('the tags are too long together.');
    return out;
  },
  async find(cred, { options, since = 0 }) {
    const token = await access(cred), list = 'UU' + cred.id.slice(2);
    const r = await yt(`/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${list}`, token).catch(e => { if (e.status === 404) return { items: [] }; throw e; });
    const hit = (r.items || []).find(i => norm(i.snippet.title) === norm(options.title) && Date.parse(i.snippet.publishedAt) >= since);
    return hit ? { id: hit.snippet.resourceId.videoId, link: watch(hit.snippet.resourceId.videoId) } : null;
  },
  async prepare({ cred, text, options: o, files, coverFile }) {
    const token = await access(cred), f = files[0];
    const r = await call(`${API()}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=${o.notify !== false}`, {
      method: 'POST', raw: true, secrets: [token],
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(f.blob.size), 'X-Upload-Content-Type': 'video/*' },
      body: JSON.stringify({ snippet: { title: norm(o.title), description: text, tags: o.tags, categoryId: o.category || '22' }, status: { privacyStatus: o.privacy || 'public', selfDeclaredMadeForKids: !!o.kids, containsSyntheticMedia: !!o.ai } })
    });
    if (!r.ok) {
      const e = (await r.json().catch(() => ({}))).error || {};
      const full = ['quotaExceeded', 'uploadLimitExceeded', 'rateLimitExceeded'].includes(e.errors?.[0]?.reason);
      throw new ApiError(full ? 'YouTube’s upload limit for today is used up. It will be tried again.' : e.message || `YouTube answered ${r.status}.`, { status: r.status, auth: r.status === 401, retry: full || r.status !== 400 });
    }
    const session = r.headers.get('location'); await r.body?.cancel();
    if (!session) throw new ApiError('YouTube did not open an upload.');
    return {
      handle: { session },
      publish: async () => {
        const v = await yt(session, token, { method: 'PUT', body: f.blob, headers: { 'Content-Type': 'video/*' } });
        const notes = [];
        if (coverFile) await yt(`/upload/youtube/v3/thumbnails/set?videoId=${v.id}&uploadType=media`, token, { method: 'POST', body: coverFile.blob, headers: { 'Content-Type': 'image/jpeg' } }).catch(e => notes.push('The thumbnail was not accepted: ' + e.message));
        if (o.playlist) await yt('/youtube/v3/playlistItems?part=snippet', token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snippet: { playlistId: o.playlist, resourceId: { kind: 'youtube#video', videoId: v.id } } }) }).catch(e => notes.push('Not added to the playlist: ' + e.message));
        const now = v.status?.privacyStatus;
        if (now && now !== (o.privacy || 'public')) notes.push(`YouTube set this video to "${now}". Check it in YouTube Studio.`);
        return { id: v.id, link: watch(v.id), note: notes.join(' ') };
      }
    };
  },
  async recover(cred, { handle }) { // YouTube remembers whether the upload was finished
    const token = await access(cred);
    const r = await call(handle.session, { method: 'PUT', raw: true, headers: { Authorization: `Bearer ${token}`, 'Content-Range': 'bytes */*' } });
    if (r.status === 200 || r.status === 201) { const v = await r.json().catch(() => ({})); return v.id ? { live: true, id: v.id, link: watch(v.id) } : { live: null }; }
    await r.body?.cancel();
    return { live: r.status === 308 ? false : null };
  },
  comment: async (cred, id, message) => yt('/youtube/v3/commentThreads?part=snippet', await access(cred), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snippet: { videoId: id, topLevelComment: { snippet: { textOriginal: message } } } }) })
};
