# 原生 H5 版与 Cocos 版使用说明

使用 Node.js 24 或以上版本。在对应项目目录执行 `npm ci`、`npm test` 和 `npm start`。两个服务可同时运行。

| 版本               | 目录               | 网页                                    | 微信开发者工具导入目录        |
| ------------------ | ------------------ | --------------------------------------- | ----------------------------- |
| 原生 H5 版 v0.10.0 | pet-workshop-h5    | [打开游戏](http://127.0.0.1:8767/)      | minigame                      |
| Cocos 版 v0.19.0   | pet-workshop-cocos | [打开游戏](http://127.0.0.1:8765/play/) | cocos-client/build/wechatgame |

## 移动端

每个项目的 artifacts 目录提供 Android 调试 APK 和 iOS 未签名应用压缩包。仅本机另存已签名的开发 IPA，适用于注册设备，勿公开分发。两个版本可以同时安装。原生 H5 版使用系统 WebView，Cocos 版使用原生引擎。

- 原生 H5 版运行 `npm run build:all` 构建网页与小游戏，运行 `npm run build:mobile` 构建 Android 和 iOS。
- Cocos 版运行 `npm run build:all` 检查四端。摘要匹配时复用已生成的构建产物，强制重新导出可设置 `COCOS_REBUILD=1`。重新编译 App 时用 Creator 3.8.8 导出对应原生工程，再执行 `npm run app:android` 或 `npm run app:ios`。环境要求见各自 README。
- 本地测试包使用本地试玩。云端部署须配置 HTTPS 服务，微信真实登录还需 AppID 与服务端密钥。
- 两个项目各自保留账号和存档，使用不同数据库与 Cookie。不要相互覆盖 .local-data。源码 ZIP 里不含玩家数据库、开发描述文件或私钥。
