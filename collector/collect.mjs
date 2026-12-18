// 수집기: YouTube(RSS/API) + 네이버 뉴스 → site/data/*.json
// 사용법: npm run collect            (RSS 위주, 쿼터 0 — 몇 시간마다 자동 실행용)
//         npm run backfill           (YOUTUBE_API_KEY 가 있으면 공식 채널 전체 업로드를 가져옴 — 처음 한 번)
// 환경변수(모두 선택): YOUTUBE_API_KEY, NAVER_CLIENT_ID, NAVER_CLIENT_SECRET
import { readJSON, writeJSON, items, parseArgs, getSecret, norm } from './lib.mjs';
import { classifyType, detectProgram, looksLikeAppearance, matchSong, isAbout, extractSongTitle } from './classify.mjs';
import { fetchChannelRSS, apiUploads, apiSearch, apiSearchInChannel } from './youtube.mjs';
import { searchNews } from './naver.mjs';
import { searchGoogleNews } from './gnews.mjs';
import { extractCandidates } from './candidates.mjs';

const { flags } = parseArgs(process.argv.slice(2));
const artist = readJSON('artist');
if (!artist) { console.error('site/data/artist.json 이 없어요.'); process.exit(1); }
if (artist.demo) {
  console.log('artist.json 이 예시(demo) 상태라 수집을 건너뜁니다.\n→ 가수 정보를 채우고 `npm run clear-demo` 를 먼저 실행하세요.');
  process.exit(0);
}

const names = [artist.name, ...(artist.aliases || [])].filter(Boolean);
const YT_KEY = getSecret('YOUTUBE_API_KEY');
const N_ID = getSecret('NAVER_CLIENT_ID');
const N_SECRET = getSecret('NAVER_CLIENT_SECRET');
const songsFile = readJSON('songs', { items: [] });
const songs = items(songsFile);
const programs = artist.programs || [];
const now = new Date().toISOString();

let fetched = 0;
let errors = 0;
const warn = (msg) => { errors++; console.warn('⚠️ ', msg); };

/* ── 1) 기존 영상 불러오기 (RSS 는 최신 15개뿐이라 누적 저장이 필수) ── */
const prev = readJSON('videos', { items: [] });
const store = new Map((prev.demo ? [] : items(prev)).map((v) => [v.id, v]));

function ingest(list, { official, source }) {
  let added = 0;
  for (const v of list) {
    if (!v.id || !v.title) continue;
    // 공식 채널이 아니면(방송사 채널·검색 결과) 제목/설명에 가수 이름이 있는 영상만
    if (!official && !isAbout(`${v.title} ${v.description || ''}`, names)) continue;
    const old = store.get(v.id);
    if (!old) added++;
    store.set(v.id, {
      ...old,
      id: v.id,
      title: v.title,
      channel: v.channel || old?.channel || '',
      published: v.published || old?.published || now,
      desc: (v.description || old?.desc || '').slice(0, 300),
      official: Boolean(official || old?.official),
      source,
    });
  }
  fetched += list.length;
  return added;
}

