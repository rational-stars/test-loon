// 签到接口监测：任何来源（手动点击 / 页面注入）的真实签到结果都在这里落地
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
    var text = $response.body;
    if (typeof text !== "string") text = String(text || "");
    var j = {};
    try { j = JSON.parse(text); } catch (e) {}

    var result = "";
    var msg = "";
    if (j.err_no === 0) {
      result = "success";
      msg = "签到成功，矿石 +" + ((j.data && j.data.incr_point) || 0);
    } else if (j.err_no === 15001) {
      result = "already";
      msg = "今日已签到";
    } else if (j.err_no) {
      result = "fail";
      msg = j.err_msg || ("接口返回 " + j.err_no);
    }

    if (result) {
      $persistentStore.write(beijingDate(), "jj_last_date");
      $persistentStore.write(result, "jj_last_result");
      $persistentStore.write(msg, "jj_last_msg");
      if (wantNotify() && result !== "already") {
        notifyOnce(
          "sign-" + beijingDate() + "-" + result,
          result === "success" ? "掘金签到成功" : "掘金签到未完成",
          result === "success" ? "矿石 +1" : "请打开签到页补签",
          msg,
          result === "success" ? "" : SIGN_URL
        );
      }
    }
  } catch (e) {
    console.log("[juejin] watch error: " + e);
  }

  $done({});
})();
