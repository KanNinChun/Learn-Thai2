/* ================================================================
   assets/js/practice-sentence.js — 造句練習（#/practice/exercises）動態出題。
   題目抽全站句子／例句砌詞牌；搜尋結果嘅造句卡共用 exerciseHtml，
   practiceClick 開頁即綁，唔可以等入造句頁先綁。
   2026-12-28 由 practice.js（4326 行）按原 code 次序拆出，
   行為零改變：九份 practice-*.js 串連（去檔頭同 strict）同原檔逐行一致，
   event listener 綁定次序都冇郁。練習模組載入次序（index.html 底部）：
   list → games-basic → tone → scenario → order → shadow → sentence → fill-price → daily → mistakes；
   之後先 extras → backup-page → favourites → app。全站共用全域變數，唔用
   module／import／build 工具；調次序或者搬函數之前，諗清楚邊個
   喺載入嗰陣即刻行（綁 listener）、邊個淨係撳掣先行。
   ================================================================ */
"use strict";
/* ================================================================
   造句練習（2026-12-28 改動態出題，用戶要求唔好 hardcode）：
   題目直接抽全站現有句子／例句——句子分類主句＋例句、詞庫
   例句、情景答案、文法句型／功能詞／講解例句——加內容即刻
   多題，唔使再人手寫題。原有 30 題（grammar.json exercises，
   e-0001…e-0030）保留做「精選題」一齊入池：佢哋有專寫講解，
   而且用戶可能已經收藏咗（ex:e-####），刪走會令收藏無主。
   收藏身份用返出處條目本身（句子 ph:、詞語 wd:、情景 sa:、
   精選 ex:…），喺練習收藏同喺原頁收藏係同一件事。

   出題篩選（砌唔到／唔啱新手砌嘅唔出）：
   - 拆解卡要砌得返原句：拆解卡有複合詞＋組成部分並列
     （例如 เป็นยังไงบ้าง 同 เป็น／ยังไง／บ้าง 同時存在），
     唔可以成串照搬做詞牌，要喺卡入面揀一組順序啱、拼埋
     啱啱等於原句嘅詞牌（exSegmentTiles）。砌唔返就唔出。
   - 詞牌 2–8 個：1 個冇得砌，9 個以上太長，唔出。
   - 泰文有阿拉伯／泰文字數字（電話 191 嗰啲）、「...」佔位、
     人名詞牌，唔出——新手估唔到，砌嚟冇意思。
   - 男女版要砌得返：詞牌跟男女聲切換（ฉัน／ผม、ค่ะ／ครับ
     分開兩張卡嗰陣自動配對），男版拼埋唔等於 th_m 嘅唔出
     （例如男版換咗人名嗰啲），唔會男聲模式砌唔啱。
   難度跟詞牌數：入門 2–3 詞、初階 4–5 詞、進階 6–8 詞，
   預設入門，零基礎由短句開始。
   ================================================================ */
