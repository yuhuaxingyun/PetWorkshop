# H5 v0.5 · 账号与云存档接口

API 与 H5 同源部署。开发默认 `http://127.0.0.1:8765`。`PUBLIC_ORIGIN` 必须与访问地址完全一致，不含结尾斜杠。

## 会话与请求约定

- 登录使用 `lp_session` Cookie，HttpOnly、SameSite=Strict、7 天绝对有效期；生产环境增加 Secure，必须经 HTTPS 访问。
- 密码使用独立随机盐与 scrypt（N=131072/r=8/p=1），不存明文。会话数据库只存随机令牌的 SHA-256 摘要。
- 所有 POST 使用 JSON 且必须携带匹配的 Origin。不开放跨域访问；不在 URL、localStorage 或 JSON 响应中传递会话令牌。
- 请求体最多 8 KiB。账号/IP 限流及口令计算并发限制已实现。
- 错误格式：`{"error":{"code":"REVISION_CONFLICT","message":"…"}}`。客户端按 code 处理，不解析内部异常。

## 账号接口

| 方法与路径                | 请求                            | 成功结果                                       |
| ------------------------- | ------------------------------- | ---------------------------------------------- |
| POST `/api/auth/register` | username, password              | 创建账号、服务端初始存档和会话；201            |
| POST `/api/auth/login`    | username, password              | 新会话、账号与最新存档；200                    |
| POST `/api/auth/logout`   | 空对象                          | 撤销当前会话并清 Cookie                        |
| GET `/api/session`        | Cookie                          | user、state、revision、serverTime、rules       |
| POST `/api/auth/password` | currentPassword, newPassword    | 修改密码、撤销所有旧会话，为当前设备创建新会话 |
| POST `/api/auth/delete`   | password, confirmation=`DELETE` | 删除账号，关联存档、命令与会话级联删除         |

账号：3—24 位 ASCII 字母、数字、下划线，不区分大小写。密码：10—128 个字符。本阶段不使用手机号/邮箱，不提供自动找回密码；公开运营前应完成渠道登录与找回方案。

## 存档与配置

| 方法与路径             | 说明                                                 |
| ---------------------- | ---------------------------------------------------- |
| GET `/api/config`      | 公共物品目录、订单配置、规则版本 `cloud-v1`          |
| GET `/api/save`        | 仅返回当前会话所属玩家的存档；不接受 userId 选择别人 |
| GET `/api/save/export` | 导出自己的进度副本，不包含密码、盐或会话             |
| POST `/api/commands`   | 提交受校验的业务命令                                 |

没有“上传整个存档”或“直接修改金币”的接口。客户端缓存和 JSON 备份不能覆盖云端资产。

## 命令协议

```json
{
  "requestId": "一次操作固定使用的UUID",
  "expectedRevision": 12,
  "type": "decor.apply",
  "payload": { "itemId": "roof_blue", "equip": true }
}
```

成功返回最新 state、revision、serverTime、updatedAt、effects、replayed 和 committedRevision。

同玩家相同 requestId 和相同请求内容只提交一次；重试返回当前最新存档，不返回过期快照。相同标识改用另一请求内容返回 `REQUEST_REUSED`。版本冲突返回 `REVISION_CONFLICT`；客户端读取最新存档，由用户重新发起意图，不自动覆盖。

| type                 | payload                             | 校验与作用                                               |
| -------------------- | ----------------------------------- | -------------------------------------------------------- |
| `pet.interact`       | kind: feed/play/jump/sit/bath/drink | 服务端日期、每日奖励与数值上限                           |
| `production.start`   | {}                                  | 单生产任务，服务器开始时间                               |
| `production.collect` | {}                                  | 满 45 秒才产出；每轮 3 面包；最多 8 小时；原子入库       |
| `production.stop`    | {}                                  | 放弃未领取产物并收工，不伪造完成奖励                     |
| `order.deliver`      | orderId                             | 当前订单、库存与原子发奖                                 |
| `decor.apply`        | itemId, equip                       | 固定价格、持有校验、扣费与同槽位装备；已拥有切换不扣款   |
| `pet.rename`         | name                                | 名称校验与更新                                           |
| `shop.upgrade`       | {}                                  | 价格与等级上限校验；当前只更新经营等级，配方解锁另期接入 |

