/* ================================================================
   assets/js/data.js — 資料載入（assets/data/*.json）同舊進度遷移（v1／v2 → v3 穩定 ID）。
     進度備份核心喺 backup.js、備份頁畫面喺 backup-page.js。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";
/* ---------- 資料載入 ----------
   資料得一個來源：assets/data/*.json，開頁嗰陣用 fetch 載入。
   日後加詞加句，淨係改 assets/data/ 入面嗰份 JSON 就得，唔使掂本頁。 */
var CACHE = {};
function loadJSON(name) {
  if (CACHE[name]) return CACHE[name];
  CACHE[name] = fetch("assets/data/" + name)
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .catch(function (e) { delete CACHE[name]; throw e; });
  return CACHE[name];
}
function loadMeta() { return loadJSON("meta.json"); }
/* 載入完順手登記「內容相同嘅重複條目」對照（registerFavDups，
   見進度掣嗰段）：同一內容喺唔同頁／唔同分類出現，收藏狀態
   要一致、唔可以重複收藏。每份資料只登記一次（__favReg 旗）。 */
function loadData() {
  return loadJSON("data.json").then(function (data) {
    buildProgressIndex(data, null); /* 分類已學計數用，冪等 */
    if (!data.__favReg) {
      data.__favReg = 1;
      var lines = [];
      data.categories.forEach(function (c) {
        (c.dialogue.lines || []).forEach(function (l) { lines.push({ key: dialogueKey(l), th: l.th, zh: l.zh }); });
      });
      registerFavDups("fx", lines);
    }
    return data;
  });
}
function loadVocab() {
  return loadJSON("vocab.json").then(function (bank) {
    buildProgressIndex(null, bank);
    return bank;
  });
}
function loadScenarios() {
  return loadJSON("scenarios.json").then(function (pack) {
    if (!pack.__favReg) {
      pack.__favReg = 1;
      var items = [];
      pack.scenarios.forEach(function (sc) {
        sc.exchanges.forEach(function (e) {
          items.push({ key: askKey(e.ask), th: e.ask.th, zh: e.ask.zh });
          e.answers.forEach(function (a) { items.push({ key: answerKey(a), th: a.th, zh: a.zh }); });
        });
        (sc.full_dialogue || []).forEach(function (l) { items.push({ key: dialogueKey(l), th: l.th, zh: l.zh }); });
      });
      registerFavDups("fx", items);
    }
    return pack;
  });
}
function loadGrammar() {
  return loadJSON("grammar.json").then(function (pack) {
    if (!pack.__favReg) {
      pack.__favReg = 1;
      var items = [];
      ((pack.function_words && pack.function_words.groups) || []).forEach(function (g) {
        g.items.forEach(function (w) { items.push({ key: funcWordKey(w), th: w.th, zh: w.zh }); });
      });
      (pack.sentence_patterns || []).forEach(function (sp) { items.push({ key: patternKey(sp), th: sp.th, zh: sp.zh }); });
      (pack.sections || []).forEach(function (sec) { items.push({ key: grammarSectionKey(sec), th: sec.title_zh, zh: sec.pattern_zh }); });
      (pack.exercises || []).forEach(function (ex) { items.push({ key: exerciseKey(ex), th: ex.answer_th, zh: ex.answer_zh }); });
      registerFavDups("fx", items);
    }
    return pack;
  });
}
function loadExtras() {
  return loadJSON("extras.json").then(function (x) {
    if (!x.__favReg) {
      x.__favReg = 1;
      var items = [];
      (x.slang.entries || []).forEach(function (e) { items.push({ key: slangKey(e), th: e.th, zh: e.zh }); });
      (x.songs.songs || []).forEach(function (song) {
        (song.vocab || []).forEach(function (v) { items.push({ key: songVocabKey(v), th: v.th, zh: v.zh }); });
        (song.chorus_lines || []).concat(song.lines || []).forEach(function (l) { items.push({ key: songLineKey(l), th: l.th, zh: l.zh }); });
      });
      ((x.appendix && x.appendix.sections) || []).forEach(function (sec) { items.push({ key: appendixKey(sec), th: sec.title_zh, zh: sec.pattern_zh }); });
      (x.quiz.questions || []).forEach(function (q) {
        items.push({ key: quizKey(q), th: q.question_zh, zh: q.explain_zh });
      });
      registerFavDups("fx", items);
    }
    return x;
  });
}

