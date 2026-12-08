// 定时签到：读取已捕获的凭证，先查今日状态，再尝试签到；被风控时提示打开掘金页面补签
(function () {
  var SIGN_URL = "https://juejin.cn/user/center/signin?from=sign_in_menu_bar";
  var UA_FALLBACK = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
  var finished = false;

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

  var NOTIFY = wantNotify();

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

  function parseJson(text) {
    try { return JSON.parse(text || ""); } catch (e) { return null; }
  }

  // 当前凭证指纹：用来确认是不是新账号的 Cookie
  function credInfo() {
    var c = $persistentStore.read("jj_cookie") || "";
    var uid = $persistentStore.read("jj_uid") || "";
    var m = c.match(/(?:^|;\s*)(?:sessionid|sessionid_ss)=([^;]+)/);
    var sid = m ? m[1].slice(0, 6) + "..." : "无";
    return "uid=" + (uid || "?") + " sid=" + sid + " cookie长度=" + c.length;
  }

  function snippet(text) {
    var s = String(text || "").replace(/\s+/g, " ").slice(0, 120);
    return s || "(空)";
  }

  function finish(result, msg, notify) {
    if (finished) return;
    finished = true;
    $persistentStore.write(beijingDate(), "jj_last_date");
    $persistentStore.write(result, "jj_last_result");
    $persistentStore.write(msg, "jj_last_msg");
    console.log("[juejin] " + result + ": " + msg);
    if (NOTIFY && notify !== false && result !== "already") {
      notifyOnce(
        "sign-" + beijingDate() + "-" + result,
        result === "success" ? "掘金签到成功" : "掘金签到未完成",
        result === "success" ? "矿石已到账" : "需打开掘金页面补签",
        msg,
        result === "success" ? "" : SIGN_URL
      );
    }
    $done();
  }

  function withAuthHeaders(extra) {
    var h = {
      "Cookie": $persistentStore.read("jj_cookie") || "",
      "User-Agent": $persistentStore.read("jj_ua") || UA_FALLBACK,
      "Referer": SIGN_URL,
      "Accept": "application/json, text/plain, */*"
    };
    if (extra) {
      for (var k in extra) h[k] = extra[k];
    }
    return h;
  }

  var cookie = $persistentStore.read("jj_cookie") || "";
  if (!cookie || !/(?:^|;\s*)(sessionid|sessionid_ss|sid_guard)=([^;]+)/.test(cookie)) {
    finish("no_credential", "尚未捕获登录凭证：请开启 Loon 后登录掘金并打开掘金页面", true);
    return;
  }

  $httpClient.get({
    url: "https://api.juejin.cn/growth_api/v1/get_today_status?aid=2608&spider=0",
    headers: withAuthHeaders(null),
    timeout: 15000,
    "auto-cookie": false
  }, function (err, res, data) {
    if (finished) return;
    var status = parseJson(data);
    console.log("[juejin] GET status=" + (res && res.status) + " body=" + snippet(data) + " | " + credInfo());

    if (status && status.err_no === 0 && status.data === true) {
      finish("already", "今日已签到", false);
      return;
    }

    if (status && (status.err_no === 403 || status.err_no === 401 || /登录|失效|未登录/.test(status.err_msg || ""))) {
      $persistentStore.write(undefined, "jj_cookie");
      $persistentStore.write(undefined, "jj_auth_key");
      finish("expired", "凭证已失效，请重新登录掘金以自动更新", true);
      return;
    }

    $httpClient.post({
      url: "https://api.juejin.cn/growth_api/v1/check_in?aid=2608&spider=0",
      headers: withAuthHeaders({ "Content-Type": "application/json" }),
      body: "{}",
      timeout: 15000,
      "auto-cookie": false
    }, function (postErr, postRes, postData) {
      if (finished) return;
      var text = postData || "";
      console.log("[juejin] POST status=" + (postRes && postRes.status) + " body=" + snippet(text));
      var j = parseJson(text);

      if (postErr || !text.trim() || !j || j.err_no === undefined) {
        finish("blocked", "接口返回 " + snippet(text) + "（无 err_no，签名风控）：HTTP " + (postRes && postRes.status) + "；当前凭证 " + credInfo() + "；打开掘金首页或签到页可自动补签", true);
        return;
      }
      if (j.err_no === 0) {
        finish("success", "签到成功，矿石 +" + ((j.data && j.data.incr_point) || 0), true);
      } else if (j.err_no === 15001) {
        finish("already", "今日已签到", false);
      } else {
        finish("fail", (j.err_msg || ("接口返回 " + j.err_no)) + "；当前凭证 " + credInfo(), true);
      }
    });
  });
})();
