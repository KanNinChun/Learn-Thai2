/* tools/tests.test.js — 自動測試（Node 內建 test runner，唔加依賴）
   跑法（網站根目錄）：node --test tools/tests.test.js
   覆蓋：搜尋配對/同義、備份合併還原、SRS/錯題本排程、
   每日挑戰出題種子同干擾項。載入真嘅網站 JS 入 vm 沙箱，
   用假 localStorage/document，唔改網站行為。 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");

function loadSite(extraStorage, opts) {
  const store = Object.assign({}, extraStorage || {});
  const sandbox = {
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    location: { hash: "", protocol: "https:", hostname: "example.test", reload: function () {} },
    navigator: {},
    document: {
      addEventListener: function () {},
      getElementById: function () { return null; },
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; },
      createElement: function () { return { style: {}, classList: { add: function () {}, remove: function () {} }, setAttribute: function () {} }; },
      body: { appendChild: function () {} }
    }
  };
  sandbox.window = sandbox;
  sandbox.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) {
      if (opts && opts.quota) throw new Error("QuotaExceededError");
      store[k] = String(v);
    },
    removeItem: function (k) { delete store[k]; }
  };
  sandbox.window.localStorage = sandbox.localStorage;
  sandbox.window.addEventListener = function () {};
  sandbox.normalizeRom = function (s) { return String(s || "").toLowerCase().replace(/[\s-]+/g, ""); };
  sandbox.viewEl = function () { return { addEventListener: function () {} }; };
  vm.createContext(sandbox);
  ["store.js", "toast.js", "search.js", "practice-daily.js"].concat((opts && opts.files) || []).forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8"), sandbox, { filename: f });
  });
  return { sandbox: sandbox, store: store };
}

function scoreOf(sb, item, q) {
  const query = sb.makeSearchQuery(q);
  const scored = sb.scoreSearchCached(item, function () { return sb.primarySearchFields(item); }, query);
  return scored ? scored.score : Infinity;
}

/* ---------- 搜尋 ---------- */
test("搜尋：詞義完全中排最前，例句唔入索引", function () {
  const sb = loadSite().sandbox;
  const exact = { th: "บน", rom: "bon", zh: "上面" };
  const contains = { th: "ข้างบน", rom: "khâang-bon", zh: "上面一點" };
  assert.ok(scoreOf(sb, exact, "上面") < scoreOf(sb, contains, "上面"));
  /* 例句有嗰個字、詞條本身冇：唔出卡 */
  const exampleOnly = { th: "ผ้า", rom: "phâa", zh: "布", example: "วางบนโต๊ะ", example_zh: "放在桌上面" };
  assert.equal(scoreOf(sb, exampleOnly, "上面"), Infinity);
});

test("搜尋：同義雙向（一起/一齊、地拖/拖把）", function () {
  const sb = loadSite().sandbox;
  const together = { th: "ด้วยกัน", rom: "dûai-gan", zh: "一齊、一起（口語 กัน gan）" };
  assert.ok(isFinite(scoreOf(sb, together, "一起")));
  assert.ok(isFinite(scoreOf(sb, together, "一齊")));
  const mop = { th: "ไม้ถูพื้น", rom: "mái-thǔu-phúuen", zh: "拖把" };
  assert.ok(isFinite(scoreOf(sb, mop, "地拖")));
  assert.ok(isFinite(scoreOf(sb, mop, "拖把")));
});

test("搜尋：拼音唔使聲調符號都中", function () {
  const sb = loadSite().sandbox;
  const item = { th: "ขอบคุณ", rom: "khòop-khun", zh: "謝謝" };
  assert.ok(isFinite(scoreOf(sb, item, "khoopkhun")));
  assert.ok(isFinite(scoreOf(sb, item, "ขอบคุณ")));
});

test("搜尋：數字詞打阿拉伯數字搵到，完全一樣先中唔撈埋其他數", function () {
  const sb = loadSite().sandbox;
  const one = { th: "หนึ่ง", rom: "nùeng", zh: "一" };
  const eleven = { th: "สิบเอ็ด", rom: "sìp-èt", zh: "十一" };
  const thousand = { th: "พัน", rom: "phan", zh: "千" };
  const together = { th: "ด้วยกัน", rom: "dûai-gan", zh: "一齊、一起（口語 กัน gan）" };
  assert.ok(isFinite(scoreOf(sb, one, "1")));
  assert.ok(isFinite(scoreOf(sb, one, "一")));
  assert.ok(isFinite(scoreOf(sb, eleven, "11")));
  assert.ok(isFinite(scoreOf(sb, eleven, "十一")));
  assert.ok(isFinite(scoreOf(sb, eleven, "１１")), "全形數字照中");
  assert.ok(isFinite(scoreOf(sb, thousand, "1000")));
  assert.ok(isFinite(scoreOf(sb, thousand, "1,000")), "千分位逗號照中");
  /* 別名完全一樣先中：搜 1 唔出十一／一起，搜 11 唔出「一」 */
  assert.equal(scoreOf(sb, eleven, "1"), Infinity);
  assert.equal(scoreOf(sb, together, "1"), Infinity);
  assert.equal(scoreOf(sb, one, "11"), Infinity);
  assert.equal(scoreOf(sb, thousand, "100"), Infinity);
});

test("gloss 重複守衛：數字兩種寫法同同一意思寫兩次都捉，正常寫法放行", function () {
  const { glossDupProblems } = require("./validate-text.js");
  assert.ok(glossDupProblems("一 1").length >= 1);
  assert.ok(glossDupProblems("千 1,000").length >= 1);
  assert.ok(glossDupProblems("十一 11").length >= 1);
  assert.ok(glossDupProblems("久、久").length >= 1);
  assert.ok(glossDupProblems("下班／下班").length >= 1);
  assert.deepEqual(glossDupProblems("一"), []);
  assert.deepEqual(glossDupProblems("十一"), []);
  assert.deepEqual(glossDupProblems("千"), []);
  assert.deepEqual(glossDupProblems("夜晚八點（20:00）"), [], "時間寫法唔受管");
  assert.deepEqual(glossDupProblems("一齊、一起（口語 กัน gan）"), []);
  assert.deepEqual(glossDupProblems("我買了蘋果、香蕉、蘋果，還有橙子。"), [], "長句列舉唔受管");
  /* 全語料 zh／zh_m 零違例（數據修完唔准再入） */
  let n = 0;
  ["data", "vocab", "scenarios", "grammar", "extras"].forEach(function (name) {
    const raw = fs.readFileSync(path.join(ROOT, "assets/data", name + ".json"), "utf8");
    JSON.parse(raw, function (k, v) {
      if ((k === "zh" || k === "zh_m") && typeof v === "string") {
        assert.deepEqual(glossDupProblems(v), [], name + "「" + v + "」");
        n++;
      }
      return v;
    });
  });
  assert.ok(n > 10000, "全語料掃描數量 " + n);
});

test("舊 gloss 收藏遷移：舊 bw 身份搬去條目／新身份，唔唔見", function () {
  const sb = loadSite(null, { files: ["data.js", "render.js"] }).sandbox;
  const reg = require("./registry-lib.js");
  /* 兩份 LEGACY_GLOSS_ALIASES（store.js／registry-lib.js）要一致 */
  assert.deepEqual(JSON.parse(JSON.stringify(sb.LEGACY_GLOSS_ALIASES)),
    JSON.parse(JSON.stringify(reg.LEGACY_GLOSS_ALIASES)));
  /* bd-alias.json 要有齊全部舊身份 alias */
  const bdAlias = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/bd-alias.json"), "utf8"));
  reg.LEGACY_GLOSS_ALIASES.forEach(function (row) {
    const oldBw = reg.bdKeyOf({ th: row[0], zh: row[1] });
    assert.ok(bdAlias.alias[oldBw], row[0] + "「" + row[1] + "」舊身份要有 alias");
  });
  /* 套用對照：舊 bw 收藏搬去詞條 key，舊 key 刪走 */
  sb.PROGRESS_INDEX = { catKeys: null, bankKeys: null, weakCats: null };
  sb.META = null;
  const oldOne = reg.bdKeyOf({ th: "หนึ่ง", zh: "一 1" });
  const oldMot = reg.bdKeyOf({ th: "หมด", zh: "完／完（gin mâi mòt＝吃不完）" });
  const newMot = reg.bdKeyOf({ th: "หมด", zh: "完（gin mâi mòt＝吃不完）" });
  sb.Store.set("fx", oldOne, true);
  sb.Store.set("fx", oldMot, true);
  const aliasMap = {};
  Object.keys(bdAlias.alias).forEach(function (k) {
    aliasMap[k] = { kind: bdAlias.alias[k][0], key: bdAlias.alias[k][1] };
  });
  sb.applyBreakdownTail(aliasMap, bdAlias.dupGroups);
  assert.equal(sb.Store.has("fw", "wd:w-0129"), true, "「一 1」舊收藏搬去詞條");
  assert.equal(sb.Store.has("fx", oldOne), false);
  assert.equal(sb.Store.has("fx", newMot), true, "對唔上條目嘅搬去新 bw 身份");
  assert.equal(sb.Store.has("fx", oldMot), false);
});