云端生产只产生面包，不再同时产生基础销售金币；首日任务为单独限量奖励。交付订单产生金币。45 秒仍是验证节奏，不能视为最终商业数值。

## 同步状态

- 启动/登录读取服务端快照，之后可见页面每 20 秒刷新，切回前台也刷新。
- 写入等待确认时不在客户端直接增加金币或购买持有。
- 响应未知：保留带账号标识的待确认命令，使用原 requestId 重试。浏览器重启后可继续确认。
- 多端冲突：拉取新版本并提示重新操作。另一设备的数据不会被本地旧快照覆盖。
- 会话过期：冻结云端写入并要求登录。退出后读取原本地试玩进度；两个存档分开保存。

## 本次边界

已提供单节点 SQLite 持久化和可部署服务，但尚未部署托管云。多实例、分布式限流、数据库复制、自动备份调度、第三方账号、实名系统和支付需后续建设。HTTP 同源契约已在进程内测试，公网与移动真机另行验收。

新增动作的 careCounts 在服务端保存并按上海自然日重置，每种前 5 次增加亲密/心情，不发额外金币。缺失字段的旧存档在读取时迁移并增加 revision。

## 微信小游戏 API（v0.9.0）

小游戏前缀 /api/minigame，与 H5 Cookie 接口隔离。POST 仍要求 application/json、请求体限制与服务端经济校验。

| 方法 | 路径                      | 说明                                                             |
| ---- | ------------------------- | ---------------------------------------------------------------- |
| POST | /api/minigame/auth/wechat | 仅传 code，服务端换取身份；返回 token、expiresAt、user 与快照    |
| POST | /api/minigame/auth/login  | 供原密码账号接入的协议入口；本轮小游戏 UI 只提供微信登录         |
| GET  | /api/minigame/config      | 物品目录与规则                                                   |
| GET  | /api/minigame/session     | Bearer 会话与快照                                                |
| GET  | /api/minigame/save        | Bearer 会话读取存档                                              |
| POST | /api/minigame/commands    | requestId、expectedRevision、type、payload，与 H5 共用服务端规则 |
| POST | /api/minigame/auth/logout | 撤销 Bearer 会话                                                 |

小游戏接口不读取 Cookie，H5 接口不接受 Bearer。微信登录未配置返回 WECHAT_NOT_CONFIGURED，不使用伪造身份降级。详细流程见 WECHAT_MINIGAME.md。

## Cocos 原生 App 与编辑器预览（v0.10.0）

App 使用 /api/native 前缀，Bearer 会话；不会读取 H5 Cookie。支持 auth/register、auth/login、auth/logout、auth/password、auth/delete、session、save、save/export、commands、config。请求格式、价格、版本和幂等规则与原 H5 相同。

App 的密码登录定位原 users 账号，不创建另一份同名进度。密码轮换返回新 token，旧会话失效；token 不写入日志。App 不调用小游戏 wx.login，auth/wechat 对原生 App 前缀返回 404。

Cocos Web 继续使用原 /api 与 HttpOnly Cookie。WEB_CLIENT_ORIGINS 可配置明确的编辑器或 Web 源，支持受控 CORS 和预检；来源不在白名单仍拒绝写操作。生产环境白名单源必须 HTTPS，不使用通配符。

/play/ 仅提供 cocos-client/build/web-mobile 下的实际构建资源；/play 重定向到带尾斜线地址。不存在产物时返回 COCOS_BUILD_REQUIRED（503），不提供假的 Cocos 页面。资源路径和符号链接均限制在公开构建目录内。