function normalizeThai(s) {
  return String(s || "").replace(/[\s，。？！,.?!、：；:;'"“”‘’()（）·…]/g, "");
}
function normalizeRom(s) {
  return String(s || "").toLowerCase().replace(/[\s\-]/g, "");
}
/* 禮貌尾音詞牌：拆解卡有時冇 ค่ะ／คะ 卡（禮貌尾唔使逐詞解），
   砌句嗰陣要補返一張，唔係永遠砌唔齊句尾。 */
var EX_PARTICLES = [
  { th: "ค่ะ", rom: "khâ", th_m: "ครับ", rom_m: "khráp", zh: "女聲禮貌尾音", zh_m: "男聲禮貌尾音" },
  { th: "คะ", rom: "khá", th_m: "ครับ", rom_m: "khráp", zh: "女聲禮貌尾音（問句）", zh_m: "男聲禮貌尾音" }
];
/* 喺拆解卡入面揀一組詞牌，順序拼埋啱啱等於原句（女版）。
   每張卡最多用一次；ฉัน／ดิฉัน 同 ผม 分開兩張卡、ค่ะ／คะ
   同 ครับ 分開兩張卡嗰陣，配對做一張跟男女聲切換嘅詞牌。
   揀法偏向 4 張左右嘅粒度：複合詞拆返做組成部分，
   新手先學到語序；太碎（9 張以上）由出題篩選擋走。
   砌唔返原句返 null，嗰句唔出題。 */
function exSegmentTiles(sent, words) {
  var target = normalizeThai(sent && sent.th);
  if (!target || !words || !words.length) return null;
  var byTh = {};
  words.forEach(function (w) { if (w && w.th && !byTh[w.th]) byTh[w.th] = w; });
  var cand = [];
  words.forEach(function (w, i) {
    if (!w || !w.th || !w.rom || !w.zh) return;
    var tile = w;
    if (!w.th_m) {
      var pairTh = (w.th === "ฉัน" || w.th === "ดิฉัน") ? "ผม"
        : (w.th === "ค่ะ" || w.th === "คะ") ? "ครับ" : null;
      var pair = pairTh ? byTh[pairTh] : null;
      if (pair && pair.rom) {
        tile = { th: w.th, rom: w.rom, zh: w.zh, th_m: pair.th, rom_m: pair.rom, zh_m: pair.zh };
      }
    }
    cand.push({ tile: tile, idx: i, th: normalizeThai(w.th), synth: false });
  });
  EX_PARTICLES.forEach(function (p, i) {
    if (target.indexOf(p.th) >= 0 && !byTh[p.th]) {
      cand.push({ tile: p, idx: -1 - i, th: p.th, synth: true });
    }
  });
  /* DP 揀詞牌（2026-12-28 效能實測優化）：成個造句題池
     3830 題入池嗰陣逐句行呢個 DP，舊版每步複製 used 物件
     再 Object.keys().sort() 砌 memo key，成池要 114ms
     （Node 中位數）。而家 used 用一個數字 bitmask 表示
     （第 idx 張卡用咗就加 2^idx，idx 去到 50 都精確；
     超過就退返舊物件版，唔冒險），候選按首字分組，
     淨係試首字對得上嗰啲。候選試嘅次序、score 同
     「嚴格細過先換 best」嘅 tie-break 全部照舊，揀出嚟
     嘅詞牌同舊版逐題一樣（probe 對照成個題池）。 */
  var memo = {};
  function score(seq) {
    var synth = 0;
    seq.forEach(function (c) { if (c.synth) synth += 1; });
    return Math.abs(seq.length - 4) * 10 + synth * 3 + seq.length;
  }
  var byFirst = {};
  cand.forEach(function (c) {
    var ch = c.th.charAt(0);
    (byFirst[ch] = byFirst[ch] || []).push(c);
  });
  var maxIdx = cand.reduce(function (m, c) { return Math.max(m, c.idx); }, -1);
  function solveMask(pos, usedMask) {
    if (pos === target.length) return [];
    var key = pos + "|" + usedMask;
    if (key in memo) return memo[key];
    var best = null, bestScore = Infinity;
    (byFirst[target.charAt(pos)] || []).forEach(function (c) {
      var bit = c.idx >= 0 ? Math.pow(2, c.idx) : 0;
      if (bit && Math.floor(usedMask / bit) % 2) return;
      if (target.substr(pos, c.th.length) !== c.th) return;
      var rest = solveMask(pos + c.th.length, usedMask + bit);
      if (rest) {
        /* score 只睇長度同 synth 數，唔使砌成條 seq 先計；
           次序同「嚴格細過先換」照舊，tie-break 唔變。 */
        var len = rest.length + 1;
        var synth = (c.synth ? 1 : 0) + rest.reduce(function (n, x) { return n + (x.synth ? 1 : 0); }, 0);
        var sc = Math.abs(len - 4) * 10 + synth * 3 + len;
        if (sc < bestScore) { bestScore = sc; best = [c].concat(rest); }
      }
    });
    memo[key] = best;
    return best;
  }
  function solveObj(pos, usedKey, used) {
    if (pos === target.length) return [];
    var key = pos + "|" + usedKey;
    if (key in memo) return memo[key];
    var best = null;
    cand.forEach(function (c) {
      if (c.idx >= 0 && used[c.idx]) return;
      if (target.substr(pos, c.th.length) !== c.th) return;
      var nextUsed = {};
      Object.keys(used).forEach(function (k) { nextUsed[k] = 1; });
      if (c.idx >= 0) nextUsed[c.idx] = 1;
      var rest = solveObj(pos + c.th.length,
        Object.keys(nextUsed).sort().join(","), nextUsed);
      if (rest) {
        var seq = [c].concat(rest);
        if (!best || score(seq) < score(best)) best = seq;
      }
    });
    memo[key] = best;
    return best;
  }
  var found = maxIdx <= 50 ? solveMask(0, 0) : solveObj(0, "", {});
  return found ? found.map(function (c) { return c.tile; }) : null;
}
function exLevelOf(tileCount) {
  return tileCount <= 3 ? "easy" : tileCount <= 5 ? "mid" : "hard";
}
var EX_LEVELS = [
  { id: "easy", title: "入門", desc: "2–3 詞" },
  { id: "mid", title: "初階", desc: "4–5 詞" },
  { id: "hard", title: "進階", desc: "6–8 詞" },
  { id: "all", title: "全部難度", desc: "" }
];
/* 一條候選句變唔變到題目：唔啱砌返 null（原因見上面篩選說明）。
   opts：catId／catLabel 分類、sourceLabel 出處、favKind／favKey
   收藏身份、progressKey 練過記錄 key、explainZh 檢查後講解、
   promptZh 題目中文（唔俾就用句子中文）。 */
function exMakeItem(sent, words, opts) {
  if (!sent || !sent.th || !sent.rom || !sent.zh) return null;
  if (/[0-9๐-๙]/.test(sent.th) || /\.\.\.|…|\//.test(sent.th)) return null;
  var tiles = exSegmentTiles(sent, words);
  if (!tiles || tiles.length < 2 || tiles.length > 8) return null;
  if (tiles.some(function (w) { return /人名/.test(w.zh || ""); })) return null;
  var maleBuilt = tiles.map(function (w) { return w.th_m || w.th; }).join("");
  if (normalizeThai(maleBuilt) !== normalizeThai(sent.th_m || sent.th)) return null;
  /* 題目直接俾原句中文翻譯，唔加情境包裝、唔改寫成考試式
     問題（2026-12-28 用戶截圖投訴「店員話四百五十蚊，你想
     確認…」嗰種寫法）。原句中文開頭嘅「（店員講：）」講者
     標籤同「（男聲版…）」註解都剝走，淨返句句子本身；
     有 zh_m 就跟男女聲出對應版本。 */
  var cleanZh = function (s) {
    return String(s || "").replace(/^（[^）]*：）/, "")
      .replace(/（[^）]*(男聲|女聲)[^）]*）/g, "").trim();
  };
  var promptZh = cleanZh(opts.promptZh || sent.zh);
  var promptZhM = (opts.promptZhM || sent.zh_m) ? cleanZh(opts.promptZhM || sent.zh_m) : null;
  return {
    catId: opts.catId, catLabel: opts.catLabel, sourceLabel: opts.sourceLabel,
    favKind: opts.favKind, favKey: opts.favKey, progressKey: opts.progressKey,
    promptZh: promptZh, promptZhM: promptZhM,
    answer: { th: sent.th, rom: sent.rom, th_m: sent.th_m || null, rom_m: sent.rom_m || null, zh: cleanZh(sent.zh), zh_m: sent.zh_m ? cleanZh(sent.zh_m) : null },
    explainZh: opts.explainZh || "",
    tiles: tiles, level: exLevelOf(tiles.length)
  };
}
/* 分類簡化（2026-12-28 用戶話分類太多、scroll 到出年）：
   原本 64 個句子分類＋4 個例句來源逐粒 chip 橫掃，而家收做
   一個分組下拉選單：預設「全部分類」，入面按大類分組
   （日常傾計／食嘢飲嘢／買嘢金錢／出行住宿／健康緊急／
   生活服務／關心傾計／精選例句），每組第一項係「成組全部」，
   下面照列返原本分類（組內跟學習先後排），想練邊類都揀得返，
   手機撳開原生選單揀，唔使喺頁面 scroll 長 list。
   加新句子分類記得喺呢度入返啱嘅組；漏咗會自動入「其他」
   組，唔會消失、唔會抽唔到。 */
var EX_CAT_GROUPS = [
  { id: "daily", title: "日常傾計", cats: ["greetings", "self-intro", "daily-chat", "feelings", "time", "people", "work-life", "plans", "phone-social", "help-polite", "particles", "questions", "polite-local-chat", "occasions", "polite-refusals", "everyday-talk"] },
  { id: "food", title: "食嘢飲嘢", cats: ["food", "restaurant", "spice-sweet-ice", "tableware-requests", "dietary-allergy", "thai-dishes", "drinks-ordering", "foodcourt-hotpot", "dining-practical"] },
  { id: "shop", title: "買嘢同金錢", cats: ["numbers", "shopping", "sightseeing-shopping", "money-exchange", "shopping-practical", "banking-practical", "convenience-practical"] },
  { id: "travel", title: "出行同住宿", cats: ["transport", "places", "travel-transport", "hotel-stay", "airport-immigration", "directions-detail", "temple-etiquette", "transport-practical", "hotel-practical", "airport-practical"] },
  { id: "health", title: "健康同緊急", cats: ["health", "emergency", "medical-practical", "emergency-practical"] },
  { id: "life", title: "生活服務", cats: ["sim-internet", "laundry-services", "phone-internet-practical", "workplace-practical", "massage-practical", "daily-services-practical"] },
  { id: "care", title: "關心同傾計", cats: ["getting-to-know", "caring-sentences", "invite-followup", "texting-daily", "deeper-care", "social-occasions", "love-care", "love-goodnight", "love-compliments", "love-sweet", "love-cute", "love-communication"] },
  { id: "src", title: "精選同例句", cats: ["src-seed", "src-vocab", "src-scenario", "src-grammar"] }
];
/* 而家揀緊嘅分類係咪包括呢題：all＝全部、grp:<組id>＝成組、
   其他＝原本分類 id。 */
function exCatMatch(item) {
  var sel = exerciseUi.cat;
  if (sel === "all") return true;
  if (sel.indexOf("grp:") === 0) {
    var gid = sel.slice(4);
    if (gid === "other") {
      return !EX_CAT_GROUPS.some(function (g) { return g.cats.indexOf(item.catId) >= 0; });
    }
    var grp = EX_CAT_GROUPS.filter(function (g) { return g.id === gid; })[0];
    return !!grp && grp.cats.indexOf(item.catId) >= 0;
  }
  return item.catId === sel;
}
var exercisePool = null;      /* 全部題目（去重後） */
var exerciseCats = [];        /* 分類清單（連題數，下拉選單用） */
var exercisePoolPromise = null;
function loadExercisePool() {
  if (exercisePool) return Promise.resolve(exercisePool);
  if (exercisePoolPromise) return exercisePoolPromise;
  exercisePoolPromise = Promise.all([
    loadData(), loadVocab(), loadScenarios(), loadGrammar(), ensureProgressReady()
  ]).then(function (arr) {
    var data = arr[0], bank = arr[1], scen = arr[2], gram = arr[3];
    var items = [], seenCatTh = {};
    function add(item) {
      if (!item) return;
      var k = item.catId + "" + normalizeThai(item.answer.th);
      if (seenCatTh[k]) return;
      seenCatTh[k] = 1;
      items.push(item);
    }
    /* 精選題：原有 30 題保留入池，收藏 id（ex:e-####）唔郁 */
    (gram.exercises || []).forEach(function (ex) {
      add(exMakeItem(
        { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m, zh: ex.answer_zh },
        ex.words,
        { catId: "src-seed", catLabel: "精選題", sourceLabel: "精選造句",
          favKind: "fx", favKey: exerciseKey(ex), progressKey: exerciseKey(ex),
          explainZh: ex.explain_zh }));
    });
    /* 句子分類：主句＋例句，分類 chip 跟返句子分類 */
    data.categories.forEach(function (c) {
      c.phrases.forEach(function (p) {
        add(exMakeItem(p, p.words,
          { catId: c.id, catLabel: c.title_zh, sourceLabel: c.title_zh + "・句子",
            favKind: "fp", favKey: phraseKey(p), progressKey: phraseKey(p),
            explainZh: p.note_zh || "" }));
        if (p.example) {
          add(exMakeItem(p.example, p.example.words,
            { catId: c.id, catLabel: c.title_zh, sourceLabel: c.title_zh + "・例句",
              favKind: "fp", favKey: phraseKey(p), progressKey: phraseKey(p) + ":example" }));
        }
      });
    });
    /* 詞庫例句 */
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) {
        if (!w.example) return;
        add(exMakeItem(w.example, w.example.words,
          { catId: "src-vocab", catLabel: "詞語例句", sourceLabel: "詞語例句・" + g.title_zh,
            favKind: "fw", favKey: wordKey(w), progressKey: wordKey(w) + ":example" }));
      });
    });
    /* 情景答案（用戶自己答嗰邊，跟男女聲；對方問句固定講者唔入池） */
    scen.scenarios.forEach(function (sc) {
      sc.exchanges.forEach(function (e) {
        e.answers.forEach(function (a) {
          add(exMakeItem(a, a.words,
            { catId: "src-scenario", catLabel: "情景答案", sourceLabel: "情景答案・" + sc.title_zh,
              favKind: "fx", favKey: answerKey(a), progressKey: answerKey(a) }));
        });
      });
    });
    /* 文法：基本句型＋功能詞例句＋講解例句 */
    (gram.sentence_patterns || []).forEach(function (sp) {
      add(exMakeItem(sp, sp.words,
        { catId: "src-grammar", catLabel: "文法例句", sourceLabel: "文法・基本句型",
          favKind: "fx", favKey: patternKey(sp), progressKey: patternKey(sp),
          explainZh: (sp.pattern_zh ? "句型：" + sp.pattern_zh + "。" : "") + (sp.note_zh || "") }));
    });
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
      g.items.forEach(function (fw) {
        (fw.examples || []).forEach(function (e) {
          add(exMakeItem(e, e.words,
            { catId: "src-grammar", catLabel: "文法例句", sourceLabel: "文法・功能詞",
              favKind: "fx", favKey: funcWordKey(fw), progressKey: funcWordKey(fw) + ":example",
              explainZh: fw.zh + "：" + (fw.usage_zh || "") }));
        });
      });
    });
    (gram.sections || []).forEach(function (sec) {
      (sec.examples || []).forEach(function (e, ei) {
        add(exMakeItem(e, e.breakdown,
          { catId: "src-grammar", catLabel: "文法例句", sourceLabel: "文法・" + sec.title_zh,
            favKind: "fx", favKey: grammarSectionKey(sec),
            progressKey: grammarSectionKey(sec) + ":example" + ei,
            explainZh: sec.pattern_zh || "" }));
      });
    });
    exercisePool = items;
    var counts = {};
    items.forEach(function (it) { counts[it.catId] = (counts[it.catId] || 0) + 1; });
    exerciseCats = [{ id: "all", title: "全部分類", count: items.length }];
    [["src-seed", "精選題"], ["src-vocab", "詞語例句"],
     ["src-scenario", "情景答案"], ["src-grammar", "文法例句"]].forEach(function (pair) {
      if (counts[pair[0]]) exerciseCats.push({ id: pair[0], title: pair[1], count: counts[pair[0]] });
    });
    data.categories.forEach(function (c) {
      if (counts[c.id]) exerciseCats.push({ id: c.id, title: c.title_zh, count: counts[c.id] });
    });
    return exercisePool;
  }).catch(function (e) { exercisePoolPromise = null; throw e; });
  return exercisePoolPromise;
}
/* 造句頁狀態：分類／難度選擇、今次開頁抽過邊啲句
   （唔好連續重複）、而家嗰題。搜尋結果嘅精選題卡用返
   exerciseCards 逐張記狀態，兩邊共用 exerciseHtml 同檢查邏輯。 */
