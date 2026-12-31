import { ApiError, GRAPH, RUPLOAD, V, form, meta } from './meta.mjs';

const norm = s => (s || '').replace(/\s+/g, ' ').trim();

export default {
  name: 'Instagram',
  types: {
    reel: { label: 'Reel', media: [1, 1], kinds: ['video'] },
    photo: { label: 'Photo', media: [1, 1], kinds: ['image'] },
    carousel: { label: 'Carousel', media: [2, 10], kinds: ['image', 'video'] },
    story: { label: 'Story', media: [1, 1], kinds: ['image', 'video'] }
  },
  options: {
    song: { label: 'Song from Instagram', kind: 'song', types: ['reel'], help: "Instagram lets apps use only part of its music, and the song always starts from the beginning." },
    coverMs: { label: 'Cover: second of the video', kind: 'number', scale: 1000, types: ['reel'] },
    cover: { label: 'Cover picture', kind: 'file', types: ['reel'], help: 'Used instead of a frame from the video.' },
    shareToFeed: { label: 'Show in the main feed too', kind: 'yesno', start: true, types: ['reel'] },
    trial: { label: 'Trial reel', kind: 'choice', types: ['reel'], choices: [['', 'No, show it to everyone'], ['MANUAL', 'Show to non-followers first, I decide later'], ['SS_PERFORMANCE', 'Show to non-followers first, share by itself if it does well']] },
    collaborators: { label: 'Collaborators', kind: 'list', types: ['reel', 'photo', 'carousel'], help: 'Up to 3 usernames. They get an invite.' },
    tags: { label: 'Tag people', kind: 'list', types: ['reel', 'photo', 'story'], help: 'Usernames, with commas.' },
    location: { label: 'Location ID', kind: 'text', types: ['reel', 'photo', 'carousel'], help: 'The ID of a Facebook Page that has an address.' },
    altText: { label: 'Picture description', kind: 'text', types: ['photo'], help: 'Read aloud to people who cannot see the picture.' },
    ai: { label: 'Label as made with AI', kind: 'yesno' },
    firstComment: { label: 'First comment', kind: 'long', types: ['reel', 'photo', 'carousel'] },
    repeat: { label: 'Post even if this exact text is already on the account', kind: 'yesno' }
  },
  check({ type, text, media, options }) {
    const out = [], v = media.find(m => m.kind === 'video');
    if (text.length > 2200) out.push(`the text is ${text.length} characters; Instagram allows 2,200.`);
    if ((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).length > 30) out.push('more than 30 hashtags.');
    if ((text.match(/(^|\s)@[\w.]+/g) || []).length > 20) out.push('more than 20 @ mentions.');
    if ((options.collaborators || []).length > 3) out.push('at most 3 collaborators.');
    if (v?.seconds && v.seconds < 3) out.push('the video is shorter than 3 seconds.');
    if (v?.seconds > (type === 'story' ? 60 : 900)) out.push(type === 'story' ? 'a story video can be 60 seconds at most.' : 'the video is longer than 15 minutes.');
    if (v?.size > (type === 'story' ? 100e6 : 300e6)) out.push(`the video is bigger than ${type === 'story' ? 100 : 300} MB.`);
    return out;
  },

  // Is this text already on the account? Looks at the newest 50 posts.
  async find(cred, { text, since = 0 }) {
    if (!norm(text)) return null;
    const { data = [] } = await meta(`${GRAPH()}/${cred.id}/media?fields=id,caption,permalink,timestamp&limit=50`, cred.token);
    const hit = data.find(d => norm(d.caption) === norm(text) && Date.parse(d.timestamp) >= since);
    return hit ? { id: hit.id, link: hit.permalink } : null;
  },

  // Builds the post at Instagram. Nothing is public until publish().
  async prepare({ cred, type, text, options: o, files, coverUrl, publicUrl, sleep }) {
    let way = 'by link';
    const make = async (f, extra) => {
      const video = f.kind === 'video';
      const base = { ...extra, ...(video && !extra.media_type ? { media_type: 'VIDEO' } : {}) };
      const finish = async id => {
        for (let i = 0; ; i++) {
          const s = await meta(`${GRAPH()}/${id}?fields=status_code,status`, cred.token);
          if (s.status_code === 'FINISHED') return id;
          if (['ERROR', 'EXPIRED'].includes(s.status_code)) throw new ApiError(`Instagram could not use the file: ${s.status || s.status_code}`);
          if (i > 180) throw new ApiError('Instagram was still working on the file after 30 minutes.');
          await sleep(i < 6 ? 5000 : 10_000);
        }
      };
      const create = p => meta(`${GRAPH()}/${cred.id}/media`, cred.token, { method: 'POST', body: form({ ...base, ...p }) });
      try { return await finish((await create({ [video ? 'video_url' : 'image_url']: await publicUrl(f) })).id); }
      catch (e) {
        if (!video || e.auth || base.is_carousel_item) throw e;
        try { // second way: send the bytes ourselves
          const c = await create({ upload_type: 'resumable' });
          await meta(`${RUPLOAD()}/ig-api-upload/${V}/${c.id}`, cred.token, { method: 'POST', auth: 'OAuth', headers: { offset: '0', file_size: String(f.blob.size) }, body: f.blob });
          way = `sent directly, because the link did not work: ${e.message}`; return await finish(c.id);
        } catch { throw e; } // the first reason is the useful one
      }
    };
    const people = (o.tags || []).map(username => ({ username, ...(type === 'photo' ? { x: 0.5, y: 0.5 } : {}) }));
    const common = { caption: type === 'story' ? undefined : text, is_ai_generated: o.ai || undefined, collaborators: o.collaborators, location_id: o.location, user_tags: people.length ? people : undefined };
    let id;
    if (type === 'carousel') {
      const kids = [];
      for (const f of files) kids.push(await make(f, { is_carousel_item: true }));
      const c = await meta(`${GRAPH()}/${cred.id}/media`, cred.token, { method: 'POST', body: form({ ...common, media_type: 'CAROUSEL', children: kids.join(',') }) });
      id = c.id;
    } else if (type === 'reel') {
      id = await make(files[0], { ...common, media_type: 'REELS', share_to_feed: o.shareToFeed ?? true, thumb_offset: coverUrl ? undefined : o.coverMs, cover_url: coverUrl, trial_params: o.trial ? { graduation_strategy: o.trial } : undefined,
        audio_configuration: o.song ? { audio_id: o.song.id, audio_volume: o.song.volume, ...(o.song.originalVolume ? { video_volume: o.song.originalVolume } : {}) } : undefined });
    } else id = await make(files[0], type === 'story' ? { ...common, media_type: 'STORIES' } : { ...common, alt_text: o.altText });
    return {
      way, handle: { container: id },
      publish: async () => {
        const m = await meta(`${GRAPH()}/${cred.id}/media_publish`, cred.token, { method: 'POST', body: form({ creation_id: id }) });
        const d = await meta(`${GRAPH()}/${m.id}?fields=permalink`, cred.token).catch(() => ({}));
        return { id: m.id, link: d.permalink || '' };
      }
    };
  },
  // After a crash: did it go live? true/false only when Instagram itself says so, otherwise null.
  async recover(cred, { handle, text, since }) {
    const s = await meta(`${GRAPH()}/${handle.container}?fields=status_code`, cred.token);
    if (s.status_code === 'PUBLISHED') return { live: true, ...(await this.find(cred, { text, since }).catch(() => null) || {}) };
    if (['FINISHED', 'EXPIRED', 'ERROR'].includes(s.status_code)) return { live: false };
    return { live: null };
  },
  comment: (cred, id, message) => meta(`${GRAPH()}/${id}/comments`, cred.token, { method: 'POST', body: form({ message }) })
};
