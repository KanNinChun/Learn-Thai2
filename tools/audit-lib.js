"use strict";
/* tools/audit-lib.js — audit 三邊對數純函數（唔掂 fs，方便 unit test）。
   三邊 = index.html script 標籤（有序）／sw.js PRECACHE／磁碟檔案。
   以前 audit 用 substring 查檔名出現過就算預載咗，註解提過都過關，
   孤兒檔、次序調亂、已刪檔留低全部漏網；呢度真解析逐項對。 */

/* index：剝 HTML 註解先，淨認 <script src="assets/js/...">，保留次序 */
function parseIndexScripts(html) {
  let noComments = String(html);
  let prev;
  do { prev = noComments; noComments = noComments.replace(/<!--[\s\S]*?-->/g, ""); }
  while (noComments !== prev);
  return Array.from(noComments.matchAll(/<script\s+src="(assets\/js\/[\w-]+\.js)"><\/script>/g))
    .map((m) => m[1]);
}

/* sw：抽 PRECACHE 陣列字面入面嘅字串；格式唔係字面陣列就 throw，
   唔准靜靜當空清單過關。註解入面嘅路徑唔計。 */
function parsePrecache(swSrc) {
  const m = /var PRECACHE = \[([\s\S]*?)\];/.exec(String(swSrc));
  if (!m) throw new Error("sw.js 搵唔到 PRECACHE 字面陣列");
  let body = m[1];
  let prev;
  do { prev = body; body = body.replace(/\/\*[\s\S]*?\*\//g, ""); }
  while (body !== prev);
  body = body.replace(/\/\/[^\n]*/g, "");
  return Array.from(body.matchAll(/"([^"]+)"/g)).map((x) => x[1]);
}

function dupOf(list) {
  const seen = new Set(), dup = [];
  list.forEach((x) => { if (seen.has(x) && !dup.includes(x)) dup.push(x); seen.add(x); });
  return dup;
}

/* 對數：回傳問題字串陣列，冇問題係空陣列。
   indexScripts/precache 係路徑陣列；diskJs/diskData 係磁碟路徑陣列。 */
function reconcileAssets(indexScripts, precache, diskJs, diskData) {
  const problems = [];
  const precacheJs = precache.filter((p) => p.startsWith("assets/js/"));
  const precacheData = precache.filter((p) => p.startsWith("assets/data/"));
  [["index.html script", indexScripts], ["sw.js PRECACHE", precache]].forEach(([label, list]) => {
    dupOf(list).forEach((x) => problems.push(label + " 重複：" + x));
  });
  indexScripts.forEach((p) => {
    if (!diskJs.includes(p)) problems.push("index.html 載入但磁碟冇：" + p);
    if (!precacheJs.includes(p)) problems.push("sw.js 預載漏咗：" + p);
  });
  diskJs.forEach((p) => {
    if (!indexScripts.includes(p)) problems.push("磁碟有 JS 但 index.html 冇載入（孤兒檔）：" + p);
  });
  precacheJs.forEach((p) => {
    if (!indexScripts.includes(p)) problems.push("sw.js 預載多咗 index 冇嘅 JS：" + p);
  });
  if (precacheJs.join("\n") !== indexScripts.join("\n") &&
      precacheJs.length === indexScripts.length &&
      precacheJs.every((p) => indexScripts.includes(p))) {
    problems.push("sw.js 預載 JS 次序同 index.html 載入次序唔一致");
  }
  ["./", "index.html", "assets/style.css",
   "assets/manifest.webmanifest", "assets/icon.svg"].forEach((p) => {
    if (!precache.includes(p)) problems.push("sw.js 預載漏咗 shell 檔：" + p);
  });
  diskData.forEach((p) => {
    if (!precacheData.includes(p)) problems.push("sw.js 預載漏咗資料檔：" + p);
  });
  precacheData.forEach((p) => {
    if (!diskData.includes(p)) problems.push("sw.js 預載多咗磁碟冇嘅資料檔：" + p);
  });
  return problems;
}

module.exports = { parseIndexScripts, parsePrecache, reconcileAssets };