test("舊 gloss 進度遷移：v2 hash key 對返現行條目 id", function () {
  const sb = loadSite(null, { files: ["data.js", "render.js"] }).sandbox;
  const d = sb.Store.data();
  const oldHash = "wd:" + sb.contentHash("หนึ่ง\u0001一 1");
  d.v = 2;
  d.fw[oldHash] = 1;
  d.lw[oldHash] = 1;
  const data = { categories: [] };
  const bank = { groups: [{ id: "numbers", title_zh: "數字", words: [
    { id: "w-0129", th: "หนึ่ง", rom: "nùeng", zh: "一" }] }] };
  sb.migrateProgress(data, bank);
  assert.equal(sb.Store.has("fw", "wd:w-0129"), true);
  assert.equal(sb.Store.has("lw", "wd:w-0129"), true);
  assert.equal(sb.Store.has("fw", oldHash), false);
  assert.equal(sb.Store.data().v, 3);
});

/* ---------- 備份還原 ---------- */
test("備份：合併唔覆蓋，舊備份唔刪新進度", function () {
  const sb = loadSite().sandbox;
  sb.Store.set("lw", "wd:w-0001", true);
  sb.Store.set("fw", "wd:w-0002", true);
  const backup = sb.Store.snapshot();
  backup.progress.lw = { "wd:w-0003": 1 };
  backup.progress.fw = {};
  sb.Store.importBackup(backup);
  assert.equal(sb.Store.has("lw", "wd:w-0001"), true);
  assert.equal(sb.Store.has("lw", "wd:w-0003"), true);
  assert.equal(sb.Store.has("fw", "wd:w-0002"), true);
});

test("備份：snapshot 係副本，改佢唔郁本體", function () {
  const sb = loadSite().sandbox;
  sb.Store.set("lw", "wd:w-0001", true);
  const snap = sb.Store.snapshot();
  snap.progress.lw["wd:w-9999"] = 1;
  assert.equal(sb.Store.has("lw", "wd:w-9999"), false);
});

/* ---------- SRS / 錯題本 ---------- */
test("SRS：答錯入錯題本聽日到期，答啱入詞彙溫習池", function () {
  const sb = loadSite().sandbox;
  sb.Store.recordMistake("wd:w-0001", "match", false);
  assert.equal(sb.Store.mistakeCounts().total, 1);
  assert.equal(sb.Store.mistakeCounts().due, 0); /* 聽日先到期 */
  sb.Store.recordMistake("wd:w-0002", "match", true);
  assert.equal(sb.Store.srsCounts().total, 1);
  assert.equal(sb.Store.mistakeCounts().total, 1);
});

test("SRS：錯題搬池唔重複排程", function () {
  const sb = loadSite().sandbox;
  sb.Store.recordMistake("wd:w-0001", "match", true);
  assert.equal(sb.Store.srsCounts().total, 1);
  sb.Store.recordMistake("wd:w-0001", "match", false);
  assert.equal(sb.Store.srsCounts().total, 0);
  assert.equal(sb.Store.mistakeCounts().total, 1);
});

test("SRS：今日溫習上限狀態", function () {
  const sb = loadSite().sandbox;
  const before = sb.Store.reviewCapStatus();
  sb.Store.markReviewDone();
  const after = sb.Store.reviewCapStatus();
  assert.equal(after.doneToday, before.doneToday + 1);
  assert.equal(after.remaining, Math.max(0, before.remaining - 1));
});

/* ---------- 遊戲出題 ---------- */
test("每日挑戰：同日種子出同一組隨機數，唔同日唔同", function () {
  const sb = loadSite().sandbox;
  const a = sb.dailyRng("daily:2026-12-29");
  const b = sb.dailyRng("daily:2026-12-29");
  const c = sb.dailyRng("daily:2026-12-30");
  const seqA = [a(), a(), a()];
  assert.deepEqual(seqA, [b(), b(), b()]);
  assert.notDeepEqual(seqA, [c(), c(), c()]);
});

