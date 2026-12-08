// 请求脚本：自动捕获掘金凭证 + 接收签到页回传（合并原 capture.js 与 report.js）
(function () {
  function pickHeader(headers, name) {
    if (!headers) return "";
    var target = name.toLowerCase();
    for (var k in headers) {
      if (k.toLowerCase() === target) return headers[k] || "";
    }
    return "";
  }

  function argAt(index, fallback) {
    var a = $argument;
    if (a == null) return fallback;
    if (Array.isArray(a)) return a.length > index ? a[index] : fallback;
    if (typeof a === "object") {
      var keys = Object.keys(a);
      return keys.length > index ? a[keys[index]] : fallback;
    }
    return fallback;
  }

  function wantNotify() {
    var v = argAt(0, true);
    if (typeof v === "string") return v !== "false" && v !== "0";
    return !!v;
  }

  function queryValue(url, key) {
    var re = new RegExp("[?&]" + key + "=([^&]*)");
    var m = (url || "").match(re);
    if (!m) return "";
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (e) { return m[1]; }
  }

  function beijingDate() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function notifyOnce(key, title, subtitle, content, openUrl) {
    var now = Date.now();
    var lastKey = $persistentStore.read("jj_notify_key") || "";
    var lastTs = parseInt($persistentStore.read("jj_notify_ts") || "0", 10) || 0;
    if (lastKey === key && now - lastTs < 180000) return;
    $persistentStore.write(key, "jj_notify_key");
    $persistentStore.write(String(now), "jj_notify_ts");
    var attach = openUrl ? { openUrl: openUrl } : undefined;
    $notification.post(title, subtitle, content, attach);
  }

  // 只比较登录态相关 Cookie，避免 msToken 等高频变动字段造成重复通知
  function authKey(cookie) {
    var names = ["sessionid", "sessionid_ss", "sid_guard", "sid_tt", "sid_tt_ss", "uid", "uid_tt"];
    var parts = [];
    for (var i = 0; i < names.length; i++) {
      var m = cookie.match(new RegExp("(?:^|;\\s*)" + names[i] + "=([^;]+)"));
      if (m) parts.push(names[i] + "=" + m[1]);
    }
    return parts.join(";");
  }

  function isAuthCookie(cookie) {
    return /(?:^|;\s*)(sessionid|sessionid_ss|sid_guard)=([^;]+)/.test(cookie);
  }

  function extractUid(cookie, url) {
    var m = cookie.match(/(?:^|;\s*)uid=(\d+)/);
    if (m) return m[1];
    m = (url || "").match(/[?&]uid=(\d+)/);
    return m ? m[1] : "";
  }

  var url = $request.url || "";
  console.log("[juejin] request matched: " + url.slice(0, 160));
  var SIGN_URL = "https://juejin.cn/user/center/signin?from=sign_in_menu_bar";

  // 页面注入脚本的回传：拦截假请求并落地结果
  if (url.indexOf("__loon_jj_report__") >= 0) {
    try {
      var result = queryValue(url, "result");
      var msg = queryValue(url, "msg");
      if (result) {
        $persistentStore.write(beijingDate(), "jj_last_date");
        $persistentStore.write(result, "jj_last_result");
        $persistentStore.write(msg, "jj_last_msg");
        if (wantNotify() && result !== "already") {
          notifyOnce(
            "sign-" + beijingDate() + "-" + result,
            result === "success" ? "掘金签到成功" : "掘金签到未完成",
            result === "success" ? "矿石 +1" : "需打开掘金页面补签",
            msg,
            result === "success" ? "" : SIGN_URL
          );
        }
      }
    } catch (e) {
      console.log("[juejin] report error: " + e);
    }
    $done({
      response: {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
        body: '{"err_no":0,"data":{}}'
      }
    });
    return;
  }

  // 常规请求：捕获凭证
  try {
    var cookie = pickHeader($request.headers, "cookie");
    var ua = pickHeader($request.headers, "user-agent");
    if (cookie && isAuthCookie(cookie)) {
      var key = authKey(cookie);
      var oldCookie = $persistentStore.read("jj_cookie") || "";
      var first = !oldCookie;
      var changed = first || key !== ($persistentStore.read("jj_auth_key") || "");

      // 完整 Cookie 每次都刷新，保证 msToken 等辅助字段尽量新
      $persistentStore.write(cookie, "jj_cookie");
      if (ua) $persistentStore.write(ua, "jj_ua");
      var uid = extractUid(cookie, url);
      if (uid) $persistentStore.write(uid, "jj_uid");

      if (changed) {
        $persistentStore.write(key, "jj_auth_key");
        if (wantNotify()) {
          $notification.post(
            "掘金凭证已" + (first ? "获取" : "更新"),
            "uid=" + (uid || "?") + " sid=" + ((cookie.match(/(?:^|;\s*)sessionid=([^;]+)/) || [])[1] || "").slice(0, 6) + "...",
            "签到任务将使用最新凭证"
          );
        }
      }
    }
  } catch (e) {
    console.log("[juejin] capture error: " + e);
  }

  $done({});
})();
