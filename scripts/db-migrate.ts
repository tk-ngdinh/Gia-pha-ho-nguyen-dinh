// pnpm db:migrate — áp các migration trong ./migrations vào D1 local.
// Remote (Cloudflare thật) sẽ bổ sung ở M7 khi chủ dự án đồng ý tạo tài nguyên.
import { LOCAL_D1_ID, runCf } from './lib/local-d1';

if (process.argv.includes('--remote')) {
  console.error('Chưa hỗ trợ migrate remote. Xem hướng dẫn deploy (Milestone 7).');
  process.exit(1);
}

console.log('Áp migration vào D1 local (.cloudflare/state)…');
const code = runCf(['d1', 'migrations', 'apply', LOCAL_D1_ID, '--local']);
process.exit(code);
