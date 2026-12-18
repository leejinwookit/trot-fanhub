// 팬 허브 — 바닐라 JS 단일 파일 PWA (빌드 불필요)
// 데이터는 모두 data/*.json 에서 읽는다. 수집기(collector/)가 이 파일들을 채운다.

/* ───────── 유틸 ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const items = (j) => (Array.isArray(j) ? j : j?.items ?? []);
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '#'); // javascript: 같은 주소 차단
const pad = (n) => String(n).padStart(2, '0');
const WD = ['일', '월', '화', '수', '목', '금', '토'];

const parseYMD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
function dday(s) {
  const t0 = parseYMD(todayStr());
  const diff = Math.round((parseYMD(s) - t0) / 864e5);
  return diff === 0 ? 'D-DAY' : diff > 0 ? `D-${diff}` : `D+${-diff}`;
}
function fmtYMD(s) {
  const d = parseYMD(s);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
}
function relTime(iso) {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const dt = new Date(t);
  const abs = `${dt.getFullYear()}.${dt.getMonth() + 1}.${dt.getDate()}`;
  const m = (Date.now() - t) / 6e4;
  if (m < 0) return abs;
  if (m < 1) return '방금';
  if (m < 60) return `${Math.floor(m)}분 전`;
  if (m < 1440) return `${Math.floor(m / 60)}시간 전`;
  if (m < 10080) return `${Math.floor(m / 1440)}일 전`;
  return abs;
}
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2400);
}

/* ───────── 상수 ───────── */
const TYPE = {
  mv: { label: 'MV·공식', icon: '🎬' },
  audio: { label: '음원', icon: '🎧' },
  live: { label: '라이브·무대', icon: '🎤' },
  fancam: { label: '직캠', icon: '📱' },
  cover: { label: '커버', icon: '🎼' },
  other: { label: '기타', icon: '📼' },
};
const TYPE_ORDER = ['mv', 'audio', 'live', 'fancam', 'cover', 'other'];
const CAT_ICON = { 콘서트: '🎤', 방송: '📺', 행사: '🎪', 팬미팅: '💝', 기타: '📌' };
const PLATFORM = {
  instagram: { icon: '📷', label: '인스타그램' },
  youtube: { icon: '▶️', label: '유튜브' },
  x: { icon: '🐦', label: 'X' },
  facebook: { icon: '👍', label: '페이스북' },
  fancafe: { icon: '☕', label: '팬카페' },
  blog: { icon: '📝', label: '블로그' },
  tiktok: { icon: '🎵', label: '틱톡' },
  kakao: { icon: '💬', label: '카카오' },
  other: { icon: '🔗', label: '링크' },
};
const plat = (p) => PLATFORM[p] || PLATFORM.other;

/* ───────── 상태 ───────── */
const S = { artist: null, meta: null, schedule: [], cands: [], songs: [], videos: [], news: [], sns: [], videosById: new Map(), songById: new Map(), songVideos: new Map() };
const app = $('#app');
const isDemoId = (id) => String(id).startsWith('demo');