test("每日挑戰：洗牌係排列，唔改原陣列", function () {
  const sb = loadSite().sandbox;
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = sb.dailyShuffle(input, sb.dailyRng("x"));
  assert.deepEqual(out.slice().sort(function (x, y) { return x - y; }), input);
  assert.deepEqual(input, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("每日挑戰：干擾項唔撞答案同彼此", function () {
  const sb = loadSite().sandbox;
  const pool = [];
  for (let i = 0; i < 20; i++) {
    pool.push({ key: "wd:w-" + i, th: "th" + i, core: "core" + i, rom: "rom" + i });
  }
  const picked = sb.dailyWordDistractors(pool[0], pool, 3, sb.dailyRng("y"));
  assert.equal(picked.length, 3);
  const keys = picked.map(function (p) { return p.key; });
  assert.equal(new Set(keys).size, 3);
  assert.ok(keys.indexOf(pool[0].key) < 0);
});

test("錯誤邊界：localStorage 爆滿唔 throw，saveFailed 標記", function () {
  const sb = loadSite(null, { quota: true }).sandbox;
  sb.Store.set("lw", "wd:w-0001", true);
  assert.equal(sb.Store.saveFailed(), true);
  assert.equal(sb.Store.has("lw", "wd:w-0001"), true); /* 記憶體仲有，唔白屏 */
});

/* ---------- 情景頁分組同搜尋 ---------- */
test("情景：40 個恰好入一組，搜尋中文／拼音命中，零結果空", function () {
  const sb = loadSite(null, { files: ["scenarios.js"] }).sandbox;
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/scenarios.json"), "utf8"));
  const groups = sb.scenGroupsOf(pack);
  const ids = groups.reduce(function (all, g) { return all.concat(g.items.map(function (s) { return s.id; })); }, []);
  assert.equal(ids.length, pack.scenarios.length);
  assert.equal(new Set(ids).size, pack.scenarios.length);
  assert.ok(sb.scenSearch(pack, "咖啡").some(function (h) { return h.s.id === "cafe"; }));
  assert.ok(sb.scenSearch(pack, "的士").some(function (h) { return h.s.id === "taxi"; }));
  assert.ok(sb.scenSearch(pack, "taxi").some(function (h) { return h.s.id === "taxi"; }));
  assert.ok(sb.scenSearch(pack, "租屋").some(function (h) { return h.s.id === "renting-room"; }));
  assert.ok(sb.scenSearch(pack, "充電").some(function (h) { return h.s.id === "borrow-charger"; }));
  assert.equal(sb.scenSearch(pack, "zzzzqqqq").length, 0);
});

test("情景收藏計數：包 dl 對話句，同一內容去重只計一次", function () {
  const sb = loadSite(null, { files: ["scenarios.js"] }).sandbox;
  const item = { id: "a-9001", th: "ขอบคุณ", zh: "謝謝" };
  const pack = { scenarios: [{ id: "x", category: "social", title_zh: "x", setting_zh: "x",
    exchanges: [{ ask: { id: "q-9001", th: "อะไร", zh: "什麼" }, answers: [item] }],
    full_dialogue: [{ id: "d-9001", th: "ขอบคุณ", zh: "謝謝" }] }] };
  assert.equal(sb.scenFavCount(pack), 0);
  sb.Store.set("fx", "sa:a-9001", true);
  sb.Store.set("fx", "dl:d-9001", true);
  assert.equal(sb.scenFavCount(pack), 1, "答案同對話句同一內容只計一次");
  sb.Store.set("fx", "sq:q-9001", true);
  assert.equal(sb.scenFavCount(pack), 2);
});

test("情景最近睇過：cap 6、去重、壞資料唔死", function () {
  const sb = loadSite(null, { files: ["scenarios.js"] }).sandbox;
  for (let i = 0; i < 8; i++) sb.Store.scenRemember("s" + i);
  assert.equal(sb.Store.scenRecentIds().length, 6);
  assert.equal(sb.Store.scenRecentIds()[0], "s7");
  sb.Store.scenRemember("s5");
  assert.equal(sb.Store.scenRecentIds()[0], "s5");
  assert.equal(new Set(sb.Store.scenRecentIds()).size, sb.Store.scenRecentIds().length);
  sb.localStorage.setItem(sb.SCEN_RECENT_KEY, "{壞json");
  assert.equal(sb.Store.scenRecentIds().length, 0);
  sb.localStorage.setItem(sb.SCEN_RECENT_KEY, JSON.stringify(["a", "a", 123, null, "b"]));
  assert.equal(sb.Store.scenRecentIds().join(","), "a,b");
});

test("情景分類單一來源：組定義喺 scenarios.json，meta 鏡像一致，未知組唔入", function () {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/scenarios.json"), "utf8"));
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/meta.json"), "utf8"));
  assert.deepEqual(meta.scenarioGroups, pack.scenario_groups);
  assert.equal(pack.scenario_groups[0].id, "social", "社交第一");
  const ids = pack.scenario_groups.map(function (g) { return g.id; });
  assert.equal(new Set(ids).size, ids.length);
  pack.scenarios.forEach(function (sc) { assert.ok(ids.includes(sc.category), sc.id); });
  assert.ok(!ids.includes("unknown-group"));
  const sb = loadSite(null, { files: ["scenarios.js"] }).sandbox;
  /* 舊 cache：pack 冇 scenario_groups，用 META 鏡像照分組 */
  sb.META = meta;
  const oldPack = { scenarios: pack.scenarios };
  assert.equal(sb.scenGroupsOf(oldPack).length, pack.scenario_groups.length);
  /* 兩邊都冇：落其他情景桶，唔白屏唔唔見 */
  sb.META = null;
  const bare = sb.scenGroupsOf(oldPack);
  assert.equal(bare.length, 1); assert.equal(bare[0].id, "other");
  assert.equal(bare[0].items.length, pack.scenarios.length);
});

/* ---------- audit 三邊對數（index／sw 預載／磁碟） ---------- */
test("audit 三邊對數：孤兒、漏預載、多餘、重複、次序、註解扮預載全部捉到", function () {
  const { parseIndexScripts, parsePrecache, reconcileAssets } = require("./audit-lib.js");
  const idx = parseIndexScripts(
    '<!-- <script src="assets/js/ghost.js"></script> -->' +
    '<script src="assets/js/a.js"></script><script src="assets/js/b.js"></script>');
  assert.deepEqual(idx, ["assets/js/a.js", "assets/js/b.js"], "註解入面嘅 script 唔計");
  const pre = parsePrecache('var PRECACHE = [\n "./", /* "assets/js/a.js" 註解扮預載 */\n "assets/js/b.js",\n "assets/data/meta.json"\n];');
  assert.deepEqual(pre, ["./", "assets/js/b.js", "assets/data/meta.json"], "註解入面嘅路徑唔計");
  assert.throws(function () { parsePrecache("var PRECACHE = buildList();"); });
  const diskJs = ["assets/js/a.js", "assets/js/b.js"];
  const diskData = ["assets/data/meta.json"];
  const good = ["./", "index.html", "assets/style.css", "assets/manifest.webmanifest", "assets/icon.svg", "assets/js/a.js", "assets/js/b.js", "assets/data/meta.json"];
  assert.deepEqual(reconcileAssets(idx, good, diskJs, diskData), []);
  assert.ok(reconcileAssets(idx, good, diskJs.concat("assets/js/orphan.js"), diskData)
    .some(function (p) { return p.includes("孤兒"); }));
  assert.ok(reconcileAssets(idx, good.filter(function (p) { return p !== "assets/js/b.js"; }), diskJs, diskData)
    .some(function (p) { return p.includes("預載漏咗"); }));
  assert.ok(reconcileAssets(idx, good.concat("assets/js/gone.js"), diskJs, diskData)
    .some(function (p) { return p.includes("多咗"); }));
  assert.ok(reconcileAssets(idx.concat("assets/js/a.js"), good, diskJs, diskData)
    .some(function (p) { return p.includes("重複"); }));
  assert.ok(reconcileAssets(idx, good.slice(0,5).concat(["assets/js/b.js", "assets/js/a.js", "assets/data/meta.json"]), diskJs, diskData)
    .some(function (p) { return p.includes("次序"); }));
  assert.ok(reconcileAssets(idx, good, diskJs, diskData.concat("assets/data/new.json"))
    .some(function (p) { return p.includes("資料檔"); }));
  assert.ok(reconcileAssets(idx, good.filter(function (p) { return p !== "assets/style.css"; }), diskJs, diskData)
    .some(function (p) { return p.includes("shell"); }), "style.css 唔預載要捉");
  assert.deepEqual(parsePrecache('var PRECACHE = [\n // "assets/js/a.js"\n "assets/js/b.js"\n];'),
    ["assets/js/b.js"], "行註解扮預載唔計");
  assert.deepEqual(parseIndexScripts('<!<!-- -->-- <script src="assets/js/ghost.js"></script> -->' +
    '<script src="assets/js/a.js"></script>'), ["assets/js/a.js"], "巢狀註解要剝清");
});

/* ---------- meta 自動產生 ---------- */
test("meta 產生器：細 fixture 人手數期望值，唔用真資料自證", function () {
  const { buildMeta, diffPaths } = require("./meta-lib.js");
  const data = { title_zh: "T", subtitle_zh: "S", categories: [
    { id: "a", title_zh: "甲", desc_zh: "d1", phrases: [{}, {}], vocab: [{}],
      dialogue: { lines: [{}, {}, {}] } },
    { id: "b", title_zh: "乙", desc_zh: "d2", phrases: [{}], vocab: [],
      dialogue: { lines: [] } } ] };
  const vocab = { groups: [
    { stage: 1, words: [{}, {}] }, { stage: 2, words: [{}] },
    { stage: 3, words: [{}, {}, {}] } ] };
  const scen = { scenario_groups: [{ id: "social", title: "社交傾計", desc: "閒聊" }],
    scenarios: [{ id: "s1", category: "social", title_zh: "情",
    setting_zh: "設", exchanges: [{ answers: [{}, {}] }, { answers: [{}] }] }] };
  const gram = { sections: [{}, {}], sentence_patterns: [{}],
    function_words: { groups: [{ items: [{}, {}] }] }, exercises: [{}, {}, {}] };
  const extras = { slang: { entries: [{}] },
    songs: { songs: [{ vocab: [{}, {}] }] }, quiz: { questions: [{}, {}] },
    appendix: { sections: [{}] } };
  const m = buildMeta(data, vocab, scen, gram, extras);
  assert.deepEqual(m.stats, { categories: 2, phrases: 3, vocab: 1, dialogues: 2, dialogue_lines: 3 });
  assert.deepEqual(m.vocabStats, { groups: 3, words: 6, stage1: 2, stage2: 1, stage3_nouns: 3 });
  assert.equal(m.scenarios[0].exchangeCount, 2);
  assert.equal(m.scenarios[0].answerCount, 3);
  assert.equal(m.teachingSectionCount, 3);
  assert.deepEqual(m.scenarioGroups, [{ id: "social", title: "社交傾計", desc: "閒聊" }]);
  assert.equal(m.grammarFunctionWordCount, 2);
  /* negative：改壞任何一處 diffPaths 都要捉 */
  assert.deepEqual(diffPaths(m, JSON.parse(JSON.stringify(m))), []);
  const bad1 = JSON.parse(JSON.stringify(m)); bad1.stats.phrases = 99;
  assert.ok(diffPaths(m, bad1).some(function (d) { return d.includes("stats.phrases"); }));
  const bad2 = JSON.parse(JSON.stringify(m)); delete bad2.scenarios;
  assert.ok(diffPaths(m, bad2).some(function (d) { return d.includes("scenarios"); }));
  const bad3 = JSON.parse(JSON.stringify(m)); bad3.handField = 1;
  assert.ok(diffPaths(m, bad3).some(function (d) { return d.includes("未知欄位"); }));
  const badProto = JSON.parse(JSON.stringify(m)); badProto.toString = 1; badProto.constructor = 2;
  assert.ok(diffPaths(m, badProto).some(function (d) { return d.includes("未知欄位"); }),
    "prototype 名未知欄位都要捉");
  assert.equal(m.title_zh, "T"); assert.equal(m.grammarSectionCount, 2);
  assert.equal(m.grammarPatternCount, 1); assert.equal(m.slangCount, 1);
  assert.equal(m.songCount, 1); assert.equal(m.songVocabCount, 2);
  assert.equal(m.quizCount, 2); assert.equal(m.appendixSectionCount, 1);
  assert.deepEqual(m.categories[0], { id: "a", title_zh: "甲", desc_zh: "d1",
    phraseCount: 2, vocabCount: 1 });
  const bad4 = JSON.parse(JSON.stringify(m)); bad4.categories[0].title_zh = "改咗";
  assert.ok(diffPaths(m, bad4).some(function (d) { return d.includes("title_zh"); }));
});

/* ---------- 遊戲 id 單一來源＋favContentKey 交叉 ---------- */
test("遊戲 id 清單 snapshot 鎖死，只准加唔准刪改名", function () {
  const sb = loadSite().sandbox;
  assert.deepEqual(Array.from(sb.GAME_IDS),
    ["match", "listen", "tone", "dict", "scenario", "fill", "price", "order", "daily", "shadow"]);
  assert.deepEqual(Array.from(sb.MB_SOURCES),
    ["review", "match", "listen", "tone", "quiz", "exercises", "dict", "scenario", "fill", "price", "order", "daily", "shadow"]);
  ["data.js", "extras.js"].forEach(function (f) {
    const src = fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8");
    assert.ok(!src.includes('"match", "listen", "tone"'), f + " 唔准再抄遊戲 id 清單");
  });
});

test("favContentKey 兩份實現等價兼有語意錨點，全語料對跑", function () {
  const sb = loadSite().sandbox;
  vm.runInContext(fs.readFileSync(path.join(ROOT, "assets/js/render.js"), "utf8"), sb, { filename: "render.js" });
  const reg = require("./registry-lib.js");
  const cases = [
    ["fp", "ขอบคุณ ครับ", "謝謝", "ขอบคุณครับ"],
    ["fp", "ขอบคุณ", "唔同中文都同 key", "ขอบคุณ"],
    ["fw", "น้ำ", "水", "น้ำ\u0001水"],
    ["fw", "วันนี้", "今天", "วันนี้\u0001今日"],
    ["fw", "เมื่อวาน", "噚日", "เมื่อวาน\u0001尋日"],
    ["fw", "เมื่อวาน", "琴日", "เมื่อวาน\u0001尋日"],
    ["fx", null, undefined, "\u0001"],
  ];
  cases.forEach(function (c) {
    assert.equal(sb.favContentKey(c[0], c[1], c[2]), c[3]);
    assert.equal(reg.favContentKey(c[0], c[1], c[2]), c[3]);
  });
  assert.notEqual(sb.favContentKey("fw", "น้ำ", "水"), sb.favContentKey("fw", "น้ำ", "湯"));
  /* 全語料：五份資料全部 th/zh 對，兩邊輸出逐對相等 */
  let n = 0;
  ["data", "vocab", "scenarios", "grammar", "extras"].forEach(function (name) {
    const raw = fs.readFileSync(path.join(ROOT, "assets/data", name + ".json"), "utf8");
    JSON.parse(raw, function (k, v) {
      if (v && typeof v === "object" && typeof v.th === "string" && typeof v.zh === "string") {
        assert.equal(sb.favContentKey("fx", v.th, v.zh), reg.favContentKey("fx", v.th, v.zh));
        n++;
      }
      return v;
    });
  });
  assert.ok(n > 3000, "全語料對跑數量 " + n);
});

test("顯示清單集合同 schema 清單等價（WEAK_GAMES／MB_SOURCE_ZH）", function () {
  const sb = loadSite().sandbox;
  vm.runInContext(fs.readFileSync(path.join(ROOT, "assets/js/practice-mistakes.js"), "utf8"), sb, { filename: "practice-mistakes.js" });
  assert.deepEqual(Array.from(sb.WEAK_GAMES, function (g) { return g[0]; }).sort(),
    Array.from(sb.GAME_IDS).sort());
  assert.deepEqual(Object.keys(sb.MB_SOURCE_ZH).sort(), Array.from(sb.MB_SOURCES).sort());
});

/* ---------- 效能預算＋版面動畫守衛（negative test 證明捉得到） ---------- */
test("效能預算：超標逐項出警告，啱啱好唔出", function () {
  const { checkPerfBudget, PERF_BUDGET } = require("./audit-lib.js");
  assert.equal(PERF_BUDGET.firstScreenGzipKB, 250);
  assert.equal(PERF_BUDGET.singleJsGzipKB, 25);
  assert.equal(PERF_BUDGET.cssGzipKB, 20);
  assert.equal(PERF_BUDGET.packGzipKB, 300);
  assert.equal(PERF_BUDGET.metaRawKB, 40);
  assert.ok(PERF_BUDGET.precacheGzipKB <= 1638);
  const atBudget = { firstScreenGzipKB: 250, cssGzipKB: 20, precacheGzipKB: 1638,
    singleJs: [{ file: "a.js", kb: 25 }], packs: [{ file: "data.json", kb: 300 }] };
  assert.deepEqual(checkPerfBudget(atBudget), []);
  const over = checkPerfBudget({ firstScreenGzipKB: 251, cssGzipKB: 21,
    precacheGzipKB: 1639, singleJs: [{ file: "big.js", kb: 26 }],
    packs: [{ file: "vocab.json", kb: 301 }] });
  assert.equal(over.length, 5);
  assert.ok(over.some((w) => w.includes("首屏")));
  assert.ok(over.some((w) => w.includes("big.js")));
  assert.ok(over.some((w) => w.includes("vocab.json")));
  assert.ok(over.some((w) => w.includes("SW 預載")));
});

test("版面動畫零容忍：width/height transition 同 keyframes 全部捉", function () {
  const { findLayoutAnimations } = require("./audit-lib.js");
  assert.deepEqual(findLayoutAnimations(
    ".a{transition:transform .2s ease,opacity .2s ease}" +
    "@keyframes pop{from{transform:scale(.9);opacity:0}to{transform:scale(1);opacity:1}}"), []);
  assert.ok(findLayoutAnimations(".bar span{transition:width .35s ease}").length >= 1);
  assert.ok(findLayoutAnimations(".a{transition-property:height}").length >= 1);
  assert.ok(findLayoutAnimations(".a{transition:all .2s}").length >= 1);
  assert.ok(findLayoutAnimations(
    "@keyframes grow{from{width:0}to{width:100%}}").length >= 1);
  assert.ok(findLayoutAnimations(
    "@keyframes slide{from{margin-top:0}to{margin-top:8px}}").length >= 1);
  /* 註解入面提 width transition 唔算違例；靜態 width 宣告唔算動畫 */
  assert.deepEqual(findLayoutAnimations(
    "/* 舊版 transition:width 已改 scaleX */ .a{width:100%;transition:transform .2s}"), []);
  /* 真 style.css 必須零違例 */
  const css = fs.readFileSync(path.join(ROOT, "assets/style.css"), "utf8");
  assert.deepEqual(findLayoutAnimations(css), []);
});

test("全域函數重名守衛：兩份檔同名捉到，唔同名放行", function () {
  const { findDuplicateGlobals } = require("./audit-lib.js");
  assert.deepEqual(findDuplicateGlobals([
    { file: "a.js", src: "function foo() {}\nfunction bar() {}" },
    { file: "b.js", src: "function baz() {}" }]), []);
  const dups = findDuplicateGlobals([
    { file: "a.js", src: "function foo() {}" },
    { file: "b.js", src: "function foo() {}" }]);
  assert.equal(dups.length, 1);
  assert.ok(dups[0].includes("foo") && dups[0].includes("a.js"));
  /* 縮排入面嘅內層 function 唔係全域，唔好誤報 */
  assert.deepEqual(findDuplicateGlobals([
    { file: "a.js", src: "function outer() {\n  function inner() {}\n}" },
    { file: "b.js", src: "function inner() {}" }]), []);
});

test("進度條 exbarStyle：scaleX 唔用 width，夾 0–100", function () {
  const sb = loadSite().sandbox;
  assert.equal(sb.exbarStyle(0), "transform:scaleX(0)");
  assert.equal(sb.exbarStyle(50), "transform:scaleX(0.5)");
  assert.equal(sb.exbarStyle(100), "transform:scaleX(1)");
  assert.equal(sb.exbarStyle(150), "transform:scaleX(1)");
  assert.equal(sb.exbarStyle(-20), "transform:scaleX(0)");
  assert.equal(sb.exbarStyle("壞"), "transform:scaleX(0)");
});

/* ---------- 情景 ScenNav／Store 最近／共用搜尋原語 ---------- */
test("情景最近入 Store API：唔入備份 snapshot，clearAll 一齊清", function () {
  const sb = loadSite().sandbox;
  sb.Store.scenRemember("cafe");
  sb.Store.scenRemember("taxi");
  assert.deepEqual(Array.from(sb.Store.scenRecentIds()), ["taxi", "cafe"]);
  const snap = JSON.stringify(sb.Store.snapshot());
  assert.ok(!snap.includes("cafe") && !snap.includes("thai-scen-recent"),
    "最近睇過唔入備份");
  sb.Store.clearAll();
  assert.deepEqual(Array.from(sb.Store.scenRecentIds()), []);
});

test("ScenNav state 集中：預設值同寫入", function () {
  const sb = loadSite(null, { files: ["scenarios.js"] }).sandbox;
  assert.equal(sb.ScenNav.searchQ, "");
  assert.equal(sb.ScenNav.lastList, "#/scenarios");
  assert.equal(sb.ScenNav.restoreOnReturn, null);
  sb.ScenNav.lastList = "#/scenarios/food";
  assert.equal(sb.ScenNav.lastList, "#/scenarios/food");
  /* 舊散全域唔應該再存在 */
  assert.equal(typeof sb.scenSearchQ, "undefined");
  assert.equal(typeof sb.scenLastList, "undefined");
});

test("共用搜尋原語：normLooseLatin 剝拉丁聲調唔剝泰文，sortByRank 穩定", function () {
  const sb = loadSite(null, { files: ["scenarios.js"] }).sandbox;
  assert.equal(sb.normLooseLatin("Khâang-Bon"), "khaangbon");
  assert.equal(sb.normLooseLatin("ขอบคุณ"), "ขอบคุณ", "泰文原封");
  assert.equal(sb.scenNorm("Café"), sb.normLooseLatin("Café"));
  const hits = [{ id: "a", rank: 2 }, { id: "b", rank: 0 },
    { id: "c", rank: 2 }, { id: "d", rank: 1 }];
  assert.deepEqual(Array.from(sb.sortByRank(hits), (h) => h.id),
    ["b", "d", "a", "c"], "同 rank 保持原次序");
  /* 情景搜尋排序不變：標題命中排 setting/問答之前 */
  const pack = JSON.parse(fs.readFileSync(
    path.join(ROOT, "assets/data/scenarios.json"), "utf8"));
  const ranks = sb.scenSearch(pack, "咖啡").map((h) => h.rank);
  assert.deepEqual(ranks, ranks.slice().sort((x, y) => x - y));
});

test("語序色塊角色族同句型 SRS key", function () {
  const sb = loadSite().sandbox;
  assert.equal(sb.roleFamily("主詞"), 0);
  assert.equal(sb.roleFamily("動詞"), 1);
  assert.equal(sb.roleFamily("受詞"), 2);
  assert.equal(sb.roleFamily("程度"), 3);
  assert.equal(sb.roleFamily("介詞"), 4);
  assert.equal(sb.roleFamily("疑問詞"), 5);
  assert.equal(sb.roleFamily("禮貌助詞"), 6);
  assert.equal(sb.roleFamily(""), 6);
  assert.equal(sb.Store.recordMistake("gp:t-0022", "exercises", true), true);
  assert.ok(sb.Store.data().srs["gp:t-0022"], "句型答啱入 SRS");
});

/* ---------- 路由表完整性 ---------- */
test("路由表：舊連結 redirect 優先、未知落 fallback、逐條編碼齊", function () {
  const sb = {};
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "assets/js/routes.js"), "utf8"),
    sb, { filename: "routes.js" });
  /* 舊連結三條 */
  assert.equal(sb.routeFor("grammar", "exercises").redirect, "#/practice/exercises");
  assert.equal(sb.routeFor("review", "").redirect, "#/practice/review");
  assert.equal(sb.routeFor("quiz", "").redirect, "#/practice/quiz");
  /* grammar 本身唔俾 redirect 遮 */
  assert.equal(sb.routeFor("grammar", "").render, "renderGrammar");
  assert.equal(sb.routeFor("grammar", "patterns").render, "renderGrammar");
  /* 練習子頁精確鍵、列表、未知 tail 落 practice 本身 */
  assert.equal(sb.routeFor("practice", "review").render, "renderReview");
  assert.equal(sb.routeFor("practice", "quiz").render, "renderQuiz");
  assert.equal(sb.routeFor("practice", "").progressCatch, true);
  assert.equal(sb.routeFor("practice", "match").render, "renderPractice");
  assert.equal(sb.routeFor("practice", "唔存在").render, "renderPractice");
  /* 未知 head fallback（null，app 落主頁） */
  assert.equal(sb.routeFor("唔存在", ""), null);
  assert.equal(sb.routeFor("", "").render, "renderHome");
  /* 逐條：有 title；render 同 redirect 二揀一；load 名合法；
     args 編碼合法；extrasAt 指向 load 入面 */
  const loaders = ["data", "vocab", "scenarios", "grammar", "extras", "progress"];
  Object.keys(sb.ROUTES).forEach(function (key) {
    const r = sb.ROUTES[key];
    assert.ok(r.title, key + " 冇 title");
    assert.ok(!!r.render !== !!r.redirect, key + " render/redirect 要二揀一");
    (r.load || []).forEach(function (n) {
      assert.ok(loaders.includes(n), key + " load 名唔合法 " + n);
    });
    (r.args || []).forEach(function (a) {
      assert.ok(["META", "tail", "head", "empty", "appendixFlag", "grammarFocus"]
        .includes(a) || /^load\d+$/.test(a), key + " args 編碼唔合法 " + a);
      if (/^load\d+$/.test(a)) {
        assert.ok(r.load && r.load[Number(a.slice(4))], key + " " + a + " 超出 load");
      }
    });
    if (r.extrasAt !== undefined) assert.equal(r.load[r.extrasAt], "extras", key);
    if (r.redirect) assert.ok(r.redirect.startsWith("#/"), key);
  });
  /* DISPATCH 登記齊表入面每個 render 名，函數真係定義咗 */
  const appSrc = fs.readFileSync(path.join(ROOT, "assets/js/app.js"), "utf8");
  const allJs = fs.readdirSync(path.join(ROOT, "assets/js"))
    .map((f) => fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8")).join("\n");
  const renderNames = new Set(Object.values(sb.ROUTES)
    .map((r) => r.render).filter(Boolean));
  renderNames.forEach(function (name) {
    assert.ok(appSrc.includes(name + ": " + name), "DISPATCH 漏登記 " + name);
    assert.ok(allJs.includes("function " + name + "("), name + " 冇定義");
  });
  assert.equal(Object.keys(sb.PRACTICE_TITLES).length, 14);
  /* 標題/nav 同舊 TITLES/NAVMAP 快照一致 */
  const titles = { "": "泰文學習", sentences: "句子分類", vocab: "詞語",
    scenarios: "情景問答", grammar: "文法教室", quiz: "詞彙測驗",
    slang: "俚語聽得明", songs: "歌曲學泰文", generator: "產生器",
    appendix: "發音同附錄", practice: "練習", guide: "發音同附錄",
    roadmap: "學習路線", dialogues: "全部對話", path: "學習路線",
    favorites: "我嘅收藏", review: "今日溫習", backup: "進度備份／還原",
    category: "句子分類", scenario: "情景問答", search: "搜尋詞語" };
  Object.keys(titles).forEach(function (head) {
    assert.equal(sb.ROUTES[head].title, titles[head], head + " title 走樣");
  });
  assert.equal(sb.ROUTES.category.back, "#/sentences");
  assert.equal(sb.ROUTES[""].nav, "home");
  assert.equal(sb.ROUTES.generator.nav, "grammar");
});

test("prototype key 網址唔 crash：未知落 fallback", function () {
  const sb = loadSite(null, { files: ["routes.js", "scenarios.js",
    "practice-fill-price.js"] }).sandbox;
  /* #/constructor、#/toString 呢啲 head 唔係 route，返 null 落主頁 */
  ["constructor", "toString", "hasOwnProperty", "__proto__",
   "valueOf", "prototype"].forEach(function (head) {
    assert.equal(sb.routeFor(head, ""), null, head);
    assert.equal(sb.routeFor(head, "constructor"), null, head + "/constructor");
  });
  /* #/practice/constructor 落返練習列表，唔入假遊戲 */
  assert.equal(sb.routeFor("practice", "constructor").render, "renderPractice");
  assert.equal(sb.routeFor("practice", "toString").render, "renderPractice");
  assert.equal(sb.routeFor("grammar", "constructor").render, "renderGrammar");
  /* 查表原語同各表：prototype key 一律當冇 */
  assert.equal(sb.ownValue(sb.PRACTICE_TITLES, "constructor"), undefined);
  assert.equal(sb.ownValue(sb.PRACTICE_TITLES, "review"), "今日溫習");
  assert.equal(sb.ownValue(sb.QG_DEFS, "constructor"), undefined);
  assert.ok(sb.ownValue(sb.QG_DEFS, "fill"));
  assert.equal(sb.renderQgPage("constructor"), undefined);
  assert.equal(sb.ownValue(null, "constructor"), undefined);
  /* 情景搜尋打 prototype 字唔 crash，照常返陣列 */
  const pack = JSON.parse(fs.readFileSync(
    path.join(ROOT, "assets/data/scenarios.json"), "utf8"));
  assert.ok(Array.isArray(sb.scenSearch(pack, "constructor")));
  assert.ok(Array.isArray(sb.scenSearch(pack, "toString")));
});

test("ScenNav.restoreOnReturn 有 writer，唔係死路", function () {
  /* 類守衛：restoreOnReturn 唔可以淨係 app.js 讀＋清 null，
     一定要有其他檔案寫入目標 hash，唔係還原分支永遠行唔到 */
  const jsDir = path.join(ROOT, "assets/js");
  const writers = fs.readdirSync(jsDir).filter(function (f) {
    if (f === "app.js" || f === "scenarios.js") return false;
    const src = fs.readFileSync(path.join(jsDir, f), "utf8");
    return /ScenNav\.restoreOnReturn\s*=\s*(?!null\b)/.test(src);
  });
  assert.ok(writers.includes("ui.js"),
    "header 返回掣（ui.js）要寫 restoreOnReturn，現有 writer：" + writers);
  const appSrc = fs.readFileSync(path.join(jsDir, "app.js"), "utf8");
  assert.ok(appSrc.includes("ScenNav.restoreOnReturn === prevHash"),
    "app.js 要讀 restoreOnReturn 還原捲動");
});

/* ---------- validator 拆分 fixture ---------- */
test("validator 原語：重複 id、男女版唔成對、重複 gloss 都捉到", function () {
  const { createValidator } = require("./validate-lib.js");
  const ctx = createValidator({});
  ctx.regId("x-0001", "fixture");
  ctx.regId("x-0001", "fixture");
  ctx.regId("", "fixture");
  assert.equal(ctx.problems.length, 2);
  const ctx2 = createValidator({});
  ctx2.checkGender({ th: "สวัสดีค่ะ", rom: "sà-wàt-dii khâ" }, "fixture", true, false);
  assert.ok(ctx2.problems.length >= 1, "女版冇男版要報錯");
  const ctx3 = createValidator({});
  ctx3.checkGender({ th: "สวัสดีค่ะ", rom: "sà-wàt-dii khâ",
    th_m: "สวัสดีครับ", rom_m: "sà-wàt-dii khráp" }, "fixture", true, false);
  assert.equal(ctx3.problems.length, 0);
  const ctx4 = createValidator({});
  ctx4.checkDuplicateGloss([
    { th: "กิน", zh: "食飯" }, { th: "ข้าว", zh: "食飯" }], "fixture");
  assert.ok(ctx4.problems.length >= 1, "唔同詞同一 gloss 要報錯");
  const ctx5 = createValidator({});
  ctx5.checkDuplicateGloss([
    { th: "กิน", zh: "食" }, { th: "ข้าว", zh: "飯" }], "fixture");
  assert.equal(ctx5.problems.length, 0);
});

/* ---------- toast 時間界線 ---------- */
test("toastMsFor：短 1.2s／中 1.5s／長 2.2s，ms 覆寫優先", function () {
  const sb = {};
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "assets/js/toast.js"), "utf8"),
    sb, { filename: "toast.js" });
  assert.equal(sb.toastMsFor(0), 1200);
  assert.equal(sb.toastMsFor(24), 1200);
  assert.equal(sb.toastMsFor(25), 1500);
  assert.equal(sb.toastMsFor(60), 1500);
  assert.equal(sb.toastMsFor(61), 2200);
  assert.equal(sb.toastMsFor(500), 2200);
  assert.equal(sb.toastMsFor(10, 9999), 9999);
  assert.equal(sb.toastMsFor(500, 300), 300);
  assert.equal(sb.TOAST_MAX, 4);
});

