import { ApiError, GRAPH, RUPLOAD, V, form, meta } from './meta.mjs';

const norm = s => (s || '').replace(/\s+/g, ' ').trim();
const full = u => u ? new URL(u, 'https://www.facebook.com').href : '';
const raw = f => ({ offset: '0', file_size: String(f.blob.size), 'Content-Type': 'application/octet-stream' });

export default {
  name: 'Facebook',
  types: {
    reel: { label: 'Reel', media: [1, 1], kinds: ['video'] },
    photo: { label: 'Photos', media: [1, 10], kinds: ['image'] },
    text: { label: 'Text or link', media: [0, 0], kinds: [] },
    story: { label: 'Story', media: [1, 1], kinds: ['image', 'video'] }
  },
  options: {
    title: { label: 'Title', kind: 'text', types: ['reel'] },
    link: { label: 'Link', kind: 'text', types: ['text'], help: 'Facebook shows a preview of it.' },
    firstComment: { label: 'First comment', kind: 'long', types: ['reel', 'photo', 'text'] },
    repeat: { label: 'Post even if this exact text is already on the Page', kind: 'yesno' }
  },
  check({ type, text, media, options }) {
    const out = [], v = media.find(m => m.kind === 'video');
    if (type === 'text' && !text && !options.link) out.push('write some text or add a link.');
    if (options.link && !/^https?:\/\/\S+$/.test(options.link)) out.push('the link has to start with https://');
    if (v?.seconds && v.seconds < 3) out.push('the video is shorter than 3 seconds.');
    if (type === 'reel' && v?.seconds > 90) out.push(`the video is ${Math.round(v.seconds)} seconds; Facebook reels can be 90 at most.`);
    if (type === 'story' && v?.seconds > 60) out.push('a story video can be 60 seconds at most.');
    return out;
  },
  async find(cred, { type, text, since = 0 }) {
    if (!norm(text)) return null;
    const [edge, f] = type === 'reel' ? ['video_reels', 'id,description,permalink_url,created_time'] : ['published_posts', 'id,message,permalink_url,created_time'];
    const { data = [] } = await meta(`${GRAPH()}/${cred.id}/${edge}?fields=${f}&limit=50`, cred.token);
    const hit = data.find(d => norm(d.description ?? d.message) === norm(text) && Date.parse(d.created_time) >= since);
    return hit ? { id: hit.id, link: full(hit.permalink_url) } : null;
  },
  async prepare({ cred, type, text, options: o, files, sleep }) {
    const post = (edge, body) => meta(`${GRAPH()}/${cred.id}/${edge}`, cred.token, { method: 'POST', body: body instanceof FormData ? body : form(body) });
    const photo = async f => { const d = new FormData(); d.set('published', 'false'); d.set('source', f.blob, 'photo.jpg'); return (await post('photos', d)).id; };

    if (type === 'text') return { handle: {}, publish: async () => done(await post('feed', { message: text, link: o.link })) };
    if (type === 'photo') {
      const ids = []; for (const f of files) ids.push(await photo(f));
      return { handle: {}, publish: async () => done(await post('feed', { message: text, ...Object.fromEntries(ids.map((id, i) => [`attached_media[${i}]`, { media_fbid: id }])) })) };
    }
    if (type === 'story' && files[0].kind === 'image') {
      const id = await photo(files[0]);
      return { handle: {}, publish: async () => ({ id: (await post('photo_stories', { photo_id: id })).post_id, link: '' }) };
    }
    const edge = type === 'reel' ? 'video_reels' : 'video_stories';
    const s = await post(edge, { upload_phase: 'start' });
    await meta(`${RUPLOAD()}/video-upload/${V}/${s.video_id}`, cred.token, { method: 'POST', auth: 'OAuth', headers: raw(files[0]), body: files[0].blob });
    return {
      handle: { video: s.video_id },
      publish: async () => {
        const r = await post(edge, { upload_phase: 'finish', video_id: s.video_id, ...(type === 'reel' ? { video_state: 'PUBLISHED', description: text, title: o.title } : {}) });
        if (type === 'story') return { id: r.post_id, link: '' };
        for (let i = 0; i < 90; i++) {
          const st = await this.recover(cred, { handle: { video: s.video_id } }).catch(() => ({ live: null }));
          if (st.live) return st;
          if (st.live === false) { const e = new ApiError(st.why, { retry: false }); e.notLive = true; throw e; }
          await sleep(10_000);
        }
        throw new ApiError('Facebook was still working on the video after 15 minutes.');
      }
    };
    async function done(r) {
      const d = await meta(`${GRAPH()}/${r.id}?fields=permalink_url`, cred.token).catch(() => ({}));
      return { id: r.id, link: full(d.permalink_url) || `https://www.facebook.com/${r.id}` };
    }
  },
  async recover(cred, { handle, type, text, since }) {
    if (!handle?.video) { const hit = await this.find(cred, { type, text, since }); return hit ? { live: true, ...hit } : { live: null }; }
    const { status = {} } = await meta(`${GRAPH()}/${handle.video}?fields=status`, cred.token);
    if (status.publishing_phase?.status === 'complete') return { live: true, id: handle.video, link: `https://www.facebook.com/reel/${handle.video}` };
    const broken = [status.uploading_phase, status.processing_phase, status.publishing_phase].find(x => x?.status === 'error');
    if (status.video_status === 'error' || broken) return { live: false, why: `Facebook could not use the video. ${broken?.errors?.[0]?.message || broken?.error?.message || ''}`.trim() };
    return { live: null };
  },
  comment: (cred, id, message) => meta(`${GRAPH()}/${id}/comments`, cred.token, { method: 'POST', body: form({ message }) })
};