async function loadJSON(name) {
  try {
    const r = await fetch(`data/${name}.json`, { cache: 'no-cache' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function darken(hex, f = 0.68) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#8e0e42';
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

async function boot() {
  const [artist, schedule, songs, videos, news, sns, meta, cands] = await Promise.all(
    ['artist', 'schedule', 'songs', 'videos', 'news', 'sns-posts', 'meta', 'schedule-candidates'].map(loadJSON)
  );
  if (!artist) {
    app.innerHTML = '<p class="empty">설정 파일(data/artist.json)을 불러오지 못했어요.</p>';
    return;
  }
  S.artist = artist;
  S.meta = meta;
  S.schedule = items(schedule).sort((a, b) => `${a.date} ${a.time || '00:00'}`.localeCompare(`${b.date} ${b.time || '00:00'}`));
  S.songs = items(songs);
  S.videos = items(videos).sort((a, b) => new Date(b.published) - new Date(a.published));
  S.news = items(news).sort((a, b) => new Date(b.date) - new Date(a.date));
  S.sns = items(sns).sort((a, b) => new Date(b.date) - new Date(a.date));
  S.cands = items(cands).sort((a, b) => a.date.localeCompare(b.date));

  S.songs.forEach((s) => S.songById.set(s.id, s));
  S.videos.forEach((v) => {
    S.videosById.set(v.id, v);
    const key = v.songId && S.songById.has(v.songId) ? v.songId : '_other';
    if (!S.songVideos.has(key)) S.songVideos.set(key, []);
    S.songVideos.get(key).push(v);
  });

  // 테마와 이름 적용
  const theme = artist.themeColor || '#c2185b';
  document.documentElement.style.setProperty('--theme', theme);
  document.documentElement.style.setProperty('--theme-d', darken(theme));
  $('meta[name="theme-color"]').setAttribute('content', theme);
  $('#brandName').textContent = `${artist.name} 팬 허브`;
  document.title = `${artist.name} 팬 허브`;

  window.addEventListener('hashchange', route);
  route();
}

/* ───────── 공통 조각 ───────── */
const demoBanner = () =>
  S.artist.demo
    ? '<div class="demo-banner">🧪 지금 보이는 건 <b>예시 데이터</b>예요. <code>data/artist.json</code>에 가수 정보를 채우고 수집기를 돌리면 진짜 데이터로 바뀝니다.</div>'
    : '';

const footer = () => {
  const up = S.meta?.updatedAt ? `마지막 업데이트 ${relTime(S.meta.updatedAt)}<br>` : '';
  const ins = CAN_INSTALL_HINT ? '<button type="button" class="linklike" data-install>📲 홈 화면에 추가하는 방법</button><br>' : '';
  return `<p class="foot">${up}${ins}비공식 팬 서비스예요. 영상·기사·게시글은 원본 링크로 연결하며,<br>모든 콘텐츠의 저작권은 원작자에게 있어요.</p>`;
};

const chips = (list, active) =>
  `<div class="chips">${list.map((c) => `<button type="button" class="chip${c.value === active ? ' on' : ''}" data-v="${esc(c.value)}">${esc(c.label)}${c.count != null ? `<em>${c.count}</em>` : ''}</button>`).join('')}</div>`;

function bindChips(root, onPick) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b || !root.contains(b)) return;
    $$('.chip', root).forEach((x) => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  });
}

function vcard(v, { badge = true } = {}) {
  const demo = isDemoId(v.id);
  const t = TYPE[v.type] || TYPE.other;
  const thumb = demo ? `<span style="position:relative;z-index:1">${t.icon}</span>` : `<img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg">`;
  return `<button type="button" class="vcard" data-play="${esc(v.id)}">
    <span class="thumb${demo ? ' ph' : ''}">${thumb}<span class="play">▶</span>${badge ? `<span class="tb">${t.icon} ${esc(v.program || t.label)}</span>` : ''}</span>
    <span class="vtitle">${esc(v.title)}</span>
    <span class="vmeta">${esc(v.channel || '')}${v.channel ? ' · ' : ''}${relTime(v.published)}</span>
  </button>`;
}

function frow(x) {
  if (x.kind === 'video') {
    const v = x.v;
    const demo = isDemoId(v.id);
    const t = TYPE[v.type] || TYPE.other;
    const inner = demo ? t.icon : `<img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg">`;
    return `<button type="button" class="frow" data-play="${esc(v.id)}">
      <span class="fthumb sq">${inner}</span>
      <span class="fbody"><span class="fkind">🎬 영상 · ${esc(t.label)}</span><span class="ftitle">${esc(v.title)}</span><span class="fmeta">${esc(v.channel || '')} · ${relTime(v.published)}</span></span></button>`;
  }
  if (x.kind === 'news') {
    const n = x.n;
    return `<a class="frow" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">
      <span class="fthumb sq">📰</span>
      <span class="fbody"><span class="fkind">📰 뉴스</span><span class="ftitle">${esc(n.title)}</span>${n.summary ? `<span class="fsum">${esc(n.summary)}</span>` : ''}<span class="fmeta">${esc(n.source || '')} · ${relTime(n.date)}</span></span></a>`;
  }
  const p = x.p;
  const pl = plat(p.platform);
  const img = p.thumb ? `<img loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(safeUrl(p.thumb))}">` : pl.icon;
  return `<a class="frow" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">
    <span class="fthumb sq">${img}</span>
    <span class="fbody"><span class="fkind">${pl.icon} ${esc(pl.label)}</span><span class="ftitle">${esc(p.title || p.text || '새 게시글')}</span>${p.title && p.text ? `<span class="fsum">${esc(p.text)}</span>` : ''}<span class="fmeta">${relTime(p.date)}</span></span></a>`;
}

/* ───────── 홈 ───────── */
const upcoming = () => S.schedule.filter((s) => s.date >= todayStr());

function nextCard(s) {
  return `<a class="card next" href="#/schedule">
    <div class="dd">${dday(s.date)}<small>${fmtYMD(s.date).replace(/^\d+년 /, '')}</small></div>
    <div class="nb"><div class="nt">${CAT_ICON[s.category] || '📌'} ${esc(s.title)}</div>
    <div class="nm">${s.time ? '🕖 ' + esc(s.time) + ' ' : ''}${s.place ? '📍 ' + esc(s.place) : ''}</div></div></a>`;
}

// 영상·뉴스·SNS 를 시간순으로 섞은 소식 목록 (홈 '자세히' 와 '소식' 화면이 같이 씀)
function feedItems() {
  return [
    ...S.videos.map((v) => ({ kind: 'video', date: v.published, v })),
    ...S.news.map((n) => ({ kind: 'news', date: n.date, n })),
    ...S.sns.map((p) => ({ kind: 'sns', date: p.date, p })),
  ].filter((x) => x.date).sort((a, b) => new Date(b.date) - new Date(a.date));
}
const feedHTML = (all) => {
  const count = (k) => all.filter((x) => x.kind === k).length;
  return `<div id="feedchips">${chips([
    { value: 'all', label: '전체', count: all.length },
    { value: 'video', label: '영상', count: count('video') },
    { value: 'news', label: '뉴스', count: count('news') },
    { value: 'sns', label: 'SNS', count: count('sns') },
  ], 'all')}</div><div id="feedlist"></div>`;
};
function bindFeed(all) {
  let filter = 'all';
  let shown = 15;
  const list = $('#feedlist');
  const draw = () => {
    const rows = all.filter((x) => filter === 'all' || x.kind === filter);
    list.innerHTML = rows.length
      ? rows.slice(0, shown).map(frow).join('') + (rows.length > shown ? '<button type="button" class="btn ghost more-btn" id="morefeed">더 보기</button>' : '')
      : '<p class="empty">아직 소식이 없어요.</p>';
  };
  bindChips($('#feedchips'), (v) => { filter = v; shown = 15; draw(); });
  list.addEventListener('click', (e) => { if (e.target.id === 'morefeed') { shown += 15; draw(); } });
  draw();
}

function viewHome() { return mode === 'simple' ? viewHomeSimple() : viewHomeFull(); }

function viewHomeFull() {
  const next = upcoming()[0];
  const latest = S.videos.slice(0, 8);
  const all = feedItems();

  app.innerHTML = `${demoBanner()}
    ${S.artist.tagline ? `<p class="tagline">${esc(S.artist.tagline)}</p>` : ''}
    ${next ? nextCard(next) : '<div class="card muted">예정된 일정이 아직 없어요.</div>'}
    <h2>🎬 새로 올라온 영상 <a class="more" href="#/songs">노래 모아보기 ›</a></h2>
    ${latest.length ? `<div class="hscroll">${latest.map((v) => vcard(v)).join('')}</div>` : '<p class="empty">아직 모인 영상이 없어요.</p>'}
    <h2>🔔 최신 소식</h2>
    ${feedHTML(all)}
    ${footer()}`;
  bindFeed(all);
}

// 어머니용 '간단히 보기': 다음 일정 · 큰 재생 버튼 · 새 영상 · 새 소식 몇 개만
function viewHomeSimple() {
  const next = upcoming()[0];
  const cands = candGroups();
  const songN = queueIds('songs').length;
  const vids = S.videos.filter((v) => !isDemoId(v.id)).slice(0, 6);
  const news = S.news.slice(0, 4);

  app.innerHTML = `${demoBanner()}
    ${next ? nextCard(next) : '<div class="card muted">예정된 일정이 아직 없어요.</div>'}
    ${cands.length ? `<a class="card candlink" href="#/schedule">📰 기사에서 찾은 일정 ${cands.length}건 <span>확인하기 ›</span></a>` : ''}
    <div class="bigbtns">
      <button type="button" class="bigbtn" data-queue="songs"><span class="bi">🎵</span><span class="bt"><b>노래 이어 듣기</b><small>곡마다 대표 영상 ${songN}개를 차례로 틀어요</small></span></button>
      <button type="button" class="bigbtn alt" data-queue="latest"><span class="bi">📺</span><span class="bt"><b>새 영상 이어 보기</b><small>최근 올라온 영상을 차례로 틀어요</small></span></button>
    </div>
    <h2>🎬 새로 올라온 영상</h2>
    ${vids.length ? `<div class="hscroll">${vids.map((v) => vcard(v)).join('')}</div>` : '<p class="empty">아직 모인 영상이 없어요.</p>'}
    <h2>📰 새 소식 <a class="more" href="#/news">전체 보기 ›</a></h2>
    ${news.length ? news.map((n) => frow({ kind: 'news', n })).join('') : '<p class="empty">아직 소식이 없어요.</p>'}
    <a class="btn ghost block" href="#/news" style="margin-top:.4rem">소식 더 보기</a>
    ${footer()}`;
}

function viewNews() {
  const all = feedItems();
  app.innerHTML = `${demoBanner()}<h2>🔔 소식</h2>${feedHTML(all)}${footer()}`;
  bindFeed(all);
}

/* ───────── 스케줄 ───────── */
function gcalUrl(s) {
  const [y, m, d] = s.date.split('-');
  let dates;
  if (s.time) {
    const [hh, mm] = s.time.split(':').map(Number);
    const st = new Date(+y, +m - 1, +d, hh, mm);
    const en = new Date(st.getTime() + 2 * 3600e3);
    const f = (dt) => `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
    dates = `${f(st)}/${f(en)}`;
  } else {
    const nx = new Date(+y, +m - 1, +d + 1);
    dates = `${y}${m}${d}/${nx.getFullYear()}${pad(nx.getMonth() + 1)}${pad(nx.getDate())}`;
  }
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: `[${S.artist.name}] ${s.title}`, dates,
    location: s.place || '', details: [s.note, s.link].filter(Boolean).join('\n'), ctz: 'Asia/Seoul',
  });
  return 'https://calendar.google.com/calendar/render?' + p;
}

// 뉴스 제목에서 자동으로 찾은 일정 후보. 이미 확정된 날짜는 빼고, 같은 기사의 연속 날짜(1월 9~10일)는 한 칸으로 묶는다
function candGroups() {
  const have = new Set(S.schedule.map((x) => x.date));
  const m = new Map();
  for (const c of S.cands) {
    if (have.has(c.date) || c.date < todayStr()) continue;
    const k = c.url || c.title;
    const g = m.get(k);
    if (!g) m.set(k, { ...c, end: c.date });
    else if (c.date > g.end) g.end = c.date;
  }
  return [...m.values()];
}

function citem(c) {
  const d = parseYMD(c.date);
  const e = c.end !== c.date ? parseYMD(c.end) : null;
  const range = e ? `${d.getDate()}~${e.getMonth() === d.getMonth() ? '' : e.getMonth() + 1 + '/'}${e.getDate()}` : String(d.getDate());
  return `<article class="sitem cand">
    <div class="sdate"><b${e ? ' class="rng"' : ''}>${range}</b><span>${d.getMonth() + 1}월${e ? '' : ' · ' + WD[d.getDay()]}</span></div>
    <div class="sbody">
      <span class="badge">${CAT_ICON[c.category] || '📌'} ${esc(c.category)} 후보</span>
      <h3>${esc(c.title)}</h3>
      <p class="smeta">${esc(c.source)}${c.count > 1 ? ` 외 기사 ${c.count}건` : ''}</p>
      <div class="sact"><a class="btn sm ghost" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer">📰 기사 보기</a></div>
    </div>
    <span class="ddb">${dday(c.date)}</span>
  </article>`;
}

function sitem(s, isPast) {
  const d = parseYMD(s.date);
  const cat = s.category || '기타';
  const dow = d.getDay() === 0 ? ' sun' : d.getDay() === 6 ? ' sat' : '';
  return `<article class="sitem${isPast ? ' past' : ''}">
    <div class="sdate${dow}"><b>${d.getDate()}</b><span>${WD[d.getDay()]}</span></div>
    <div class="sbody">
      <span class="badge">${CAT_ICON[cat] || '📌'} ${esc(cat)}</span>
      <h3>${esc(s.title)}</h3>
      <p class="smeta">${s.time ? '🕖 ' + esc(s.time) + '　' : ''}${s.place ? '📍 ' + esc(s.place) : ''}</p>
      ${s.note ? `<p class="snote">${esc(s.note)}</p>` : ''}
      <div class="sact">
        ${isPast ? '' : `<a class="btn sm" href="${esc(gcalUrl(s))}" target="_blank" rel="noopener noreferrer">📅 내 캘린더에 담기</a>`}
        ${s.link ? `<a class="btn sm ghost" href="${esc(safeUrl(s.link))}" target="_blank" rel="noopener noreferrer">자세히 보기</a>` : ''}
      </div>
    </div>
    ${isPast ? '' : `<span class="ddb">${dday(s.date)}</span>`}
  </article>`;
}

function viewSchedule() {
  const cats = [...new Set(S.schedule.map((s) => s.category || '기타'))];
  let cat = 'all';
  let showPast = false;
  const report = S.artist.links?.reportForm;

  app.innerHTML = `${demoBanner()}
    <h2>📅 스케줄</h2>
    <div id="catchips">${chips([{ value: 'all', label: '전체' }, ...cats.map((c) => ({ value: c, label: `${CAT_ICON[c] || '📌'} ${c}` }))], 'all')}</div>
    <div id="slist"></div>
    ${report ? `<a class="btn ghost block" href="${esc(safeUrl(report))}" target="_blank" rel="noopener noreferrer">✍️ 빠진 일정 제보하기</a>` : ''}
    ${footer()}`;

  const box = $('#slist');
  const draw = () => {
    const t0 = todayStr();
    const list = S.schedule.filter((s) => cat === 'all' || (s.category || '기타') === cat);
    const up = list.filter((s) => s.date >= t0);
    const past = list.filter((s) => s.date < t0).reverse();
    let html = '';
    let lastMonth = '';
    for (const s of up) {
      const mk = s.date.slice(0, 7);
      if (mk !== lastMonth) { lastMonth = mk; html += `<div class="month">${mk.slice(0, 4)}년 ${+mk.slice(5)}월</div>`; }
      html += sitem(s, false);
    }
    if (!up.length) html += '<p class="empty">예정된 일정이 없어요.</p>';
    const cl = candGroups().filter((c) => cat === 'all' || c.category === cat);
    if (cl.length) {
      html += `<h2>📰 기사에서 찾은 일정 <span class="more" style="color:var(--sub)">확인 필요</span></h2>
        <p class="muted small" style="margin:-.3rem 0 .7rem">뉴스 제목에서 자동으로 찾은 날짜예요. 틀릴 수 있으니 기사나 예매처에서 꼭 다시 확인해 주세요.</p>${cl.map(citem).join('')}`;
    }
    if (past.length) {
      html += `<button type="button" class="btn ghost block" id="togglepast" style="margin:1rem 0">${showPast ? '지난 일정 접기' : `지난 일정 보기 (${past.length})`}</button>`;
      if (showPast) html += past.map((s) => sitem(s, true)).join('');
    }
    box.innerHTML = html;
  };
  bindChips($('#catchips'), (v) => { cat = v; draw(); });
  box.addEventListener('click', (e) => { if (e.target.id === 'togglepast') { showPast = !showPast; draw(); } });
  draw();
}

/* ───────── 노래 ───────── */
function viewSongs() {
  const other = S.songVideos.get('_other') || [];
  const rows = [...S.songs]
    .map((s) => ({ ...s, n: (S.songVideos.get(s.id) || []).length }))
    .sort((a, b) => (b.release || '').localeCompare(a.release || '') || a.title.localeCompare(b.title, 'ko'));

  app.innerHTML = `${demoBanner()}
    <h2>🎵 노래 <span class="more">곡을 누르면 버전별로 모아 보여요</span></h2>
    <button type="button" class="btn block" data-queue="songs" style="margin-bottom:.8rem">▶ 노래 이어 듣기 (곡마다 대표 영상 ${queueIds('songs').length}개)</button>
    <input id="q" class="search" type="search" placeholder="노래 제목 검색" autocomplete="off" aria-label="노래 제목 검색">
    <div id="songlist"></div>${footer()}`;

  const box = $('#songlist');
  const draw = (q = '') => {
    const nq = q.trim().toLowerCase();
    const list = rows.filter((s) => !nq || s.title.toLowerCase().includes(nq) || (s.aliases || []).some((a) => a.toLowerCase().includes(nq)));
    let html = list.map((s) => `<a class="song${s.n ? '' : ' zero'}" href="#/songs/${encodeURIComponent(s.id)}">
      <span><span class="st">${esc(s.title)}</span><br><span class="ss">${s.release ? esc(s.release.slice(0, 4)) + '년' : ''}${s.note ? (s.release ? ' · ' : '') + esc(s.note) : ''}</span></span>
      <span class="sc">${s.n}개</span></a>`).join('');
    if (other.length && !nq) html += `<a class="song" href="#/songs/_other"><span><span class="st">📼 곡 미분류 영상</span><br><span class="ss">제목에서 곡을 못 찾은 영상들</span></span><span class="sc">${other.length}개</span></a>`;
    box.innerHTML = html || '<p class="empty">찾는 노래가 없어요.</p>';
  };
  $('#q').addEventListener('input', (e) => draw(e.target.value));
  draw();
}

function viewSong(id) {
  const isOther = id === '_other';
  const song = S.songById.get(id);
  if (!isOther && !song) { location.hash = '#/songs'; return; }
  const vids = S.songVideos.get(id) || [];
  const present = TYPE_ORDER.filter((t) => vids.some((v) => (TYPE[v.type] ? v.type : 'other') === t));
  let type = 'all';

  app.innerHTML = `${demoBanner()}
    <a class="back" href="#/songs">‹ 노래 목록</a>
    <h2>${isOther ? '📼 곡 미분류 영상' : '🎵 ' + esc(song.title)}</h2>
    ${!isOther && (song.release || song.note) ? `<p class="muted" style="margin:-.3rem 0 .8rem">${esc([song.release && fmtYMD(song.release), song.note].filter(Boolean).join(' · '))}</p>` : ''}
    <button type="button" class="btn block" id="qbtn" data-queue="cur" style="margin-bottom:.6rem" hidden></button>
    <div id="typechips">${chips([{ value: 'all', label: '전체', count: vids.length }, ...present.map((t) => ({ value: t, label: `${TYPE[t].icon} ${TYPE[t].label}`, count: vids.filter((v) => (TYPE[v.type] ? v.type : 'other') === t).length }))], 'all')}</div>
    <div id="vers"></div>${footer()}`;

  const box = $('#vers');
  const draw = () => {
    if (!vids.length) { box.innerHTML = '<p class="empty">아직 모인 영상이 없어요.</p>'; return; }
    box.innerHTML = present
      .filter((t) => type === 'all' || type === t)
      .map((t) => {
        const list = vids.filter((v) => (TYPE[v.type] ? v.type : 'other') === t);
        return `<div class="sechead">${TYPE[t].icon} ${TYPE[t].label} <span class="muted" style="font-weight:400">${list.length}개</span></div>
          <div class="vgrid">${list.map((v) => vcard(v, { badge: false })).join('')}</div>`;
      }).join('');
    setQueueBtn(present.filter((t) => type === 'all' || type === t).flatMap((t) => vids.filter((v) => (TYPE[v.type] ? v.type : 'other') === t).map((v) => v.id)), `${isOther ? '곡 미분류' : song.title} 이어 보기`);
  };
  bindChips($('#typechips'), (v) => { type = v; draw(); });
  draw();
}

/* ───────── 출연 ───────── */
function viewAppear() {
  const list = S.videos.filter((v) => v.program || v.appearance);
  const progs = {};
  list.forEach((v) => { const k = v.program || '기타 출연'; progs[k] = (progs[k] || 0) + 1; });
  const order = Object.entries(progs).sort((a, b) => b[1] - a[1]);
  let prog = 'all';
  let q = '';

  app.innerHTML = `${demoBanner()}
    <h2>📺 방송·매체 출연</h2>
    <input id="q" class="search" type="search" placeholder="프로그램·제목 검색" autocomplete="off" aria-label="출연 검색">
    <button type="button" class="btn block" id="qbtn" data-queue="cur" style="margin-bottom:.6rem" hidden></button>
    <div id="progchips">${chips([{ value: 'all', label: '전체', count: list.length }, ...order.map(([k, n]) => ({ value: k, label: k, count: n }))], 'all')}</div>
    <div id="alist"></div>${footer()}`;

  const box = $('#alist');
  const draw = () => {
    const nq = q.trim().toLowerCase();
    const rows = list.filter((v) => (prog === 'all' || (v.program || '기타 출연') === prog) && (!nq || (v.title + (v.program || '')).toLowerCase().includes(nq)));
    box.innerHTML = rows.length ? `<div class="vgrid">${rows.map((v) => vcard(v)).join('')}</div>` : '<p class="empty">해당하는 출연 영상이 없어요.</p>';
    setQueueBtn(rows.map((v) => v.id), prog === 'all' ? '출연 영상 이어 보기' : `${prog} 이어 보기`);
  };
  $('#q').addEventListener('input', (e) => { q = e.target.value; draw(); });
  bindChips($('#progchips'), (v) => { prog = v; draw(); });
  draw();
}

/* ───────── SNS ───────── */
function viewSns() {
  const accts = (S.artist.sns || []).filter((a) => a.url);
  const report = S.artist.links?.reportForm;
  const open = S.artist.links?.openChat;
  app.innerHTML = `${demoBanner()}
    <h2>💬 공식 계정</h2>
    ${accts.length ? `<div class="accts">${accts.map((a) => `<a class="acct" href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener noreferrer"><span class="ai">${plat(a.platform).icon}</span><span>${esc(a.label || plat(a.platform).label)}</span></a>`).join('')}</div>` : '<p class="empty">공식 계정 주소를 설정에 넣어 주세요.</p>'}
    <h2>📌 모아 본 글</h2>
    <div id="postlist">${S.sns.length ? S.sns.map((p) => frow({ kind: 'sns', p })).join('') : '<p class="empty">아직 모은 글이 없어요.</p>'}</div>
    ${report ? `<a class="btn ghost block" href="${esc(safeUrl(report))}" target="_blank" rel="noopener noreferrer">✍️ 글·영상 제보하기</a>` : ''}
    ${open ? `<a class="btn ghost block" style="margin-top:.6rem" href="${esc(safeUrl(open))}" target="_blank" rel="noopener noreferrer">💛 팬 오픈채팅 들어가기</a>` : ''}
    ${footer()}`;
}

/* ───────── 플레이어 ───────── */
function openPlayer(id) {
  const v = S.videosById.get(id);
  if (!v) return;
  if (isDemoId(id)) { toast('예시 영상이라 재생되지 않아요'); return; }
  closePlayer();
  const p = $('#player');
  p.innerHTML = `
    <div class="pframe"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
    <div class="ptitle">${esc(v.title)}</div>
    <div class="pbtns">
      <a class="btn sm" href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}" target="_blank" rel="noopener noreferrer">YouTube에서 열기</a>
      <button class="btn sm ghost" type="button" data-share-video="${esc(id)}">공유</button>
      <button class="btn sm ghost" type="button" data-close>닫기</button>
    </div>`;
  p.hidden = false;
  document.body.classList.add('noscroll');
}
function closePlayer() {
  const p = $('#player');
  if (p.hidden) return;
  try { Q.yt?.destroy(); } catch { /* 이미 정리됨 */ }
  Q.yt = null; Q.list = []; Q.orig = []; Q.playing = false;
  keepAwake(false);
  p.hidden = true;
  p.innerHTML = '';
  p.className = '';
  document.body.classList.remove('noscroll');
}

/* ───────── 이어 듣기 (연속 재생) ─────────
   유튜브 공식 IFrame API 로 영상 한 편이 끝나면 다음 영상을 자동으로 불러온다.
   재생이 막힌(퍼가기 금지) 영상은 건너뛰고, 재생 중에는 화면이 꺼지지 않게 요청한다. */
const Q = { orig: [], list: [], i: 0, yt: null, shuffle: false, loop: true, title: '', fails: 0, playing: false, wake: null };
let CUR_Q = null; // 지금 화면에서 '이어 보기'를 누르면 재생할 목록 { title, ids }

const playable = (id) => S.videosById.has(id) && !isDemoId(id);

// 곡마다 대표 영상 하나: 공식 채널 > MV > 음원 > 라이브 > 기타 > 직캠 순, 같은 조건이면 최신
function queueIds(kind) {
  if (kind === 'latest') return S.videos.filter((v) => playable(v.id)).slice(0, 30).map((v) => v.id);
  const rank = { mv: 0, audio: 1, live: 2, other: 3, cover: 4, fancam: 5 };
  const picks = [];
  for (const song of S.songs) {
    const vs = (S.songVideos.get(song.id) || []).filter((v) => playable(v.id));
    if (!vs.length) continue;
    vs.sort((a, b) => (b.official ? 1 : 0) - (a.official ? 1 : 0) || (rank[a.type] ?? 3) - (rank[b.type] ?? 3) || new Date(b.published) - new Date(a.published));
    picks.push({ song, v: vs[0] });
  }
  picks.sort((a, b) => (b.song.release || '').localeCompare(a.song.release || '') || new Date(b.v.published) - new Date(a.v.published));
  return picks.map((x) => x.v.id);
}

// 목록 화면이 다시 그려질 때마다 '이어 보기' 버튼 문구와 재생 목록을 맞춘다
function setQueueBtn(ids, title) {
  const ok = ids.filter(playable);
  CUR_Q = ok.length ? { title, ids: ok } : null;
  const b = $('#qbtn');
  if (!b) return;
  b.hidden = !ok.length;
  b.textContent = `▶ ${title} (${Math.min(ok.length, 100)}개)`;
}

function startQueueKind(kind) {
  if (kind === 'cur') { if (CUR_Q) startQueue(CUR_Q); return; }
  startQueue(kind === 'latest'
    ? { title: '새 영상 이어 보기', ids: queueIds('latest') }
    : { title: '노래 이어 듣기', ids: queueIds('songs') });
}

let ytApi;
function loadYT() {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApi) return ytApi;
  ytApi = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.onerror = () => { ytApi = null; reject(new Error('iframe_api')); };
    document.head.appendChild(sc);
  });
  return ytApi;
}

function startQueue({ title, ids }) {
  const list = ids.filter(playable).slice(0, 100);
  if (!list.length) { toast('재생할 영상이 없어요'); return; }
  closePlayer();
  Object.assign(Q, { orig: list, list: [...list], i: 0, shuffle: false, loop: true, title, fails: 0, playing: false });
  const p = $('#player');
  p.className = 'queue';
  p.innerHTML = `
    <div class="pframe"><div id="ytbox"></div></div>
    <div class="qhead"><div class="qtitle">${esc(title)}</div><div class="qnow" id="qnow"></div></div>
    <div class="pbtns qbtns">
      <button class="btn sm" type="button" data-q="prev">⏮ 이전</button>
      <button class="btn sm" type="button" data-q="next">다음 ⏭</button>
      <button class="btn sm ghost" type="button" data-q="shuffle" aria-pressed="false">🔀 섞기</button>
      <button class="btn sm ghost" type="button" data-q="loop" aria-pressed="true">🔁 반복</button>
      <button class="btn sm ghost" type="button" data-close>닫기</button>
    </div>
    <ol class="qlist" id="qlist"></ol>
    <p class="qtip">영상이 끝나면 다음 영상이 이어져요. 재생이 안 시작되면 영상을 한 번 눌러 주세요. 폰 화면이 꺼지면 멈출 수 있어요.</p>`;
  p.hidden = false;
  document.body.classList.add('noscroll');
  paintQueue(true);
  loadYT().then(() => {
    if (p.hidden || Q.yt) return;
    Q.yt = new YT.Player('ytbox', {
      host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: Q.list[Q.i],
      playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
      events: { onReady: (e) => e.target.playVideo(), onStateChange: onQState, onError: onQError },
    });
  }).catch(() => { toast('유튜브를 불러오지 못했어요. 인터넷 연결을 확인해 주세요'); closePlayer(); });
}

function paintQueue(rebuild) {
  const box = $('#qlist');
  if (!box) return;
  if (rebuild) {
    box.innerHTML = Q.list.map((id, n) => {
      const v = S.videosById.get(id);
      return `<li><button type="button" class="qitem" data-qi="${n}"><span class="qn">${n + 1}</span><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(id)}/default.jpg"><span class="qt">${esc(v?.title || '')}</span></button></li>`;
    }).join('');
  }
  $$('.qitem', box).forEach((b, n) => {
    b.classList.toggle('on', n === Q.i);
    if (n === Q.i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  $('.qitem.on', box)?.scrollIntoView({ block: 'nearest' });
  const now = $('#qnow');
  if (now) now.textContent = `${Q.i + 1} / ${Q.list.length}`;
}

function qGo(i) {
  if (!Q.list.length) return;
  if (i >= Q.list.length) {
    if (!Q.loop) { Q.playing = false; keepAwake(false); return; }
    i = 0;
  }
  if (i < 0) i = Q.list.length - 1;
  Q.i = i;
  paintQueue();
  Q.yt?.loadVideoById?.(Q.list[i]);
}
const qNext = () => qGo(Q.i + 1);
const qPrev = () => qGo((Q.yt?.getCurrentTime?.() || 0) > 4 ? Q.i : Q.i - 1); // 4초 넘게 들었으면 처음부터 다시

function qShuffle(on) {
  const cur = Q.list[Q.i];
  if (on) {
    const rest = Q.orig.filter((id) => id !== cur);
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
    Q.list = [cur, ...rest]; Q.i = 0;
  } else {
    Q.list = [...Q.orig]; Q.i = Math.max(0, Q.list.indexOf(cur));
  }
  Q.shuffle = on;
  paintQueue(true);
}

function qAction(act, btn) {
  if (act === 'next') qNext();
  else if (act === 'prev') qPrev();
  else if (act === 'shuffle') { qShuffle(!Q.shuffle); btn.setAttribute('aria-pressed', String(Q.shuffle)); toast(Q.shuffle ? '순서를 섞었어요' : '원래 순서로 돌렸어요'); }
  else if (act === 'loop') { Q.loop = !Q.loop; btn.setAttribute('aria-pressed', String(Q.loop)); toast(Q.loop ? '끝나면 처음부터 다시 틀어요' : '마지막 영상에서 멈춰요'); }
}

function onQState(e) {
  if (e.data === 1) { Q.fails = 0; Q.playing = true; keepAwake(true); }   // 재생 중
  else if (e.data === 2) { Q.playing = false; keepAwake(false); }          // 일시정지
  else if (e.data === 0) { Q.fails = 0; qNext(); }                         // 끝남 → 다음 영상
}
function onQError() {
  Q.fails += 1;
  if (Q.fails >= Q.list.length) { toast('이어서 재생할 수 있는 영상이 없어요'); return; }
  toast('재생이 막힌 영상이라 다음으로 넘어가요');
  setTimeout(() => { if (Q.yt) qNext(); }, 1200);
}

// 재생 중 화면 꺼짐 방지 (지원하는 폰에서만)
async function keepAwake(on) {
  try {
    if (on && !Q.wake && 'wakeLock' in navigator) {
      Q.wake = await navigator.wakeLock.request('screen');
      Q.wake.addEventListener('release', () => { Q.wake = null; });
    } else if (!on && Q.wake) { const w = Q.wake; Q.wake = null; await w.release(); }
  } catch { Q.wake = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Q.playing) keepAwake(true); });

async function share(title, url, text) {
  try {
    if (navigator.share) { await navigator.share(text ? { title, text, url } : { title, url }); return; }
    await navigator.clipboard.writeText(url);
    toast('주소를 복사했어요. 카톡에 붙여넣기 하세요');
  } catch { /* 사용자가 공유 창을 닫은 경우 */ }
}

/* ───────── 라우터 / 전역 이벤트 ───────── */
function route() {
  closePlayer();
  CUR_Q = null;
  const [name, arg] = (location.hash || '#/home').slice(2).split('/');
  const views = { home: viewHome, news: viewNews, schedule: viewSchedule, songs: () => (arg ? viewSong(decodeURIComponent(arg)) : viewSongs()), appear: viewAppear, sns: viewSns };
  const key = views[name] ? name : 'home';
  views[key]();
  $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === key));
  window.scrollTo(0, 0);
}

