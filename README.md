# 掘金签到 · Loon 插件

照 [周成芝签到插件](https://github.com/rational-stars/Loon-Plugin/tree/main/zhouchengzhi) 的模式实现：**正常使用掘金 App 抓取一次请求环境 → 每天定时用同一套 App 请求环境签到并核验**。不做页面注入，不用浏览器，也不依赖签到页（进签到页 App 会自动签到）。

## 安装

插件订阅地址（手机 Loon → 插件 → 添加）：

```
https://raw.githubusercontent.com/rational-stars/test-loon/main/juejin.plugin?v=2
```

1. 启用插件脚本功能，保持 Loon 运行。
2. 在 Loon 中配置 MITM 证书，iOS 上安装并信任；插件只 MITM `api.juejin.cn`。
3. 正常使用掘金 App——刷首页、看文章、看消息都行，任意带登录态的 `api.juejin.cn` 请求都会抓到凭证。看到「已更新本机签到凭证」通知即初始化完成。**不需要打开签到页**。
4. 之后每天 08:30 自动执行；也可以点「掘金定时签到」脚本条目手动运行验证。

## 原理

- **抓包**：`http-request` 命中 App 的任意 `api.juejin.cn` 请求，只要带登录 Cookie 就保存请求头模板（App UA、`x-secsdk-csrf-token` 等）到本机。传输层字段（`host`/`content-length` 等）不保存；查询参数不复用（各接口签名独立），签到 URL 独立构造。
- **定时**：查当天状态 → 已签结束 → 未签则 POST `check_in` → 用业务码判定成功/重复/失败。请求头完全复用抓到的 App 模板。
- 凭证只保存在当前设备的 Loon 持久化存储，不上传。不打印原始 Cookie，只记录 uid 和长度。

## 与之前版本的区别

- 旧版抓浏览器请求 + 浏览器 UA，`check_in` 被识别为 Web 客户端，强制要 `a_bogus`/`msToken` 动态签名，纯直连返回空 `{}`。
- 上一版改为抓 App 请求头，但仍绑定 `get_today_status`（签到页才请求）——进签到页 App 就自动签到，等于没用。
- 当前版从 App **任意日常流量**抓凭证，与签到页彻底解耦。

若仍失败，点「掘金定时签到」看脚本日志，会打印 GET/POST 的 URL、HTTP 状态和响应前 120 字，据此再适配。

## 免责声明

个人维护的非官方工具，与掘金、Loon 无隶属关系。请仅在本人账号使用并遵守平台协议。接口与风控规则可能变化，不保证持续有效；接口返回与状态查询双重核验，不会伪报成功。
