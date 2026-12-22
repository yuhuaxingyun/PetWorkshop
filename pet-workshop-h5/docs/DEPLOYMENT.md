# H5 v0.4 · 运行、部署与备份

## 本机启动

需要 Node.js 24 或更高版本，服务无 npm 运行依赖。进入项目目录：

```sh
npm test
npm start
```

访问 `http://127.0.0.1:8767`。不要使用 Python 静态服务器测试账号：账号与云存档必须由此 Node 服务提供。

数据库默认创建于 `.local-data/game.sqlite`，目录不通过 HTTP 提供。双击 HTML 仍可本地试玩，但不会获得云存档。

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
PORT=8767 \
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

## 检查与文件说明

- `npm test`：业务、3D、服务端与前端云适配检查。
- `npm run build`：把 cloud-client.js 与 courtyard3d.js 同步内嵌至 index.html。
- `GET /healthz`：存活检查，不提供用户或环境细节。
- `docs/API.md`：账号与命令协议。
- `docs/prototypes/index.html`：原型图总览；HTTP 服务地址为 `/prototypes/index.html`。

本次不会自动向公网发布，也不会创建真实第三方云账号或付费资源。

## 启动快捷方式（保留修复）

双击项目根目录的启动游戏.command，并保持终端开启。关闭窗口会停止本机服务；电脑重启后需再次启动。原进度位于私有 .local-data，不会随服务停止自动清空。

## 微信小游戏服务

参见 [微信小游戏接入与验证](WECHAT_MINIGAME.md)。新增服务端环境变量 WX_APP_ID、WX_APP_SECRET；生产客户端填写 HTTPS apiOrigin 并配置 request 合法域名。密钥不得进入客户端代码。更新后需重启 Node 进程，原账号数据库使用附加建表迁移，不清空数据。
