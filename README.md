# 掘金签到 · Loon 插件

照 [周成芝签到插件](https://github.com/rational-stars/Loon-Plugin/tree/main/zhouchengzhi) 的模式实现：**打开掘金 App 签到页抓取一次请求环境 → 每天定时用同一套 App 请求环境签到并核验**。不做页面 JS 注入，不需要浏览器。

## 安装

插件订阅地址（手机 Loon → 插件 → 添加）：

```
https://raw.githubusercontent.com/rational-stars/test-loon/main/juejin.plugin?v=1
```

1. 启用插件脚本功能，保持 Loon 运行。
2. 在 Loon 中配置 MITM 证书，iOS 上安装并信任；插件只 MITM `api.juejin.cn`。
3. 打开掘金 App 任意页面（签到页最好），看到「已更新本机签到凭证」通知即初始化完成。
4. 之后每天 08:30 自动执行；也可以点「掘金定时签到」脚本条目手动运行验证。

## 原理

- **抓包**：`http-response` 命中 App 发出的 `get_today_status`（v1/v2 均可），把请求头模板（App UA、`x-secsdk-csrf-token`、Cookie 等）和查询参数保存到本机持久化存储。传输层字段（`host`/`content-length` 等）和时间戳签名（`a_bogus`）不保存，避免重放失效。
- **定时**：查当天状态 → 已签结束 → 未签则 POST `check_in` → 用业务码判定成功/重复/失败。请求头完全复用抓到的 App 模板。
- 凭证只保存在当前设备的 Loon 持久化存储，不上传。不打印原始 Cookie，只记录长度。

## 与之前版本的区别

旧版抓的是浏览器请求 + 浏览器 UA，签到接口把请求识别为 Web 客户端，`check_in` 强制要 `a_bogus`/`msToken` 动态签名，纯直连返回空 `{}`。新版抓 **App** 请求头模板并原样复用，绕开 Web 签名校验。

若仍失败，点「掘金定时签到」看脚本日志，会打印 GET/POST 的 URL、HTTP 状态和响应前 120 字，据此再适配。

## 免责声明

个人维护的非官方工具，与掘金、Loon 无隶属关系。请仅在本人账号使用并遵守平台协议。接口与风控规则可能变化，不保证持续有效；接口返回与状态查询双重核验，不会伪报成功。
