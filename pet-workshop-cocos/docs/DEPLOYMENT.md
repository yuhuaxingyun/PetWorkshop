# Creator Web · 运行、部署与备份

## 本机启动

需要 Node.js 24 或更高版本，服务无 npm 运行依赖。进入项目目录：

```sh
npm ci
npm test
npm run build
npm start
```

访问 `http://127.0.0.1:8765`。不要使用 Python 静态服务器测试账号：账号与云存档必须由此 Node 服务提供。

数据库默认创建于 `.local-data/game.sqlite`，目录不通过 HTTP 提供。构建前可在 Creator 中预览 Main.scene。

如需改端口，同时设置 PORT；例如：

```sh
PORT=8787 npm start
```

默认访问地址同步为 `http://127.0.0.1:8787`。使用 localhost、局域网地址或域名时，需要把 PUBLIC_ORIGIN 设为实际访问地址；POST 的 Origin 必须匹配。

## 暂存或云服务器部署

本阶段按一个应用实例＋一个持久 SQLite 数据卷设计，适合研发与小规模封测；不宣称已经具备多节点商业运营容量。

```sh
NODE_ENV=production \
PUBLIC_ORIGIN=https://game.example.com \
DATA_DIR=/srv/little-paw-data \
HOST=127.0.0.1 \
PORT=8765 \
node server/start.cjs
```

域名为占位示例，需要自行准备。生产启动会拒绝缺少 HTTPS PUBLIC_ORIGIN 或 DATA_DIR 的配置。进程前配置 TLS 反向代理；仅反向代理访问应用端口，数据库存放持久目录，禁止直接放到可下载目录。容器部署时确保 /data 对非 root 的 node 用户可写，挂载持久卷；构建过程未在本次环境执行。

应用不信任 X-Forwarded-For；经过代理时 IP 限流按代理连接地址统计。扩大封测前需由可信边缘层增加独立 IP 限流，并据真实拓扑配置应用层限流，不能直接相信任意转发头。

上线前仍需验证 TLS、持久卷、权限、备份恢复、日志采集、容量和平台材料，不能把 `npm start` 成功等同上架。

## 备份

从项目目录运行：

```sh
DATA_DIR=/srv/little-paw-data \
node scripts/backup.cjs /srv/private-backups/game-20261216.sqlite
```

该脚本以 SQLite VACUUM INTO 生成一致性备份，执行 quick_check，并生成含校验值的元数据文件；目标已存在时拒绝覆盖。备份包含用户密码哈希与进度，必须保持私有，不通过网站、网盘公开链接或项目 ZIP 分发。

恢复演练应：停止服务，校验备份与 quick_check，把备份复制到一个新的私有数据目录下命名为 game.sqlite，再通过 DATA_DIR 指向新目录启动。先保存旧目录，避免在旧 WAL/SHM 上覆盖数据库。用测试账号核对存档版本、资产和会话行为。

备份调度、保留时间、加密及账号删除后的备份到期处理尚未自动化，应在公开运营前形成执行制度。

## Cocos 多平台版本（v0.10.0）

当前主要接入说明为 [COCOS_BUILD.md](COCOS_BUILD.md)。Cocos Web 产物放在 cocos-client/build/web-mobile，由 /play/ 提供；Node 服务继续读取原 .local-data 数据库。没有产物时明确报构建缺失。

原生 App 使用 /api/native Bearer 接口；微信继续使用 /api/minigame。WEB_CLIENT_ORIGINS 只配置可信且确有需要的 Web / 编辑器源，生产环境要求 HTTPS。未配置时不放开任意跨域来源。

更新代码后需重启服务进程；不要替换原数据目录。Cocos Web 构建、微信域名、App 原生 SDK / 签名、实际设备及发布验证仍是独立步骤。