document.addEventListener('click', (e) => {
  const play = e.target.closest('[data-play]');
  if (play) { openPlayer(play.dataset.play); return; }
  if (e.target.closest('[data-install]')) { showInstallBar(true); return; }
  const qk = e.target.closest('[data-queue]');
  if (qk) { startQueueKind(qk.dataset.queue); return; }
  const qa = e.target.closest('[data-q]');
  if (qa) { qAction(qa.dataset.q, qa); return; }
  const qi = e.target.closest('[data-qi]');
  if (qi) { qGo(Number(qi.dataset.qi)); return; }
  // 이어 듣기 중에는 바깥을 잘못 눌러도 꺼지지 않게, '닫기' 버튼으로만 닫는다
  if (e.target.closest('[data-close]') || (e.target.id === 'player' && !e.target.classList.contains('queue'))) { closePlayer(); return; }
  const sv = e.target.closest('[data-share-video]');
  if (sv) { const v = S.videosById.get(sv.dataset.shareVideo); share(v?.title || '영상', `https://www.youtube.com/watch?v=${sv.dataset.shareVideo}`); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePlayer(); });

// 보기 방식: 간단히(어머니용, 기본) / 자세히
const MODE_KEY = 'fanhub.mode';
let mode = localStorage.getItem(MODE_KEY) === 'full' ? 'full' : 'simple';
function applyMode() {
  document.body.classList.toggle('simple', mode === 'simple');
  $('#modebtn').textContent = mode === 'simple' ? '자세히' : '간단히';
  $('#modebtn').setAttribute('aria-label', mode === 'simple' ? '자세히 보기로 바꾸기' : '간단히 보기로 바꾸기');
}
$('#modebtn').addEventListener('click', () => {
  mode = mode === 'simple' ? 'full' : 'simple';
  localStorage.setItem(MODE_KEY, mode);
  applyMode();
  toast(mode === 'simple' ? '간단히 보기' : '자세히 보기 (메뉴가 더 많아져요)');
  if (S.artist) route();
});
applyMode();

// 글자 크기 3단계
const FS_KEY = 'fanhub.fs';
// 처음 열었을 때는 "크게"(1단계)로 시작 — 어머니처럼 큰 글씨가 편한 분이 기본이라서
let fs = localStorage.getItem(FS_KEY) === null ? 1 : Number(localStorage.getItem(FS_KEY)) || 0;
function applyFs() {
  document.documentElement.classList.remove('fs1', 'fs2');
  if (fs) document.documentElement.classList.add('fs' + fs);
  $('#fsbtn').textContent = ['가', '가+', '가++'][fs];
  $('#fsbtn').setAttribute('aria-label', `글자 크기 바꾸기 (현재 ${['보통', '크게', '아주 크게'][fs]})`);
}
$('#fsbtn').addEventListener('click', () => { fs = (fs + 1) % 3; localStorage.setItem(FS_KEY, fs); applyFs(); toast(['글자 크기: 보통', '글자 크기: 크게', '글자 크기: 아주 크게'][fs]); });
$('#sharebtn').addEventListener('click', () => share(`${S.artist?.name || ''} 팬 허브`, location.href.split('#')[0], '링크를 누르면 일정·새 영상·노래·소식을 한곳에서 볼 수 있어요'));
applyFs();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ───────── 홈 화면에 추가 (카톡 링크 → 아이콘) ─────────
   링크를 눌러서 아이콘이 저절로 생기게 할 수는 없어요(폰이 "추가할까요?"를 꼭 한 번 물어요).
   그래서 눌러야 할 곳을 최대한 줄여 둡니다.
   · 카카오톡 안에서 열렸으면: 앱 안 브라우저는 홈 화면 추가가 안 되니, 크롬/사파리로 자동 이동 + 큰 버튼
   · 일반 브라우저: 안드로이드는 큰 "홈 화면에 추가" 버튼, 아이폰은 순서 안내
   · 이미 아이콘으로 열었거나 PC 이면 아무것도 보여 주지 않음 */
const UA = navigator.userAgent;
const IS_KAKAO = /KAKAOTALK/i.test(UA);
const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_ANDROID = /Android/i.test(UA);
const IS_STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const CAN_INSTALL_HINT = !IS_STANDALONE && !IS_KAKAO && (IS_IOS || IS_ANDROID);
const SNOOZE_KEY = 'fanhub.installSnooze';
let deferredInstall = null;

const externalUrl = () => 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href.split('#')[0]);

