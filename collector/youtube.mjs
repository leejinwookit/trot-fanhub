// YouTube 수집: RSS(키 불필요, 채널당 최신 15개) + Data API v3(키가 있을 때: 전체 업로드·검색)
import { decode, getText, getJSON } from './lib.mjs';

/** 채널 RSS(Atom) 파싱 */
export function parseAtom(xml) {
  const channel = decode((xml.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  const out = [];
  for (const e of xml.match(/<entry>[\s\S]*?<\/entry>/g) || []) {
    const g = (rx) => (e.match(rx) || [])[1];
    const id = g(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!id) continue;
    out.push({
      id,
      title: decode(g(/<title>([^<]*)<\/title>/)),
      published: g(/<published>([^<]+)<\/published>/),
      channel: decode(g(/<author>\s*<name>([^<]*)<\/name>/) || channel),
      description: decode(g(/<media:description>([\s\S]*?)<\/media:description>/) || ''),
    });
  }
  return out;
}

// RSS 는 연속 요청에 일시적으로 503/429 를 주는 일이 잦아서, 그럴 때만 간격을 늘려 가며 재시도한다.
export async function fetchChannelRSS(channelId, tries = 4) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return parseAtom(await getText(url));
    } catch (e) {
      lastErr = e;
      if (!/HTTP (429|5\d\d)/.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
    }
  }
  throw lastErr;
}

const API = 'https://www.googleapis.com/youtube/v3';

/** 채널의 전체 업로드 목록 (playlistItems = 호출당 1 쿼터). pages × 50개 */
export async function apiUploads(channelId, key, pages = 4) {
  const playlistId = 'UU' + channelId.slice(2);
  const out = [];
  let token = '';
  for (let i = 0; i < pages; i++) {
    const url = `${API}/playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${playlistId}&key=${key}${token ? `&pageToken=${token}` : ''}`;
    const j = await getJSON(url);
    for (const it of j.items || []) {
      out.push({
        id: it.contentDetails?.videoId || it.snippet?.resourceId?.videoId,
        title: it.snippet?.title || '',
        published: it.contentDetails?.videoPublishedAt || it.snippet?.publishedAt,
        channel: it.snippet?.videoOwnerChannelTitle || it.snippet?.channelTitle || '',
        description: it.snippet?.description || '',
      });
    }
    token = j.nextPageToken;
    if (!token) break;
  }
  return out.filter((v) => v.id && v.title !== 'Private video' && v.title !== 'Deleted video');
}

/** 키워드 검색 (search = 호출당 100 쿼터라 하루 몇 번만) */
export async function apiSearch(query, key) {
  const url = `${API}/search?part=snippet&type=video&order=date&maxResults=25&regionCode=KR&relevanceLanguage=ko&q=${encodeURIComponent(query)}&key=${key}`;
  const j = await getJSON(url);
  return (j.items || []).map((it) => ({
    id: it.id?.videoId,
    title: decode(it.snippet?.title || ''),
    published: it.snippet?.publishedAt,
    channel: decode(it.snippet?.channelTitle || ''),
    description: decode(it.snippet?.description || ''),
  })).filter((v) => v.id);
}

/** 특정 채널 안에서 키워드 검색 (search = 호출당 100 쿼터). 한 번에 최신순 최대 pages×50개라서, 더 오래된 영상은 after/before(YYYY-MM-DD)로 기간을 나눠 찾는다 */
export async function apiSearchInChannel(channelId, query, key, pages = 2, { after, before } = {}) {
  const out = [];
  let token = '';
  for (let i = 0; i < pages; i++) {
    const url = `${API}/search?part=snippet&type=video&order=date&maxResults=50&channelId=${channelId}&q=${encodeURIComponent(query)}${after ? `&publishedAfter=${after}T00:00:00Z` : ''}${before ? `&publishedBefore=${before}T23:59:59Z` : ''}&key=${key}${token ? `&pageToken=${token}` : ''}`;
    const j = await getJSON(url);
    for (const it of j.items || []) {
      out.push({
        id: it.id?.videoId,
        title: decode(it.snippet?.title || ''),
        published: it.snippet?.publishedAt,
        channel: decode(it.snippet?.channelTitle || ''),
        description: decode(it.snippet?.description || ''),
      });
    }
    token = j.nextPageToken;
    if (!token) break;
  }
  return out.filter((v) => v.id);
}

/** 영상 한 개의 제목·채널 (키 불필요). 발행일은 안 줌 */
export async function oembed(id) {
  const j = await getJSON(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`);
  return { id, title: j.title, channel: j.author_name };
}
