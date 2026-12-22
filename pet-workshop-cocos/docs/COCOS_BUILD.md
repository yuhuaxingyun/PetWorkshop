# Cocos 版运行与构建

代码版本：v0.19.0；Cocos Creator：固定 3.8.8；PID：V3.0。

## 1. 工程位置与当前状态

在 Cocos Dashboard 中添加项目，选择 **cocos-client** 文件夹；不要选择整个后端目录，也不要导入旧的 minigame 文件夹。选择 Creator 3.8.8，打开 `assets/scenes/Main.scene`。

本轮已新增 Cocos 工程、启动场景、TypeScript 客户端、Cocos MeshRenderer 场景与 Canvas UI、三种平台适配、四份构建配置及账号兼容接口。代码不是在 Cocos 中嵌入旧网页。

Web 与微信小游戏已构建。Android 调试 APK 已通过签名检查，iOS 开发签名包已在 iPhone 15（iOS 26.2）完成安装和首屏验证。Android 和微信真机、云端联调及渠道审核仍待完成。

### Cocos 版

本版包含 Creator 3.8.8 实际导出的 web-mobile 与 wechatgame。Web 发布目录位于 cocos-client/build/web-mobile，微信工具导入 cocos-client/build/wechatgame。

1. `npm run build` 和 `npm run build:minigame` 会同步规则、检查模块与类型，再核对源码和产物。摘要一致时复用已验证的目录，文件变化时重新调用 Creator。强制重新导出可设置 `COCOS_REBUILD=1`。
2. 若命令行进程在 macOS 桌面初始化时中断，可在 Creator 中打开 cocos-client，按 Command + Shift + B，选择目标并构建。启动场景选 Main.scene。Web 手机端的输出目录名为 web-mobile。微信小游戏使用竖屏。
3. 新解压的工程先在 Creator 中分别导出安卓和 iOS 工程，包标识为 com.littlepawdays.cocos。生成的 Xcode 和 Gradle 工程包含本机绝对路径，不随源码分发。
4. Android 使用 ARM64、SDK 36、Build Tools 36.0.0、NDK r27c、Creator 附带的 CMake 3.24.3、Ninja 和 Android Studio JDK。设置 ANDROID_HOME、ANDROID_NDK_HOME、JAVA_HOME 后运行 `npm run app:android`。脚本调用 Gradle assembleDebug 并验证签名。
5. iOS 使用 Xcode 和 `npm run app:ios` 构建设备版。脚本在构建目录重排 WebP 静态库的 ARM64 对象并设置最低系统版本 16.0，保留编辑器原始库。产物位于 cocos-client/build/ios/proj/Debug-iphoneos。
6. 微信与原生 App 云功能需要在 BackendConfig.json 填写实际 HTTPS 服务并重新导出。开发环境默认本地试玩。

Dashboard 是版本管理器，实际编辑与构建由 Creator 3.8.8 完成。当前已检测到安装路径 `/Applications/Cocos/Creator/3.8.8/CocosCreator.app`，构建脚本会优先使用它。

## 2. 目录与职责

| 目录                                     | 职责                                         |
| ---------------------------------------- | -------------------------------------------- |
| cocos-client/assets/scenes/Main.scene    | Cocos 启动场景，挂载 GameBootstrap           |
| cocos-client/assets/scripts/app          | 生命周期、输入与启动协调                     |
| cocos-client/assets/scripts/domain       | 存档、账号状态、幂等操作和类型协议           |
| cocos-client/assets/scripts/platform     | Web / 微信小游戏 / 原生 App 网络、存储与登录 |
| cocos-client/assets/scripts/presentation | Cocos 模型、材质、相机和 UI 节点             |
| cocos-client/assets/scripts/generated    | 从本项目的规则和目录生成，不手改             |
| cocos-client/build-configs               | H5、微信小游戏、Android、iOS 构建配置        |
| server / shared                          | 现有权威服务端与经济规则，数据库位置保持不变 |

本项目位于 pet-workshop-cocos，编辑器导入其中的 cocos-client。

## 3. 安装与源码验证

在项目根目录执行：

