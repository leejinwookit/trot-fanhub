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
const S = { artist: null, meta: null, schedule: [], songs: [], videos: [], news: [], sns: [], videosById: new Map(), songById: new Map(), songVideos: new Map() };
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
  const [artist, schedule, songs, videos, news, sns, meta] = await Promise.all(
    ['artist', 'schedule', 'songs', 'videos', 'news', 'sns-posts', 'meta'].map(loadJSON)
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
  return `<p class="foot">${up}비공식 팬 서비스예요. 영상·기사·게시글은 원본 링크로 연결하며,<br>모든 콘텐츠의 저작권은 원작자에게 있어요.</p>`;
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

function viewHome() {
  const next = upcoming()[0];
  const latest = S.videos.slice(0, 8);
  const feedAll = [
    ...S.videos.map((v) => ({ kind: 'video', date: v.published, v })),
    ...S.news.map((n) => ({ kind: 'news', date: n.date, n })),
    ...S.sns.map((p) => ({ kind: 'sns', date: p.date, p })),
  ].filter((x) => x.date).sort((a, b) => new Date(b.date) - new Date(a.date));
  const count = (k) => feedAll.filter((x) => x.kind === k).length;
  let filter = 'all';
  let shown = 15;

  app.innerHTML = `${demoBanner()}
    ${S.artist.tagline ? `<p class="tagline">${esc(S.artist.tagline)}</p>` : ''}
    ${next ? nextCard(next) : '<div class="card muted">예정된 일정이 아직 없어요.</div>'}
    <h2>🎬 새로 올라온 영상 <a class="more" href="#/songs">노래 모아보기 ›</a></h2>
    ${latest.length ? `<div class="hscroll">${latest.map((v) => vcard(v)).join('')}</div>` : '<p class="empty">아직 모인 영상이 없어요.</p>'}
    <h2>🔔 최신 소식</h2>
    <div id="feedchips">${chips([
      { value: 'all', label: '전체', count: feedAll.length },
      { value: 'video', label: '영상', count: count('video') },
      { value: 'news', label: '뉴스', count: count('news') },
      { value: 'sns', label: 'SNS', count: count('sns') },
    ], 'all')}</div>
    <div id="feedlist"></div>
    ${footer()}`;

  const list = $('#feedlist');
  const draw = () => {
    const rows = feedAll.filter((x) => filter === 'all' || x.kind === filter);
    list.innerHTML = rows.length
      ? rows.slice(0, shown).map(frow).join('') + (rows.length > shown ? '<button type="button" class="btn ghost more-btn" id="morefeed">더 보기</button>' : '')
      : '<p class="empty">아직 소식이 없어요.</p>';
  };
  bindChips($('#feedchips'), (v) => { filter = v; shown = 15; draw(); });
  list.addEventListener('click', (e) => { if (e.target.id === 'morefeed') { shown += 15; draw(); } });
  draw();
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
    <div id="progchips">${chips([{ value: 'all', label: '전체', count: list.length }, ...order.map(([k, n]) => ({ value: k, label: k, count: n }))], 'all')}</div>
    <div id="alist"></div>${footer()}`;

  const box = $('#alist');
  const draw = () => {
    const nq = q.trim().toLowerCase();
    const rows = list.filter((v) => (prog === 'all' || (v.program || '기타 출연') === prog) && (!nq || (v.title + (v.program || '')).toLowerCase().includes(nq)));
    box.innerHTML = rows.length ? `<div class="vgrid">${rows.map((v) => vcard(v)).join('')}</div>` : '<p class="empty">해당하는 출연 영상이 없어요.</p>';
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
  p.hidden = true;
  p.innerHTML = '';
  document.body.classList.remove('noscroll');
}

async function share(title, url) {
  try {
    if (navigator.share) { await navigator.share({ title, url }); return; }
    await navigator.clipboard.writeText(url);
    toast('주소를 복사했어요. 카톡에 붙여넣기 하세요');
  } catch { /* 사용자가 공유 창을 닫은 경우 */ }
}

/* ───────── 라우터 / 전역 이벤트 ───────── */
function route() {
  closePlayer();
  const [name, arg] = (location.hash || '#/home').slice(2).split('/');
  const views = { home: viewHome, schedule: viewSchedule, songs: () => (arg ? viewSong(decodeURIComponent(arg)) : viewSongs()), appear: viewAppear, sns: viewSns };
  const key = views[name] ? name : 'home';
  views[key]();
  $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === key));
  window.scrollTo(0, 0);
}

document.addEventListener('click', (e) => {
  const play = e.target.closest('[data-play]');
  if (play) { openPlayer(play.dataset.play); return; }
  if (e.target.closest('[data-close]') || e.target.id === 'player') { closePlayer(); return; }
  const sv = e.target.closest('[data-share-video]');
  if (sv) { const v = S.videosById.get(sv.dataset.shareVideo); share(v?.title || '영상', `https://www.youtube.com/watch?v=${sv.dataset.shareVideo}`); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePlayer(); });

// 글자 크기 3단계
const FS_KEY = 'fanhub.fs';
let fs = Number(localStorage.getItem(FS_KEY)) || 0;
function applyFs() {
  document.documentElement.classList.remove('fs1', 'fs2');
  if (fs) document.documentElement.classList.add('fs' + fs);
  $('#fsbtn').textContent = ['가', '가+', '가++'][fs];
  $('#fsbtn').setAttribute('aria-label', `글자 크기 바꾸기 (현재 ${['보통', '크게', '아주 크게'][fs]})`);
}
$('#fsbtn').addEventListener('click', () => { fs = (fs + 1) % 3; localStorage.setItem(FS_KEY, fs); applyFs(); toast(['글자 크기: 보통', '글자 크기: 크게', '글자 크기: 아주 크게'][fs]); });
$('#sharebtn').addEventListener('click', () => share(`${S.artist?.name || ''} 팬 허브`, location.href.split('#')[0]));
applyFs();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot();
