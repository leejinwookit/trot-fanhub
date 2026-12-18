// 구글 뉴스 공개 RSS (키 불필요). 기사 본문은 가져오지 않고 제목·언론사·날짜·링크만 쓴다.
//   https://news.google.com/rss/search?q=<검색어> when:7d  (한 번에 최대 100건)
//   기간 지정: "after:2026-01-01 before:2026-02-01"
import { getText, decode } from './lib.mjs';

const field = (block, tag) => (block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)) || [])[1] || '';
const clean = (s) => decode(s.replace(/<!\[CDATA\[|\]\]>/g, '')).trim();

/** @param {string} query  @param {string} range  "when:7d" 또는 "after:YYYY-MM-DD before:YYYY-MM-DD" */
export async function searchGoogleNews(query, range = 'when:7d', tries = 3) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} ${range}`)}&hl=ko&gl=KR&ceid=KR:ko`;
  let xml, lastErr;
  for (let i = 0; i < tries && !xml; i++) {
    try { xml = await getText(url); } catch (e) {
      lastErr = e;
      if (!/HTTP (429|5\d\d)/.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
  }
  if (!xml) throw lastErr;
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const b = m[1];
    const source = clean(field(b, 'source'));
    let title = clean(field(b, 'title'));
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)); // 제목 끝의 " - 언론사" 제거
    const date = new Date(clean(field(b, 'pubDate')));
    return {
      id: clean(field(b, 'guid')) || clean(field(b, 'link')),
      title,
      summary: '',
      url: clean(field(b, 'link')),
      source,
      date: Number.isNaN(+date) ? new Date().toISOString() : date.toISOString(),
    };
  }).filter((n) => n.id && n.title && n.url);
}
