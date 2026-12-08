// 接收签到页注入脚本的回传，落地结果并拦截这个假请求
(function () {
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
    try {
      return decodeURIComponent(m[1].replace(/\+/g, " "));
    } catch (e) {
      return m[1];
    }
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

  var SIGN_URL = "https://juejin.cn/user/center/signin?from=sign_in_menu_bar";

  try {
    var result = queryValue($request.url, "result");
    var msg = queryValue($request.url, "msg");
    if (result) {
      $persistentStore.write(beijingDate(), "jj_last_date");
      $persistentStore.write(result, "jj_last_result");
      $persistentStore.write(msg, "jj_last_msg");

      if (wantNotify() && result !== "already") {
        var title = result === "success" ? "掘金签到成功" : "掘金签到未完成";
        notifyOnce("sign-" + beijingDate() + "-" + result, title, result === "success" ? "矿石 +1" : "需要手动补签", msg, result === "success" ? "" : SIGN_URL);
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
})();
