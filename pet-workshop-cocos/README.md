# 宠物打工日记 · Cocos 版 v0.19.0

## 多平台构建与验收

| 目标       | 交付内容                   | 使用说明                                                                                 |
| ---------- | -------------------------- | ---------------------------------------------------------------------------------------- |
| Web        | 浏览器游戏                 | 使用 Node.js 24 或更高版本，运行 `npm start` 后打开本版地址。                            |
| 微信小游戏 | 游客模式工程               | 使用微信开发者工具导入小游戏目录。正式登录需要真实 AppID、HTTPS 域名和服务端配置。       |
| Android    | 调试签名 APK               | 仅供本地安装验证。商店发布前需要独立的发布签名。                                         |
| iOS        | 设备版 .app 与本机开发 IPA | 本机 artifacts 目录的开发 IPA 仅供描述文件覆盖的设备使用。通用包只附未签名 .app 压缩包。 |

### Cocos 版

本版包含 Creator 3.8.8 实际导出的 web-mobile 与 wechatgame。Web 发布目录位于 cocos-client/build/web-mobile，微信工具导入 cocos-client/build/wechatgame。

1. `npm run build` 和 `npm run build:minigame` 会同步规则、检查模块与类型，再核对源码和产物。摘要一致时复用已验证的目录，文件变化时重新调用 Creator。强制重新导出可设置 `COCOS_REBUILD=1`。
2. 若命令行进程在 macOS 桌面初始化时中断，可在 Creator 中打开 cocos-client，按 Command + Shift + B，选择目标并构建。启动场景选 Main.scene。Web 手机端的输出目录名为 web-mobile。微信小游戏使用竖屏。
3. 新解压的工程先在 Creator 中分别导出安卓和 iOS 工程，包标识为 com.littlepawdays.cocos。生成的 Xcode 和 Gradle 工程包含本机绝对路径，不随源码分发。
4. Android 使用 ARM64、SDK 36、Build Tools 36.0.0、NDK r27c、Creator 附带的 CMake 3.24.3、Ninja 和 Android Studio JDK。设置 ANDROID_HOME、ANDROID_NDK_HOME、JAVA_HOME 后运行 `npm run app:android`。脚本调用 Gradle assembleDebug 并验证签名。
5. iOS 使用 Xcode 和 `npm run app:ios` 构建设备版。脚本在构建目录重排 WebP 静态库的 ARM64 对象并设置最低系统版本 16.0，保留编辑器原始库。产物位于 cocos-client/build/ios/proj/Debug-iphoneos。
6. 微信与原生 App 云功能需要在 BackendConfig.json 填写实际 HTTPS 服务并重新导出。开发环境默认本地试玩。

正式客户端路线：**Cocos Creator 3.8.8 + TypeScript**，首批目标为 H5、微信小游戏、Android / iOS App，后续通过平台适配层扩展。对应 PID V3.0。

Web 与微信小游戏已构建。Android 调试 APK 已通过签名检查，iOS 开发签名包已在 iPhone 15（iOS 26.2）完成安装和首屏验证。Android 和微信真机、云端联调及渠道审核仍待完成。

## v0.11.0 庭院视觉调整

已调整竖屏相机构图、暖色光照、材质纹理、屋瓦、树冠、池岸、草丛和地块轮廓。装扮预览与装备使用同一套细节生成逻辑。账号、存档、物品 ID、原有动作和导航规则保持兼容；原生 H5 版未修改。

[模型离线检查图](docs/prototypes/cocos-model-refined.png) 用于检查几何和颜色，**不是 Creator 截图**，不包含引擎阴影和完整 UI。程序化模型仍需正式美术资源替换，本轮不代表美术验收完成。

查看新画面：在已打开的 Creator 工程中等待脚本导入，打开 assets/scenes/Main.scene，重新点击预览或刷新原预览页。新增视觉版本尚待实际预览确认；上一版 v0.10.1 已确认显示庭院与宠物。

## 在 Cocos 中打开

Cocos Dashboard 添加本项目内的 **cocos-client** 文件夹，选择 Creator 3.8.8。打开 assets/scenes/Main.scene，等待资源导入后预览。

完整步骤见 [Cocos 版运行与构建](docs/COCOS_BUILD.md)。

## 源码检查

需要 Node.js 24+。在本机终端执行：

```sh
cd "/Users/oddshorizon/Documents/AllObject/PetWorkshop/pet-workshop-cocos"
npm ci
npm run sync:cocos
npm run check:cocos
npm test
npm run format:check
```

项目移动后，第一行改为实际路径。源码使用 2 空格缩进、LF 换行；场景、平台、数据与 UI 分文件维护。生成文件也保持可读格式。

## 服务端与原存档

```sh
npm start
```

保持终端开启。按 Ctrl + C 会停止服务，停止后访问 127.0.0.1 会拒绝连接。

