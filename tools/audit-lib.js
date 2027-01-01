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

/* 效能預算（全部 gzip KB，逐檔 gzip 後加總，唔用合併 gzip
   扮細——瀏覽器係逐個檔案下載）。超標出警告唔 fail：內容
   增長定失控要人手判斷；版面動畫就零容忍（見下面）。 */
const PERF_BUDGET = {
  /* 首屏 = index+css+全部 JS+meta.json+registry.json：開頁
     真係會載呢啲（meta 阻塞首 render，registry 背景登記
     收藏去重），唔可以唔計扮細。超標出警告，唔調高預算熄警告。 */
  firstScreenGzipKB: 250,
  singleJsGzipKB: 25,     /* 任何一份 JS */
  cssGzipKB: 20,
  packGzipKB: 300,        /* 入頁先載嘅每份資料 pack */
  metaRawKB: 40,          /* meta.json 原始大細上限（首屏阻塞） */
  precacheGzipKB: 1638    /* SW 預載全部（1.6MB） */
};
function checkPerfBudget(m) {
  const warnings = [];
  const over = (label, kb, budget) => {
    if (kb > budget) warnings.push(label + " gzip " + Math.round(kb) +
      "KB 超預算 " + budget + "KB");
  };
  over("首屏", m.firstScreenGzipKB, PERF_BUDGET.firstScreenGzipKB);
  (m.singleJs || []).forEach((x) => over(x.file, x.kb, PERF_BUDGET.singleJsGzipKB));
  over("style.css", m.cssGzipKB, PERF_BUDGET.cssGzipKB);
  (m.packs || []).forEach((x) => over(x.file + "（入頁 pack）", x.kb, PERF_BUDGET.packGzipKB));
  over("SW 預載", m.precacheGzipKB, PERF_BUDGET.precacheGzipKB);
  return warnings;
}

/* 版面動畫零容忍：transition／@keyframes 唔准郁 width/height
   （同 min/max 變體、margin/padding/top/left 等觸發 reflow
   嘅屬性），動畫淨准 transform/opacity（visibility 延遲
   切換、background/color 呢啲 paint-only 照舊）。回傳違例
   描述陣列，空陣列先合格。 */
const LAYOUT_PROPS = ["width", "height", "min-width", "max-width",
  "min-height", "max-height", "margin", "margin-top", "margin-bottom",
  "margin-left", "margin-right", "padding", "padding-top",
  "padding-bottom", "padding-left", "padding-right", "top", "left",
  "right", "bottom", "flex-basis"];
function findLayoutAnimations(css) {
  const src = String(css).replace(/\/\*[\s\S]*?\*\//g, "");
  const bad = [];
  const propRe = new RegExp("(?:^|[\\s,])(" + LAYOUT_PROPS.join("|") + ")(?=[\\s,;]|$)");
  /* transition / transition-property 宣告入面出現版面屬性 */
  Array.from(src.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)).forEach((m) => {
    const hit = propRe.exec(" " + m[1].trim());
    if (hit) bad.push("transition 郁版面屬性 " + hit[1] + "：" + m[1].trim().slice(0, 60));
    if (/^\s*all\b/.test(m[1]) || /,\s*all\b/.test(m[1]))
      bad.push("transition: all 會連版面屬性一齊郁：" + m[1].trim().slice(0, 60));
  });
  /* @keyframes 入面宣告版面屬性（括號配對抽 body，
     一行寫法同多行寫法都捉） */
  Array.from(src.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)).forEach((m) => {
    let depth = 1, i = m.index + m[0].length;
    const start = i;
    while (i < src.length && depth > 0) {
      if (src[i] === "{") depth += 1;
      else if (src[i] === "}") depth -= 1;
      i += 1;
    }
    const body = src.slice(start, i - 1);
    LAYOUT_PROPS.forEach((prop) => {
      if (new RegExp("(?:^|[;{\\s])" + prop + "\\s*:").test(body))
        bad.push("@keyframes " + m[1] + " 郁版面屬性 " + prop);
    });
  });
  return bad;
}

/* 全域函數重名：classic script 共用全域，兩份檔定義同名
   function 後載嗰份靜靜蓋走先載嗰份，拆檔搬檔最易中。
   入參係 [{file, src}]，淨認行首 function 宣告。 */
function findDuplicateGlobals(files) {
  const seen = new Map(), dups = [];
  (files || []).forEach(({ file, src }) => {
    Array.from(String(src).matchAll(/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm))
      .forEach((m) => {
        if (seen.has(m[1])) dups.push(m[1] + "（" + seen.get(m[1]) + "＋" + file + "）");
        else seen.set(m[1], file);
      });
  });
  return dups;
}

/* 發音檢查守衛：模型只可以由 practice-asr.js 喺用戶撳掣後
   由第三方主源下載，唔入 repo／預載／zip，結果唔寫進度。
   入參 { jsFiles:[{file,src}], indexHtml, swSrc, assetFiles:[path] }，
   回傳問題陣列，空陣列先合格。 */
