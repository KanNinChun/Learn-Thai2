/* ================================================================
   tools/audit.js — 每日 audit 減負工具（2026-12-29 用戶批准）
   ----------------------------------------------------------------
   以前每日 audit 要人手逐樣重複檢查（配對數量、拼音一致、
   男女版、TTS 模擬、搜尋同義、靜態 UI/PWA、檔案大細），
   報告又長又多「冇事」行。呢支工具將重複檢查固化，一條
   指令跑晒，輸出精簡報告：verdict（方法＋數量唔可以唔報）、
   搵到嘅問題、未實測清單。冇問題嘅類別淨係一行數字，
   唔再逐行寫「冇事」。

   用法（喺網站根目錄）：
     node tools/audit.js              精簡 audit 報告（stdout）
     node tools/audit.js --pairs 0 400
         印出第 1–400 對唯一泰中配對（按泰文排序），
         俾人手逐對 check 用；下一批 --pairs 400 400，如此類推。
         進度記喺 audits/CONTENT-CHECK-LEDGER.md。
     node tools/audit.js --pairs-count
         淨印配對總數（人手 check 嘅分母）。

   ⚠️ 呢支工具唔會改任何檔案、唔會自動修嘢。佢搵到問題，
   要人手（或者 agent）跟進修正，修正後再跑一次確認。
   佢亦唔係翻譯檢查：配對數量同掃描只係搵候選，
   翻譯啱唔啱要逐對人手讀（--pairs 就係俾咁用）。
   真撳、真出聲、真機手感佢驗唔到，報告會老實列入未實測。
   ================================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const zlib = require("zlib");
const { execFileSync } = require("child_process");
const { parseIndexScripts, parsePrecache, reconcileAssets, PERF_BUDGET,
  checkPerfBudget, findLayoutAnimations, findDuplicateGlobals,
  findAsrGuardProblems, findPreAnswerSelectionProblems } = require("./audit-lib.js");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "assets", "data");
const DATA_FILES = ["data", "vocab", "scenarios", "grammar", "extras"];

function readJSON(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name + ".json"), "utf8"));
}
function walk(obj, fn) {
  if (Array.isArray(obj)) { obj.forEach((x) => walk(x, fn)); return; }
  if (obj && typeof obj === "object") {
    fn(obj);
    Object.values(obj).forEach((x) => walk(x, fn));
  }
}

/* ---------- 唯一泰中配對抽取（人手逐對 check 嘅全集） ----------
   一對 = 一個泰文字串＋佢嘅中文翻譯。來源欄位：
   - th + zh（主句、例句、詞條、拆解卡、情景、文法、俚語…）
   - th_m + zh_m（冇 zh_m 就用 zh）：男版句子同佢嘅翻譯，
     同女版係唔同泰文字串，要分開讀（曾經男版實詞唔同、
     中文淨譯女版，見 AGENTS.md 2026-12-24 深查）。
   - answer_th/answer_th_m + answer_zh（精選造句題）
   - th_female/th_male + zh（附錄男女講法對照）
   - th + cn（產生器國籍清單）
   - example_zh 入面「泰文 = 中文」格式嘅例句對
   note_zh/when_zh/title_zh 唔係翻譯配對，唔入全集；
   example_zh 冇「 = 」嗰啲係用法說明，唔入（validator
   另外把關泰中夾雜）。去重用泰文＋中文做身份，
   同一對出現幾多次都淨係讀一次，修正嗰陣同步晒所有出處。 */