function setupKakaoGuide() {
  const g = $('#kakaoguide');
  const browser = IS_IOS ? '사파리' : '크롬';
  g.innerHTML = `<div class="kg-box">
    <div class="kg-icon">📲</div>
    <h2 style="display:block;text-align:center;margin:0">${browser} 브라우저로 열어 주세요</h2>
    <p>카카오톡 안에서는 <b>홈 화면에 아이콘 만들기</b>가 안 돼요.<br>아래 버튼을 누르면 ${browser} 같은 브라우저로 다시 열려요.</p>
    <a class="btn big" href="${esc(externalUrl())}">👉 브라우저로 열기</a>
    <p class="small muted">버튼이 안 되면 화면 모서리의 메뉴(<b>⋮</b> 또는 나침반 모양)를 눌러<br><b>"다른 브라우저로 열기"</b> 또는 <b>"Safari로 열기"</b>를 고르세요.</p>
    <button type="button" class="btn ghost" id="kgskip">그냥 여기서 볼게요</button>
  </div>`;
  g.hidden = false;
  $('#kgskip').addEventListener('click', () => { g.hidden = true; });
  // 링크를 누르자마자 브라우저로 넘어가게 한 번 자동으로 시도 (실패해도 위 버튼이 남아 있음)
  if (!sessionStorage.getItem('fanhub.kakaoJump')) {
    sessionStorage.setItem('fanhub.kakaoJump', '1');
    setTimeout(() => { location.href = externalUrl(); }, 500);
  }
}

