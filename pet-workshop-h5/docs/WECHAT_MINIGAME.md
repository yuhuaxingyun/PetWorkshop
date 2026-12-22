# 微信小游戏接入与验证

当前代码版本：v0.9.1。H5 入口保留，新增原生微信小游戏客户端。

## 1. 已完成与验证边界

已实现小游戏 `game.js`、竖屏配置、Canvas UI、WebGL 庭院和室内、点击移动、拖动旋转、双指缩放、进出房屋、六项互动、生产领取、订单、装扮实景预览与装备、改名、升级、日记、本地持久存档，以及微信登录和服务端云存档协议。

小游戏 UI 为 Canvas 绘制，不加载 H5 页面，不依赖 DOM 或 CSS。两个客户端共用 `courtyard3d.js` 的模型与行为；小游戏本地试玩与服务端共用 `shared/rules.js` 的玩法规则，物品目录来自 `server/catalog.json`。

本地试玩与微信云端进度独立。首次微信登录创建新的云端庭院，不上传本地金币。微信身份以服务端换取的 AppID + OpenID 为准，不接受客户端传入身份。现有 H5 密码账号不自动关联微信账号，本轮不提供账号合并界面。

已完成的自动化验证不等于微信实机验收。本轮未运行微信开发者工具，也未配置真实 AppID、AppSecret 与线上 HTTPS 服务；开发者工具导入、扫码预览、真实微信登录、iOS / Android 性能与发布仍需按下文完成。

小游戏暂未移植 H5 的密码管理、删除账号和存档文件导入导出界面；正式发行前需补齐平台内的账号服务入口。现有程序化模型继续作为开发基线，未替换为正式美术资源。

## 2. 本地构建

需要 Node.js 24+。在项目根目录执行：

```sh
npm run build:all
npm test
```

`npm run build` 生成 H5；`npm run build:minigame` 生成小游戏。修改 `minigame/src/` 后重新构建，不直接编辑 `minigame/runtime/` 与 `minigame/shared/`。

导入微信开发者工具时选择 **小游戏** 项目，项目目录选 `pet-workshop-h5/minigame`，不要选择根目录或 H5 的 `index.html`。

配置文件中的 `touristappid` 仅作为待配置标记；请在 `minigame/project.config.json` 填写自己创建的真实小游戏 AppID。测试号或游客模式的可用能力受工具限制，不用于真实登录或发布验收。

默认 `apiOrigin` 为空，可以先验证本地试玩。此时云端登录会提示配置服务地址，不会伪造登录成功。

## 3. 配置云端

编辑 `minigame/src/config.js`：

```js
module.exports = {
  apiOrigin: 'https://你的游戏服务域名',
  allowLocalHttp: false,
};
```

重新执行 `npm run build:minigame`，并在小游戏管理后台把服务域名加入 request 合法域名。

后端配置：

- `WX_APP_ID`：与小游戏客户端一致的 AppID。
- `WX_APP_SECRET`：仅保存在服务端环境变量或密钥管理服务，不写入客户端、文档交付包或日志。
- `PUBLIC_ORIGIN`：H5 使用的 HTTPS 源地址。
- `DATA_DIR`：可持久化的数据库目录。
- `NODE_ENV=production`：启用现有生产启动校验。
- 通过现有部署说明配置反向代理、TLS、持久磁盘和服务进程。

开发者工具本机联调可将 `allowLocalHttp` 临时设为 `true`，`apiOrigin` 设为 `http://127.0.0.1:8767`，并按工具要求调整仅本地调试的域名校验。提交与真机验收前必须恢复 HTTPS 配置和域名校验。

手机上的 `127.0.0.1` 指手机自身，无法访问电脑服务。真机测试使用可达的 HTTPS 服务，不把关闭域名校验当作上线配置。

后端代码发生变更后，要停止旧 `npm start` 进程再重新启动，否则旧进程不包含微信登录接口。静态 H5 页面刷新不会更新已经运行的 Node 服务。

## 4. 登录与存档协议