/* ---------- chipRowHtml fixture ---------- */
test("chipRowHtml：esc、aria-current/pressed、count、rowId", function () {
  /* ui.js 頂層綁 DOM listener，抽 chipRowHtml 原文入 sandbox 驗 */
  const sb = loadSite().sandbox;
  const uiSrc = fs.readFileSync(path.join(ROOT, "assets/js/ui.js"), "utf8");
  const fnSrc = uiSrc.slice(uiSrc.indexOf("function chipRowHtml"),
    uiSrc.indexOf("/* ---------- 漢堡選單"));
  vm.runInContext(fnSrc, sb);
  const link = sb.chipRowHtml([
    { label: "全部", href: "#/sentences", on: true, aria: "current" },
    { label: "<b>咖啡</b>", href: '#/category/x"y', on: false, aria: "current" },
    { label: "餐廳", count: 12, href: "#/category/food", on: false, aria: "current" }
  ]);
  assert.ok(link.startsWith('<div class="chiprowwrap"><div class="chiprow">'));
  assert.ok(link.includes('<a class="chip on" href="#/sentences" aria-current="page">全部</a>'));
  assert.ok(link.includes("&lt;b&gt;咖啡&lt;/b&gt;"), "label 要 esc");
  assert.ok(!link.includes('href="#/category/x"y"'), "href 要 esc 引號");
  assert.equal((link.match(/aria-current/g) || []).length, 1, "淨選中嗰粒有 aria-current");
  assert.ok(link.includes("餐廳（12）"));
  const btn = sb.chipRowHtml([
    { label: "階段一", dataName: "stage", dataValue: 1, on: true, aria: "pressed" },
    { label: "階段二", dataName: "stage", dataValue: '2"', on: false, aria: "pressed" }
  ], { rowId: "stageRow" });
  assert.ok(btn.includes('<div class="chiprow" id="stageRow">'));
  assert.ok(btn.includes('data-stage="1" aria-pressed="true"'));
  assert.ok(btn.includes('aria-pressed="false"'), "未選中都要 aria-pressed=false");
  assert.ok(!btn.includes('data-stage="2""'), "dataValue 要 esc");
  const bare = sb.chipRowHtml([{ label: "最近", href: "#/scenario/cafe" }], { bare: true });
  assert.equal(bare, '<a class="chip" href="#/scenario/cafe">最近</a>');
});