function paintInstallBar() {
  const bar = $('#installbar');
  const steps = deferredInstall
    ? '<button type="button" class="btn big" id="doinstall">📲 홈 화면에 추가</button><p class="small muted" style="margin:.5rem 0 0">누르면 "추가할까요?"가 나와요. <b>추가</b>를 눌러 주세요.</p>'
    : IS_IOS
      ? `<ol class="steps"><li><b>공유 버튼</b>(네모에서 화살표가 위로 나가는 모양)을 누르세요.<br><span class="small muted">사파리는 화면 아래, 다른 브라우저는 주소창 옆에 있어요.</span></li><li>목록에서 <b>"홈 화면에 추가"</b>를 고르세요.</li><li>오른쪽 위 <b>추가</b>를 누르면 끝!</li></ol>`
      : '<ol class="steps"><li>화면 오른쪽 위 <b>⋮</b> 메뉴를 누르세요.</li><li><b>"홈 화면에 추가"</b> 또는 <b>"앱 설치"</b>를 고르세요.</li><li><b>추가</b>를 누르면 끝!</li></ol>';
  bar.innerHTML = `<div class="ib-head"><b>📲 앱처럼 쓰세요</b><span>홈 화면에 아이콘이 생겨요. 다음부터는 아이콘만 누르면 돼요.</span></div>${steps}<button type="button" class="linklike" id="ibsnooze">나중에 할게요</button>`;
  bar.hidden = false;
}

