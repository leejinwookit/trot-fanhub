// 예시(demo) 데이터를 비운다. artist.json 의 가수 정보를 채운 뒤 한 번 실행.
// 사용법: npm run clear-demo
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'site', 'data');
const empty = { demo: false, items: [] };

for (const name of ['schedule', 'songs', 'sns-posts', 'videos', 'news']) {
  fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(empty, null, 2) + '\n');
}
fs.writeFileSync(path.join(DATA, 'meta.json'), JSON.stringify({ demo: false, updatedAt: null, counts: {}, sources: {} }, null, 2) + '\n');

// 수동 영상 목록은 처음부터 만들어 둔다
const manual = path.join(DATA, 'videos-manual.json');
if (!fs.existsSync(manual)) fs.writeFileSync(manual, JSON.stringify(empty, null, 2) + '\n');

const ap = path.join(DATA, 'artist.json');
const artist = JSON.parse(fs.readFileSync(ap, 'utf8'));
artist.demo = false;
fs.writeFileSync(ap, JSON.stringify(artist, null, 2) + '\n');

console.log('예시 데이터를 비웠어요. 다음: artist.json 확인 → npm run config → npm run collect');