/* ---------- 備份核心：negative + 舊備份還原 drill ---------- */
test("備份驗證 negative：錯 app/版本/JSON/key/設定全部拒收唔寫入", function () {
  const sb = loadSite(null, { files: ["backup.js"] }).sandbox;
  const api = sb.ThaiProgressBackup;
  assert.ok(api && api.create && api.fileName && api.validateText && api.validateObject);
  const before = JSON.stringify(sb.Store.snapshot());
  const good = { app: "thai-learning", type: "progress-backup", version: 1,
    progress: { v: 3, lp: {}, lw: {}, fp: {}, fw: {} }, prefs: {} };
  const bads = [
    "", "唔係 JSON", "{}", JSON.stringify({ app: "other" }),
    JSON.stringify(Object.assign({}, good, { version: 99 })),
    JSON.stringify(Object.assign({}, good, { version: 0 })),
    JSON.stringify(Object.assign({}, good, { progress: null })),
    JSON.stringify(Object.assign({}, good, { prefs: { gender: "x" } })),
    JSON.stringify(Object.assign({}, good, { prefs: { speed: 5 } })),
    JSON.stringify(Object.assign({}, good,
      { progress: { v: 3, lp: { "唔合法key": 1 }, lw: {}, fp: {}, fw: {} } })),
    JSON.stringify(Object.assign({}, good,
      { progress: { v: 99, lp: {}, lw: {}, fp: {}, fw: {} } })),
    "x".repeat(2 * 1024 * 1024 + 1),
    /* prototype key 扮遊戲 id：必須拒收，唔准污染 Object.prototype */
    '{"app":"thai-learning","type":"progress-backup","version":1,"progress":{"v":3,"lp":{},"lw":{},"fp":{},"fw":{},"gm":{"__proto__":{"done":123,"correct":1}}},"prefs":{}}',
    JSON.stringify(Object.assign({}, good,
      { progress: { v: 3, lp: {}, lw: {}, fp: {}, fw: {}, gm: { "constructor": { done: 1 } } } })),
    JSON.stringify(Object.assign({}, good,
      { progress: { v: 3, lp: {}, lw: {}, fp: {}, fw: {}, gm: { "toString": { done: 1 } } } }))
  ];
  bads.forEach(function (text) {
    assert.throws(function () { api.validateText(text); },
      function (e) { return e.isBackupError === true; });
  });
  assert.equal(JSON.stringify(sb.Store.snapshot()), before, "驗證失敗唔准寫入");
  assert.equal({}.done, undefined, "prototype 唔准俾備份污染");
});