/* ================================================================
   進度遷移（v1 序號 key／v2 內容 hash key → v3 穩定 ID key）＋進度索引
   三代 key 格式：
     v3（現行）："ph:p-0001"、"wd:w-0001" — 前綴＋資料入面嘅永久 id
     v2："ph:" + hash(泰文＋中文)、"wd:" + hash(泰文＋中文)
     v1："p:分類id:序號"（句子）、"w:組id:序號"（詞庫詞）、
         "v:分類id:序號"（分類詞）
   開站載入資料後行一次，兩種舊 key 都經同一條路轉做 v3：
     v2 → 用 hash 對返現行資料每條嘅 hash，搵到嗰條就換做佢嘅
          id key（內容重複、hash 撞到幾條嗰陣全部一齊換，保留
          v2「學咗邊度都認得」嘅效果）；
     v1 → 按序號去現行資料攞返嗰條，換做佢嘅 id key。
   轉唔到（嗰條已經刪走／內容改到 hash 對唔返）就靜靜丟棄，唔會
   出錯、唔會拖死頁；唔識嘅 key 一律丟棄（防呆）。已經係 v3 嘅
   key 原封不動。轉完寫返 v=3。用戶全程唔使做任何嘢，更加唔使
   清 localStorage。
   PROGRESS_INDEX：預先計好每個分類嘅句子 key 清單同詞庫詞 key
   清單，等「分類已學 X／Y 句」同主頁統計唔使靠 key 前綴數。
   ================================================================ */
var LEGACY_KEY_RE = /^([pwv]):([^:]+):(\d+)$/;
var PROGRESS_INDEX = { catKeys: null, bankKeys: null, weakCats: null };
function buildProgressIndex(data, bank) {
  if (data && !PROGRESS_INDEX.catKeys) {
    var ck = {};
    data.categories.forEach(function (c) {
      ck[c.id] = c.phrases.map(function (p) { return phraseKey(p); });
    });
    PROGRESS_INDEX.catKeys = ck;
  }
  if (bank && !PROGRESS_INDEX.bankKeys) {
    var seen = {}, list = [];
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) {
        var k = wordKey(w);
        if (k && !seen[k]) { seen[k] = 1; list.push(k); }
      });
    });
    PROGRESS_INDEX.bankKeys = list;
  }
}
/* 登記表行唔到、退返舊路載大份資料嗰陣，順手用手上嘅
   data＋vocab 砌返弱項分析分類索引嘅句子／詞語部分，
   同 registry.json weakCats 同一格式（見 tools/registry-lib.js）。
   情景／文法嗰部分冇載入就唔估：嗰啲錯題主頁會老實計入
   「對唔返分類」數，唔會亂塞去第二個分類。 */
