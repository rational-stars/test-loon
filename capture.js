// 掘金凭证捕获：从经过 Loon 的掘金流量里自动提取 Cookie / UA 并持久化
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

  // 只比较登录态相关的 Cookie，避免 msToken 等高频变动字段造成重复通知
  function authKey(cookie) {
    var names = ["sessionid", "sessionid_ss", "sid_guard", "sid_tt", "sid_tt_ss", "uid", "uid_tt"];
    var parts = [];
    for (var i = 0; i < names.length; i++) {
      var re = new RegExp("(?:^|;\\s*)" + names[i] + "=([^;]+)");
      var m = cookie.match(re);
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

  try {
    var cookie = pickHeader($request.headers, "cookie");
    var ua = pickHeader($request.headers, "user-agent");

    if (cookie && isAuthCookie(cookie)) {
      var key = authKey(cookie);
      var oldKey = $persistentStore.read("jj_auth_key") || "";
      var oldCookie = $persistentStore.read("jj_cookie") || "";
      var first = !oldCookie;
      var changed = first || key !== oldKey;

      // 完整 Cookie 每次都刷新，保证 msToken 等辅助字段尽量新
      $persistentStore.write(cookie, "jj_cookie");
      if (ua) $persistentStore.write(ua, "jj_ua");

      var uid = extractUid(cookie, $request.url);
      if (uid) $persistentStore.write(uid, "jj_uid");

      if (changed) {
        $persistentStore.write(key, "jj_auth_key");
        if (wantNotify()) {
          $notification.post(
            "掘金凭证已" + (first ? "获取" : "更新"),
            first ? "以后无需手动填写 Cookie" : "登录态已自动续期",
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