```sh
npm ci
npm run sync:cocos
npm run check:cocos
npm test
npm run format:check
```

需要 Node.js 24+。TypeScript 与 Creator 官方类型定义已锁定版本，不使用自编造的引擎声明冒充官方检查。

客户端仅使用 Creator 工程。场景逻辑直接维护在 assets/scripts/domain/WorldKernel.js，渲染和操作栏由 presentation 维护。npm run sync:cocos 仅从本项目同步游戏规则与商品目录。服务根路径跳转到 /play/，缺少 web-mobile 发布产物时返回 503。

程序化资源仍是开发基线。模型造型、色板和动作沿用现有资源；材质改用 Cocos 内置标准 / 无光照材质，尚无正式贴图和骨骼模型。真实画面与原 WebGL 材质的差异需在编辑器内核对。

## 4. 在 Dashboard 中预览

1. 添加并打开 cocos-client，等待资源导入完成。
2. 双击 Main.scene，查看是否存在脚本缺失或资源报错。
3. 点击编辑器预览按钮，首先验证本地试玩。
4. 检查散步、旋转、双指缩放、进屋、六项互动、生产、订单、装扮和日记。
5. 连接账号服务后，再验证原账号与云存档；本地试玩不会上传为云端资产。

手机以竖屏设计为主，桌面 H5 采用竖屏画面居中留边。布局读取引擎安全区；微信再避让右上角胶囊。不同机型的实际表现仍待验收。

## 5. H5 与现有账号

服务端继续从项目 `.local-data/game.sqlite` 读取原数据库。不要删除或重新初始化该目录，不要把空数据库覆盖进去。

```sh
npm start
```

- 服务根地址跳转到 /play/。
- `http://127.0.0.1:8765/play/`：Cocos H5 构建入口。
- 构建产物不存在时，/play/ 明确返回 COCOS_BUILD_REQUIRED，不把旧页面伪装为 Cocos 运行效果。
- Cocos H5 与原页面在同一源下，继续使用现有 HttpOnly 会话 Cookie；已有会话可以读取原账号。Cookie 过期后，用原账号密码登录。

本机运行 npm start 后，默认 HTTP 预览页 localhost:7456 和 127.0.0.1:7456 在 apiOrigin 为空时自动使用同主机的 8765 端口。开发服务默认允许这两个来源，显式 WEB_CLIENT_ORIGINS 会覆盖默认值。生产环境不启用默认白名单。

自定义预览或服务端口时，按实际地址修改 `assets/resources/BackendConfig.json`：

```json
{
  "apiOrigin": "http://127.0.0.1:8765",
  "allowLocalHttp": true
}
```

服务端启用明确的编辑器源白名单，再启动：

```sh
WEB_CLIENT_ORIGINS="http://127.0.0.1:7456" npm start
```

使用预览页的实际端口替换 7456，预览页也使用 127.0.0.1。不要混用 localhost 与 127.0.0.1 导致 Cookie 站点不一致。上线恢复 HTTPS；同源发布时 apiOrigin 留空即可。

## 6. 构建命令

以下命令均从项目根目录运行；它们调用真实 Cocos 编辑器，不生成假产物：

```sh
npm run sync:cocos
npm run check:cocos
npm run cocos:build:web
npm run cocos:build:wechat
npm run cocos:build:android
npm run cocos:build:ios
```

`npm run build`：同步并构建 Cocos H5。`npm run build:all`：依次执行四个平台，某一步失败就停止。

其他安装位置可指定编辑器可执行文件：

```sh
COCOS_CREATOR_EDITOR="/你的路径/CocosCreator.app/Contents/MacOS/CocosCreator" npm run cocos:build:web
```

成功状态依据官方构建退出码 36 判断，不以启动了进程或创建了 build 目录判定成功。本机日志保存在 `.local-build`，不打入交付包。

## 7. 微信小游戏

在 wechatgame 构建配置中填写真实小游戏 AppID，并在 BackendConfig.json 配置可访问的 HTTPS 服务。服务端沿用 WX_APP_ID / WX_APP_SECRET；密钥只在服务端。