function showInstallBar(force) {
  if (!CAN_INSTALL_HINT) return;
  if (!force && Date.now() < Number(localStorage.getItem(SNOOZE_KEY) || 0)) return;
  paintInstallBar();
  if (force) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setupInstall() {
  if (IS_KAKAO && !IS_STANDALONE) { setupKakaoGuide(); return; }
  if (!CAN_INSTALL_HINT) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    if (!$('#installbar').hidden || Date.now() >= Number(localStorage.getItem(SNOOZE_KEY) || 0)) paintInstallBar();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    $('#installbar').hidden = true;
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + 365 * 864e5));
    toast('설치됐어요! 홈 화면의 아이콘을 눌러 보세요');
  });
  $('#installbar').addEventListener('click', async (e) => {
    if (e.target.id === 'ibsnooze') {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + 3 * 864e5));
      $('#installbar').hidden = true;
    } else if (e.target.id === 'doinstall' && deferredInstall) {
      const ev = deferredInstall;
      deferredInstall = null;
      ev.prompt();
      const r = await ev.userChoice.catch(() => null);
      if (r?.outcome === 'accepted') $('#installbar').hidden = true; else paintInstallBar();
    }
  });
  // 안드로이드는 설치 버튼 신호가 조금 늦게 올 수 있어서 잠깐 기다렸다가 안내를 띄운다
  setTimeout(() => { if ($('#installbar').hidden) showInstallBar(false); }, IS_ANDROID ? 1800 : 400);
}

setupInstall();
boot();
