# 微信小游戏构建

在 cocos-client/build-configs/wechatgame.json 中填入实际 AppID，在 assets/resources/BackendConfig.json 配置 HTTPS 服务地址。用 Creator 3.8.8 构建 wechatgame，或在项目根目录运行 npm run build:minigame。将 cocos-client/build/wechatgame 导入微信开发者工具。

登录和云存档使用 /api/minigame 接口。AppSecret 仅由服务端读取。请在真机验证登录、触控、安全区和存档恢复。