Cocos 构建完成后，用微信开发者工具导入 **cocos-client/build/wechatgame**。开发者工具不要导入 Cocos 源码目录，也不要将旧 minigame 目录当作Cocos 版 产物。

微信账号继续按服务端 AppID + OpenID 映射原账号；不更换 AppID、不更换后端数据库时可读取原微信进度。H5 密码账号与微信账号仍不自动合并。

真机上的 127.0.0.1 指手机自身，不能用于连接电脑服务。需配置 HTTPS 服务与 request 合法域名，再完成登录、切网和性能验收。

## 8. Android / iOS App

App 使用同一 Cocos 场景、UI、模型和 TypeScript 玩法代码；使用平台存储与原生 XMLHttpRequest，调用 /api/native 接口。

本轮 App 账号使用原账号密码登录或注册，不调用小游戏的 wx.login，也未实现 App 微信 SDK 登录。使用同一服务端时，原 H5 密码账号可在 App 读取同一进度。

Android / iOS 的构建配置用于导出原生工程。后续需要在 Android Studio / Xcode 中完成 SDK 配置、包标识、签名和设备运行；本轮没有生成已签名 APK / AAB / IPA，也没有创建或更改用户证书。

## 9. 存档兼容规则

- 原数据库、账号 ID、密码哈希、会话与微信身份表不迁移路径、不清空。
- 同源 H5 尝试复用 Cookie，不要求重复注册。
- H5 本地试玩读取旧 little-paw-days-v1；微信读取旧 lp-wx-local-v1，保存至新的 Cocos 专用键，保留原试玩键。
- 旧的待确认命令按账号读取，原 requestId 重试；确认成功后才清除该笔待确认记录。不会把同一购买当作新命令再执行。
- 云端离线只读，禁止用本地试玩替换云端状态。
- 本地存档不会跨浏览器、设备、App 容器自动移动。跨端进度互通依赖登录同一服务端账号，不依赖复制 localStorage。

## 10. 后续扩展平台

新增平台时实现 PlatformPort 的登录、网络、存储和能力接口，增加该平台构建配置与验证记录。共享玩法、资产 ID、数据协议、模型和动画继续共用。

普通小程序与小游戏分别评估；本轮没有创建 uni-app 应用端，也不承诺所有平台直接构建。正式美术、资产分包、性能优化、账号服务完整界面与发行验收继续按 PID 执行。

## 11. 官方参考

- [Cocos 命令行构建与退出码](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-in-command-line.html)
- [Cocos 多平台发布](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/index.html)
- [Cocos 官方引擎类型包](https://www.npmjs.com/package/@cocos/creator-types)

## 12. 处理默认空场景与模块错误（v0.10.1）

工程已补齐 type=module 与 .js 导入后缀，统一运行时目录为 CatalogData.js。JavaScript 运行时模块不直接依赖扩展名省略的 TypeScript 门面。不要移除这些设置，也不要将生成脚本改回 CommonJS。

如果升级前编辑器已启动，请关闭并重新打开本工程，使模块配置重新加载。无需删除数据库或账号，也无需新建项目。

资源管理器展开 assets/scenes，双击 Main.scene，再点击顶部三角形预览按钮。标题为 Untitled、层级只有 Main Light / Main Camera 的画面是默认空场景。Main.scene 的运行内容由 GameBootstrap 创建，因此编辑状态下不等同于实际游戏画面。

[模块格式和导入后缀规则](https://docs.cocos.com/creator/3.8/manual/zh/scripting/modules/spec.html)见 Cocos 官方说明。

## 13. 渲染初始化修复与当前确认

v0.10.1 增加 resources/materials/WorldStandard.mtl 与 WorldUnlit.mtl，预加载材质及 Effect 依赖后再创建场景。池化模型先配置有效材质与网格再激活；相同网格不每帧重建，防止空 Pass 和不必要开销。

用户已确认刷新后显示庭院和宠物。若从旧预览升级，请先回到 Cocos 等资源导入完成，再完整刷新预览页。此确认不代替发布构建、其他平台和设备性能验收。
