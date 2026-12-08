// 掘金签到 Loon 插件：从 App 任意日常流量抓取请求环境；定时复用该环境签到。
// 不依赖签到页（进签到页 App 会自动签到），凭证只存本机、不上传、不打印原始 Cookie。
const settings = {
  baseUrl: "https://api.juejin.cn/growth_api/v1/",
  signQuery: "?aid=2608&spider=0",
  profileKey: "juejin.profile.v1",
  title: "掘金签到",
  timeout: 10000,
};

// 传输层字段不复用；时间戳签名由各接口现算，重放必失效。
const SKIP_HEADERS = [
  "host", "content-length", "accept-encoding", "connection", "cookie",
  "content-type", "accept-charset", "transfer-encoding", "upgrade-insecure-requests",
];

let ended = false;

// 有 $request.url = 抓包分支；否则 = 定时分支。与周成芝插件同一套分流。
if (typeof $request !== "undefined" && $request && $request.url) {
  try {
    capture($request);
  } catch (e) {
    log("凭证采集异常：" + (e && e.message ? e.message : e));
  } finally {
    $done({}); // 不修改、不中断 App 请求。
  }
} else {
  try {
    signIn();
  } catch (e) {
    finish("执行异常：" + (e && e.message ? e.message : e));
  }
}

function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function parseJson(text) {
  if (isObject(text)) return text;
  try { return JSON.parse(text || ""); } catch (e) { return null; }
}

function snippet(text) {
  return String(text || "").replace(/\s+/g, " ").slice(0, 120) || "(空)";
}

function log(msg) {
  try { console.log("[" + settings.title + "] " + msg); } catch (e) { /* ignore */ }
}

function notify(message) {
  try { $notification.post(settings.title, "", message); }
  catch (e) { log(message); }
}

function finish(message) {
  if (ended) return;
  ended = true;
  log(message);
  notify(message);
  $done();
}

function hasLogin(cookie) {
  return /(?:^|;\s*)(sessionid|sessionid_ss|sid_guard|sid_tt)=/i.test(cookie || "");
}

function uidFromCookie(cookie) {
  const m = String(cookie || "").match(/(?:^|;\s*)uid=([^;]+)/i);
  return m ? m[1] : "";
}

function normalizeHeaders(headers) {
  const out = {};
  Object.keys(headers || {}).forEach(function (k) {
    if (typeof headers[k] === "string") out[k.toLowerCase()] = headers[k];
  });
  return out;
}

function pickHeaders(headers) {
  const out = {};
  Object.keys(headers || {}).forEach(function (k) {
    if (SKIP_HEADERS.indexOf(k) >= 0) return;
    out[k] = headers[k];
  });
  return out;
}

// 从 App 任意 api.juejin.cn 请求抓 Cookie + 请求头模板；不挑接口、不看响应体。
function capture(request) {
  const url = String(request.url || "");
  if (!/^https?:\/\/api\.juejin\.cn(?:[/?]|$)/.test(url)) return;

  const headers = normalizeHeaders(request.headers);
  const cookie = headers.cookie || "";
  if (!hasLogin(cookie)) return;

  const profile = {
    version: 1,
    cookie: cookie,
    headers: pickHeaders(headers),
    uid: uidFromCookie(cookie),
    updatedAt: new Date().toISOString(),
  };

  const previous = parseJson($persistentStore.read(settings.profileKey));
  const oldCookie = previous && previous.cookie;
  const changed = !previous || oldCookie !== cookie ||
    JSON.stringify(previous.headers) !== JSON.stringify(profile.headers);

  if (!$persistentStore.write(JSON.stringify(profile), settings.profileKey)) {
    log("持久化失败，请检查 Loon 本地存储");
    return;
  }
  if (changed) {
    notify("已更新本机签到凭证（正常使用掘金 App 即可，无需打开签到页）");
  }
  log("凭证已保存：uid=" + (profile.uid || "?") + " cookie长度=" + cookie.length +
    " headers=" + Object.keys(profile.headers).join(","));
}

function loadProfile() {
  const p = parseJson($persistentStore.read(settings.profileKey));
  if (!p || p.version !== 1 || !p.cookie || !hasLogin(p.cookie)) return null;
  return p;
}

function signIn() {
  const profile = loadProfile();
  if (!profile) {
    finish("缺少凭证：正常使用掘金 App 即可自动获取，无需打开签到页");
    return;
  }
  call(profile, "get_today_status", "GET", function (error, payload, status, raw) {
    if (error) { finish(error + "（HTTP " + status + "，" + snippet(raw) + "）"); return; }
    if (payload.err_no === 403 || payload.err_no === 401 || /登录|失效|未登录/.test(payload.err_msg || "")) {
      $persistentStore.write(undefined, settings.profileKey);
      finish("凭证已失效，请重新登录掘金 App");
      return;
    }
    if (payload.err_no !== 0) {
      finish("状态查询失败：" + (payload.err_msg || payload.err_no));
      return;
    }
    if (payload.data === true) {
      finish("今日已签到");
      return;
    }
    call(profile, "check_in", "POST", function (e2, p2, s2, raw2) {
      if (e2) { finish(e2 + "（HTTP " + s2 + "，" + snippet(raw2) + "）"); return; }
      if (p2.err_no === 0) {
        finish("签到成功，矿石 +" + ((p2.data && p2.data.incr_point) || 0));
        return;
      }
      if (p2.err_no === 15001 || /已签|重复/.test(p2.err_msg || "")) {
        finish("今日已签到（重复签到码 " + p2.err_no + "）");
        return;
      }
      finish("签到失败：" + (p2.err_msg || p2.err_no) + "；响应 " + snippet(raw2) +
        "。请把「掘金定时签到」的脚本日志发我，便于适配。");
    });
  });
}

function call(profile, api, method, callback) {
  const headers = Object.assign({}, profile.headers || {});
  headers["Cookie"] = profile.cookie;
  if (method === "POST") headers["Content-Type"] = "application/json";
  const url = settings.baseUrl + api + settings.signQuery;
  const options = {
    url: url,
    headers: headers,
    timeout: settings.timeout,
    "auto-cookie": false,
    "auto-redirect": false,
  };
  if (method === "POST") options.body = "{}";

  log(method + " " + url);
  const fn = method === "POST" ? $httpClient.post : $httpClient.get;
  try {
    fn(options, function (error, response, data) {
      if (ended) return;
      if (error || !response) {
        callback("网络请求失败" + (error ? "：" + error : ""));
        return;
      }
      const status = Number(response.status);
      const payload = parseJson(data);
      if (!payload) {
        callback("响应非 JSON", status, String(data || ""));
        return;
      }
      callback(null, payload, status, String(data || ""));
    });
  } catch (e) {
    callback("Loon 请求异常：" + (e && e.message ? e.message : e));
  }
}