function buildWeakCatsFallback(data, bank) {
  if (PROGRESS_INDEX.weakCats || !data || !bank) return;
  var labels = [], at = {}, byKey = { p: [], w: [] };
  function labelOf(label, href) {
    var k = label + "\u0001" + href;
    if (at[k] === undefined) { at[k] = labels.length; labels.push([label, href]); }
    return at[k];
  }
  function put(kind, id, li) {
    var m = /-(\d+)$/.exec(String(id || ""));
    if (!m) return;
    var i = parseInt(m[1], 10) - 1;
    while (byKey[kind].length <= i) byKey[kind].push(null);
    byKey[kind][i] = li;
  }
  data.categories.forEach(function (c) {
    var li = labelOf(c.title_zh, "#/category/" + c.id);
    c.phrases.forEach(function (p) { put("p", p.id, li); });
    (c.vocab || []).forEach(function (w) { put("w", w.id, li); });
  });
  bank.groups.forEach(function (g) {
    var li = labelOf("詞語・" + g.title_zh, "#/vocab/" + g.id);
    g.words.forEach(function (w) { put("w", w.id, li); });
  });
  PROGRESS_INDEX.weakCats = { labels: labels, byKey: byKey };
}
function migrateProgress(data, bank) {
  try {
    if (!data || !bank) return;
    buildProgressIndex(data, bank);
    buildWeakCatsFallback(data, bank);
    var d = Store.data();
    var catById = {}, groupById = {};
    data.categories.forEach(function (c) { catById[c.id] = c; });
    bank.groups.forEach(function (g) { groupById[g.id] = g; });
    /* v2 hash key → 現行 id key 對照表（一個 hash 可以對幾條
       內容完全相同嘅條目，所以值係陣列，遷移嗰陣全部標返） */
    var hashToIds = {};
    function regHash(hashKey, idKey) {
      if (!hashKey || !idKey) return;
      (hashToIds[hashKey] = hashToIds[hashKey] || []).push(idKey);
    }
    data.categories.forEach(function (c) {
      c.phrases.forEach(function (p) { regHash(hashPhraseKey(p), phraseKey(p)); });
      (c.vocab || []).forEach(function (w) { regHash(hashWordKey(w), wordKey(w)); });
    });
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) { regHash(hashWordKey(w), wordKey(w)); });
    });
    /* 舊 gloss 寫法（「一 1」、「久、久」）嘅 v2 hash key：
       中文改咗寫法之後 hash 對唔返現行資料，靠 store.js
       LEGACY_GLOSS_ALIASES 將舊 hash 對返新寫法嗰條條目，
       還原舊備份嗰陣學咗／收藏唔會唔見。 */
    var wordItemsAll = [];
    data.categories.forEach(function (c) {
      (c.vocab || []).forEach(function (w) { wordItemsAll.push(w); });
    });
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) { wordItemsAll.push(w); });
    });
    LEGACY_GLOSS_ALIASES.forEach(function (row) {
      var oldHash = "wd:" + contentHash(row[0] + "\u0001" + row[1]);
      wordItemsAll.forEach(function (w) {
        if (w.th === row[0] && w.zh === row[2]) regHash(oldHash, wordKey(w));
      });
    });
    var changed = false;
    ["lp", "lw", "fp", "fw"].forEach(function (kind) {
      var map = d[kind];
      if (!map || typeof map !== "object") { d[kind] = {}; changed = true; return; }
      Object.keys(map).forEach(function (k) {
        if (isIdKey(k)) return; /* v3 key：原封不動 */
        delete map[k];
        changed = true;
        var m = LEGACY_KEY_RE.exec(k);
        if (m) {
          /* v1 序號 key：按位置攞返條目，換做佢而家嘅 id key */
          var idx = parseInt(m[3], 10), item = null, nk = null;
          if (m[1] === "p") {
            var c = catById[m[2]];
            item = c && c.phrases ? c.phrases[idx] : null;
            if (item) nk = phraseKey(item);
          } else if (m[1] === "w") {
            var g = groupById[m[2]];
            item = g && g.words ? g.words[idx] : null;
            if (item) nk = wordKey(item);
          } else {
            var c2 = catById[m[2]];
            item = c2 && c2.vocab ? c2.vocab[idx] : null;
            if (item) nk = wordKey(item);
          }
          if (nk) map[nk] = 1; /* 轉唔到（條目已刪）就靜靜忽略 */
          return;
        }
        if (k.indexOf("ph:") === 0 || k.indexOf("wd:") === 0) {
          /* v2 hash key：對返現行資料，換做 id key（可多於一條） */
          var targets = hashToIds[k];
          if (targets) targets.forEach(function (t) { map[t] = 1; });
          return;
        }
        /* 唔識嘅 key：丟棄，唔好留低垃圾 */
      });
    });
    /* fx（其他收藏）一出世就係 id key，唔使遷移；淨係清走
       唔識認嘅垃圾 key。條目已刪嘅無主 key 喺收藏頁清理
       （嗰度先載齊全部資料對得返）。 */
    if (!d.fx || typeof d.fx !== "object") { d.fx = {}; changed = true; }
    Object.keys(d.fx).forEach(function (k) {
      if (!FX_KEY_RE.test(k)) { delete d.fx[k]; changed = true; }
    });
    if (d.v !== Store.VERSION) { d.v = Store.VERSION; changed = true; }
    if (changed) Store.save();
    /* 登記內容相同嘅重複句子／詞語（例如同一個詞出現喺詞庫
       同幾個分類詞彙，泰文＋中文完全一樣但 id 唔同）：收藏
       狀態要同步，唔可以一處收藏咗、另一處冇，或者收藏兩次。
       registerFavDups 會順手合併現有收藏（任何一處收藏咗，
       全部當收藏咗），之後撳任何一處都一齊開／關。 */
    var phraseItems = [], wordItems = [];
    data.categories.forEach(function (c) {
      c.phrases.forEach(function (p) { phraseItems.push({ key: phraseKey(p), th: p.th, zh: p.zh }); });
      (c.vocab || []).forEach(function (w) { wordItems.push({ key: wordKey(w), th: w.th, zh: w.zh }); });
    });
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) { wordItems.push({ key: wordKey(w), th: w.th, zh: w.zh }); });
    });
    registerFavDups("fp", phraseItems);
    registerFavDups("fw", wordItems);
  } catch (e) { /* 遷移失敗唔可以拖死成頁：進度最多今次唔準，下次開站再試 */ }
}
/* 進度就緒保證：會顯示進度嘅頁面（分類／詞語／收藏／溫習／搜尋結果）
   render 之前要等呢個 promise，確保舊 key 已經轉好、索引已經起好，
   唔會出現「明明學咗但顯示未學」嘅一閃或者錯數。只會行一次。

   兩條路（2026-12-23 audit 建議 3）：
   - 已經係 v3 進度（絕大多數用戶）：淨係載 registry.json
     （約 58KB，assign-ids 自動產生）登記收藏去重分組同
     詞庫 key 清單，主頁數字即刻計得準，唔使開頁就背景載
     data.json＋vocab.json 幾 MB。大份資料入到嗰頁先按需載。
   - 舊格式進度（v1 序號／v2 hash key，包括還原舊備份）：
     遷移要對返現行資料，行返舊路載 data＋vocab 遷移。
   登記表載唔到／數字同 meta 對唔上（改咗內容未重新產生）
   一律退返舊路，唔會因為登記表出事整爛進度顯示。 */
