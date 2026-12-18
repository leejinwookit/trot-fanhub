// 영상 제목으로 버전 종류·곡·출연 프로그램을 추정한다. (규칙 기반 — 틀리면 videos-manual.json 으로 덮어쓰기)
import { norm } from './lib.mjs';

// 먼저 맞는 규칙이 이긴다. 영문 단어는 단어 경계(\b)로 오탐을 줄인다.
const RULES = [
  ['fancam', /직캠|\bfan\s?cam\b|\bfancam\b|포커스\s?캠|\bfocus\s?cam\b/i],
  ['cover', /커버|\bcover\b|리메이크/i],
  ['mv', /\bm\/?v\b|뮤직\s?비디오|\bmusic\s?video\b|\bteaser\b|티저|\bofficial\s?video\b/i],
  ['audio', /\baudio\b|음원|가사|\blyrics?\b|\blyric\s?video\b/i],
  ['live', /\blive\b|라이브|무대|\bstage\b|콘서트|공연|풀버전|\bfull\s?ver/i],
];
export function classifyType(title) {
  for (const [type, rx] of RULES) if (rx.test(title)) return type;
  return 'other';
}

// 방송 프로그램 이름이 제목/설명에 들어 있으면 그 이름을 돌려준다 (긴 이름 우선)
// aliases: { "표시 이름": ["제목에 쓰이는 줄임말", ...] } — 예: 살림하는 남자들 → 살림남
export function detectProgram(text, programs = [], aliases = {}) {
  const n = norm(text);
  let best = null, bestLen = 0;
  for (const p of programs) {
    for (const w of [p, ...(aliases[p] || [])]) {
      const k = norm(w);
      if (k && n.includes(k) && k.length > bestLen) { best = p; bestLen = k.length; }
    }
  }
  return best;
}
export const looksLikeAppearance = (title) => /인터뷰|예능|토크쇼|라디오|출연|하이라이트|비하인드/.test(title);

// songs.json 의 제목·별칭이 영상 제목에 들어 있는지 (가장 긴 일치 우선, 2글자 미만은 무시)
export function matchSong(title, songs = []) {
  const n = norm(title);
  let best = null;
  let bestLen = 0;
  for (const s of songs) {
    for (const k of [s.title, ...(s.aliases || [])]) {
      const nk = norm(k);
      if (nk.length >= 2 && n.includes(nk) && nk.length > bestLen) { best = s; bestLen = nk.length; }
    }
  }
  return best ? best.id : null;
}

// 가수 이름/별칭이 글에 들어 있는지
export function isAbout(text, names = []) {
  const n = norm(text);
  return names.some((x) => norm(x) && n.includes(norm(x)));
}

// 공식 채널의 MV·음원 영상 제목에서 곡 이름을 뽑는다 (새 노래 자동 등록용). 확실하지 않으면 null.
// 따옴표 안의 이름이 있으면 그걸 쓰고, 없으면 이름·표식·괄호를 걷어 낸 나머지가 짧을 때만 인정한다.
const SONG_NOISE = /직캠|콘서트|예고|라이브|쇼츠|shorts|하이라이트|비하인드|메이킹|인터뷰|\bEP\.?\s?\d|드라마|브이로그|vlog|리액션|챌린지/i;
const SONG_MARK = /official|\bm\/?v\b|music\s?video|뮤직\s?비디오|lyric\s?video|lyrics?|audio|\bvideo\b|가사|음원|신곡|공식|ver\.?/gi;
export function extractSongTitle(title, names = []) {
  const raw = String(title || '');
  if (SONG_NOISE.test(raw)) return null;
  const teaser = /티저|teaser/i.test(raw);
  const clean = (s) => s.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const ok = (s) => s.length >= 2 && s.length <= 25 && /[가-힣A-Za-z]/.test(s) && s.split(' ').length <= 6 && !/^\d+$/.test(s);
  const q = raw.match(/[‘'“"]([^‘’'“”"]{2,40})[’'”"]/);
  if (q) { const s = clean(q[1]); return ok(s) ? s : null; }
  if (teaser) return null; // 티저는 따옴표로 곡명이 적힌 것만 믿는다
  let t = raw.replace(/\[[^\]]*\]/g, ' ').split(/[|ㅣ]/)[0].replace(/#\S+/g, ' ');
  t = clean(t);
  for (const n of names) if (n) t = t.split(n).join(' ');
  t = t.replace(SONG_MARK, ' ').replace(/[-–—:~·]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ok(t) ? t : null;
}
