// data/artist.json 의 이름·테마색을 index.html / manifest / 아이콘에 반영한다.
// 사용법: npm run config   (artist.json 의 name 또는 themeColor 를 바꾼 뒤 한 번 실행)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeIcons } from './make-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const artist = JSON.parse(fs.readFileSync(path.join(SITE, 'data', 'artist.json'), 'utf8'));
const name = artist.name || '팬';
const theme = artist.themeColor || '#c2185b';

// manifest
const mfPath = path.join(SITE, 'manifest.webmanifest');
const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
mf.name = `${name} 팬 허브`;
mf.short_name = name.length > 12 ? name.slice(0, 12) : name;
mf.theme_color = theme;
fs.writeFileSync(mfPath, JSON.stringify(mf, null, 2) + '\n');

// index.html (제목 + theme-color)
const htmlPath = path.join(SITE, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${name} 팬 허브</title>`);
html = html.replace(/(<meta name="theme-color" content=")[^"]*(")/, `$1${theme}$2`);
html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${name} 팬 허브$2`);
html = html.replace(/(<meta property="og:site_name" content=")[^"]*(")/, `$1${name} 팬 허브$2`);
html = html.replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*(")/, `$1${name}$2`);
fs.writeFileSync(htmlPath, html);

// 아이콘
writeIcons(path.join(SITE, 'icons'), theme);

console.log(`적용 완료: ${name} / ${theme}  (manifest, index.html, icons)`);