var _progressPromise = null;
function progressNeedsMigration() {
  var d = Store.data();
  if (d.v !== Store.VERSION) return true;
  return ["lp", "lw", "fp", "fw"].some(function (kind) {
    return Object.keys(d[kind] || {}).some(function (k) { return !isIdKey(k); });
  });
}
function applyRegistry(reg) {
  if (!reg || reg.v !== 1 || !reg.counts || !Array.isArray(reg.bankKeys) || !reg.dupGroups) return false;
  if (typeof META !== "undefined" && META &&
      (reg.counts.phrases !== META.stats.phrases ||
       reg.counts.words !== META.vocabStats.words ||
       reg.counts.catVocab !== META.stats.vocab)) return false;
  if (!PROGRESS_INDEX.bankKeys) PROGRESS_INDEX.bankKeys = reg.bankKeys;
  /* 弱項分析分類索引（後加欄位）：舊登記表冇就唔 set，
     主頁嗰行會老實講分類未載入，唔會 crash 或者亂估。 */
  if (!PROGRESS_INDEX.weakCats && reg.weakCats &&
      Array.isArray(reg.weakCats.labels) && reg.weakCats.byKey &&
      typeof reg.weakCats.byKey === "object") {
    PROGRESS_INDEX.weakCats = reg.weakCats;
  }
  ["fp", "fw", "fx"].forEach(function (kind) {
    registerDupGroups(kind, reg.dupGroups[kind] || []);
  });
  /* fx 垃圾 key 清理同 migrateProgress 一樣，唔使大份資料 */
  var d = Store.data(), changed = false;
  if (!d.fx || typeof d.fx !== "object") { d.fx = {}; changed = true; }
  Object.keys(d.fx).forEach(function (k) {
    if (!FX_KEY_RE.test(k)) { delete d.fx[k]; changed = true; }
  });
  if (changed) Store.save();
  return true;
}
function ensureProgressReady() {
  if (!_progressPromise) {
    var fullPath = function () {
      return Promise.all([
        loadData().catch(function () { return null; }),
        loadVocab().catch(function () { return null; })
      ]).then(function (big) { migrateProgress(big[0], big[1]); });
    };
    _progressPromise = (progressNeedsMigration()
      ? fullPath()
      : loadJSON("registry.json")
          .then(function (reg) { if (!applyRegistry(reg)) return fullPath(); })
          .catch(function () { return fullPath(); })
    ).then(function () {
      /* 重複條目對照登記好先種詞彙溫習池（seedSrs 淨係行
         一次，之後淨係修復 mb／srs 撞排程），唔好同一隻
         詞兩個 id 入兩次池。種子失敗唔可以拖死開站。 */
      try { Store.seedSrs(); } catch (e) { /* 下次開站再種 */ }
      refreshProgressBits();
    });
  }
  return _progressPromise;
}
