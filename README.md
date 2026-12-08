# 掘金自动签到 Loon 插件

## 文件

- `JuejinSign.plugin` — 插件配置（4 条脚本触发项、参数、MITM 域名）
- `request.js` — 自动捕获/更新 Cookie，并接收页面回传
- `response.js` — 页面自动补签 + 签到接口结果监测
- `cron.js` — 定时签到；同时作为「立即签到」手动入口

## 安装（手机直接用远程脚本）

1. Loon → 配置 → 插件 → 添加，URL 填：
   `https://raw.githubusercontent.com/rational-stars/test-loon/main/JuejinSign.plugin`
2. 启用插件的 MITM；若尚未安装 Loon 的 MITM 证书，先安装并信任。
3. 开启 Loon，用浏览器或 App 登录掘金，随便打开几个页面。收到「掘金凭证已获取」通知即表示凭证捕获成功，通知里会带 uid 和 sessionid 前 6 位，可确认是不是新账号。
4. 在插件参数里可调整签到时间（默认每天 08:30，5 段 cron）、是否通知、是否启用页面辅助签到。

脚本已托管在同仓库，插件里的 `script-path` 指向 `raw.githubusercontent.com`，无需单独导入 JS 文件。若要改成自己的托管地址，全局替换 `https://raw.githubusercontent.com/rational-stars/test-loon/main/` 即可。

## 工作方式

- **凭证**：`request.js` 只比较登录态相关 Cookie（`sessionid` / `sid_guard` 等），`msToken` 等高频字段变动不会误报；登录态变化自动覆盖本地存储。
- **定时签到**：`cron.js` 用保存的凭证先查今日状态，未签到则提交签到。
- **不依赖动态签名的直连**：点「掘金立即签到」或等到 cron 触发时，脚本直接用 Cookie 调 `get_today_status` 和 `check_in`。若接口返回非 JSON（风控页/登录页），日志和通知会显示 HTTP 状态码、返回内容前 120 字、以及当前凭证的 uid / sessionid 前缀，便于定位是账号没切过去还是被风控。
- **页面辅助签到（可选）**：若直连被拦，打开掘金首页或签到页时，`response.js` 会让页面自己发请求，签名由掘金 SDK 补齐，结果经 `request.js` 回传，**不需要点签到按钮**。每天只尝试一次（sessionStorage 去重）。把插件参数「页面辅助签到」关掉，即可只测直连、完全不依赖动态签名。
- **手动触发**：插件里「掘金立即签到」是 generic 脚本，点开后可看到脚本日志。

## 排查

换账号后如果没签到成功：

1. 先确认凭证是否切过去：重新登录掘金并打开页面，看「掘金凭证已更新」通知里的 uid / sid 前缀是不是新账号。
2. 点「掘金立即签到」，把脚本日志里 `GET` / `POST` 的 status 和 body 截图出来。非 JSON 通常是风控页或登录页，能据此判断下一步。
3. 若直连始终被拦，保持「页面辅助签到」开启，打开一次掘金首页完成当天签到；手动点签到按钮也能被 `response.js` 识别为「今日已签到」。

## 注意

- cookie 有效期约 30 天；失效后重新登录掘金，插件会自动更新。
- 自动化签到可能违反平台条款，请自行评估使用风险。
