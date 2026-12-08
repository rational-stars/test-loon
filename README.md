# 掘金自动签到 Loon 插件

## 文件

- `JuejinSign.plugin` — 插件配置（定义参数、脚本触发条件、MITM 域名）
- `capture.js` — 从掘金流量自动获取/更新 Cookie 与 UA
- `report.js` — 接收签到页回传并拦截该假请求
- `inject.js` — 向签到页注入脚本，借页面 SDK 完成带签名的签到
- `watch.js` — 监测真实签到接口的返回结果
- `cron.js` — 定时签到；同时作为「立即签到」手动入口

## 安装（手机直接用远程脚本）

1. Loon → 配置 → 插件 → 添加，URL 填：
   `https://raw.githubusercontent.com/rational-stars/test-loon/main/JuejinSign.plugin`
2. 启用插件的 MITM；若尚未安装 Loon 的 MITM 证书，先安装并信任。
3. 开启 Loon，用浏览器或 App 登录掘金，随便打开几个页面。收到「掘金凭证已获取」通知即表示凭证捕获成功。
4. 在插件参数里可调整签到时间（默认每天 08:30，5 段 cron）、是否通知、是否启用页面辅助签到。

脚本已托管在同仓库，插件里的 `script-path` 指向 `raw.githubusercontent.com`，无需单独导入 JS 文件。若要改成自己的托管地址，全局替换 `https://raw.githubusercontent.com/rational-stars/test-loon/main/` 即可。

## 工作方式

- **凭证**：`capture.js` 只比较登录态相关 Cookie（`sessionid` / `sid_guard` 等），`msToken` 等高频字段变动不会误报；登录态变化自动覆盖本地存储。
- **定时签到**：`cron.js` 用保存的凭证先查今日状态，未签到则提交签到。
- **签名风控**：掘金签到接口有动态签名，纯脚本直连可能返回空 body。此时插件会提示打开掘金；你打开 `https://juejin.cn` 首页或签到页的瞬间，`inject.js` 会让页面自己发请求，签名由掘金 SDK 补齐，结果通过 `report.js` 回传，**不需要点签到按钮**。每天只会尝试一次（sessionStorage 去重）。

因此「立即签到」显示「签名风控 / 接口返回为空」是正常的：凭证有效、状态查询正常，只是直连 POST 被签名拦了。打开一次掘金页面即完成当天签到；手动签到后插件也能识别为「今日已签到」。
- **手动触发**：插件里「掘金立即签到」是 generic 脚本，可在 Loon 中手动点击执行。

## 注意

- cookie 有效期约 30 天；失效后重新登录掘金，插件会自动更新，无需改配置。
- 掘金页面若设置严格 CSP，内联注入脚本可能被拦截；此时手动点一次签到按钮，`watch.js` 仍能记录结果并通知。
- 自动化签到可能违反平台条款，请自行评估使用风险。
