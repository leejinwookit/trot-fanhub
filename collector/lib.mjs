// 수집기 공용 유틸 (의존성 없음, Node 20+)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.join(ROOT, 'site', 'data');

export const readJSON = (name, fallback = null) => {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8')); } catch { return fallback; }
};
export const writeJSON = (name, obj) => fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(obj, null, 2) + '\n');
export const items = (j) => (Array.isArray(j) ? j : j?.items ?? []);

// 비교용 정규화: 소문자 + 공백/기호 제거
export const norm = (s) =>
  String(s || '').toLowerCase().normalize('NFC').replace(/[\s\-_.,!?'"“”‘’()\[\]{}<>~·・:;\/\\|&+*#@^%$=]+/g, '');

export function decode(s) {
  return String(s || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&amp;/g, '&');
}
export const stripTags = (s) => decode(String(s || '').replace(/<[^>]+>/g, ''));

export const UA = 'Mozilla/5.0 (compatible; fanhub-collector/0.1)';

// 비밀값(API 키) 읽기: 환경변수 → (윈도우) 사용자 환경변수 순서. 키를 파일에 저장하지 않기 위함.
// 윈도우에서 [Environment]::SetEnvironmentVariable(..., 'User') 로 저장해 두면 새 터미널을 안 열어도 읽힌다.
const SECRET_NAMES = new Set(['YOUTUBE_API_KEY', 'NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET']);
export function getSecret(name) {
  if (!SECRET_NAMES.has(name)) throw new Error(`허용되지 않은 비밀값 이름: ${name}`);
  if (process.env[name]) return process.env[name];
  if (process.platform !== 'win32') return '';
  try {
    return execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `[Environment]::GetEnvironmentVariable('${name}','User')`],
      { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim();
  } catch { return ''; }
}

export async function getText(url, headers = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, ...headers }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url.split('?')[0]}`);
  return res.text();
}
export const getJSON = async (url, headers = {}) => JSON.parse(await getText(url, headers));

export function extractVideoId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[k] = true;
      else { flags[k] = next; i++; }
    } else pos.push(a);
  }
  return { pos, flags };
}
