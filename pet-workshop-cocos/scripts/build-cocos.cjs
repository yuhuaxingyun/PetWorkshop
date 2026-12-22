'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const project = path.join(root, 'cocos-client');
const platform = process.argv[2] || 'web-mobile';
if (!['web-mobile', 'wechatgame', 'android', 'ios'].includes(platform))
  throw Error('Unsupported build platform: ' + platform);
const { matches, snapshot } = require('./verified-export.cjs');
const portable = ['web-mobile', 'wechatgame'].includes(platform);
if (process.env.COCOS_REBUILD !== '1' && matches(platform)) {
  console.log('已核验源码和产物摘要，复用本次交付中的构建产物：' + platform);
  process.exit(0);
}
const installed =
  '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator';
const candidate =
  process.env.COCOS_CREATOR_EDITOR ||
  (fs.existsSync(installed)
    ? installed
    : path.resolve(
        root,
        '../../work/tooling/editor/CocosCreator.app/Contents/MacOS/CocosCreator',
      ));
const config = path.join(project, 'build-configs', platform + '.json');
const logDir = path.join(root, '.local-build');
fs.mkdirSync(logDir, { recursive: true });
if (!fs.existsSync(candidate)) {
  console.error(
    '未找到 Cocos Creator 3.8.8。请设置 COCOS_CREATOR_EDITOR 为编辑器可执行文件。',
  );
  process.exitCode = 1;
} else {
  const result = spawnSync(
    candidate,
    ['--project', project, '--build', `configPath=${config};stage=build`],
    { encoding: 'utf8', timeout: 300000, maxBuffer: 10 * 1024 * 1024 },
  );
  fs.writeFileSync(
    path.join(logDir, platform + '.log'),
    (result.stdout || '') + (result.stderr || ''),
  );
  let success = result.status === 36;
  if (success && portable) {
    try {
      snapshot(platform);
    } catch (err) {
      console.error('构建输出校验失败', err.message);
      success = false;
    }
  }
  const report = {
    platform,
    success,
    exitCode: result.status,
    signal: result.signal,
    error: result.error?.message || null,
    date: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(logDir, platform + '.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report, null, 2));
  if (!success) {
    console.error(
      'Cocos 构建未完成。日志在 .local-build；请在具备桌面会话的 Cocos 编辑器中验证。',
    );
    process.exitCode = 1;
  }
}