/* ── 2) YouTube ── */
for (const ch of artist.youtube?.channels || []) {
  if (!ch.id || flags['news-only']) continue;
  const label = ch.label || ch.id;
  const deep = Boolean(flags.deep); // --deep: 기간 구간 검색만 (이미 한 검색을 되풀이하지 않아 할당량 절약)
  if (deep && (ch.official || !(ch.windows || []).length)) continue;
  const full = YT_KEY && flags.backfill && ch.official;
  // 1) 영상 목록: 백필 때 공식 채널은 API 로 전체. 평소에는 키가 있으면 API 로 최신 업로드(기본 100개),
  //    키가 없거나 API 가 실패하면 RSS(최신 15개)로 대신한다. RSS 는 503 이 잦고 15개뿐이라 키가 있을 땐 API 가 더 믿을 만하다.
  if (!deep) try {
    let list, mode;
    if (full) { list = await apiUploads(ch.id, YT_KEY, 10); mode = 'API 전체'; }
    else if (YT_KEY) {
      try { list = await apiUploads(ch.id, YT_KEY, artist.youtube?.recentPages || 2); mode = 'API 최신'; }
      catch (e) { console.log(`   ℹ️  ${label}: API 실패(${e.message}) → RSS 로 대신`); list = await fetchChannelRSS(ch.id); mode = 'RSS'; }
    } else { list = await fetchChannelRSS(ch.id); mode = 'RSS'; }
    const added = ingest(list, { official: ch.official, source: mode === 'RSS' ? 'rss' : 'api' });
    console.log(`▶ ${label}: ${list.length}개 확인, 새로 ${added}개 (${mode})`);
  } catch (e) { warn(`${label}: ${e.message}`); }
  // 2) 방송사 등 공식 아닌 채널: 백필 때 채널 안에서 가수 이름으로 검색해 RSS 15개 창 밖의 과거 영상도 수집.
  //    RSS 가 일시적으로 503 이어도 이 단계는 독립적으로 실행된다.
  if (YT_KEY && flags.backfill && !ch.official) {
    const pages = artist.youtube?.channelSearchPages || 2;
    for (const q of deep ? [] : ch.queries?.length ? ch.queries : [artist.name]) {
      try {
        const found = await apiSearchInChannel(ch.id, q, YT_KEY, pages);
        const added = ingest(found, { official: false, source: 'api' });
        console.log(`   🔎 ${label} 안에서 "${q}" 검색: ${found.length}개 확인, 새로 ${added}개`);
      } catch (e) { warn(`${label} 채널 안 검색 "${q}": ${e.message}`); }
    }
    // 3) 기간 구간 검색: 최신순 상한(pages×50)에 막혀 닿지 못한 과거 영상 (예: 현역가왕 시즌1·2)
    for (const w of ch.windows || []) {
      const q = w.q || artist.name;
      try {
        const found = await apiSearchInChannel(ch.id, q, YT_KEY, pages, { after: w.after, before: w.before });
        const added = ingest(found, { official: false, source: 'api' });
        console.log(`   🗓️  ${label} ${w.after}~${w.before} "${q}": ${found.length}개 확인, 새로 ${added}개`);
      } catch (e) { warn(`${label} 구간 ${w.after}~${w.before}: ${e.message}`); }
    }
  }
}
if (YT_KEY && !flags.deep && !flags['news-only']) {
  for (const q of artist.youtube?.searchQueries || []) {
    try {
      const list = await apiSearch(q, YT_KEY);
      const added = ingest(list, { official: false, source: 'api' });
      console.log(`🔎 검색 "${q}": ${list.length}개 확인, 새로 ${added}개`);
    } catch (e) { warn(`검색 "${q}": ${e.message}`); }
  }
} else if (!YT_KEY && !flags['news-only'] && (artist.youtube?.searchQueries || []).length) {
  console.log('ℹ️  searchQueries 는 YOUTUBE_API_KEY 가 있어야 동작해요 (건너뜀).');
}

/* ── 3) 수동으로 넣은 영상(videos-manual.json) 합치기 + 분류 ── */
const manual = items(readJSON('videos-manual', { items: [] }));
const all = new Map(store);
for (const m of manual) {
  if (!m.id) continue;
  const override = {};
  for (const k of ['type', 'songId', 'program']) if (k in m) override[k] = m[k];
  all.set(m.id, {
    ...all.get(m.id),
    id: m.id,
    title: m.title || all.get(m.id)?.title || m.id,
    channel: m.channel || all.get(m.id)?.channel || '',
    published: m.published || all.get(m.id)?.published || now,
    official: Boolean(m.official ?? all.get(m.id)?.official),
    override,
  });
}

