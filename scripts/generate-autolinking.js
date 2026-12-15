import { spawnSync } from 'child_process';

/**
 * 输出 autolinking 配置 JSON;
 * 直接复用 `npx react-native config`(手动已验证可正确拿到 packageName);
 * 过滤 npm notice 等非 JSON 前缀行,只保留从第一个 { 开始的 JSON;
 * >查看定义:@see {@link main}
 * @returns {void}
 */
const main = () => {
  const r = spawnSync('npx', ['react-native', 'config'], {
    cwd: process.cwd(),
    encoding: 'utf-8',
    shell: true,
  });
  if (r.status !== 0) {
    process.stderr.write(r.stderr || 'react-native config failed');
    process.exit(1);
  }
  const out = r.stdout || '',
    idx = out.indexOf('{');
  if (idx < 0) {
    process.stderr.write('react-native config output has no JSON:\n' + out);
    process.exit(1);
  }
  process.stdout.write(out.slice(idx));
};

main();