1. 玩家点击「云存档 → 微信登录」。
2. 客户端调用 `wx.login`，将短期 code 发送到 `POST /api/minigame/auth/wechat`。
3. 服务端向微信 `jscode2session` 换取身份，查找或创建微信账号，返回自有会话 token 和服务端快照；不向客户端返回 AppSecret 或 session_key。
4. 后续请求携带 `Authorization: Bearer <token>`，访问 `/api/minigame/save` 与 `/api/minigame/commands`。
5. 小游戏接口不读取浏览器 Cookie；H5 继续使用 HttpOnly Cookie 与原有来源校验，不接受小游戏 Bearer 作为 H5 登录凭证。
6. 每次操作先将 requestId、expectedRevision、type、payload 写入平台存储，再发送请求。超时不补发新 requestId，不在本地发奖。
7. 未确认操作跨重启保留；恢复网络后使用原 requestId 重试。版本冲突时读回最新快照，由玩家重新操作。登录过期时用微信重新连接，保留同一账号的未确认操作。
8. 云端断网时保留只读缓存，暂停经济操作；不会自动切回本地试玩。退出云端后，独立的本地试玩进度仍在。

微信身份映射表使用附加建表方式迁移，保留已有 `users`、`games`、`sessions` 和玩家进度。请继续按原部署说明做数据库备份。

## 5. 交互和画面

- 单指轻点：按钮、生活设施、房门或地面移动。
- 单指拖动场景：旋转镜头。
- 双指开合：缩放镜头；开始双指手势时取消原单指点击，防止误走。
- UI 面板区域拦截触摸，不穿透到场景。
- 顶部避让安全区及微信胶囊，底部避让系统手势区域。
- 页面进入后台时暂停角色模拟与绘制；前台恢复时刷新尺寸和云端快照。
- 装扮在实际 3D 场景预览，取消 / 关闭抽屉恢复；未购买不会写入装备。需要室内或庭院时，宠物先通过房门前往对应区域。

## 6. 逐项验证表

| 检查项                         | 自动化覆盖                        | 仍需人工验证                         |
| ------------------------------ | --------------------------------- | ------------------------------------ |
| 无 DOM 启动、UI 合成、按钮触摸 | 是，wx / WebGL 桩环境执行构建入口 | 开发者工具与真实微信渲染             |
| 点击、拖动、双指、取消触摸     | 是                                | 多机型触控手感、手势冲突             |
| 房门动线、生活动作、工作恢复   | 是，共享场景测试                  | 手机屏幕遮挡与动画观感               |
| 生产、订单、装扮、进度重启     | 是                                | 扫码预览实际存储生命周期             |
| 微信登录、身份隔离             | 是，模拟服务端 code 换取          | 真实 AppID、code 和后台域名配置      |
| 丢包、幂等、冲突、过期重连     | 是                                | 真机切网、杀进程、后台恢复           |
| 安全区、胶囊、小屏适配         | 布局与尺寸变更代码已接入          | 刘海屏、全面屏、微信字体与横竖屏行为 |
| 资源体积、FPS、内存、温度      | 仅检查当前构建内容与体积          | iOS / Android 代表机型实测           |
| 正式美术与发行材料             | 未完成                            | 按 UI 美术文档和 PID 后续制作验收    |

不把自动化通过表述为已完成微信审核或已可上线。

## 7. 官方接口参考

- [微信小游戏 API 类型定义（微信官方仓库）](https://github.com/wechat-miniprogram/minigame-api-typings)
- [wx.createCanvas](https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html)
- [requestAnimationFrame](https://developers.weixin.qq.com/minigame/dev/api/render/frame/requestAnimationFrame.html)
- [wx.request](https://developers.weixin.qq.com/minigame/dev/api/network/request/wx.request.html)
- [wx.login](https://developers.weixin.qq.com/minigame/dev/api/open-api/login/wx.login.html)

本轮依据官方类型定义核对画布、全局帧循环、触摸事件、窗口信息与键盘接口；微信文档网页在当前检索环境不可直接打开，平台发布配置以实际开发者工具与后台显示为准。