var exerciseUi = { cat: "all", level: "easy", sessionTh: {}, confirmReset: false };
var exerciseCards = {};
function exShuffleOrder(tiles) {
  var order = tiles.map(function (_, i) { return i; });
  for (var tries = 0; tries < 12; tries++) {
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    var same = order.every(function (wi, pos) { return wi === pos; });
    if (!same || order.length < 3) break;
  }
  return order;
}
function exNewCardState(item) {
  return { item: item, order: exShuffleOrder(item.tiles), picked: [],
    result: null, countedDone: false, countedCorrect: false };
}
function exFilteredPool() {
  return (exercisePool || []).filter(function (it) {
    if (!exCatMatch(it)) return false;
    if (exerciseUi.level !== "all" && it.level !== exerciseUi.level) return false;
    return true;
  });
}
/* 抽一題：優先未練過嘅，唔好同今次開頁抽過嘅句重複
   （同一句喺唔同分類出現都當同一句），抽晒先重置。 */
function exPickNext() {
  var pool = exFilteredPool();
  if (!pool.length) return null;
  var seen = (Store.data().ex && Store.data().ex.seen) || {};
  var fresh = pool.filter(function (it) {
    return !seen[it.progressKey] && !exerciseUi.sessionTh[normalizeThai(it.answer.th)];
  });
  var cands = fresh.length ? fresh : pool.filter(function (it) {
    return !exerciseUi.sessionTh[normalizeThai(it.answer.th)];
  });
  if (!cands.length) { exerciseUi.sessionTh = {}; cands = pool; }
  var item = cands[Math.floor(Math.random() * cands.length)];
  exerciseUi.sessionTh[normalizeThai(item.answer.th)] = 1;
  return item;
}
/* 每輪目標題數：進度條跟「本輪做咗幾多／10 題」行，
   唔好用答啱率做條（2026-12-28 用戶話下下都滿、
   唔 motivate——答啱第一題就 100% 滿晒）。由 0 開始
   逐題升，滿 10 題慶祝一句，再做一題自動開新一輪。
   已做總數／答啱／練過題池照舊喺下面細字交代。 */