// 공식 채널이 아닌 영상은 설정(youtube.external)에 맞는 것만 남긴다: 직캠 유형이거나 방송사 채널
const ext = { allowTypes: ['fancam'], allowChannelPrefixes: [], blockChannels: [], ...(artist.youtube?.external || {}) };
const allowPrefixes = ext.allowChannelPrefixes.map(norm).filter(Boolean);
const blocked = new Set(ext.blockChannels.map(norm));
const needName = new Set(ext.requireNameFor || []);
const manualIds = new Set(manual.map((m) => m.id));
const extStat = { fancam: 0, broadcaster: 0, dropped: 0 };
function keepExternal(r) {
  if (r.official || manualIds.has(r.id)) return true; // 공식 채널·수동 추가는 항상 유지
  const ch = norm(r.channel);
  if (blocked.has(ch)) { extStat.dropped++; return false; }
  if (allowPrefixes.some((p) => ch.startsWith(p))) {
    // 설명란에만 이름이 걸린 영상(다른 가수 무대·먹방 클립 등)은 제외: 제목에 이름이 있거나 알려진 출연작이어야 함
    const named = isAbout(r.title, names);
    if (!named && (!r.program || needName.has(r.program))) { extStat.dropped++; return false; }
    extStat.broadcaster++; return true;
  }
  if (ext.allowTypes.includes(r.type)) { extStat.fancam++; return true; }
  extStat.dropped++;
  return false;
}

/* ── 3.5) 새 노래 자동 등록: 최근 올라온 공식 채널 MV·음원 영상 제목에서 곡명을 찾아 songs.json 에 추가 ── */
// 오래된 영상(백필)에서 엉뚱한 곡이 생기지 않도록 최근 autoDays 일 이내만 본다. 끄려면 artist.json 의 songs.autoDays 를 0 으로.
const autoDays = artist.songs?.autoDays ?? 120;
if (autoDays > 0) {
  const since = Date.now() - autoDays * 864e5;
  const known = (t) => Boolean(matchSong(t, songs)) || songs.some((x) => [x.title, ...(x.aliases || [])].some((k) => norm(k) === norm(t)));
  const recent = [...all.values()].filter((v) => v.official && new Date(v.published).getTime() >= since).sort((a, b) => new Date(a.published) - new Date(b.published));
  let added = 0;
  for (const v of recent) {
    if (!['mv', 'audio'].includes(v.override?.type ?? classifyType(v.title))) continue;
    const t = extractSongTitle(v.title, names);
    if (!t || known(t)) continue;
    const nextNo = Math.max(0, ...songs.map((x) => Number(String(x.id).replace(/\D/g, '')) || 0)) + 1;
    const song = { id: 's' + nextNo, title: t, aliases: [], release: String(v.published).slice(0, 10), note: '새 노래' };
    songs.push(song); added++;
    console.log(`🎵 새 노래 자동 등록: ${t} (${song.release}) ← ${v.title.slice(0, 50)}`);
  }
  if (added) writeJSON('songs', { ...songsFile, demo: false, items: songs });
}

const videos = [...all.values()]
  .map((v) => {
    const o = v.override || {};
    const program = 'program' in o ? o.program : detectProgram(v.title, programs, artist.programAliases || {});
    return {
      id: v.id,
      title: v.title,
      channel: v.channel,
      published: v.published,
      type: o.type ?? classifyType(v.title),
      songId: 'songId' in o ? o.songId : matchSong(v.title, songs),
      program: program || null,
      appearance: Boolean(program) || looksLikeAppearance(v.title) || (!v.official && allowPrefixes.some((p) => norm(v.channel).startsWith(p))),
      official: Boolean(v.official),
    };
  })
  .filter(keepExternal)
  .sort((a, b) => new Date(b.published) - new Date(a.published))
  .slice(0, 2000);
if (extStat.fancam + extStat.broadcaster + extStat.dropped) {
  console.log(`🎞️  외부 영상: 직캠 ${extStat.fancam}개 · 방송사 ${extStat.broadcaster}개 유지, ${extStat.dropped}개 제외`);
}

// 다음 실행 때 이 파일을 다시 읽어 누적한다 (분류는 매번 새로 계산하므로 songs/programs 설정을 고치면 바로 반영)
writeJSON('videos', { demo: false, updatedAt: now, items: videos });

