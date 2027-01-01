/* ================================================================
   泰文學習網站 service worker（手寫，冇用任何函式庫／build 工具）
   ----------------------------------------------------------------
   做咩：第一次開完網站之後，冇網絡都開得到、學得到、搜尋到
   （朗讀用裝置本身語音，本來就唔使網絡）。

   快取策略（按檔案類型分，唔好一刀切）：
   - index.html、assets/style.css、assets/js/*.js 同
     assets/data/*.json：network-first（有網永遠攞最新，平日
     加詞加句即刻見到，唔會俾快取食住舊內容；樣式同程式同
     index 一齊攞最新，唔會新骨架配舊程式），網絡失敗先用
     快取嗰份（離線開站靠佢）。
   - manifest 同 icon：cache-first（好少改，改咗跟下面版本號
     換新快取），背景順手更新一份。
   - 安裝嗰陣逐個檔案預載入快取（唔用 cache.addAll 一次過）：
     邊個檔案載唔到（例如 icon 未上傳去主機）就跳過嗰個，
     唔好成個安裝失敗。之後正常使用載到嘅檔案會補入快取。

   更新點行（唔會卡舊版、唔會學學吓突然 reload）：
   - 改咗呢份 sw.js 先要加 SW_VERSION（改內容／資料唔使，
     network-first 已經即刻攞到新版）。
   - 新版 worker 安裝好會等住，網站出「有新版，撳一下更新」
     提示，用戶撳更新先至啟用新版兼 reload；撳稍後就繼續用
     而家呢版，下次開站再提。
   - 啟用新版嗰陣刪走舊快取。學習進度／收藏存喺 localStorage，
     同快取完全分開，更新永遠唔會清走進度。
   - 冇 push notification，永遠唔會主動彈訊息俾用戶。
   ================================================================ */
"use strict";

var SW_VERSION = "2027-01-02-1"; /* 2027-01-02 發音檢查 update check：asr-manifest network-only，唔入預載／快取；模型 Cache 獨立，更新唔清 */
var CACHE_NAME = "thai-learning-" + SW_VERSION;

/* 預載清單：app 本體＋全部內容資料，離線搜尋同各專區都要用。
   路徑全部相對呢份 sw.js 所在位置（網站根目錄）。 */
var PRECACHE = [
  "./",
  "index.html",
  "assets/style.css",
  "assets/js/store.js",
  "assets/js/toast.js",
  "assets/js/routes.js",
  "assets/js/speak.js",
  "assets/js/data.js",
  "assets/js/backup.js",
  "assets/js/ui.js",
  "assets/js/render.js",
  "assets/js/search.js",
  "assets/js/pages.js",
  "assets/js/scenarios.js",
  "assets/js/practice-list.js",
  "assets/js/practice-games-basic.js",
  "assets/js/practice-tone.js",
  "assets/js/practice-scenario.js",
  "assets/js/practice-order.js",
  "assets/js/practice-shadow.js",
  "assets/js/practice-asr.js",
  "assets/js/practice-sentence.js",
  "assets/js/practice-fill-price.js",
  "assets/js/practice-daily.js",
  "assets/js/practice-mistakes.js",
  "assets/js/extras.js",
  "assets/js/backup-page.js",
  "assets/js/favourites.js",
  "assets/js/app.js",
  "assets/data/meta.json",
  "assets/data/data.json",
  "assets/data/vocab.json",
  "assets/data/scenarios.json",
  "assets/data/grammar.json",
  "assets/data/extras.json",
  "assets/data/registry.json", /* 去重登記表（未有呢份檔案嘅部署會跳過，唔影響安裝） */
  "assets/data/bd-alias.json", /* 拆詞收藏對照表（同上，載唔到網站會退返舊路起索引） */
  "assets/manifest.webmanifest",
  "assets/icon.svg"
];

self.addEventListener("install", function (event) {
  /* 逐個預載、邊個失敗跳過邊個：唔好因為一個 icon 404
     成個離線功能裝唔到。唔喺度 skipWaiting——有舊版行緊
     嗰陣等用戶撳「更新」先換，唔好學學吓俾人換版。 */
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.allSettled(PRECACHE.map(function (url) {
        return cache.add(url);
      }));
    })
  );
});

self.addEventListener("activate", function (event) {
  /* 刪走舊版本快取（淨係 thai-learning- 開頭；發音檢查模型
     Cache 唔喺呢度刪，用戶撳刪除掣先刪），唔好留低舊內容；即刻接管已經開住嘅頁，
     等用戶撳完更新 reload 嗰陣用緊新版。 */
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        if (name !== CACHE_NAME && name.indexOf("thai-learning-") === 0) {
          return caches.delete(name);
        }
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* 網站撳「更新」嗰陣先啟用等緊嘅新版 */
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function isDataOrPage(url) {
  return url.pathname.endsWith("/") ||
    url.pathname.endsWith("/index.html") ||
    url.pathname.endsWith("/assets/style.css") ||
    url.pathname.indexOf("/assets/js/") >= 0 ||
    url.pathname.indexOf("/assets/data/") >= 0;
}

/* network-first：有網攞最新兼更新快取，冇網用快取嗰份 */
function networkFirst(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
    }
    return response;
  }).catch(function () {
    return caches.match(request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      /* 離線開站：任何頁面請求都俾返快取嘅 index.html，
         路由係 hash，內容照常顯示。 */
      if (request.mode === "navigate") return caches.match("index.html");
      throw new Error("offline and not cached: " + request.url);
    });
  });
}

/* cache-first：icon／manifest 呢啲好少改嘅檔案，有快取即刻用，
   背景再攞一份新嘅入快取，下次就係新版。 */
function cacheFirst(request, event) {
  return caches.match(request).then(function (cached) {
    var network = fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () { return cached; });
    if (cached) {
      event.waitUntil(network.catch(function () {}));
      return cached;
    }
    return network;
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; /* 外部請求唔掂 */
  if (url.pathname.endsWith("/assets/asr-manifest.json")) {
    event.respondWith(fetch(request)); /* network-only：離線唔餵舊副本扮 check 成功 */
    return;
  }
  if (request.mode === "navigate" || isDataOrPage(url)) {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(cacheFirst(request, event));
  }
});