function extractPairs() {
  const byKey = new Map();
  function add(th, zh, rom, file) {
    if (typeof th !== "string" || typeof zh !== "string") return;
    th = th.trim(); zh = zh.trim();
    if (!th || !zh) return;
    const key = th + "\u0001" + zh;
    let p = byKey.get(key);
    if (!p) {
      p = { th: th, zh: zh, roms: new Set(), occ: 0, files: new Set() };
      byKey.set(key, p);
    }
    p.occ += 1;
    if (rom) p.roms.add(rom);
    p.files.add(file);
  }
  DATA_FILES.forEach((file) => {
    walk(readJSON(file), (o) => {
      if (o.th && o.zh) add(o.th, o.zh, o.rom, file);
      if (o.th_m && (o.zh_m || o.zh)) add(o.th_m, o.zh_m || o.zh, o.rom_m, file);
      if (o.answer_th && o.answer_zh) add(o.answer_th, o.answer_zh, o.answer_rom, file);
      if (o.answer_th_m && o.answer_zh) add(o.answer_th_m, o.answer_zh, o.answer_rom_m, file);
      if (o.th_female && o.zh) add(o.th_female, o.zh, o.rom_female, file);
      if (o.th_male && o.zh) add(o.th_male, o.zh, o.rom_male, file);
      if (o.th && o.cn) add(o.th, o.cn, o.rom, file);
      if (typeof o.example_zh === "string") {
        const m = /^(.+?)\s+=\s+(.+)$/.exec(o.example_zh.trim());
        if (m && /[\u0e00-\u0e7f]/.test(m[1])) add(m[1], m[2], "", file);
      }
    });
  });
  /* 按泰文 codepoint 排序：次序定死，唔受加內容影響位置
     （新配對插入自己位置，舊批次範圍用首尾泰文對返） */
  return Array.from(byKey.values()).sort((a, b) =>
    a.th < b.th ? -1 : a.th > b.th ? 1 : (a.zh < b.zh ? -1 : a.zh > b.zh ? 1 : 0));
}

function printPairs(offset, limit) {
  const pairs = extractPairs();
  const slice = pairs.slice(offset, offset + limit);
  console.log("唯一泰中配對共 " + pairs.length + " 對；今批第 " +
    (offset + 1) + "–" + (offset + slice.length) + " 對");
  slice.forEach((p, i) => {
    console.log((offset + i + 1) + ". " + p.th + " | " +
      (Array.from(p.roms).join("/") || "-") + " | " + p.zh +
      " | ×" + p.occ + " " + Array.from(p.files).join(","));
  });
}

/* ---------- 精簡 audit ---------- */
function runTool(script, args) {
  try {
    const out = execFileSync(process.execPath,
      [path.join(__dirname, script)].concat(args || []),
      { cwd: ROOT, encoding: "utf8" });
    return { ok: true, out: out };
  } catch (e) {
    return { ok: false, out: String(e.stdout || "") + String(e.stderr || "") };
  }
}