- [Cocos H5](http://127.0.0.1:8765/play/)：实际构建完成后使用。未构建时明确返回 COCOS_BUILD_REQUIRED。

原数据仍在 `.local-data/game.sqlite`，不要求重新注册，不覆盖或清空数据库。账号、密码哈希、微信身份、金币、背包、装备、订单与成长记录继续由原服务端管理。更新服务端代码后需重启 npm start，已运行的旧进程不会自动加载新接口。

交付 ZIP 不包含个人数据库、账号、密钥或签名证书。

## 构建目标

```sh
npm run cocos:build:web
npm run cocos:build:wechat
npm run cocos:build:android
npm run cocos:build:ios
```

脚本默认查找本机 `/Applications/Cocos/Creator/3.8.8/CocosCreator.app`，也支持 COCOS_CREATOR_EDITOR 指定编辑器可执行文件。

- `npm run build`：同步和检查源码，优先核验已导出的 Cocos Web 产物。
- `npm run build:all`：依次检查四端源码与产物摘要，匹配时复用交付产物。需要重新导出工程时设置 COCOS_REBUILD=1。
- `npm run build:minigame`：核验微信小游戏导出目录，若内容发生变化则调用编辑器。

微信需要真实小游戏 AppID、HTTPS 服务和合法域名。App 使用原账号密码登录；Android / iOS 还需要原生 SDK、包标识和签名配置。本轮没有生成可发布 APK / IPA。

## 代码目录

```text
cocos-client/
  assets/scenes/          Cocos 启动场景
  assets/scripts/app/     启动、输入、生命周期
  assets/scripts/domain/  账号、存档、幂等操作
  assets/scripts/platform/三端平台适配
  assets/scripts/presentation/
                          Cocos 场景、材质、相机与 UI
  assets/scripts/generated/
                          经济规则及商品目录
  build-configs/          Web、微信、Android、iOS
server/                   原有权威服务端，新增 App 接口
shared/                   玩法经济规则
scripts/                  同步、构建与检查工具
docs/                     接入、美术、API、原型和部署说明
```

项目根目录为 pet-workshop-cocos。请勿直接编辑 cocos-client/assets/scripts/generated；修改来源后运行 sync:cocos。

## 文档

- PID_V3.0.md / PID_V3.0.html：当前立项、平台范围与原型图。
- [Cocos 版构建说明](docs/COCOS_BUILD.md)：导入、预览、构建、账号与存档兼容。
- [UI 与游戏美术需求](docs/UI_ART_REQUIREMENTS.md)：三端共用视觉与资源交付标准。
- [API](docs/API.md)、[部署](docs/DEPLOYMENT.md)、TEST_REPORT.md：服务接口、部署和验证状态。

正式美术资源尚未替换。现有程序化模型是玩法验证基线，后续需要按设计文档制作模型、贴图、骨骼动画并完成各平台性能验收。

## 与原生 H5 版并行使用

原生 H5 版支持微信小游戏，位于同级 pet-workshop-h5，默认端口 8767。Cocos 工程位于 pet-workshop-cocos/cocos-client，后端端口为 8765。

两版各有 PID、构建与独立数据库。原生 H5 版初始化复制现有账号与云存档，之后进度分别保存；两版登录 Cookie 分开，避免覆盖。完整路径、启动和本地试玩迁移规则见上一级的 [README.md](../README.md)。

## v0.12.0 庭院与浴缸

树木采用逐级分叉的树干和折面叶片。房屋补齐山墙、檐板、侧窗、门框和烟囱砖缝。池塘沿不规则岸线布置岸石、浅水色带、芦苇和睡莲。庭院和室内共用带内胆、卷边、支脚和弯管龙头的浴缸，保留原洗澡位置。

近景见 PID 第 22 节。验收时需在 Creator 中旋转观察，并检查宠物进门、入浴、换装与设备帧率。当前水深由颜色模拟，尚无水下地形、实时折射和倒影，整体为风格化三维。

33 项测试通过，包含室内外洗澡点、浴缸水位、网格数据与装扮一致性检查。

## v0.13.0 房屋内外配色与日照

庭院以红陶瓦、米灰灰泥、深色木梁和灰绿植被为主。草地延伸到围栏外，行走范围沿用原有边界。池水采用低饱和灰绿色，水深仍由颜色模拟。

室内采用灰白墙、错缝木地板、亚麻窗帘和灰绿柜门。搁板及窗饰随墙面隐藏，保持宠物可见。洗澡区铺防滑砖，入口保留低门槛。日间采用中性日光，室内降低直射光强度。黄昏保留暖色变化。

验收时在同一设备切换内外场景，检查白墙与陶瓷是否偏黄、地板与柜门是否能分辨材质、树影是否贴地。对照薄荷墙、橡木地板、玫瑰沙发和床品的预览与装备颜色。

本次保留原有宠物造型和室内剖面视角。PID 末尾两张图由项目网格、材质与离线阴影计算生成，实际光照、色彩和帧率待 Creator 与真机验证。

## v0.14.0 花园住宅与异色瞳白猫

三张参考图分别用于确定白色栏杆和木露台、白墙木门和弧形陶瓦、长毛白猫的外形。保留庭院、池塘、原有入口和室内布局。白猫采用一金一蓝双眼、粉色耳鼻、胡须与连续曲线尾巴。

装扮页选择房屋或宠物商品时，镜头靠近当前模型，退出预览恢复全景。默认展示木门和无帽白猫，珊瑚雨棚、银灰毛色、围裙和贝雷帽按原有物品 ID 预览、穿戴及保存。

客户端运行时生成网格和纹理。docs/models 中的 garden-cottage.glb、white-cat.glb 是带嵌入纹理的静态模型，可用 npm run review:model 重新导出。猫的坐姿用于模型审阅，动作在 domain/WorldKernel.js 中维护。

图示为离线模型渲染。毛发使用几何毛簇，玻璃采用明暗纹理，仍呈风格化效果。Creator 实际色彩、动画接触与真机开销待验证。

## v0.15.0 客餐厅与室内平视模式

进屋后可在顶部切换平视与俯视。平视时拖动环顾，双指或滚轮调整视野，复位返回俯视。俯视隐藏天花板和吊灯，旋转时窗帘、电视和墙体同步避让。

按客厅参考图组织左侧壁挂电视和木柜、右侧转角沙发、中央茶几、窗边餐桌椅。搭配大幅黑框窗、褶帘、筒灯和三盏餐吊灯。布面坐垫、滚边、图案靠枕、胡桃木和拼接地板使用独立网格或纹理。

保留宠物床和各照顾点。洗澡区移到入口左侧，餐桌兼作室内工作台。家具碰撞和互动坐标同步更新，已有玩家物品 ID、账号和云存档沿用原协议。

平视与俯视图由项目网格和纹理离线生成。窗景为程序纹理，灯具使用发亮材质，未模拟真实窗外景深或室内全局光照。需在 Creator 和手机上复核亮度、材质、触控及帧率。

docs/models 内 living-full.glb 包含顶面和灯具，living-room.glb 用于俯视检查。sectional、coffee、media、dining 分别为沙发、茶几、电视柜组合和餐区的静态 GLB，嵌入 PNG 纹理并保留原场景坐标。npm run review:model 可重新导出。

## v0.16.0 白瓷猫耳双碗

庭院和室内共用猫耳白瓷双碗与浅木托架。正面为 Enjoy 字样，左碗盛三色颗粒猫粮，右碗为带鱼骨图案的浅色水面。鱼骨图案和水面高光用于模拟碗底可见的效果，尚未实现透明水体折射。

点击食盆触发进食，点击水碗触发饮水。触控区域重叠时按屏幕距离选择最近的碗。猫从碗后方接近，低头幅度分别适配食物和水位。木架位置纳入绕行区域。

docs/models 中的 cat-feeder.glb 包含双碗和托架，food-bowl.glb 与 water-bowl.glb 可独立查看。静态模型内嵌纹理，饮水反馈由游戏驱动。运行 npm run review:model 可重新导出。

下图为项目模型的离线渲染。Creator 预览和手机端仍需检查瓷釉反光、文字清晰度、触控手感及帧率。

![猫耳双碗近景](docs/prototypes/detail-feeder.png)

## v0.17.0 室内边界与图文操作栏

沿用首页 的五个入口。日记用翻开的书，互动用毛线球，吃饭用食盆，升级小店用工具，装扮用盆花。点击图标和下方文字执行同一操作。经营、进出屋、账号和改名移到顶部状态卡下方。

启动 npm start 后，在 Creator 打开 Main.scene 预览。默认 7456 预览页自动连接本机 8765 服务。查看[室内模型图](docs/prototypes/cocos-interior.png)和[操作栏](docs/prototypes/garden-dock.svg)。

## v0.18.0 全局图文按钮

互动面板使用三列两行的图文卡片，依次为跳跃、坐下、吃饭、洗澡、饮水、玩耍。食盆与毛线球沿用底栏图形。卡片内图标和文字共享点击区域。

顶部快捷操作、视角切换、经营、装扮分类与商品、账号、改名、分页和关闭统一使用左图右字。浅金色强调主要操作，绿色标明当前选择，灰色表示不可操作。按下时缩至 95%。

设计宽度 390，互动卡片高 84，间隔 8。紧凑按钮高 40，图标宽度随按钮变化。检查最窄的复位按钮、带价格的购买按钮和微信登录长文案。下图汇总多个面板的控件，实际游戏按当前面板显示。

![面板按钮原型](docs/prototypes/panel-buttons.png)

## 独立客户端 v0.19.0

客户端仅使用 Creator 工程。场景逻辑直接维护在 assets/scripts/domain/WorldKernel.js，渲染和操作栏由 presentation 维护。npm run sync:cocos 仅从本项目同步游戏规则与商品目录。服务根路径跳转到 /play/，缺少 web-mobile 发布产物时返回 503。