const ASR_ALLOWED_URLS = [
  "https://dkaraush.github.io/tinyasr/",
  "https://github.com/dkaraush/tinyasr",
  "https://github.com/snakers4/silero-vad",
  "https://huggingface.co/datasets/espnet/yodas3"
];
function findAsrGuardProblems(input) {
  const problems = [];
  const jsFiles = input.jsFiles || [];
  const noComments = (src) => String(src).replace(/\/\*[\s\S]*?\*\//g, "");
  const scanUrls = (label, src, allowAsr) => {
    Array.from(noComments(src).matchAll(/https?:\/\/[^\s"'<>)\\]+/g)).forEach((m) => {
      const url = m[0];
      if (allowAsr && ASR_ALLOWED_URLS.some((p) => url === p || url.startsWith(p))) return;
      problems.push(label + " 有唔准嘅外部 URL：" + url);
    });
  };
  jsFiles.forEach(({ file, src }) => scanUrls(file, src, file === "practice-asr.js"));
  scanUrls("index.html", input.indexHtml, false);
  scanUrls("sw.js", input.swSrc, false);
  if (String(input.swSrc).indexOf("asr-manifest.json") >= 0 &&
      /PRECACHE[\s\S]*asr-manifest/.test(String(input.swSrc).split("];")[0])) {
    problems.push("asr-manifest.json 入咗預載（update check 要 network-only）");
  }
  if (/dkaraush|thai-asr-model|\.(wasm|tzf|onnx)/.test(String(input.swSrc))) {
    problems.push("sw.js 掂到發音檢查模型（唔准入預載／唔准刪模型 Cache）");
  }
  (input.assetFiles || []).forEach((p) => {
    if (/\.(wasm|tzf|onnx|gz)$/.test(p)) {
      problems.push("assets 入面有模型檔（唔准入 repo／zip）：" + p);
    }
  });
  const asr = jsFiles.filter((f) => f.file === "practice-asr.js")[0];
  if (!asr) {
    problems.push("冇 practice-asr.js");
  } else {
    ["thai-asr-model-v1", "https://dkaraush.github.io/tinyasr/",
     "data-asr-delete-cancel", "Apache", "Silero", "YODAS",
     "asr-manifest.json", "navigator.onLine", '"https:"',
     'cache: "no-store"'].forEach((need) => {
      if (asr.src.indexOf(need) < 0) problems.push("practice-asr.js 欠：" + need);
    });
    const hashes = asr.src.match(/\b[0-9a-f]{64}\b/g) || [];
    if (hashes.length < 4) problems.push("practice-asr.js manifest SHA-256 少過 4 個");
    ["localStorage", "recordMistake", "recordGame", "enrollSrs"].forEach((bad) => {
      if (noComments(asr.src).indexOf(bad) >= 0) {
        problems.push("practice-asr.js 掂到 " + bad + "（結果唔准寫進度／唔准存錄音）");
      }
    });
  }
  const shadow = jsFiles.filter((f) => f.file === "practice-shadow.js")[0];
  if (!shadow || shadow.src.indexOf("asrWordChips") < 0 ||
      shadow.src.indexOf("shadowGenderChanged") < 0) {
    problems.push("practice-shadow.js 未接發音檢查逐詞對照／男女聲清結果");
  }
  return problems;
}

/* 未作答／未判斷唔准有選中色：自評判斷掣未撳之前兩粒要
   同款中性，選項 right/wrong 色要等 result/answered 先加。
   真狀態（已學／收藏／難度／分類 chip／seg／導航／朗讀中）
   同主 CTA 綠色唔喺呢度管。入參 [{file,src}]，回傳問題陣列。 */
function findPreAnswerSelectionProblems(jsFiles) {
  const problems = [];
  (jsFiles || []).forEach(({ file, src }) => {
    const s = String(src);
    if (/class="spk speak" data-shadow-judge/.test(s)) {
      problems.push(file + " 跟讀判斷掣未判斷已有選中綠色（spk speak）");
    }
    if (/class="spk speak" data-asr-delete-cancel/.test(s)) {
      problems.push(file + " 刪除確認取消掣唔准綠色（跟全站取消中性）");
    }
    if (/class="optbtn[^"]*\b(right|wrong)\b/.test(s)) {
      problems.push(file + " 選項掣未作答已有 right/wrong 色");
    }
    Array.from(s.matchAll(/cls \+= " (right|wrong)"/g)).forEach((m) => {
      const before = s.slice(Math.max(0, m.index - 220), m.index);
      if (!/if \((st\.result|cur\.result|answered)\)/.test(before)) {
        problems.push(file + " 選項 " + m[1] + " 色冇 result/answered 把關");
      }
    });
  });
  const shadow = (jsFiles || []).filter((f) => f.file === "practice-shadow.js")[0];
  if (shadow && !/data-shadow-judge="[\s\S]{0,80}aria-pressed=/.test(shadow.src)) {
    problems.push("practice-shadow.js 判斷掣冇 aria-pressed 同步選中狀態");
  }
  const extras = (jsFiles || []).filter((f) => f.file === "extras.js")[0];
  if (extras && extras.src.indexOf("（唔用）") >= 0 &&
      !/cur === -1 \? " picked"/.test(extras.src)) {
    problems.push("extras.js 造句（唔用）預設選項冇 highlight");
  }
  return problems;
}

module.exports = { parseIndexScripts, parsePrecache, reconcileAssets,
  PERF_BUDGET, checkPerfBudget, findLayoutAnimations, findDuplicateGlobals,
  findAsrGuardProblems, findPreAnswerSelectionProblems };
