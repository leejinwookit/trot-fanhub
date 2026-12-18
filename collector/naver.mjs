// 네이버 검색 API(뉴스) — 기존 개발자센터(openapi.naver.com, X-Naver-Client-Id 헤더) 방식.
// ⚠️ 네이버가 이 API 를 NAVER API HUB(naverapihub.apigw.ntruss.com, 새 키/새 헤더)로 옮기는 중이라,
//    새로 발급받은 키는 이 코드로 안 될 수 있다. API HUB 키를 받으면 주소·헤더를 그쪽 문서에 맞춰 바꿀 것 (아직 미적용).
import { getJSON, stripTags } from './lib.mjs';

export async function searchNews(query, clientId, clientSecret) {
  const url = `https://openapi.naver.com/v1/search/news.json?query=${encodeURIComponent(query)}&display=50&sort=date`;
  const j = await getJSON(url, { 'X-Naver-Client-Id': clientId, 'X-Naver-Client-Secret': clientSecret });
  return (j.items || []).map((i) => {
    const link = i.originallink || i.link;
    let source = '';
    try { source = new URL(link).hostname.replace(/^www\./, ''); } catch { /* 무시 */ }
    return {
      id: i.link,
      title: stripTags(i.title),
      summary: stripTags(i.description),
      url: link,
      source,
      date: new Date(i.pubDate).toISOString(),
    };
  });
}