test("舊備份還原 drill：v1 序號 key 備份合併，現有進度唔刪", function () {
  const sb = loadSite(null, { files: ["backup.js"] }).sandbox;
  sb.Store.set("lp", "ph:p-0001", true);
  /* 真舊格式：progress 冇 v（v1）、序號 key、冇 fx/mb/srs 欄位 */
  const oldText = JSON.stringify({
    app: "thai-learning", type: "progress-backup", version: 1,
    exportedAt: "2026-12-11T00:00:00.000Z",
    progress: {
      lp: { "p:greet:0": 1, "p:greet:1": 1 },
      lw: { "w:basic:0": 1 },
      fp: { "p:greet:2": 1 }, fw: {},
      quiz: { best: 8, total: 10, runs: 1 }
    },
    prefs: { gender: "m", showThai: true, speed: 0.9 }
  });
  const backup = sb.ThaiProgressBackup.validateText(oldText);
  assert.equal(backup.summary.learnedPhrases, 2);
  sb.Store.importBackup(backup);
  const snap = sb.Store.snapshot();
  assert.equal(snap.progress.lp["ph:p-0001"], 1, "現有進度要保留");
  assert.equal(snap.progress.lp["p:greet:0"], 1, "舊備份記錄要入嚟");
  assert.equal(snap.progress.fp["p:greet:2"], 1);
  assert.equal(snap.progress.quiz.best, 8);
  /* 建立備份 roundtrip：create 出嚟嘅再 validate 過 */
  const created = sb.ThaiProgressBackup.create(new Date("2026-12-30T00:00:00Z"));
  const again = sb.ThaiProgressBackup.validateText(JSON.stringify(created));
  assert.equal(again.version, 1);
  assert.ok(sb.ThaiProgressBackup.fileName(new Date()).endsWith(".json"));
});

