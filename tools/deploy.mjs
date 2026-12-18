// 수정한 내용을 GitHub 에 올린다. 올라가면 자동 수집 워크플로(.github/workflows/update.yml)가
// 사이트를 다시 빌드해 폰 버전에 반영한다 (1~2분).
//   npm run deploy -- "커밋 메시지(선택)"
import { spawnSync } from 'node:child_process';
const run = (args, opts = {}) => {
  const r = spawnSync('git', args, { encoding: 'utf8', ...opts });
  if (r.status !== 0 && !opts.allowFail) { console.error(`❌ git ${args.join(' ')}\n${r.stderr || r.stdout}`); process.exit(1); }
  return (r.stdout || '').trim();
};
const msg = process.argv[2] || `update: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
run(['add', '-A']);
if (run(['status', '--porcelain'])) { run(['commit', '-m', msg]); console.log('✅ 커밋:', msg); } else console.log('ℹ️  바뀐 파일 없음');
// 자동 수집 봇이 data 를 따로 커밋해 두었을 수 있으니 먼저 받아서 합친다
run(['pull', '--rebase', 'origin', 'main']);
run(['push', 'origin', 'main']);
console.log('🚀 올리기 완료 — 1~2분 뒤 폰에서 새로고침하면 반영돼요.');
