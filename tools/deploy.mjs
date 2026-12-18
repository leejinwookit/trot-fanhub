// 수정한 내용을 GitHub 에 올리고 폰에서 보는 사이트(gh-pages 브랜치)까지 갱신한다.
//   npm run deploy -- "커밋 메시지(선택)"
// 자동 수집 워크플로(.github/workflows/update.yml)를 쓰게 되면 이 도구는 필요 없다.
import { spawnSync } from 'node:child_process';
const run = (args, opts = {}) => {
  const r = spawnSync('git', args, { encoding: 'utf8', ...opts });
  if (r.status !== 0 && !opts.allowFail) { console.error(`❌ git ${args.join(' ')}\n${r.stderr || r.stdout}`); process.exit(1); }
  return (r.stdout || '').trim();
};
const msg = process.argv[2] || `update: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
run(['add', '-A']);
if (run(['status', '--porcelain'])) { run(['commit', '-m', msg]); console.log('✅ 커밋:', msg); } else console.log('ℹ️  바뀐 파일 없음');
run(['push', 'origin', 'main']);
// site/ 폴더 내용만 gh-pages 브랜치 루트로 (매번 새로 만들어 강제 갱신)
run(['branch', '-D', 'gh-pages'], { allowFail: true });
run(['subtree', 'split', '--prefix=site', '-b', 'gh-pages']);
run(['push', '--force', 'origin', 'gh-pages']);
console.log('🚀 배포 요청 완료 — 1~2분 뒤 폰에서 새로고침하면 반영돼요.');