function exProgressHtml() {
  var st = Store.data().ex || { done: 0, correct: 0, seen: {} };
  var poolKeys = {};
  (exercisePool || []).forEach(function (it) { poolKeys[it.progressKey] = 1; });
  var seenCount = Object.keys(st.seen || {}).filter(function (k) { return poolKeys[k]; }).length;
  var pct = st.done ? Math.round(st.correct / st.done * 100) : 0;
  /* 本輪進度：做滿嗰下停喺 10／10 俾用戶睇到完成，
     下一題先跳返 1／10 開新一輪，唔好滿完即刻歸零。 */
  var inRound = st.done ? ((st.done - 1) % GAME_ROUND_SIZE) + 1 : 0;
  var roundNo = st.done ? Math.floor((st.done - 1) / GAME_ROUND_SIZE) + 1 : 1;
  var roundPct = Math.round(inRound / GAME_ROUND_SIZE * 100);
  var roundDone = inRound === GAME_ROUND_SIZE;
  /* 重置進度掣（2026-12-28 用戶要求）：放進度數字旁邊，
     兩段確認（跟選單「清除全部學習進度」同一做法）——
     第一撳變紅兼講明淨清造句、收藏同其他進度唔郁，
     撳「確認清零」先真清，撳「取消」即還原，唔怕撳錯。 */
  var armed = !!exerciseUi.confirmReset;
  /* 版面次序（2026-12-28 用戶要求）：「練習 x／10 題」標題
     下面即刻係進度條，累計已做／答啱細字放條下面，
     唔好夾喺標題同條中間。 */
  return '<div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">練習 <b>' + inRound + " / " + GAME_ROUND_SIZE + "</b> 題</span>" +
    '<span class="exround-sub">' +
    (roundDone ? "★ 完成第 " + roundNo + " 輪！再做一題開新一輪"
      : st.done ? "第 " + roundNo + " 輪・仲差 " + (GAME_ROUND_SIZE - inRound) + " 題完成一輪"
      : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(armed, "data-ex-reset-progress", "data-ex-reset-cancel", "造句練習") + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    GAME_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="' + exbarStyle(roundPct) + '"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + st.done + " 題・答啱 " + st.correct + " 題" +
    (st.done ? "（" + pct + "%）" : "") +
    "・練過 " + seenCount + " / " + (exercisePool || []).length + " 題</div></div>";
}
/* 造句頁：進度（連重置掣）＋難度 chip＋分類下拉選單
   （大類分組，見 EX_CAT_GROUPS，唔再幾十粒 chip 橫掃）＋
   一題卡。換分類／難度／換一題都淨係重繪呢個區，
   唔成頁重繪、唔跳頂。 */
function renderExerciseSection(keepCurrent) {
  var box = document.getElementById("exerciseBox");
  if (!box || !exercisePool) return;
  if (!keepCurrent || !exerciseCards["dyn-current"]) {
    var item = exPickNext();
    exerciseCards["dyn-current"] = item ? exNewCardState(item) : null;
  }
  var levelChips = EX_LEVELS.map(function (lv) {
    var n = (exercisePool || []).filter(function (it) {
      return exCatMatch(it) && (lv.id === "all" || it.level === lv.id);
    }).length;
    return '<button class="chip ex-chip' + (exerciseUi.level === lv.id ? " on" : "") +
      '" data-ex-level="' + lv.id + '" aria-pressed="' + (exerciseUi.level === lv.id) + '">' +
      esc(lv.title) + (lv.desc ? ' <span class="ex-chip-desc">' + esc(lv.desc) + "</span>" : "") +
      ' <span class="ex-chip-n">' + n + "</span></button>";
  }).join("");
  /* 分類下拉：全部分類喺最頂，之後逐個大類一組——組頭
     「成組全部」＋組內原本分類（跟學習先後），每項帶題數。
     未入組嘅新分類自動落「其他」組，唔會揀唔到。 */
  var catById = {};
  exerciseCats.forEach(function (c) { catById[c.id] = c; });
  var grouped = {};
  var optHtml = function (value, label) {
    return '<option value="' + esc(value) + '"' +
      (exerciseUi.cat === value ? " selected" : "") + ">" + esc(label) + "</option>";
  };
  var catOptions = optHtml("all", "全部分類（" + (exercisePool || []).length + " 題）");
  EX_CAT_GROUPS.forEach(function (g) {
    var members = g.cats.filter(function (id) { return catById[id]; });
    if (!members.length) return;
    members.forEach(function (id) { grouped[id] = 1; });
    var groupCount = members.reduce(function (sum, id) { return sum + catById[id].count; }, 0);
    catOptions += '<optgroup label="' + esc(g.title) + '">' +
      optHtml("grp:" + g.id, g.title + "・全部（" + groupCount + " 題）") +
      members.map(function (id) {
        return optHtml(id, catById[id].title + "（" + catById[id].count + " 題）");
      }).join("") + "</optgroup>";
  });
  var others = exerciseCats.filter(function (c) { return c.id !== "all" && !grouped[c.id]; });
  if (others.length) {
    var otherCount = others.reduce(function (sum, c) { return sum + c.count; }, 0);
    catOptions += '<optgroup label="其他">' +
      optHtml("grp:other", "其他・全部（" + otherCount + " 題）") +
      others.map(function (c) { return optHtml(c.id, c.title + "（" + c.count + " 題）"); }).join("") +
      "</optgroup>";
  }
  var cur = exerciseCards["dyn-current"];
  /* 頂部控制收埋一張面板（2026-12-28 用戶話呢 part 醜）：
     進度、難度、分類同一底色同一圓角，唔再散晒喺背景上面。 */
  /* 分類下拉前面唔加「分類」標籤字（2026-12-28 用戶要求）：
     下拉全闊，同上面難度格仔左右邊對齊；用途靠 aria-label
     同選項本身「全部分類（N 題）」講明，唔使多兩個字。 */
  setHtml(box, '<div class="ex-panel">' + exProgressHtml() +
    '<div class="ex-levels">' + levelChips + "</div>" +
    '<div class="ex-cat-row">' +
    '<select class="sel ex-select" id="exCatSelect" data-ex-cat-select aria-label="揀造句練習分類">' +
    catOptions + "</select></div></div>" +
    (cur ? exerciseHtml(cur.item, "dyn-current")
      : '<div class="card flat"><p class="lead" style="margin:0">呢個分類＋難度暫時冇啱砌嘅題目，試下揀「全部難度」或者其他分類。</p>' +
        '<div class="spkrow"><button class="spk speak" data-ex-reset>睇全部題目</button></div></div>'));
}
/* 一題卡（造句頁動態題＋搜尋結果精選題共用）。
   作答前：中文題目＋詞牌（泰文・拼音，冇中文解釋，唔俾提示）。
   檢查後：正解泰文／拼音／中文＋講解＋逐詞拆解（中文解釋
   呢陣先出）＋朗讀掣讀成句（正常＋慢速）。
   「換一題」regen 掣常駐兼明顯：撳咗即抽新句打亂詞牌，
   唔使 reload；答完變「再嚟一題」。搜尋卡冇得換題，唔出掣。
   同其他遊戲統一（2026-12-28）：作答前唔顯示答案；唔識
   撳「顯示答案」當未識（計已做、唔計答啱，之後清除重砌
   再砌啱都唔會補返答啱分），先出正解＋拆解學習。 */
function exerciseHtml(item, key) {
  var st = exerciseCards[key];
  if (!st || st.item !== item) st = exerciseCards[key] = exNewCardState(item);
  var isDyn = key === "dyn-current";
  var tileHtml = function (w) {
    return (Prefs.showThai ? gText("", w.th, w.th_m) + " · " : "") + gText("r rom", w.rom, w.rom_m);
  };
  var pickedHtml = st.picked.map(function (wi, pos) {
    var w = item.tiles[wi];
    return '<button class="wchip picked" data-unpick="' + key + ":" + pos +
      '" aria-label="移除呢個詞：' + esc(Prefs.gender === "m" && w.rom_m ? w.rom_m : w.rom) + '">' +
      tileHtml(w) + "</button>";
  }).join("");
  var chipsHtml = st.order.filter(function (wi) { return st.picked.indexOf(wi) < 0; }).map(function (wi) {
    var w = item.tiles[wi];
    return '<button class="wchip" data-pick="' + key + ":" + wi + '"' +
      (st.result === "right" ? " disabled" : "") + ">" + tileHtml(w) + "</button>";
  }).join("");
  var resultHtml = "";
  if (st.result === "right") resultHtml = '<p style="color:var(--accent);font-weight:700;margin:8px 0 0">啱晒！</p>';
  if (st.result === "wrong") resultHtml = '<p style="color:var(--danger);font-weight:700;margin:8px 0 0">未啱，睇下正解對照，撳已砌嘅詞可以拎走再砌過。</p>';
  if (st.result === "revealed") resultHtml = '<p style="color:var(--danger);font-weight:700;margin:8px 0 0">唔識唔緊要，睇下正解同逐詞拆解；撳「清除重砌」可以跟住砌返一次練習。</p>';
  if (st.result) {
    resultHtml += '<div class="exbox">' + gThHtml(item.answer) + gRomHtml(item.answer) +
      '<div class="small">' + gText("", item.answer.zh, item.answer.zh_m) + "</div>" +
      (item.explainZh ? '<p class="note">' + esc(item.explainZh) + "</p>" : "") +
      '<div class="spkrow">' + spkBtn(phraseTh(item.answer), false, null, gPair(item.answer)) +
      spkBtn(phraseTh(item.answer), true, null, gPair(item.answer)) + "</div>" +
      '<div style="margin-top:8px">' + wordsHtml(item.tiles, "逐詞拆解（撳卡朗讀，撳星收藏）", true) + "</div></div>";
  }
  var levelTitle = (EX_LEVELS.filter(function (lv) { return lv.id === item.level; })[0] || {}).title || "";
  return '<article class="card gcard" data-ex-card="' + key + '">' +
    '<div class="xs dim" style="font-weight:700;margin-bottom:2px">' + esc(item.sourceLabel) +
    "・" + esc(levelTitle) + "（" + item.tiles.length + ' 詞）</div>' +
    '<div class="zh">' + gText("", item.promptZh, item.promptZhM) + "</div>" +
    '<div class="buildarea" style="margin-top:8px">' +
    (pickedHtml || '<span class="dim small">撳下面啲詞，按語序砌返句句子出嚟</span>') + "</div>" +
    '<div class="wordchips">' + chipsHtml + "</div>" +
    '<div class="spkrow"><button class="spk speak" data-check="' + key + '">檢查答案</button>' +
    (st.result ? "" : '<button class="spk plain" data-reveal="' + key + '">顯示答案</button>') +
    '<button class="spk plain" data-clear="' + key + '">清除重砌</button>' +
    (isDyn ? '<button class="spk regen" data-ex-regen>↻ ' + (st.result ? "再嚟一題" : "換一題") + "</button>" : "") +
    favBtn(item.favKind, item.favKey) + "</div>" +
    resultHtml + "</article>";
}
/* 精選題（grammar.json exercises）變題目模型，搜尋結果用。
   詞牌順序由 exSegmentTiles 揀返啱語序嗰組，唔用資料入面
   打亂咗嘅次序；砌唔返（理論上唔會）就退返用全部詞片。 */
function seedExerciseItem(ex) {
  var item = exMakeItem(
    { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m, zh: ex.answer_zh },
    ex.words,
    { catId: "src-seed", catLabel: "精選題", sourceLabel: "精選造句",
      favKind: "fx", favKey: exerciseKey(ex), progressKey: exerciseKey(ex),
      explainZh: ex.explain_zh });
  if (item) return item;
  return { catId: "src-seed", catLabel: "精選題", sourceLabel: "精選造句",
    favKind: "fx", favKey: exerciseKey(ex), progressKey: exerciseKey(ex),
    promptZh: ex.answer_zh, promptZhM: null,
    answer: { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m || null, rom_m: ex.answer_rom_m || null, zh: ex.answer_zh, zh_m: null },
    explainZh: ex.explain_zh || "", tiles: ex.words, level: exLevelOf(ex.words.length) };
}
/* 全站造句卡 click handler（開頁即綁，見下面）：造句頁動態題
   （dyn-current）、搜尋結果精選題（ex:e-####）都經呢度處理
   砌詞／拎走／清除／檢查／換題／分類／難度。data-pick 係
   「key:詞牌序號」，key 本身有冒號，用最後一個冒號切。
   搜尋卡狀態未登記嗰陣先載 grammar 補返模型，唔好出現
   撳唔郁嘅死卡（2026-12-21 全功能檢查教訓）。2026-12-28
   由 pages.js grammarClick 拆出，邏輯原封不動。 */
function practiceClick(ev) {
  if (!ev.target.closest) return;
  /* 造句頁控制：換一題（regen）／難度／重置進度
     （分類下拉選單行 change 事件，見下面綁定） */
  if (ev.target.closest("[data-ex-regen]")) { exerciseUi.confirmReset = false; renderExerciseSection(false); return; }
  var levelBtn = ev.target.closest("[data-ex-level]");
  if (levelBtn) {
    exerciseUi.confirmReset = false;
    exerciseUi.level = levelBtn.getAttribute("data-ex-level");
    renderExerciseSection(false);
    return;
  }
  if (ev.target.closest("[data-ex-reset-cancel]")) {
    exerciseUi.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "造句練習進度冇郁。" });
    renderExerciseSection(true);
    if (!ev.detail) { var rb2 = document.querySelector("[data-ex-reset-progress]"); if (rb2) rb2.focus(); }
    return;
  }
  if (ev.target.closest("[data-ex-reset-progress]")) {
    var st0 = Store.data().ex || { done: 0, correct: 0, seen: {} };
    if (!st0.done && !Object.keys(st0.seen || {}).length) {
      exerciseUi.confirmReset = false;
      toast({ type: "info", title: "未有造句練習進度", detail: "唔使重置，照常練習就得。" });
      renderExerciseSection(true);
      return;
    }
    if (!exerciseUi.confirmReset) {
      exerciseUi.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清造句練習進度（已做／答啱／練過記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderExerciseSection(true);
      if (!ev.detail) { var cb2 = document.querySelector("[data-ex-reset-cancel]"); if (cb2) cb2.focus(); }
      return;
    }
    exerciseUi.confirmReset = false;
    var savedReset = Store.resetExercise();
    /* 清零之後今次開頁抽過嘅記錄同各卡已計分旗一齊清，
       唔係而家嗰題檢查咗都唔會再計分、抽題又避開練過嘅。 */
    exerciseUi.sessionTh = {};
    Object.keys(exerciseCards).forEach(function (k) {
      if (exerciseCards[k]) { exerciseCards[k].countedDone = false; exerciseCards[k].countedCorrect = false; exerciseCards[k].firstRight = undefined; }
    });
    toast(savedReset
      ? { type: "error", title: "造句練習進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    renderExerciseSection(false);
    return;
  }
  if (ev.target.closest("[data-ex-reset]")) {
    exerciseUi.confirmReset = false;
    exerciseUi.cat = "all"; exerciseUi.level = "all";
    renderExerciseSection(false);
    return;
  }
  var pick = ev.target.closest("[data-pick]");
  var unpick = ev.target.closest("[data-unpick]");
  var check = ev.target.closest("[data-check]");
  var clear = ev.target.closest("[data-clear]");
  var reveal = ev.target.closest("[data-reveal]");
  if (!pick && !unpick && !check && !clear && !reveal) return;
  var raw = pick ? pick.getAttribute("data-pick")
    : unpick ? unpick.getAttribute("data-unpick")
    : check ? check.getAttribute("data-check")
    : reveal ? reveal.getAttribute("data-reveal")
    : clear.getAttribute("data-clear");
  var key = (pick || unpick) ? raw.slice(0, raw.lastIndexOf(":")) : raw;
  var apply = function () {
    var st = exerciseCards[key];
    if (!st) return;
    var item = st.item;
    if (pick) {
      if (st.result === "right") return;
      st.picked.push(parseInt(raw.slice(raw.lastIndexOf(":") + 1), 10));
      if (st.result === "wrong") st.result = null;
    } else if (unpick) {
      if (st.result === "right") return;
      st.picked.splice(parseInt(raw.slice(raw.lastIndexOf(":") + 1), 10), 1);
      if (st.result === "wrong") st.result = null;
    } else if (reveal) {
      /* 顯示答案當未識：計已做、唔計答啱；countedCorrect
         鎖死，之後清除重砌砌啱都唔補分，唔可以睇完答案
         照抄攞分。已經答啱／答錯出咗正解就唔使再顯示。 */
      if (st.result) return;
      st.result = "revealed";
      var savedReveal = true;
      if (!st.countedDone) {
        st.countedDone = true;
        savedReveal = Store.recordExerciseDone(item.progressKey);
        /* 顯示答案當未識入錯題本（第一次先記，重砌唔重複） */
        savedReveal = Store.recordMistake(item.progressKey, "exercises", false) && savedReveal;
      }
      st.countedCorrect = true;
      if (!savedReveal) toastSaveFail();
    } else if (clear) {
      st.picked = []; st.result = null;
    } else if (check) {
      /* 未砌完就撳檢查：提用戶砌埋剩低啲詞，唔好當答錯兼
         即刻俾正解——唔小心撳到就冇得自己砌落去。 */
      if (st.picked.length < item.tiles.length) {
        toast({ type: "warning", title: "仲未砌完", detail: "砌埋剩低 " + (item.tiles.length - st.picked.length) + " 個詞先檢查啦。" });
        return;
      }
      var builtTh = st.picked.map(function (wi) { return phraseTh(item.tiles[wi]); }).join("");
      var builtRom = st.picked.map(function (wi) {
        var w = item.tiles[wi];
        return Prefs.gender === "m" && w.rom_m ? w.rom_m : w.rom;
      }).join("");
      var answerTh = phraseTh(item.answer);
      var answerRom = Prefs.gender === "m" && item.answer.rom_m ? item.answer.rom_m : item.answer.rom;
      /* 泰文砌啱，或者拼音砌啱（隱藏泰文字嗰陣同音詞靠拼音分，
         唔好因為揀咗同音另一隻字就判錯），都算啱。 */
      var right = normalizeThai(builtTh) === normalizeThai(answerTh) ||
        normalizeRom(builtRom) === normalizeRom(answerRom);
      st.result = right ? "right" : "wrong";
      var saved = true;
      if (!st.countedDone) {
        st.countedDone = true;
        saved = Store.recordExerciseDone(item.progressKey);
        /* 第一次檢查先記錯題本：答錯入本／重置，答啱到期先升級。
           之後拎走詞再砌啱唔會補升級（排程已經係聽日）。 */
        saved = Store.recordMistake(item.progressKey, "exercises", right) && saved;
      }
      /* 答啱分只計第一次檢查：第一次答錯之後照正解重砌啱，
         只顯示啱，唔補分（同錯題本第一次作答規矩一致）。 */
      if (right && !st.countedCorrect && st.firstRight !== false) {
        st.countedCorrect = true;
        saved = Store.recordExerciseCorrect() && saved;
      }
      if (st.firstRight === undefined) st.firstRight = right;
      if (!saved) toastSaveFail();
    }
    /* 造句頁動態題：重繪成個造句區，進度條即刻更新；
       搜尋卡淨係重繪嗰一題，唔成頁重繪、唔跳位。 */
    if (key === "dyn-current") { renderExerciseSection(true); return; }
    var cardEl = viewEl().querySelector('[data-ex-card="' + key + '"]');
    if (cardEl) cardEl.outerHTML = exerciseHtml(item, key);
  };
  if (exerciseCards[key]) { apply(); return; }
  loadGrammar().then(function (pack) {
    var found = null;
    (pack.exercises || []).forEach(function (ex) { if (exerciseKey(ex) === key) found = ex; });
    if (!found) return;
    exerciseCards[key] = exNewCardState(seedExerciseItem(found));
    apply();
  });
}
/* practiceClick 要開頁即綁，唔可以等入造句頁先綁：搜尋結果
   都有造句練習卡，用戶未入過造句頁就搜尋，啲詞牌會全部
   撳唔郁（2026-12-21 全功能檢查實測到）。viewEl 係固定
   容器，綁一次全站生效。 */
viewEl().addEventListener("click", practiceClick);
/* 分類下拉選單：揀完即換題池。呢個分類／大類喺而家難度
   冇題（例如職場分類冇入門短句）就自動放寬做全部難度，
   唔好俾用戶撞空頁自己諗。 */
viewEl().addEventListener("change", function (ev) {
  var sel = ev.target.closest ? ev.target.closest("[data-ex-cat-select]") : null;
  if (!sel) return;
  exerciseUi.confirmReset = false;
  exerciseUi.cat = sel.value;
  if (!exFilteredPool().length) exerciseUi.level = "all";
  renderExerciseSection(false);
});


