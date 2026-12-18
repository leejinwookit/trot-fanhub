// 손으로 추가하는 도구 — 자동 수집이 못 가져오는 것(스케줄, SNS 글, 빠진 영상, 곡 목록)용
//
//   npm run add -- schedule 2027-01-09 14:00 "새해 팬미팅" "예시 컨벤션홀" --cat 팬미팅 --link https://...
//        (시간 미정이면 "-")   --cat 콘서트|방송|행사|팬미팅|기타   --note "메모"
//   npm run add -- song "달빛 정류장" --release 2026-03-12 --alias "달빛정류장,Moonlight Stop" --note "타이틀곡"
//   npm run add -- video https://youtu.be/XXXXXXXXXXX --song s1 --type live --program "불후의 명곡" --date 2026-12-01
//   npm run add -- sns https://www.instagram.com/p/XXXX/ --date 2026-12-17 --title "제목(선택)"
import { readJSON, writeJSON, items, parseArgs, extractVideoId, getText } from './lib.mjs';
import { oembed } from './youtube.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const { pos, flags } = parseArgs(rest);
const die = (m) => { console.error('❌', m); process.exit(1); };

function load(name) {
  const j = readJSON(name, { demo: false, items: [] });
  if (j.demo) die('아직 예시(demo) 데이터 상태예요. 먼저 `npm run clear-demo` 를 실행하세요.');
  return { ...j, items: items(j) };
}
const kst = (ymd) => new Date(`${ymd}T00:00:00+09:00`).toISOString();

const commands = {
  async schedule() {
    const [date, time, title, place = ''] = pos;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) die('날짜는 YYYY-MM-DD 형식이에요. 예) 2027-01-09');
    if (!(time === '-' || /^\d{2}:\d{2}$/.test(time || ''))) die('시간은 HH:MM 이거나, 미정이면 - 를 쓰세요.');
    if (!title) die('제목이 필요해요.');
    const data = load('schedule');
    const n = data.items.filter((s) => s.date === date).length + 1;
    data.items.push({
      id: `s-${date}-${n}`, date, time: time === '-' ? '' : time, title, place,
      category: flags.cat || '기타', note: flags.note || '', link: flags.link || '',
    });
    data.items.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    writeJSON('schedule', data);
    console.log(`✅ 일정 추가: ${date} ${time === '-' ? '(시간 미정)' : time} ${title}`);
  },

  async song() {
    const title = pos[0];
    if (!title) die('곡 제목이 필요해요.');
    const data = load('songs');
    if (data.items.some((s) => s.title === title)) die('이미 있는 곡이에요.');
    const next = Math.max(0, ...data.items.map((s) => Number(/^s(\d+)$/.exec(s.id)?.[1] || 0))) + 1;
    data.items.push({
      id: `s${next}`, title,
      aliases: String(flags.alias || '').split(',').map((x) => x.trim()).filter(Boolean),
      release: flags.release || '', note: flags.note || '',
    });
    writeJSON('songs', data);
    console.log(`✅ 곡 추가: s${next} ${title}  → 다음 npm run collect 때 영상이 곡별로 묶여요`);
  },

  async video() {
    const id = extractVideoId(pos[0]);
    if (!id) die('유튜브 주소(또는 영상 ID)를 넣어 주세요.');
    let info = { title: flags.title || id, channel: '' };
    try { info = await oembed(id); } catch (e) { console.warn('⚠️  제목을 자동으로 못 가져왔어요:', e.message); }
    const data = load('videos-manual');
    const rec = {
      id,
      title: flags.title || info.title,
      channel: info.channel,
      published: flags.date ? kst(flags.date) : new Date().toISOString(),
    };
    if (flags.song) rec.songId = flags.song;
    if (flags.type) rec.type = flags.type;
    if (flags.program) rec.program = flags.program;
    data.items = [...data.items.filter((v) => v.id !== id), rec];
    writeJSON('videos-manual', data);
    console.log(`✅ 영상 추가: ${rec.title}  → npm run collect 로 목록에 반영`);
  },

  async sns() {
    const url = pos[0];
    if (!/^https?:\/\//i.test(url || '')) die('http(s):// 로 시작하는 글 주소를 넣어 주세요.');
    const host = new URL(url).hostname.replace(/^www\./, '');
    const platform =
      /instagram\.com$/.test(host) ? 'instagram' :
      /(youtube\.com|youtu\.be)$/.test(host) ? 'youtube' :
      /(^|\.)(x\.com|twitter\.com)$/.test(host) ? 'x' :
      /facebook\.com$/.test(host) ? 'facebook' :
      /(cafe\.naver\.com|cafe\.daum\.net)$/.test(host) ? 'fancafe' :
      /(blog\.naver\.com|tistory\.com)$/.test(host) ? 'blog' :
      /tiktok\.com$/.test(host) ? 'tiktok' : 'other';
    // 공개된 페이지의 og: 미리보기 정보만 읽는다 (로그인이 필요한 곳은 비어 있을 수 있음)
    const og = {};
    try {
      const html = await getText(url);
      for (const k of ['title', 'description', 'image']) {
        const rx1 = new RegExp(`<meta[^>]+(?:property|name)=["']og:${k}["'][^>]*content=["']([^"']*)["']`, 'i');
        const rx2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']og:${k}["']`, 'i');
        og[k] = (html.match(rx1) || html.match(rx2) || [])[1] || '';
      }
    } catch (e) { console.warn('⚠️  미리보기 정보를 못 가져왔어요(링크만 저장):', e.message); }
    const data = load('sns-posts');
    const rec = {
      id: `p-${Date.now().toString(36)}`, platform, url,
      title: flags.title || og.title || '',
      text: (flags.text || og.description || '').slice(0, 200),
      thumb: og.image || '',
      date: flags.date ? kst(flags.date) : new Date().toISOString(),
    };
    data.items.unshift(rec);
    writeJSON('sns-posts', data);
    console.log(`✅ SNS 글 추가 (${platform}): ${rec.title || url}`);
  },
};

if (!commands[cmd]) {
  console.log('사용법: npm run add -- <schedule|song|video|sns> ...  (자세한 예시는 이 파일 맨 위 주석)');
  process.exit(cmd ? 1 : 0);
}
await commands[cmd]();