function audit() {
  const problems = [];
  const lines = [];
  const today = new Date().toISOString().slice(0, 10);

  /* 1. id + validator（拼音一致、男女版、拆解覆蓋、翻譯
        防再犯、變體統一、對比度、登記表過期全部喺入面） */
  const ids = runTool("assign-ids.js", ["--check"]);
  const val = runTool("validate-data.js");
  if (!ids.ok) problems.push("assign-ids --check 失敗：\n" + ids.out.trim());
  if (!val.ok) problems.push("validate-data 失敗：\n" + val.out.trim());
  const valScope = (val.out.match(/驗證範圍：[^\n]+/) || [""])[0];

  /* 2. 配對數量（人手 check 分母）＋拼音掃描數量 */
  const pairs = extractPairs();
  const pairOcc = pairs.reduce((n, p) => n + p.occ, 0);
  let romTh = 0, genderObj = 0;
  const thRom = new Map();
  DATA_FILES.forEach((file) => {
    walk(readJSON(file), (o) => {
      if (o.th && o.rom) {
        if (!thRom.has(o.th)) thRom.set(o.th, new Set());
        thRom.get(o.th).add(o.rom.replace(/[\s\-.,·…!?]+/g, ""));
      }
      if (o.th_m) genderObj += 1;
    });
  });
  romTh = thRom.size;
  const romMulti = Array.from(thRom.entries())
    .filter(([, roms]) => roms.size > 1)
    .map(([th, roms]) => th + "（" + Array.from(roms).join("/") + "）");
  /* น้ำ 湯麵語境縮讀 nám 係已定例外（validator 有名單），
     呢度照列出嚟俾人眼確認，唔當問題 */
  const romUnexpected = romMulti.filter((s) => s.indexOf("น้ำ") !== 0);
  if (romUnexpected.length) {
    problems.push("拼音唔一致（同一泰文多個拼音）：" + romUnexpected.join("、"));
  }

  /* 3. TTS 模擬：用真 speak.js 嘅 ttsText 跑晒全部 th/th_m，
        改動只可以係數字逐位同จึ้ง→จึง（見 AGENTS.md 朗讀段） */
  let ttsTotal = 0, ttsChanged = 0;
  const ttsUnexpected = [];
  try {
    const sandbox = { window: {}, console: console, setTimeout: setTimeout };
    sandbox.$ = () => null;
    sandbox.toast = () => {};
    sandbox.document = { addEventListener: () => {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "assets/js/speak.js"), "utf8"), sandbox);
    const ttsText = sandbox.window.ThaiTTS.text;
    DATA_FILES.forEach((file) => {
      walk(readJSON(file), (o) => {
        ["th", "th_m", "answer_th", "answer_th_m"].forEach((field) => {
          if (typeof o[field] !== "string") return;
          ttsTotal += 1;
          const out = ttsText(o[field]);
          if (out !== o[field]) {
            ttsChanged += 1;
            const expected = o[field].replace(/จึ้ง/g, "จึง");
            if (out !== expected && !/[0-9๐-๙]/.test(o[field]) &&
                o[field].indexOf("/") < 0) {
              ttsUnexpected.push(o[field] + " → " + out);
            }
          }
        });
      });
    });
  } catch (e) {
    problems.push("TTS 模擬跑唔到：" + e.message);
  }
  if (ttsUnexpected.length) {
    problems.push("TTS 文字有預期外改動（唔係數字/จึ้ง/斜線）：" +
      ttsUnexpected.slice(0, 10).join("；"));
  }
  const speakCalls = [];
  fs.readdirSync(path.join(ROOT, "assets/js")).forEach((f) => {
    const src = fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, ""); /* 剝註解，唔好計埋說明文字 */
    const n = (src.match(/synth\.speak\(/g) || []).length;
    if (n) speakCalls.push(f + "×" + n);
  });
  if (speakCalls.length !== 1 || speakCalls[0].indexOf("speak.js") !== 0) {
    problems.push("synth.speak 呼叫點唔係淨係 speak.js 一處：" + speakCalls.join("、"));
  }

  /* 4. 搜尋同義：每對至少一邊喺資料中文欄出現，
        唔係嗰對同義擴展永遠搵唔到嘢（死同義）。
        呢個係靜態存在檢查，唔等於站內排序實測。 */
  const searchSrc = fs.readFileSync(path.join(ROOT, "assets/js/search.js"), "utf8");
  const synBlock = (searchSrc.match(/var SEARCH_SYNONYMS = \[([\s\S]*?)\];/) || [])[1] || "";
  const synPairs = [];
  synBlock.replace(/\[\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\]/g, (m, a, b) => {
    synPairs.push([a, b]); return m;
  });
  let zhText = "";
  DATA_FILES.forEach((file) => {
    walk(readJSON(file), (o) => {
      Object.keys(o).forEach((field) => {
        /* 2026-12-29：zh／zh_m／cn 都係搜尋索引欄，唔查埋
           會將拖把／晾衣架呢啲淨係喺 zh 出現嘅譯法誤報死同義。 */
        if ((/_zh$/.test(field) || field === "zh" || field === "zh_m" || field === "cn") &&
            typeof o[field] === "string") {
          zhText += o[field] + "\n";
        }
      });
    });
  });
  /* 同義係鏈式擴展（咩嘢↔咩、咩↔什麼）：成個連通組入面
     有一個詞喺資料出現，成組都搵得到嘢，唔算死同義 */
  const synGraph = new Map();
  synPairs.forEach(([a, b]) => {
    if (!synGraph.has(a)) synGraph.set(a, new Set());
    if (!synGraph.has(b)) synGraph.set(b, new Set());
    synGraph.get(a).add(b);
    synGraph.get(b).add(a);
  });
  const synAlive = new Set();
  synGraph.forEach((_, term) => {
    if (zhText.indexOf(term) >= 0) synAlive.add(term);
  });
  let grew = true;
  while (grew) {
    grew = false;
    synGraph.forEach((neighbours, term) => {
      if (synAlive.has(term)) return;
      for (const n of neighbours) {
        if (synAlive.has(n)) { synAlive.add(term); grew = true; break; }
      }
    });
  }
  const deadSyn = synPairs.filter(([a, b]) => !synAlive.has(a) && !synAlive.has(b));
  if (deadSyn.length) {
    problems.push("搜尋同義兩邊都喺資料搵唔到（死同義）：" +
      deadSyn.map((p) => p.join("↔")).join("、"));
  }
  ["上面", "但係", "一起", "一齊"].forEach((term) => {
    if (zhText.indexOf(term) < 0) problems.push("搜尋基準詞喺資料消失咗：" + term);
  });

  /* 5. 靜態 UI/PWA：預載清單齊、manifest icon 存在、
        冇 analytics/push、tap highlight 熄、scrollbar 冇漸變、
        toast 堆疊容器、確認取消掣、分類 bar scrollLeft 保存 */
  const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(ROOT, "assets/style.css"), "utf8");
  /* 三邊對數：index script（有序）＝ sw PRECACHE 嘅 JS ＝ 磁碟 JS，
     資料檔 sw 預載 ＝ 磁碟 data；孤兒／漏載／多餘／重複／次序唔啱
     全部報。解析同對數喺 audit-lib.js，有 unit test（含 negative）。 */
  const indexScripts = parseIndexScripts(indexHtml);
  const jsFiles = indexScripts.map((p) => path.basename(p));
  const diskJs = fs.readdirSync(path.join(ROOT, "assets/js"))
    .filter((f) => f.endsWith(".js")).map((f) => "assets/js/" + f);
  const diskData = fs.readdirSync(DATA_DIR)
    .filter((f) => f.endsWith(".json")).map((f) => "assets/data/" + f);
  let precache = [];
  try { precache = parsePrecache(swSrc); }
  catch (e) { problems.push(e.message); }
  reconcileAssets(indexScripts, precache, diskJs, diskData)
    .forEach((p) => problems.push(p));
  precache.forEach((p) => {
    if (p !== "./" && !fs.existsSync(path.join(ROOT, p))) {
      problems.push("sw.js 預載嘅檔案唔存在：" + p);
    }
  });
  try {
    const manifest = JSON.parse(fs.readFileSync(
      path.join(ROOT, "assets/manifest.webmanifest"), "utf8"));
    (manifest.icons || []).forEach((icon) => {
      const p = path.join(ROOT, "assets", path.basename(icon.src));
      if (!fs.existsSync(p)) problems.push("manifest icon 唔存在：" + icon.src);
    });
  } catch (e) {
    problems.push("manifest 讀唔到：" + e.message);
  }
  /* index.html 同 sw.js 引嘅本地檔案要真係存在（2026-12-29 CI
     第一次跑先發現 manifest 引三個 repo 冇嘅 PNG icon，本地
     有舊檔所以一直冇爆）。 */
  const localRefs = new Set();
  Array.from((indexHtml + swSrc).matchAll(/assets\/[\w./-]+\.(?:png|svg|css|json|webmanifest|js)(?![\w])/g))
    .forEach((m) => localRefs.add(m[0]));
  localRefs.forEach((ref) => {
    if (!fs.existsSync(path.join(ROOT, ref))) {
      problems.push("引用嘅本地檔案唔存在：" + ref);
    }
  });
  const allSrc = indexHtml + swSrc + jsFiles.map((f) =>
    fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8")).join("\n");
  ["gtag", "google-analytics", "pushManager", "Notification.requestPermission",
   "分類朗讀", "seqBlock", "data-seq"] /* 成段朗讀區塊已移除，唔好加返 */
    .forEach((bad) => {
      if (allSrc.indexOf(bad) >= 0) problems.push("搵到唔應該有嘅嘢：" + bad);
    });
  if (cssSrc.indexOf("-webkit-tap-highlight-color: transparent") < 0) {
    problems.push("style.css 冇熄 tap highlight");
  }
  const scrollbarBlock = (cssSrc.match(/::-webkit-scrollbar[^{]*\{[^}]*\}/g) || []).join("");
  if (/gradient/.test(scrollbarBlock)) problems.push("scrollbar 有漸變（用戶要求單色）");
  if (indexHtml.indexOf('id="toastStack"') < 0) problems.push("index.html 冇 toastStack 容器");
  const cancelCount = (allSrc.match(/data-[\w-]*cancel/g) || []).length;
  if (cancelCount < 4) problems.push("確認取消掣數量異常少：" + cancelCount);
  const uiSrc = fs.readFileSync(path.join(ROOT, "assets/js/ui.js"), "utf8");
  if (uiSrc.indexOf("scrollLeft") < 0) problems.push("ui.js 冇分類 bar scrollLeft 保存邏輯");
  /* 情景頁：入頁先分類＋搜尋，唔好一次 render 晒全部情景對話 */
  var scenSrc = fs.readFileSync(path.join(ROOT, "assets/js/scenarios.js"), "utf8");
  var pagesSrc = fs.readFileSync(path.join(ROOT, "assets/js/pages.js"), "utf8");
  if (scenSrc.indexOf("scenGroupDefs") < 0 || scenSrc.indexOf("scenSearch") < 0)
    problems.push("情景頁冇分類／搜尋（scenGroupDefs／scenSearch）");
  if (scenSrc.indexOf("var SCEN_GROUPS") >= 0 || pagesSrc.indexOf("var SCEN_GROUPS") >= 0)
    problems.push("scenarios.js／pages.js 又抄咗一份情景分類清單（唯一來源係 scenarios.json scenario_groups）");
  if (pagesSrc.indexOf("function scenGroupDefs") >= 0 || pagesSrc.indexOf("function renderScenarios") >= 0)
    problems.push("情景頁 code 搬返入 pages.js（屋企係 scenarios.js）");

  /* 6. Code quality：死函數、重複 toast/errbox 字面、散寫 toast 秒數。
        函數名喺全站 JS 只出現一次（即定義本身）= 冇人用。 */
  const allJs = jsFiles.map((f) =>
    fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8")).join("\n");
  const fnNames = Array.from(allJs.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g))
    .map((m) => m[1]);
  const deadFns = fnNames.filter((name) => {
    if (name === "$" || name === "$all") {
      return (allJs.split(name + "(").length - 1) <= 1;
    }
    return (allJs.match(new RegExp("\\b" + name + "\\b", "g")) || []).length <= 1;
  });
  if (deadFns.length) problems.push("死函數（定義咗冇人用）：" + deadFns.join("、"));
  const dupLit = [
    ["成績儲存唔到", 1, "toastSaveFail"],
    ["title: \"完成一輪 ", 1, "toastRoundDone"],
    ["console.error(e)", 1, "logError"],
  ];
  dupLit.forEach(([lit, max, helper]) => {
    const n = allJs.split(lit).length - 1;
    if (n > max) problems.push("重複字面「" + lit + "」出現 " + n +
      " 處，應該用 " + helper + "()");
  });
  const scatteredMs = (allJs.match(/\bms:\s*\d+/g) || []).length;
  if (scatteredMs) problems.push("散寫 toast 秒數 " + scatteredMs +
    " 處，應該用 TOAST_MS 常數");
  /* 全域函數重名（拆檔搬檔後載蓋先載）＋版面動畫零容忍：
     兩樣都係 hard fail，純函數喺 audit-lib 有 negative test */
  const dupGlobals = findDuplicateGlobals(jsFiles.map((f) => ({
    file: f, src: fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8") })));
  if (dupGlobals.length) problems.push("全域函數重名：" + dupGlobals.join("、"));
  findLayoutAnimations(cssSrc).forEach((x) => problems.push("版面動畫：" + x));
  /* 卡外孤兒掣：屬於張卡嘅操作掣唔准喺卡外另起一行
     （今日溫習「唔識，入錯題本」曾經咁放，版面錯）。
     額外掣經 phraseCard extraBtnHtml 入卡內操作行。 */
  if (/phraseCard\([\s\S]{0,200}?\)\s*\+\s*'<div[^']*<button/.test(allJs))
    problems.push("卡外孤兒掣：phraseCard 之後駁 button 行，應該入卡內操作行");
  if (allJs.indexOf("mb-unknown-row") >= 0 || cssSrc.indexOf("mb-unknown-row") >= 0)
    problems.push("mb-unknown-row 殘留（唔識掣已入卡內，唔好加返卡外行）");
  /* 發音檢查守衛：外部 URL 只准 practice-asr.js 嘅第三方主源
     同 license 連結，模型唔入 repo／預載，結果唔寫進度 */
  const assetFiles = [];
  (function walkAssets(dir, rel) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) walkAssets(path.join(dir, e.name), r);
      else assetFiles.push("assets/" + r);
    });
  })(path.join(ROOT, "assets"), "");
  const jsFileSrcs = jsFiles.map((f) => ({ file: f,
    src: fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8") }));
  findAsrGuardProblems({
    jsFiles: jsFileSrcs,
    indexHtml: indexHtml, swSrc: swSrc, assetFiles: assetFiles
  }).forEach((p) => problems.push(p));
  /* 未作答／未判斷唔准有選中色（跟讀判斷掣、選項 right/wrong） */
  findPreAnswerSelectionProblems(jsFileSrcs)
    .forEach((p) => problems.push(p));

  /* 7. 檔案大細＋效能預算（量度唔估；超標出警告唔即刻 fail，
        俾人手決定係內容增長定係失控。INP/CLS 要真機量，
        呢度量唔到，報告未實測會寫明。） */
  const sizes = ["data", "vocab", "scenarios", "grammar", "extras", "meta",
    "registry", "bd-alias"].map((name) => {
    const kb = Math.round(fs.statSync(path.join(DATA_DIR, name + ".json")).size / 1024);
    return name + " " + kb + "KB";
  }).join("、");
  const sizeOf = (p) => fs.statSync(path.join(ROOT, p)).size;
  const gzipKB = (rel) => zlib.gzipSync(fs.readFileSync(path.join(ROOT, rel))).length / 1024;
  /* 首屏定義跟 PERF_BUDGET 註解：shell＋meta＋registry 全部計 */
  const firstFiles = ["index.html", "assets/style.css",
    "assets/data/meta.json", "assets/data/registry.json"]
    .concat(jsFiles.map((f) => "assets/js/" + f));
  const firstGzipKB = firstFiles.reduce((n, rel) => n + gzipKB(rel), 0);
  const singleJs = jsFiles.map((f) => ({ file: f, kb: gzipKB("assets/js/" + f) }));
  const maxJs = singleJs.reduce((a, b) => (b.kb > a.kb ? b : a), singleJs[0]);
  const packs = DATA_FILES.map((name) => ({
    file: name + ".json", kb: gzipKB("assets/data/" + name + ".json") }));
  const precacheGzipKB = precache.reduce((n, rel) =>
    n + gzipKB(rel === "./" ? "index.html" : rel), 0);
  const warnings = checkPerfBudget({
    firstScreenGzipKB: firstGzipKB, singleJs: singleJs,
    cssGzipKB: gzipKB("assets/style.css"), packs: packs,
    precacheGzipKB: precacheGzipKB });
  if (sizeOf("assets/data/meta.json") / 1024 > PERF_BUDGET.metaRawKB) {
    warnings.push("meta.json 超 " + PERF_BUDGET.metaRawKB + "KB，首屏會慢");
  }

  /* 8. 無障礙自動掃（唔加依賴）：lang/viewport、img alt、
        focus-visible、reduced-motion、CSS 變數對比度（WCAG AA）。
        Screen reader 真人操作量唔到，未實測寫明。 */
  if (indexHtml.indexOf('lang="zh-Hant"') < 0) problems.push("index.html 冇 lang=zh-Hant");
  if (indexHtml.indexOf("viewport") < 0) problems.push("index.html 冇 viewport");
  const imgNoAlt = (allSrc.match(/<img(?![^>]*\balt=)[^>]*>/g) || []).length;
  if (imgNoAlt) problems.push("有 " + imgNoAlt + " 個 <img> 冇 alt");
  if (cssSrc.indexOf(":focus-visible") < 0) problems.push("style.css 冇 :focus-visible 樣式");
  if (cssSrc.indexOf("prefers-reduced-motion") < 0) problems.push("style.css 冇 prefers-reduced-motion");
  function cssVars(block) {
    const vars = {};
    (block.match(/--[\w-]+:\s*#[0-9a-fA-F]{3,6}/g) || []).forEach((decl) => {
      const m = /(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})/.exec(decl);
      vars[m[1]] = m[2];
    });
    return vars;
  }
  function luminance(hex) {
    let h = hex.slice(1);
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }
  function contrast(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  const lightVars = cssVars((cssSrc.match(/:root \{[^}]*\}/) || [""])[0]);
  const darkBlock = (cssSrc.match(/prefers-color-scheme: dark\) \{[\s\S]*?:root \{([^}]*)\}/) || [])[1] || "";
  const darkVars = Object.assign({}, lightVars, cssVars(darkBlock));
  const contrastPairs = [["--text", "--bg"], ["--dim", "--bg"],
    ["--accent", "--bg"], ["--gold", "--gold-soft"], ["--on-accent", "--accent"],
    ["--on-accent", "--danger"],
    ["--hero-gold", "--hero-bg"], ["--hero-text", "--hero-bg"],
    ["--hero-dim", "--hero-bg"]];
  let contrastChecked = 0;
  [["淺色", lightVars], ["深色", darkVars]].forEach(([label, vars]) => {
    contrastPairs.forEach(([fg, bg]) => {
      if (!vars[fg] || !vars[bg]) return;
      contrastChecked += 1;
      const ratio = contrast(vars[fg], vars[bg]);
      if (ratio < 4.5) {
        problems.push(label + "對比不足：" + fg + " 對 " + bg + " 得 " + ratio.toFixed(2) + ":1（要 >= 4.5）");
      }
    });
    /* 語序色塊頂邊係非文字圖形：--rf-* 對 chip 底要 >= 3:1 */
    for (let i = 0; i <= 6; i++) {
      const fg = "--rf-" + i;
      if (!vars[fg] || !vars["--chip-bg"]) {
        problems.push(label + "缺語序色 token " + fg);
        continue;
      }
      contrastChecked += 1;
      const ratio = contrast(vars[fg], vars["--chip-bg"]);
      if (ratio < 3) {
        problems.push(label + "語序色對比不足：" + fg + " 對 --chip-bg 得 " +
          ratio.toFixed(2) + ":1（非文字圖形要 >= 3）");
      }
    }
  });

  /* ---------- 精簡報告 ---------- */
  lines.push("# Audit " + today + "（tools/audit.js 自動檢查）");
  lines.push("");
  lines.push("## Verdict：" + (problems.length ? "有問題要跟進" : "自動檢查全過") +
    "（部分完整 partial——冇真撳、冇真機出聲）");
  lines.push("方法：assign-ids --check＋validate-data＋本工具掃描" +
    "（配對/拼音/TTS 模擬/搜尋同義/靜態 UI-PWA/檔案大細）。" +
    "掃描唔係翻譯檢查，翻譯要逐對人手讀，進度見 " +
    "audits/CONTENT-CHECK-LEDGER.md。");
  lines.push("");
  lines.push("- " + valScope + "；id 檢查" + (ids.ok ? "通過" : "失敗") +
    "，validator " + (val.ok ? "通過" : "失敗") + "。");
  lines.push("- 唯一泰中配對 " + pairs.length + " 對（出現 " + pairOcc +
    " 處，含男版/精選題/example_zh 例句對）；拼音掃描 " + romTh +
    " 個泰文，唔一致 " + romMulti.length + " 個" +
    (romMulti.length ? "（" + romMulti.join("、") + "）" : "") +
    "；男女版物件 " + genderObj + " 個（validator 把關完整性）。");
  lines.push("- TTS 模擬 " + ttsTotal + " 個可讀欄位，改動 " + ttsChanged +
    " 個（數字逐位/จึ้ง→จึง/斜線防呆），預期外改動 " +
    ttsUnexpected.length + " 個；synth.speak 呼叫點：" +
    (speakCalls.join("、") || "冇") + "。");
  lines.push("- 搜尋同義 " + synPairs.length + " 對，死同義 " + deadSyn.length +
    " 對；基準詞上面/但係/一起/一齊存在（靜態檢查，排序未實測）。");
  lines.push("- 靜態 UI/PWA：三邊對數 index/sw/磁碟 JS " + indexScripts.length + "/" +
    precache.filter((p) => p.startsWith("assets/js/")).length + "/" + diskJs.length +
    "、資料檔 " + diskData.length + " 份預載齊、manifest icon 齊、" +
    "冇 analytics/push、tap highlight 熄、scrollbar 單色、" +
    "確認取消掣標記 " + cancelCount + " 處、分類 bar scrollLeft 保存邏輯存在、" +
    "發音檢查外部 URL／模型唔入預載守衛通過。");
  lines.push("- Code quality：函數 " + fnNames.length + " 個、死函數 " + deadFns.length + " 個、全域重名 " + dupGlobals.length + " 個、散寫 toast 秒數 " + scatteredMs + " 處。");
  lines.push("- 檔案大細：" + sizes + "；效能預算（gzip 逐檔計）：首屏 " +
    Math.round(firstGzipKB) + "/" + PERF_BUDGET.firstScreenGzipKB + "KB、最大單 JS " +
    maxJs.file + " " + Math.round(maxJs.kb) + "/" + PERF_BUDGET.singleJsGzipKB +
    "KB、CSS " + Math.round(gzipKB("assets/style.css")) + "/" + PERF_BUDGET.cssGzipKB +
    "KB、入頁 pack " + packs.map((x) => x.file.replace(".json", "") + " " + Math.round(x.kb)).join("/") +
    "（每份 ≤" + PERF_BUDGET.packGzipKB + "KB）、SW 預載 " + Math.round(precacheGzipKB) +
    "/" + PERF_BUDGET.precacheGzipKB + "KB；版面動畫 0（零容忍守衛）。");
  lines.push("- 無障礙自動掃：lang/viewport、img alt、focus-visible、reduced-motion、對比度 " + contrastChecked + " 對（淺/深色，文字 WCAG AA >= 4.5:1、語序色塊 >= 3:1）。");
  if (warnings.length) lines.push("- 效能預算警告：" + warnings.join("；") + "。");
  lines.push("");
  lines.push("## 搵到嘅問題（" + problems.length + "）");
  if (problems.length) problems.forEach((p) => lines.push("- " + p));
  else lines.push("- 冇（自動檢查範圍內）。");
  lines.push("");
  lines.push("## 修咗咩");
  lines.push("- （人手填：今次跟進修正咗邊啲，連同步數量；冇修就寫冇。）");
  lines.push("");
  lines.push("## 未實測");
  lines.push("- 真機出聲、收藏/搜尋/分類 bar 手感、PWA 安裝更新、" +
    "INP/CLS、screen reader、live manifest icon 載入、站內搜尋排序、" +
    "發音檢查真機下載／識別。");
  console.log(lines.join("\n"));
  if (problems.length) process.exit(1);
}

const args = process.argv.slice(2);
if (args[0] === "--pairs") {
  printPairs(parseInt(args[1], 10) || 0, parseInt(args[2], 10) || 400);
} else if (args[0] === "--pairs-count") {
  const pairs = extractPairs();
  console.log("唯一泰中配對共 " + pairs.length + " 對，出現 " +
    pairs.reduce((n, p) => n + p.occ, 0) + " 處");
} else {
  audit();
}