/* ---------- 文法 drill 旅程 ---------- */
test("drill：答啱即時更新 badge+總進度，答後有拆解，reload 還原", function () {
  const sb = loadSite().sandbox;
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/grammar.json"), "utf8"));
  const els = {
    "lesson-badge-1": { textContent: "" },
    "lessons-progress": { textContent: "" }
  };
  sb.document.getElementById = function (id) { return els[id] || null; };
  sb.Prefs = { showThai: true, gender: "f" };
  sb.esc = function (s) { return String(s == null ? "" : s); };
  sb.gText = function (cls, f, m) { return sb.Prefs.gender === "m" && m ? m : f; };
  sb.gThHtml = function (d) { return sb.Prefs.gender === "m" ? d.th_m : d.th; };
  sb.gRomHtml = function (d) { return sb.Prefs.gender === "m" ? d.rom_m : d.rom; };
  sb.phraseTh = function (d) { return sb.Prefs.gender === "m" ? d.th_m : d.th; };
  sb.gPair = function () { return null; };
  sb.spkBtn = function () { return "<button>朗讀</button>"; };
  sb.bdChipsHtml = function (bd) {
    return (bd || []).map(function (b) {
      return (sb.Prefs.gender === "m" && b.th_m ? b.th_m : b.th) + ":" +
        (sb.Prefs.gender === "m" && b.zh_m ? b.zh_m : b.zh);
    }).join("|");
  };
  const src = fs.readFileSync(path.join(ROOT, "assets/js/pages.js"), "utf8");
  const fnSrc = src.slice(src.indexOf("var drillState"), src.indexOf("function lessonsHtml"));
  vm.runInContext(fnSrc, sb);
  assert.equal(sb.lessonsProgress(pack).done, 0);
  assert.equal(sb.lessonsProgress(pack).total, 21);
  /* 答錯唔鎖死：錯選 disabled＋✕，其餘即時再揀，
     未揀啱唔出正確標記、解釋同拆解，唔計進度 */
  let step = sb.drillAnswerState(null, 1, pack.drills[0].answer_index);
  assert.equal(step.first, true);
  assert.equal(step.right, false);
  sb.drillState[0] = step.state;
  let html = sb.drillHtml(pack, pack.drills[0], 0);
  assert.ok(html.includes("✕ 唔啱，再揀一次"));
  assert.ok(html.includes('data-opt="1" aria-label="อยู่ yùu（揀錯咗）" disabled'));
  assert.ok(!html.includes('data-opt="0" aria-label="เป็น bpen（答啱）"'));
  assert.ok(!html.includes("ฉัน:我（女說）") && !html.includes(pack.drills[0].explain_zh));
  assert.equal(sb.lessonsProgress(pack).done, 0);
  /* 再答錯：唔係第一次（錯題唔重複記），兩粒錯選並存；
     撳返已揀錯嘅選項冇副作用 */
  step = sb.drillAnswerState(sb.drillState[0], 2, pack.drills[0].answer_index);
  assert.equal(step.first, false);
  assert.equal(step.state.wrong.join(","), "1,2");
  assert.equal(sb.drillAnswerState(step.state, 1, pack.drills[0].answer_index), null);
  sb.drillState[0] = step.state;
  /* 改啱：唔係第一次，錯選標記保留，出解釋同拆解 */
  step = sb.drillAnswerState(sb.drillState[0], 0, pack.drills[0].answer_index);
  assert.equal(step.first, false);
  assert.equal(step.right, true);
  assert.equal(sb.drillAnswerState(step.state, 1, pack.drills[0].answer_index), null);
  sb.drillState[0] = step.state;
  html = sb.drillHtml(pack, pack.drills[0], 0);
  assert.ok(html.includes("✓ 啱喇，第一次揀錯咗"));
  assert.ok(html.includes("✕ อยู่") && html.includes("ฉัน:我（女說）") && html.includes("นักเรียน:學生"));
  /* 答啱寫 seen 後 badge 同總進度一齊更新 */
  sb.Store.data().ex.seen["gd:1-0"] = 1;
  sb.updateDrillProgress(pack, 1);
  assert.equal(els["lesson-badge-1"].textContent, "drill 1/3");
  assert.ok(els["lessons-progress"].textContent.includes("進度 1/21"));
  /* 切男聲拆解跟住換；reload（drillState 清空）由 seen 還原已完成 */
  sb.Prefs.gender = "m";
  sb.drillState = {};
  html = sb.drillHtml(pack, pack.drills[0], 0);
  assert.ok(html.includes("✓ 已完成") && html.includes("ผม:我（男說）"));
  assert.equal(sb.lessonProgress(pack, 1).done, 1);
  pack.drills.forEach(function (d, i) {
    assert.ok(Array.isArray(d.breakdown) && d.breakdown.length, "drill " + i + " 要有拆解");
  });
});

test("常數唔准寫死入單引號字串（畫面出程式碼）", function () {
  /* 曾經有 '<p>今日 " + GAME_ROUND_SIZE + " 題' 式寫法，
     成段喺單引號入面，畫面原字顯示常數名。 */
  const dir = path.join(ROOT, "assets/js");
  fs.readdirSync(dir).filter(function (f) { return f.endsWith(".js"); }).forEach(function (f) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    assert.ok(!/'<[^'\n]*" \+ [A-Z][A-Z_]+ \+ "/.test(src),
      f + " 有常數寫死入單引號 HTML 字串");
  });
});

/* ---------- 跟讀發音檢查（practice-asr.js 純函數） ---------- */
function loadAsr() {
  const sb = loadSite(null, { files: ["practice-asr.js"] }).sandbox;
  sb.crypto = require("crypto").webcrypto;
  return sb;
}

test("發音檢查：正規化剝禮貌尾、統一組合符號同數字", function () {
  const sb = loadAsr();
  assert.equal(sb.asrNormalizeThai("สวัสดีครับ", true), sb.asrNormalizeThai("สวัสดีค่ะ", true));
  assert.equal(sb.asrNormalizeThai("น้ำ", false), sb.asrNormalizeThai("น้ํา", false));
  assert.equal(sb.asrNormalizeThai("ขอ น้ำ ๒ ขวด!", false), sb.asrNormalizeThai("ขอน้ำ2ขวด", false));
  assert.notEqual(sb.asrNormalizeThai("สวัสดีครับ", false), sb.asrNormalizeThai("สวัสดี", false));
});

test("發音檢查：相似度同聽得明程度界線", function () {
  const sb = loadAsr();
  assert.equal(sb.asrSimilarity("ขอบคุณมากครับ", "ขอบคุณมากค่ะ"), 1);
  assert.equal(sb.asrSimilarity("", "ขอบคุณมากค่ะ"), 0);
  const wrongWord = sb.asrSimilarity("ขอข้าวผัดกุ้งเผ็ดมากครับ", "ขอข้าวผัดกุ้งไม่เผ็ดค่ะ");
  assert.ok(wrongWord > 0.4 && wrongWord < 0.9, "讀錯一詞唔係零分都唔係滿分：" + wrongWord);
  assert.ok(sb.asrSimilarity("สวัสดีครับ", "ขอข้าวผัดกุ้งไม่เผ็ดค่ะ") < 0.4);
  assert.equal(sb.asrBandOf(0.8).label, "聽得好明");
  assert.equal(sb.asrBandOf(0.79).label, "大致聽得明");
  assert.equal(sb.asrBandOf(0.6).label, "大致聽得明");
  assert.equal(sb.asrBandOf(0.4).label, "有啲難明");
  assert.equal(sb.asrBandOf(0.39).label, "未聽得明");
  /* 漏讀否定詞：相似度高都要封頂，唔可以話聽得好明 */
  assert.equal(sb.asrBandOf(0.85, [{ status: "miss" }]).label, "大致聽得明");
  assert.equal(sb.asrBandOf(0.85, [{ status: "part" }]).label, "聽得好明");
});

test("發音檢查：逐詞 chips 狀態、複合詞並列、男女版", function () {
  const sb = loadAsr();
  const words = [
    { th: "ขอ", rom: "khǒo", zh: "請給我" },
    { th: "ข้าวผัด", rom: "khâao-phàt", zh: "炒飯" },
    { th: "กุ้ง", rom: "gûng", zh: "蝦" },
    { th: "ไม่", rom: "mâi", zh: "不" },
    { th: "เผ็ด", rom: "phèt", zh: "辣" },
    { th: "ค่ะ", rom: "khâ", th_m: "ครับ", rom_m: "khráp", zh: "女聲禮貌尾音", zh_m: "男聲禮貌尾音" }
  ];
  const chips = sb.asrWordChips(words, "ขอข้าวผัดกุ้งไม่เผ็ดครับ",
    "ขอข้าวผัดกุ้งเผ็ดครับ", "m");
  assert.deepEqual(chips.map((c) => c.status), ["ok", "ok", "ok", "miss", "ok", "ok"]);
  assert.equal(chips[5].rom, "khráp");
  assert.equal(chips[5].zh, "男聲禮貌尾音");
  const female = sb.asrWordChips(words, "ขอข้าวผัดกุ้งไม่เผ็ดค่ะ",
    "ขอข้าวผัดกุ้งไม่เผ็ดค่ะ", "f");
  assert.ok(female.every((c) => c.status === "ok"));
  assert.equal(female[5].rom, "khâ");
  /* 複合詞＋組成部分並列（เป็นยังไงบ้าง 之後再拆三張卡）全部對得中 */
  const composite = sb.asrWordChips([
    { th: "เป็นยังไงบ้าง", rom: "bpen yang-ngai bâang", zh: "怎麼樣呀" },
    { th: "เป็น", rom: "bpen", zh: "是" },
    { th: "ยังไง", rom: "yang-ngai", zh: "怎麼樣" },
    { th: "บ้าง", rom: "bâang", zh: "一點" }
  ], "เป็นยังไงบ้างคะ", "เป็นยังไงบ้างครับ", "f");
  assert.deepEqual(composite.map((c) => c.status), ["ok", "ok", "ok", "ok"]);
  const silent = sb.asrWordChips(words, "ขอข้าวผัดกุ้งไม่เผ็ดค่ะ", "", "f");
  assert.ok(silent.every((c) => c.status === "miss"));
});

