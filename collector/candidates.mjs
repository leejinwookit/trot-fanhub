// 뉴스 제목에서 "M월 D일" 같은 날짜와 공연·방송 낱말을 찾아 일정 후보를 만든다.
// 자동 추출이라 틀릴 수 있어서 앱에서는 "후보(확인 필요)"로만 보여 준다. 확정은 `npm run add -- schedule` 로.
const KEYWORDS = [
  ['팬미팅', /팬미팅|팬 미팅|팬싸/],
  ['콘서트', /콘서트|투어|단독 공연|리사이틀|음악회|페스티벌|페스티발|갈라쇼|공연/],
  ['방송', /첫 방송|방송|출연|녹화|스페셜|생방|본방|편성|시청/],
];
// 이미 지나간 일을 말하는 표현이 들어 있으면 제외
const PAST = /열렸|열린|마쳤|마무리|성료|종료|끝났|지난\s?\d{1,2}월|했다|됐다|섰다|뜨겁게|화제/;
const DATE = /(\d{1,2})월\s?(\d{1,2})(?:\s?[·,・~\-–]\s?(\d{1,2}))?\s?일/;

const ymd = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const kstDate = (iso) => new Date(new Date(iso).getTime() + 9 * 3600e3); // UTC 필드가 한국 날짜가 되도록

/** @returns 후보 배열 (날짜별로 합침) */
export function extractCandidates(news, now = new Date()) {
  const today = ymd(kstDate(now.toISOString()));
  const horizon = ymd(new Date(kstDate(now.toISOString()).getTime() + 400 * 864e5));
  const byDate = new Map();
  for (const n of news) {
    const title = n.title || '';
    const m = DATE.exec(title);
    if (!m) continue;
    const cat = KEYWORDS.find(([, re]) => re.test(title))?.[0];
    if (!cat) continue;
    if (PAST.test(title)) continue;
    const pub = kstDate(n.date);
    const month = +m[1], day = +m[2];
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    let year = pub.getUTCFullYear();
    // 기사 날짜보다 두 달 넘게 앞선 월이면 내년 일정으로 본다 (예: 12월 기사의 "1월 3일")
    const guess = Date.UTC(year, month - 1, day);
    if (guess < pub.getTime() - 60 * 864e5) year += 1;
    const dates = [ymd(new Date(Date.UTC(year, month - 1, day)))];
    if (m[3] && +m[3] > day && +m[3] <= 31) dates.push(ymd(new Date(Date.UTC(year, month - 1, +m[3]))));
    for (const date of dates) {
      if (date < today || date > horizon) continue;
      const cur = byDate.get(date);
      const item = { id: `c-${date}`, date, category: cat, title, source: n.source || '', url: n.url, newsDate: n.date, count: 1 };
      if (!cur) byDate.set(date, item);
      else {
        cur.count += 1;
        if (cur.category !== '콘서트' && cat === '콘서트') cur.category = cat;
        if (n.date > cur.newsDate) Object.assign(cur, { title, source: item.source, url: item.url, newsDate: n.date });
      }
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
