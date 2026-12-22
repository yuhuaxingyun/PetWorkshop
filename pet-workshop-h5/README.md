# 宠物打工日记 · 原生 H5 版 v0.10.0

## 多平台构建与验收

| 目标       | 交付内容                   | 使用说明                                                                                 |
| ---------- | -------------------------- | ---------------------------------------------------------------------------------------- |
| Web        | 浏览器游戏                 | 使用 Node.js 24 或更高版本，运行 `npm start` 后打开本版地址。                            |
| 微信小游戏 | 游客模式工程               | 使用微信开发者工具导入小游戏目录。正式登录需要真实 AppID、HTTPS 域名和服务端配置。       |
| Android    | 调试签名 APK               | 仅供本地安装验证。商店发布前需要独立的发布签名。                                         |
| iOS        | 设备版 .app 与本机开发 IPA | 本机 artifacts 目录的开发 IPA 仅供描述文件覆盖的设备使用。通用包只附未签名 .app 压缩包。 |

### 原生 H5 版

安卓使用 WebView，iOS 使用 WKWebView。默认构建内置完整的 index.html，支持本地试玩。云端版本在构建前设置 `GAME_ORIGIN` 为部署了本版网页和 API 的 HTTPS 根地址。客户端在该站点登录，使用原有账号和云存档。本地数据不会覆盖云端。

| 命令                      | 环境和输出                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run build:all`       | H5 与微信小游戏，输出 index.html 和 minigame/                                                 |
| `npm run build:android`   | JDK 17+、Android SDK 36、Build Tools 36.0.0，输出 .local-build/android/LittlePawWeb-debug.apk |
| `npm run build:ios`       | Xcode 和 XcodeGen，输出 .local-build/ios/Build/Products/Debug-iphoneos/LittlePawWeb.app       |
| `npm run build:simulator` | 生成 Apple Silicon 模拟器应用，运行需要对应的 iOS Runtime                                     |
| `npm run build:mobile`    | 在装好上述工具的 Mac 上构建两种设备包                                                         |

Android 端使用应用私有调试密钥，不要将 .local-build 目录提交或打包。iOS 可打开生成的 mobile/LittlePawWeb.xcodeproj 配置开发团队。应用标识为 com.littlepawdays.web。

原生 H5 版独立运行，包含原生 TypeScript / WebGL H5、微信小游戏、Android 与 iOS 应用、Node.js 服务端、账号与持久存档。运行与构建不依赖 Cocos，也不依赖另一份项目的文件。

对应 PID_V2.6.md / PID_V2.6.html（含原型图）。

## 启动 H5

需要 Node.js 24+。终端执行：

```sh
cd "/Users/oddshorizon/Documents/AllObject/PetWorkshop/pet-workshop-h5"
npm start
```

打开 http://127.0.0.1:8767，保持终端开启。也可双击根目录的启动游戏.command。

默认使用 8767，与 Cocos 版后端的 8765 分开。Cookie 使用独立名称，避免两版在同一浏览器中互相覆盖登录。

## 构建与检查

开发构建还需要 Python 3；已生成的 H5 运行时只需 Node.js，无需先执行构建。

```sh
npm ci
npm run check:ts
npm run build:all
npm test
npm run format:check
```

- check:ts：使用 TypeScript 5.8.3（strict 模式）校验 H5 客户端（client/_.ts）与微信小游戏（minigame/src/_.ts）源码。
- build：编译 client/\*.ts 并生成离线 H5 index.html 及根目录兼容运行时（cloud-client.js、courtyard3d.js）。
- build:minigame：编译 minigame/src/\*.ts 至 minigame/runtime/ 并生成原生微信小游戏，导入微信开发者工具的目录为 minigame。
- build:all：执行以上两个构建，不调用 Cocos。
- 微信真实登录需要 AppID、服务端密钥、HTTPS 服务和 request 合法域名，见 docs/WECHAT_MINIGAME.md。

## 账号与存档

工作目录内的 .local-data/game.sqlite 已从现有账号数据库制作一致快照，原账号密码与云端游戏进度保留。原 Cocos 项目数据库没有被覆盖。

两版默认独立保存，拆分后不会自动同步进度。不要把其中一版数据库直接覆盖另一版的新进度。

浏览器本地试玩按地址隔离：旧 8765 的 localStorage 不能由新 8767 自动读取。需要本地试玩进度时，从旧 H5 的设置导出 JSON，再在本版本地试玩模式导入；云端账号直接登录读取复制后的进度。

交付 ZIP 排除玩家数据库、账号与密钥，解压到新机器不会携带你的私人存档。需要迁移私人数据时，按部署说明单独备份和恢复。

## 当前能力

- 庭院、室内、房门通行、散步、工作、跳跃、坐下、吃饭、洗澡、饮水、玩耍。
- 生产面包、领取、邻居订单、金币、升级、改名和成长日记。
- 25 项装扮、实景预览、购买与装备；预览与场景复用模型。
- 原 H5 账号服务、密码管理、账号删除、云存档和试玩导入导出。
- 原生 Canvas / WebGL 微信小游戏与平台存储；真实微信设备仍需独立验收。

本项目不包含 Cocos 客户端或原生 App 构建。正式美术资源尚未替换。

## 文档

- PID_V2.6.md / PID_V2.6.html：原生 H5 版 PID，含原型图。
- docs/UI_ART_REQUIREMENTS.md：本版 UI 与游戏美术要求。
- docs/WECHAT_MINIGAME.md：原生微信小游戏接入。
- docs/API.md / docs/DEPLOYMENT.md：服务协议、部署与备份。
- TEST_REPORT.md：本次独立恢复验证。

两个项目的路径、端口和数据规则见上一级的 [README.md](../README.md)。

## 独立客户端 v0.10.0

原生 H5 独立维护，客户端源码统一使用 TypeScript 编写：client/game.ts 负责核心游戏逻辑，client/cloud-client.ts 负责云端同步，client/native-world.ts 负责导航和动作播放，client/web-scene.ts 负责 WebGL 绘制，client/scene-controls.ts 负责交互图标，client/courtyard3d.ts 负责 3D 庭院运行时。client/art 存放网格、材质、布局、动作关键帧和矢量图形数据。运行 npm run build 即可编译 TypeScript 并重新生成离线 index.html。内嵌资源使页面约为 16 MiB。