test("發音檢查：能力 gate 逐樣擋", function () {
  const sb = loadAsr();
  const all = { secure: true, mic: true, worker: true, wasm: true,
    caches: true, subtle: true, decompress: true, worklet: true };
  assert.equal(sb.asrCapability(all).ok, true);
  ["secure", "mic", "worker", "wasm", "caches", "subtle", "decompress", "worklet"]
    .forEach(function (k) {
      const env = Object.assign({}, all); env[k] = false;
      assert.equal(sb.asrCapability(env).ok, false, k + " 欠咗要擋");
    });
});

test("發音檢查：manifest pin 死 bytes 同 SHA-256", function () {
  const sb = loadAsr();
  assert.equal(sb.ASR_CACHE_NAME, "thai-asr-model-v1");
  assert.equal(sb.ASR_FILES.length, 4);
  sb.ASR_FILES.forEach(function (f) {
    assert.ok(f.bytes > 0 && /^[0-9a-f]{64}$/.test(f.sha256), f.id);
    assert.ok(!/^\//.test(f.path) && f.path.indexOf("..") < 0, f.id);
  });
  assert.equal(sb.asrDownloadBytes(), 39622952);
  assert.equal(sb.asrFormatMB(sb.asrDownloadBytes()), "39.6 MB");
});

test("發音檢查：hash 驗證啱先過，錯大細／錯 hash 拒收", async function () {
  const sb = loadAsr();
  const buf = new TextEncoder().encode("abc").buffer;
  const good = { bytes: 3,
    sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" };
  assert.equal(await sb.asrVerifyBytes(good, buf), true);
  assert.equal(await sb.asrVerifyBytes({ bytes: 4, sha256: good.sha256 }, buf), false);
  assert.equal(await sb.asrVerifyBytes(
    { bytes: 3, sha256: "0".repeat(64) }, buf), false);
  assert.equal(await sb.asrVerifyBytes(good, null), false);
});

test("audit 發音檢查守衛：外部 URL、模型入預載、寫進度全部捉到", function () {
  const { findAsrGuardProblems } = require("./audit-lib.js");
  const asrSrc = "thai-asr-model-v1 https://dkaraush.github.io/tinyasr/ " +
    "data-asr-delete-cancel Apache Silero YODAS asr-manifest.json " +
    "navigator.onLine \"https:\" cache: \"no-store\" " +
    ["a", "b", "c", "d"].map((c) => c.repeat(64)).join(" ");
  const good = {
    jsFiles: [
      { file: "practice-asr.js", src: asrSrc },
      { file: "practice-shadow.js", src: "asrWordChips shadowGenderChanged" }
    ],
    indexHtml: "", swSrc: "thai-learning-v1", assetFiles: ["assets/js/app.js"]
  };
  assert.deepEqual(findAsrGuardProblems(good), []);
  const badUrl = JSON.parse(JSON.stringify(good));
  badUrl.jsFiles.push({ file: "app.js", src: "fetch('https://evil.example/x')" });
  assert.ok(findAsrGuardProblems(badUrl).length >= 1);
  const badSw = JSON.parse(JSON.stringify(good));
  badSw.swSrc = "precache dkaraush model.wasm";
  assert.ok(findAsrGuardProblems(badSw).length >= 1);
  const badAsset = JSON.parse(JSON.stringify(good));
  badAsset.assetFiles.push("assets/model.tzf.gz");
  assert.ok(findAsrGuardProblems(badAsset).length >= 1);
  const badProgress = JSON.parse(JSON.stringify(good));
  badProgress.jsFiles[0].src += " Store.recordMistake()";
  assert.ok(findAsrGuardProblems(badProgress).length >= 1);
});

test("發音檢查 update check：離線／明文／未下載唔 check，有新版先彈", function () {
  const sb = loadAsr();
  const base = { protocol: "https:", online: true, hasFullCache: true,
    manifestValid: true, stampId: "old", manifestId: "new" };
  assert.equal(sb.asrUpdateDecision(base), "update");
  assert.equal(sb.asrUpdateDecision(Object.assign({}, base, { online: false })), "skip-offline");
  assert.equal(sb.asrUpdateDecision(Object.assign({}, base, { protocol: "http:" })), "skip-insecure");
  assert.equal(sb.asrUpdateDecision(Object.assign({}, base, { hasFullCache: false })), "skip-no-model");
  assert.equal(sb.asrUpdateDecision(Object.assign({}, base, { manifestValid: false })), "skip-manifest");
  assert.equal(sb.asrUpdateDecision(Object.assign({}, base, { stampId: "new" })), "current");
  assert.equal(sb.asrUpdateDecision(Object.assign({}, base, { stampId: null })), "verify-legacy");
});

test("發音檢查 manifest：本站 manifest 同 JS pin 逐項相等，改一處即捉", function () {
  const sb = loadAsr();
  const fs = require("fs"), path = require("path");
  const manifest = JSON.parse(fs.readFileSync(
    path.join(__dirname, "..", "assets", "asr-manifest.json"), "utf8"));
  assert.equal(sb.asrValidateManifest(manifest), true);
  assert.equal(manifest.version, sb.ASR_MANIFEST_VERSION);
  const bad = JSON.parse(JSON.stringify(manifest));
  bad.files[3].sha256 = "0".repeat(64);
  assert.equal(sb.asrValidateManifest(bad), false);
  const badHost = JSON.parse(JSON.stringify(manifest));
  badHost.files[0].path = "https://evil.example/x.wasm";
  assert.equal(sb.asrValidateManifest(badHost), false);
  assert.equal(sb.asrManifestId(sb.ASR_FILES),
    sb.asrManifestId(manifest.files));
});

test("跟讀判斷掣：未判斷兩粒中性，撳咗先著色＋aria-pressed", function () {
  const sb = loadSite(null, { files: ["practice-shadow.js"] }).sandbox;
  const before = sb.shadowJudgeHtml({ phase: "recorded", judgedRight: null });
  /* 未判斷：兩粒同款 plain、冇選中色、aria-pressed 全 false、可撳 */
  assert.ok(before.includes('class="spk plain" data-shadow-judge="right" aria-pressed="false">識讀</button>'));
  assert.ok(before.includes('class="spk plain" data-shadow-judge="wrong" aria-pressed="false">未識</button>'));
  assert.ok(!before.includes("spk speak") && !before.includes("judge-wrong") &&
    !before.includes('class="spk plain on"') && !before.includes("disabled"));
  assert.ok(before.includes("換一句"));
  const right = sb.shadowJudgeHtml({ phase: "judged", judgedRight: true });
  assert.ok(right.includes('class="spk plain on" data-shadow-judge="right" aria-pressed="true" disabled>✓ 識讀</button>'));
  assert.ok(right.includes('class="spk plain" data-shadow-judge="wrong" aria-pressed="false" disabled>未識</button>'));
  assert.ok(!right.includes("換一句"));
  const wrong = sb.shadowJudgeHtml({ phase: "judged", judgedRight: false });
  assert.ok(wrong.includes('class="spk plain" data-shadow-judge="right" aria-pressed="false" disabled>識讀</button>'));
  assert.ok(wrong.includes('class="spk plain judge-wrong" data-shadow-judge="wrong" aria-pressed="true" disabled>✕ 未識</button>'));
  /* 換句重置（shadowStart 設 judgedRight=null、phase=idle）即返中性 */
  const reset = sb.shadowJudgeHtml({ phase: "idle", judgedRight: null });
  assert.equal((reset.match(/aria-pressed="false"/g) || []).length, 2);
  assert.ok(!reset.includes("judge-wrong") && !reset.includes('class="spk plain on"'));
});

test("audit 未作答選中色守衛：預設綠判斷掣／未把關選項色全部捉到", function () {
  const { findPreAnswerSelectionProblems } = require("./audit-lib.js");
  const good = [
    { file: "practice-shadow.js",
      src: "'<button class=\"spk plain\" data-shadow-judge=\"' + v + '\" aria-pressed=\"' + s + '\">'" },
    { file: "practice-asr.js",
      src: "'<button class=\"spk plain ex-reset ex-reset-cancel\" data-asr-delete-cancel>取消</button>'" },
    { file: "extras.js", src: "（唔用） cur === -1 ? \" picked\" : \"\"" },
    { file: "game.js", src: "if (st.result) { cls += \" right\"; }" }
  ];
  assert.deepEqual(findPreAnswerSelectionProblems(good), []);
  const badJudge = JSON.parse(JSON.stringify(good));
  badJudge[0].src = "'<button class=\"spk speak\" data-shadow-judge=\"right\">識讀</button>'";
  assert.ok(findPreAnswerSelectionProblems(badJudge).length >= 1);
  const badCancel = JSON.parse(JSON.stringify(good));
  badCancel[1].src = "'<button class=\"spk speak\" data-asr-delete-cancel>取消</button>'";
  assert.ok(findPreAnswerSelectionProblems(badCancel).length >= 1);
  const badOpt = JSON.parse(JSON.stringify(good));
  badOpt[3].src = "cls += \" right\";";
  assert.ok(findPreAnswerSelectionProblems(badOpt).length >= 1);
  const badNone = JSON.parse(JSON.stringify(good));
  badNone[2].src = "（唔用）";
  assert.ok(findPreAnswerSelectionProblems(badNone).length >= 1);
});
