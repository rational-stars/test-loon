// 响应脚本：签到页自动补签 + 签到接口结果监测（合并原 inject.js 与 watch.js）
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

  function wantInject() {
    var v = argAt(1, true);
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

  function record(result, msg) {
    $persistentStore.write(beijingDate(), "jj_last_date");
    $persistentStore.write(result, "jj_last_result");
    $persistentStore.write(msg, "jj_last_msg");
    if (wantNotify() && result !== "already") {
      notifyOnce(
        "sign-" + beijingDate() + "-" + result,
        result === "success" ? "掘金签到成功" : "掘金签到未完成",
        result === "success" ? "矿石 +1" : "需打开掘金页面补签",
        msg,
        result === "success" ? "" : "https://juejin.cn/user/center/signin?from=sign_in_menu_bar"
      );
    }
  }

  var url = $request.url || "";
  console.log("[juejin] response matched: " + url.slice(0, 160));

  // 真实签到接口的返回：手动点击 / 页面注入都会经过这里
  if (/^https?:\/\/api\.juejin\.cn\/growth_api\/v1\/check_in/.test(url)) {
    console.log("[juejin] watch check_in response");
    try {
      var text = $response.body;
      if (typeof text !== "string") text = String(text || "");
      var j = {};
      try { j = JSON.parse(text); } catch (e) {}
      if (j.err_no === 0) record("success", "签到成功，矿石 +" + ((j.data && j.data.incr_point) || 0));
      else if (j.err_no === 15001) record("already", "今日已签到");
      else if (j.err_no) record("fail", j.err_msg || ("接口返回 " + j.err_no));
    } catch (e) {
      console.log("[juejin] watch error: " + e);
    }
    $done({});
    return;
  }

  if (!wantInject()) {
    $done({});
    return;
  }

  // 在掘金页面里借自己的 SDK 完成带签名的签到
  var injected = [
    "(function(){",
    "  var d = new Date(Date.now() + 8 * 3600 * 1000);",
    "  var day = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');",
    "  var flag = 'jj_loon_signin_' + day;",
    "  try { if (sessionStorage.getItem(flag)) return; sessionStorage.setItem(flag, '1'); } catch(e) {}",
    "  function report(result, msg) {",
    "    try {",
    "      fetch('https://api.juejin.cn/__loon_jj_report__?result=' + encodeURIComponent(result) + '&msg=' + encodeURIComponent(msg || ''), { method: 'GET', mode: 'no-cors' });",
    "    } catch(e) {}",
    "  }",
    "  function readJson(text) { try { return JSON.parse(text); } catch(e) { return {}; } }",
    "  function doCheckIn() {",
    "    fetch('https://api.juejin.cn/growth_api/v1/check_in?aid=2608&spider=0', {",
    "      method: 'POST',",
    "      credentials: 'include',",
    "      headers: { 'Content-Type': 'application/json' },",
    "      body: '{}'",
    "    }).then(function(r){ return r.text(); }).then(function(t){",
    "      var j = readJson(t);",
    "      if (j.err_no === 0) report('success', '签到成功，矿石 +' + ((j.data && j.data.incr_point) || 0));",
    "      else if (j.err_no === 15001) report('already', '今日已签到');",
    "      else report('fail', j.err_msg || ('接口返回 ' + JSON.stringify(j)));",
    "    }).catch(function(e){ report('fail', String(e)); });",
    "  }",
    "  fetch('https://api.juejin.cn/growth_api/v1/get_today_status?aid=2608&spider=0', { credentials: 'include' })",
    "    .then(function(r){ return r.text(); })",
    "    .then(function(t){",
    "      var j = readJson(t);",
    "      if (j.err_no === 0 && j.data === true) report('already', '今日已签到');",
    "      else doCheckIn();",
    "    })",
    "    .catch(function(){ doCheckIn(); });",
    "})();"
  ].join("\n");

  try {
    var body = $response.body;
    if (typeof body !== "string") body = String(body || "");
    if (!/<html|<!doctype/i.test(body) || body.indexOf("__loon_jj_report__") >= 0) {
      console.log("[juejin] skip inject: not html or already injected");
      $done({});
      return;
    }
    console.log("[juejin] injected into page: " + url.slice(0, 160));
    var tag = '<script data-jj-loon="1">\n' + injected + "\n</script>";
    var pos = body.toLowerCase().lastIndexOf("</body>");
    if (pos >= 0) body = body.slice(0, pos) + tag + body.slice(pos);
    else body = body + tag;
    $done({ body: body });
  } catch (e) {
    console.log("[juejin] inject error: " + e);
    $done({});
  }
})();
