# PetWorkshop · 宠物打工日记

3D 宠物庭院与经营养成游戏（Little Paw Days），支持账号系统、服务端权威指令与 SQLite 持久化存档。仓库同时维护**原生 H5 版**与 **Cocos 版**两个独立工程，各自拥有独立端口、数据库、Cookie 与多端构建产物，可并行运行与同时安装到移动端设备。

## 版本总览

| 版本 | 目录 | 当前版本 | 技术栈 | 本地网页入口 | 微信开发者工具导入目录 | Bundle ID |
| --- | --- | --- | --- | --- | --- | --- |
| 原生 H5 版 | `pet-workshop-h5/` | `v0.10.0` | TypeScript 5.8.3 (strict) + WebGL / Canvas + Node.js 24+ (SQLite) | [打开游戏](http://127.0.0.1:8767/) (`8767`) | `pet-workshop-h5/minigame` | `com.littlepawdays.web` |
| Cocos 版 | `pet-workshop-cocos/` | `v0.19.0` | Cocos Creator 3.8.8 + TypeScript + Node.js 24+ (SQLite) | [打开游戏](http://127.0.0.1:8765/play/) (`8765`) | `pet-workshop-cocos/cocos-client/build/wechatgame` | `com.littlepawdays.cocos` |

两版共用相似的玩法与经济规则，但在渲染与原生打包方式上相互独立：

- **原生 H5 版**：移动端使用系统 WebView（Android）/ WKWebView（iOS），默认内置离线 `index.html` 支持本地试玩。
- **Cocos 版**：基于 Cocos Creator 3.8.8 原生引擎构建四端（Web、微信小游戏、Android ARM64、iOS）。

## 目录结构

```text
PetWorkshop/
├── pet-workshop-h5/                          # 原生 H5 版工程 (v0.10.0)
│   ├── client/                               # TypeScript 客户端源码
│   ├── minigame/                             # 原生微信小游戏工程
│   ├── mobile/                               # Android / iOS 壳工程
│   ├── server/ & shared/                     # Node.js 服务端与共享规则
│   ├── artifacts/                            # 调试 APK、未签名 .app.zip 与本机开发 IPA
│   └── tests/                                # 自动化测试
├── pet-workshop-cocos/                       # Cocos 版工程 (v0.19.0)
│   ├── cocos-client/                         # Cocos Creator 3.8.8 客户端工程
│   ├── server/ & shared/                     # Node.js 服务端与共享规则
│   ├── scripts/                              # 同步、校验、构建与模型审阅脚本
│   ├── artifacts/                            # 调试 APK、未签名 .app.zip 与本机开发 IPA
│   └── tests/                                # 自动化测试
├── install-iphone15.command                  # 一键编译、签名并安装双版本到已连接的 iPhone 15（自动启动 Cocos 版）
├── update-artifacts.command                  # 一键更新两个版本 artifacts/ 下的 .apk / .app.zip / .ipa
├── 两个版本检查报告.md                         # 交付复检报告与测试结果
├── 宠物打工日记_原生H5版_PID_V2.6.md            # 原生 H5 版 PID 文档
├── 宠物打工日记_原生H5版_PID_V2.6_含原型图.html  # 原生 H5 版 PID（含原型图）
├── 宠物打工日记_原生H5版_UI与游戏美术设计需求.md  # 原生 H5 版 UI 与美术需求
├── 宠物打工日记_Cocos版_PID_V3.0.md            # Cocos 版 PID 文档
├── 宠物打工日记_Cocos版_PID_V3.0_含原型图.html   # Cocos 版 PID（含原型图）
├── 宠物打工日记_Cocos版_UI与游戏美术设计需求.md   # Cocos 版 UI 与美术需求
├── 宠物打工日记_原生H5版_v0.10.0.zip            # 原生 H5 版交付压缩包
├── 宠物打工日记_Cocos版_v0.19.0.zip             # Cocos 版交付压缩包
├── 客餐厅3D模型与纹理.zip                      # 客餐厅 3D 模型与纹理资源
└── 猫耳双碗3D模型与纹理.zip                    # 猫耳双碗 3D 模型与纹理资源
```

## 快速开始

### 环境要求

- **Node.js**：24.0.0 或以上
- **Python 3**：原生 H5 版构建脚本与移动端打包脚本依赖
- **Cocos Creator 3.8.8**：仅在修改 Cocos 客户端并需要重新导出时使用
- **移动端构建**：
  - iOS：macOS + 完整版 Xcode（原生 H5 版另需 XcodeGen）
  - Android：JDK 17+、Android SDK 36、Build Tools 36.0.0（Cocos 版另需 NDK r27c 与 CMake 3.24.3）

### 本地启动与测试

两个版本的后端服务可同时启动，进入对应目录执行：

```sh
# 启动原生 H5 版 (http://127.0.0.1:8767/)
cd pet-workshop-h5
npm ci
npm test
npm start

# 启动 Cocos 版 (http://127.0.0.1:8765/play/)
cd pet-workshop-cocos
npm ci
npm test
npm start
```

### 常用命令

#### 原生 H5 版 (`pet-workshop-h5`)

| 命令 | 说明 |
| --- | --- |
| `npm run check:ts` | TypeScript strict 模式类型检查（Web 与小游戏） |
| `npm run build` | 编译客户端并生成离线 `index.html` 与兼容运行时 |
| `npm run build:minigame` | 构建原生微信小游戏至 `minigame/` |
| `npm run build:all` | 构建 H5 与微信小游戏 |
| `npm run build:android` | 构建 Android 调试 APK |
| `npm run build:ios` | 构建 iOS 设备版 `.app` |
| `npm run build:simulator` | 构建 Apple Silicon 模拟器应用 |
| `npm run build:mobile` | 构建 Android 与 iOS 设备包 |
| `npm run format:check` | Prettier 格式校验 |

#### Cocos 版 (`pet-workshop-cocos`)

| 命令 | 说明 |
| --- | --- |
| `npm run sync:cocos` | 同步规则与商品目录至 Cocos 工程并更新清单 |
| `npm run check:cocos` | 校验模块与 TypeScript 类型 |
| `npm run build` / `build:minigame` / `build:all` | 按摘要校验并复用或重新导出 Web / 微信 / 四端产物 |
| `COCOS_REBUILD=1 npm run build:all` | 强制重新调用 Creator 导出四端 |
| `npm run app:android` / `npm run app:ios` | 使用 Creator 3.8.8 导出对应原生工程后，再执行编译 Android / iOS App |
| `npm run review:model` | 重新导出静态 GLB 审阅模型与预览图 |
| `npm run format:check` | Prettier 格式校验 |

## iPhone 15 一键真机安装

将已解锁并信任当前 Mac 的 iPhone 15 通过数据线连接后，双击或终端运行根目录脚本：

```sh
./install-iphone15.command
```

脚本会自动定位已连接的 iPhone 15，重新编译并签名两个版本，安装到设备上后自动启动 Cocos 版。如需指定其他开发团队，可在执行前通过 `DEVELOPMENT_TEAM` 环境变量覆盖。该脚本只负责真机调试安装，不更新 `artifacts/` 目录。

## 移动端产物与一键更新

| 版本 | Android 调试包 | iOS 未签名包 | iOS 本机开发包 |
| --- | --- | --- | --- |
| 原生 H5 版 | `pet-workshop-h5/artifacts/H5-debug.apk` | `pet-workshop-h5/artifacts/H5-iOS-unsigned.app.zip` | `pet-workshop-h5/artifacts/H5-iOS-development.ipa` |
| Cocos 版 | `pet-workshop-cocos/artifacts/Cocos-debug.apk` | `pet-workshop-cocos/artifacts/Cocos-iOS-unsigned.app.zip` | `pet-workshop-cocos/artifacts/Cocos-iOS-development.ipa` |

如需重建并更新两个版本 `artifacts/` 目录下的产物，在根目录运行：

```sh
# 更新全部三类产物
./update-artifacts.command

# 或按需只更新其中一类
./update-artifacts.command --android
./update-artifacts.command --ios-unsigned
./update-artifacts.command --ios-dev
```

> 开发 IPA 仅适用于描述文件覆盖的注册设备，请勿公开分发。`.ipa` 已在根目录 `.gitignore` 中忽略。

## 注意事项

- **数据隔离**：两版分别使用各自的 `.local-data/game.sqlite` 与独立 Cookie，请勿互相覆盖 `.local-data` 目录。
- **交付包内容**：源码 ZIP 中不包含玩家数据库、开发描述文件或签名私钥。
- **云端与微信接入**：本地测试包默认走本地试玩模式；线上部署与微信真实登录需配置 HTTPS 服务、合法域名、真实 AppID 及服务端密钥。
- **更多细节**：请分别查阅 `pet-workshop-h5/README.md`、`pet-workshop-cocos/README.md` 以及根目录下的《两个版本检查报告.md》。