/* ── 4) 네이버 뉴스 ── */
const prevNews = readJSON('news', { items: [] });
const newsStore = new Map((prevNews.demo ? [] : items(prevNews)).map((n) => [n.id, n]));
if (N_ID && N_SECRET) {
  for (const q of artist.naver?.queries || []) {
    try {
      const list = await searchNews(q, N_ID, N_SECRET);
      let added = 0;
      for (const n of list) {
        if (!isAbout(`${n.title} ${n.summary}`, names)) continue;
        if (!newsStore.has(n.id)) added++;
        newsStore.set(n.id, n);
      }
      fetched += list.length;
      console.log(`📰 뉴스 "${q}": ${list.length}건 확인, 새로 ${added}건`);
    } catch (e) { warn(`네이버 "${q}": ${e.message}`); }
  }
} else {
  console.log('ℹ️  NAVER_CLIENT_ID/SECRET 이 없어 뉴스 수집은 건너뜀 (기존 뉴스는 유지).');
}
/* 구글 뉴스 RSS: 키 없이 되는 기본 출처. 평소엔 최근 며칠, --backfill 이면 최근 몇 달을 한 달씩 나눠 가져온다 */
const gcfg = artist.news || {};
if (gcfg.google !== false) {
  const titleKey = (t) => norm(t);
  const seenTitle = new Set([...newsStore.values()].map((n) => titleKey(n.title)));
  const ranges = [];
  if (flags.backfill) {
    const months = gcfg.backfillMonths || 12;
    const d = new Date();
    for (let i = 0; i < months; i++) {
      const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1));
      const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
      ranges.push(`after:${from.toISOString().slice(0, 10)} before:${to.toISOString().slice(0, 10)}`);
    }
  } else ranges.push(`when:${gcfg.days || 7}d`);
  for (const q of gcfg.queries?.length ? gcfg.queries : [artist.name]) {
    for (const range of ranges) {
      try {
        const list = await searchGoogleNews(q, range);
        let added = 0;
        for (const n of list) {
          if (!isAbout(n.title, names)) continue; // 제목에 가수 이름이 있는 기사만
          const k = titleKey(n.title);
          if (newsStore.has(n.id) || seenTitle.has(k)) continue; // 같은 제목(통신사 기사 재게재)은 한 건만
          seenTitle.add(k); newsStore.set(n.id, n); added++;
        }
        fetched += list.length;
        console.log(`📰 구글 뉴스 "${q}" ${range}: ${list.length}건 확인, 새로 ${added}건`);
      } catch (e) { warn(`구글 뉴스 "${q}" ${range}: ${e.message}`); }
      if (ranges.length > 1) await new Promise((r) => setTimeout(r, 1500)); // 연속 요청 간격
    }
  }
}
const news = [...newsStore.values()].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, gcfg.keep || 500);
writeJSON('news', { demo: false, updatedAt: now, items: news });
// 뉴스 제목의 날짜·공연 낱말로 일정 후보를 만든다 (앱에서 "확인 필요" 후보로만 표시)
const candidates = extractCandidates(news, new Date());
writeJSON('schedule-candidates', { demo: false, updatedAt: now, items: candidates });
console.log(`🗓️  기사에서 찾은 일정 후보 ${candidates.length}건`);

/* ── 5) 메타 ── */
writeJSON('meta', {
  demo: false,
  updatedAt: now,
  counts: { videos: videos.length, news: news.length },
  sources: { youtube: YT_KEY ? 'rss+api' : 'rss', news: gcfg.google === false ? 'none' : 'google', naver: Boolean(N_ID && N_SECRET) },
});

console.log(`\n완료: 영상 ${videos.length}개 · 뉴스 ${news.length}건` + (errors ? ` · 경고 ${errors}건` : ''));
if (errors && fetched === 0) process.exitCode = 1; // 전부 실패했으면 자동화에서 눈에 띄게
