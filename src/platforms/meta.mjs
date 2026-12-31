// Shared by Instagram and Facebook: both are posted through Meta's Graph API with the Page's token.
import { ApiError, call, form } from '../http.mjs';
export const V = 'v27.0';
export const GRAPH = () => (process.env.SCHEDULER_TEST_META || 'https://graph.facebook.com') + '/' + V;
export const RUPLOAD = () => process.env.SCHEDULER_TEST_META || 'https://rupload.facebook.com';
export const PERMISSIONS = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_manage_engagement', 'instagram_basic', 'instagram_content_publish', 'instagram_manage_comments'];

export async function meta(url, token, { auth = 'Bearer', headers = {}, ...o } = {}) {
  try { return await call(url, { ...o, secrets: [token], headers: { Authorization: `${auth} ${token}`, ...headers } }); }
  catch (e) {
    if (e.code === 190) e.auth = true;
    if ([100, 36003].includes(e.code)) e.retry = false; // Meta says the request itself is wrong
    throw e;
  }
}

// What is pasted on the Connect page becomes one Page token per Page, plus its Instagram account.
export async function connect({ appId, appSecret, token, lasting }) {
  if (!token) throw new Error('Paste the access token.');
  if (appId && appSecret && !lasting) { // turn the short token into a lasting one
    const r = await call(`${GRAPH()}/oauth/access_token?` + form({ grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: token }), { secrets: [token, appSecret] });
    token = r.access_token;
  }
  const f = 'id,name,instagram_business_account{id,username}';
  let pages = [];
  try { pages = (await meta(`${GRAPH()}/me/accounts?fields=${f},access_token&limit=100`, token)).data || []; }
  catch (e) { if (e.auth) throw new Error('Meta says this token is no longer valid. Make a new one.'); }
  if (!pages.length) { // perhaps this already is a Page token
    const me = await meta(`${GRAPH()}/me?fields=${f}`, token).catch(() => null);
    if (me?.instagram_business_account) pages = [{ ...me, access_token: token }];
  }
  if (!pages.length) throw new Error('No Facebook Page came with this token. When making it, tick your Page and its Instagram account, and all the permissions listed above.');
  let ends = null;
  if (appId && appSecret) ends = (await call(`${GRAPH()}/debug_token?` + form({ input_token: pages[0].access_token }), { headers: { Authorization: `Bearer ${appId}|${appSecret}` }, secrets: [appSecret, pages[0].access_token] }).catch(() => ({}))).data;
  const until = [ends?.expires_at, ends?.data_access_expires_at].filter(Boolean).map(x => new Date(x * 1000).toISOString()).sort()[0];
  const short = !(appId && appSecret);
  return pages.flatMap(p => [
    { platform: 'facebook', id: p.id, name: p.name, token: p.access_token, pageId: p.id, ...(until ? { until } : {}), ...(short ? { unsure: true } : {}) },
    ...(p.instagram_business_account ? [{ platform: 'instagram', id: p.instagram_business_account.id, name: '@' + p.instagram_business_account.username, token: p.access_token, pageId: p.id, ...(until ? { until } : {}), ...(short ? { unsure: true } : {}) }] : [])
  ]);
}

export async function picture(cred) { // the link to the account's profile picture; it changes often, so it is asked for again
  if (cred.platform === 'instagram') return (await meta(`${GRAPH()}/${cred.id}?fields=profile_picture_url`, cred.token)).profile_picture_url;
  return (await meta(`${GRAPH()}/${cred.id}/picture?redirect=0&type=large`, cred.token)).data?.url;
}
export async function searchSongs(cred, query, kind = 'music') {
  const r = await meta(`${GRAPH()}/ig_audio?` + form({ audio_type: kind, user_id: cred.id, search_query: query }), cred.token);
  return (r.data || []).map(a => ({ id: a.audio_id || a.id, title: a.title, artist: a.display_artist || a.ig_username || '', ms: a.duration_in_ms, preview: a.download_url }));
}
export { ApiError, form };
