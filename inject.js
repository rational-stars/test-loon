// 签到页注入：让页面自己在真实上下文里调签到接口，由掘金 SDK 补齐动态签名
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

  function wantInject() {
    var v = argAt(0, true);
    if (typeof v === "string") return v !== "false" && v !== "0";
    return !!v;
  }

  if (!wantInject()) {
    $done({});
    return;
  }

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
    "      else report('fail', j.err_msg || ('接口返回 ' + j.err_no));",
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
      $done({});
      return;
    }

    var tag = '<script data-jj-loon="1">\n' + injected + "\n</script>";
    var pos = body.toLowerCase().lastIndexOf("</body>");
    if (pos >= 0) {
      body = body.slice(0, pos) + tag + body.slice(pos);
    } else {
      body = body + tag;
    }
    $done({ body: body });
  } catch (e) {
    console.log("[juejin] inject error: " + e);
    $done({});
  }
})();
