/* ================================================================
   assets/js/practice-daily.js — 每日小挑戰（#/practice/daily）。
   每日固定 10 題混合題型（日期種子），連續完成日數喺呢度計。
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
   每日小挑戰（2026-12-28 用戶授權效益優先加，#/practice/daily
   排錯題本之後、認詞配對之前：每日固定一組，入嚟先做佢，
   之後先逐項練）：每日 10 題混合題型，由易到難——認詞→
   聽音→數字價錢→填空→認詞（全部詞）→聽音（全部詞）→
   數字價錢（大金額）→填空（挑戰）→情景對話→造句詞牌。
   題目全部抽現有題池（loadGamePool／loadScenPool／
   loadFillPool／exercisePool／thaiPrice），唔 hardcode。
   用本地日期做種子（mulberry32）：同一日入幾多次、reload
   幾多次都係同一組題同同一組選項，聽日自動換新一組；
   唔准用 Math.random 抽題／干擾項，唔係同日會變題。
   規則同其他練習統一：作答前唔顯示答案；泰文／拼音選項
   唔帶中文解釋（聽音揀意思、聽價錢揀金額中文本身係答案
   先出中文）；入題唔自動播音，撳播放掣先播；顯示答案當
   未識入錯題本；重做唔重複計分；冇換一題（每日固定一組，
   換走就唔係今日嗰組）。
   弱項加重（2026-12-29 用戶批准）：今日第一次開嗰陣由
   錯題本計弱項分類快照並鎖定（Store.lockDailyWeak），
   出題嗰陣非價錢嘅 8 題入面最多 4 題偏重抽弱項分類
   （分類按錯次數加權，唔係抽返錯嗰項本身——到期錯題
   溫習係今日溫習嘅工作，呢度係練返嗰類）。快照鎖定後
   今日答錯幾多、reload 幾多次都係同一組題；聽日重新計。
   冇弱項（新用戶／錯題畢業晒）就同以前一樣純日期種子。
   成績 gm.daily（見 store.js）：
   今日進度存 today，中途離開返嚟接住做唔重複計；做滿
   10 題記完成日同連續日數，斷一日由頭計、唔出懲罰字眼；
   完成後再練係練習模式，唔計分、唔郁錯題本排程。
   冇通知、冇 push（用戶唔要 unsolicited 訊息）。
   ================================================================ */
var dailyState = null;
/** @param {string} seedStr 種子（日期） @returns {function(): number} 0–1 確定性隨機 */
function dailyRng(seedStr) {
  var h = 2166136261;
  for (var i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  var a = h >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function dailyShuffle(arr, rng) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function dailyWordDistractors(item, pool, n, rng) {
  var cands = pool.filter(function (it) {
    return it.key !== item.key && it.th !== item.th &&
      it.core !== item.core && normalizeRom(it.rom) !== normalizeRom(item.rom);
  });
  var picked = [], usedCore = {}, usedRom = {};
  dailyShuffle(cands, rng).forEach(function (it) {
    if (picked.length >= n) return;
    if (usedCore[it.core] || usedRom[normalizeRom(it.rom)]) return;
    usedCore[it.core] = 1;
    usedRom[normalizeRom(it.rom)] = 1;
    picked.push(it);
  });
  return picked;
}
/* 由錯題本計弱項分類（同主頁弱項分析同一口徑：未畢業
   錯題按分類加埋 wrong 次數，分類對照嚟自 registry
   weakCats 經 weakCatOf）。數字價錢本身已經固定 2 題、
   詞彙測驗唔喺每日小挑戰入面，嗰兩個「分類」唔入快照，
   唔好畫面講偏重但實際冇偏重到。返頭 5 個分類。 */
function dailyWeakSnapshot() {
  var mb = Store.data().mb || {};
  var agg = {}, order = [];
  Object.keys(mb).forEach(function (k) {
    var e = mb[k] || {};
    if (e.grad) return;
    var cat = (typeof weakCatOf === "function") ? weakCatOf(k) : null;
    if (!cat || cat[1] === "#/practice/price" || cat[1] === "#/practice/quiz") return;
    var id = cat[0] + "\u0001" + cat[1];
    if (!agg[id]) {
      agg[id] = [cat[0], cat[1], 0, 0];
      order.push(id);
    }
    agg[id][2] += Math.max(1, Math.floor(+e.wrong) || 1);
    agg[id][3] += 1;
  });
  return order.map(function (id) { return agg[id]; })
    .sort(function (a, b) {
      return (b[2] - a[2]) || (b[3] - a[3]) ||
        (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    })
    .slice(0, 5);
}
/** @param {string} dateStr 本地日期 YYYY-MM-DD @param {Array=} weakCats 弱項快照
 *  @returns {Array<Object>} 今日固定 10 題 */
function dailyBuildQuestions(dateStr, weakCats) {
  var rng = dailyRng("daily:" + dateStr);
  var used = {};
  var questions = [];
  /* 弱項加權狀態：非價錢題共 8 題（take 叫 8 次），
     最多 4 題偏重弱項分類。冇弱項嗰陣完全行返舊路，
     rng 消耗同以前一樣，題組唔變。 */
  var weakWrong = {};
  (weakCats || []).forEach(function (c) {
    weakWrong[c[0] + "\u0001" + c[1]] = c[2];
  });
  var weakQuota = DAILY_WEAK_QUOTA, weakPicked = 0, weakSlotsLeft = GAME_ROUND_SIZE - 2;
  function weakCatIdOf(it) {
    var cat = (typeof weakCatOf === "function") ? weakCatOf(it.key) : null;
    if (!cat) return null;
    var id = cat[0] + "\u0001" + cat[1];
    return weakWrong[id] ? id : null;
  }
  function take(pool) {
    var cands = pool.filter(function (it) { return !used[it.key]; });
    var it = null;
    if (Object.keys(weakWrong).length && weakPicked < weakQuota) {
      var weakCands = cands.filter(function (c) { return weakCatIdOf(c); });
      /* 偏重機會 65%，但剩返嘅題位啱啱夠填滿配額嗰陣
         強制偏重，保證有弱項候選嗰陣真係抽到弱項題，
         唔會成日都係「加重咗但一題都冇中」。 */
      var mustWeak = weakSlotsLeft <= weakQuota - weakPicked;
      if (weakCands.length && (mustWeak || rng() < 0.65)) {
        /* 先按分類錯次數加權揀分類，再喺分類入面隨機揀項，
           唔好俾大分類（詞多）淹沒錯得更多嘅細分類 */
        var byCat = {}, catIds = [];
        weakCands.forEach(function (c) {
          var id = weakCatIdOf(c);
          if (!byCat[id]) { byCat[id] = []; catIds.push(id); }
          byCat[id].push(c);
        });
        catIds.sort();
        var totalWrong = catIds.reduce(function (n, id) {
          return n + weakWrong[id];
        }, 0);
        var roll = rng() * totalWrong, chosenId = catIds[catIds.length - 1];
        for (var i = 0; i < catIds.length; i++) {
          roll -= weakWrong[catIds[i]];
          if (roll < 0) { chosenId = catIds[i]; break; }
        }
        it = dailyShuffle(byCat[chosenId], rng)[0] || null;
        if (it) weakPicked += 1;
      }
    }
    weakSlotsLeft -= 1;
    if (!it) {
      /* 配額滿咗就避開弱項分類（有其他候選嗰陣），保證
         弱項題總數唔過 4，唔會成組都係弱項嚇親新手；
         隨機抽中弱項分類嗰題都計入配額。 */
      var normalCands = cands;
      if (Object.keys(weakWrong).length && weakPicked >= weakQuota) {
        var nonWeak = cands.filter(function (c) { return !weakCatIdOf(c); });
        if (nonWeak.length) normalCands = nonWeak;
      }
      it = dailyShuffle(normalCands, rng)[0] || null;
      if (it && Object.keys(weakWrong).length && weakCatIdOf(it)) weakPicked += 1;
    }
    if (it) used[it.key] = 1;
    return it;
  }
  function wordQ(type, level, nOpts) {
    var pool = gameLevelPool(level);
    var item = take(pool);
    var opts = dailyShuffle([item].concat(dailyWordDistractors(item, pool, nOpts - 1, rng)), rng);
    questions.push({ type: type, key: item.key, item: item, options: opts });
  }
  function priceQ(level, mode, nOpts) {
    var vals = dailyShuffle(priceValues(level).filter(function (v) { return !used["pr:" + v]; }), rng);
    var value = vals[0];
    used["pr:" + value] = 1;
    var cands = [];
    [5, -5, 10, -10, 20, -20, 50, -50, 100, -100, 1, -1, 500, -500, 1000, -1000]
      .forEach(function (d) { cands.push(value + d); });
    var tens = Math.floor(value / 10) % 10, unit = value % 10;
    if (tens && unit && tens !== unit) cands.push(value - tens * 10 - unit + unit * 10 + tens);
    var picked = [], seenV = {};
    seenV[value] = 1;
    dailyShuffle(cands, rng).forEach(function (v) {
      if (picked.length >= nOpts - 1 || v <= 0 || seenV[v]) return;
      seenV[v] = 1;
      picked.push(v);
    });
    var step = 5;
    while (picked.length < nOpts - 1) {
      var extra = value + step * 7;
      if (!seenV[extra]) { seenV[extra] = 1; picked.push(extra); }
      step += 5;
    }
    questions.push({
      type: "price", key: "pr:" + value, value: value, mode: mode,
      options: dailyShuffle([value].concat(picked), rng)
    });
  }
  function fillQ(level, nOpts) {
    var item = take(fillLevelPool(level));
    var opts = [{ id: item.fw.th, right: true, rom: item.fw.rom }];
    /* fillDistractorCands 入面用 Math.random 洗牌，次序每日
       唔同；先按類別＋泰文排序定死輸入，先至用種子洗牌，
       唔係同一日 reload 會變干擾項。 */
    var cands = fillDistractorCands(item).slice().sort(function (x, y) {
      var cx = x.cls === item.fw.cls ? 0 : 1, cy = y.cls === item.fw.cls ? 0 : 1;
      return cx - cy || (x.th < y.th ? -1 : 1);
    });
    dailyShuffle(cands, rng).forEach(function (w) {
      if (opts.length < nOpts) opts.push({ id: w.th, right: false, rom: w.rom });
    });
    questions.push({
      type: "fill", key: item.key, item: item,
      options: dailyShuffle(opts, rng)
    });
  }
  wordQ("match", "easy", 3);
  wordQ("listen", "easy", 3);
  priceQ("easy", "listen", 3);
  fillQ("easy", 3);
  wordQ("match", "hard", 4);
  wordQ("listen", "hard", 4);
  priceQ("hard", "rom", 4);
  fillQ("hard", 4);
  /* 情景對話：全部答案抽一題，4 選項；干擾項同情景遊戲
     同一規則（先同一問、後同情景，唔撞中文／泰文／拼音），
     但用種子洗牌，唔好同日變選項。 */
  var scen = take(scenPool || []);
  var scenOpts = [scen.answer], usedZh = {}, usedTh = {};
  usedZh[scen.answer.zh] = 1;
  usedTh[scen.answer.th] = 1;
  [scen.siblings, scen.neighbours].forEach(function (cands) {
    dailyShuffle(cands, rng).forEach(function (o) {
      if (scenOpts.length >= 4) return;
      if (o.id === scen.answer.id || usedZh[o.zh] || usedTh[o.th]) return;
      if (normalizeRom(o.rom) === normalizeRom(scen.answer.rom)) return;
      usedZh[o.zh] = 1;
      usedTh[o.th] = 1;
      scenOpts.push(o);
    });
  });
  questions.push({
    type: "scenario", key: scen.key, item: scen,
    options: dailyShuffle(scenOpts, rng)
  });
  /* 造句詞牌：抽 4–6 詞嘅句子，詞牌種子打亂（唔可以啱啱
     係正確次序），淨拼音唔帶中文解釋。 */
  var sentPool = (exercisePool || []).filter(function (ex) {
    return ex.tiles && ex.tiles.length >= 4 && ex.tiles.length <= 6 && !used[ex.progressKey];
  }).map(function (ex) { return { key: ex.progressKey, ex: ex }; });
  var sent = take(sentPool);
  var order = dailyShuffle(sent.ex.tiles.map(function (_, i) { return i; }), rng);
  if (order.every(function (v, i) { return v === i; })) order.push(order.shift());
  questions.push({ type: "sentence", key: sent.key, item: sent.ex, order: order });
  return questions;
}
var DAILY_TYPE_ZH = {
  match: "認詞", listen: "聽音揀意思", price: "數字價錢",
  fill: "填空功能詞", scenario: "情景對話", sentence: "造句"
};
function dailyProgressText() {
  var s = Store.dailyStatus();
  var streak = s.streak ? "・連續 " + s.streak + " 日" : "";
  if (s.completed) return "・今日完成" + streak;
  if (s.doneN) return "・今日做咗 " + s.doneN + " / " + GAME_ROUND_SIZE + " 題" + streak;
  return "・今日未做" + streak;
}
function renderDailyPage() {
  var status = Store.dailyStatus();
  if (!dailyState || dailyState.date !== status.date) {
    dailyState = {
      date: status.date, phase: "loading", questions: [], pos: 0,
      practice: false, result: null, picked: null, redoAttempt: false,
      confirmReset: false, tilePicked: [], weakCats: []
    };
  }
  var st = dailyState;
  st.confirmReset = false;
  setHtml(viewEl(), '<h2 class="page">每日小挑戰</h2>' +
    '<p class="lead">今日 ' + GAME_ROUND_SIZE + ' 題混合練習，由易到難，同一日入幾多次都係同一組題。' +
    "冇計時、唔扣分；入題唔會自動出聲，撳播放掣先播。唔識可以撳「顯示答案」（當未識，入錯題本）。</p>" +
    '<div id="dailyBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊今日題目…</p></div>');
  Promise.all([loadGamePool(), loadScenPool(), loadFillPool()]).then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "daily") return;
    if (!st.questions.length) {
      /* 弱項快照：今日第一次開先計同鎖定，之後成日用返
         同一份出題（答錯入錯題本都唔會令 reload 變題）。
         今日已經答咗幾題但未有快照（升級當日／還原舊
         備份），鎖空快照保持舊題組，唔好中途變題令
         已答題號對唔返；聽日先開始偏重。 */
      var s0 = Store.dailyStatus();
      if (!s0.weak) {
        var cats = Object.keys(s0.answered).length ? [] : dailyWeakSnapshot();
        Store.lockDailyWeak(cats);
        s0 = Store.dailyStatus();
      }
      st.weakCats = (s0.weak && s0.weak.cats) || [];
      st.questions = dailyBuildQuestions(st.date, st.weakCats);
    }
    if (st.phase === "loading") {
      var s2 = Store.dailyStatus();
      if (s2.completed && !st.practice) {
        st.phase = "done";
      } else {
        st.phase = "quiz";
        st.pos = 0;
        while (st.pos < GAME_ROUND_SIZE && s2.answered[st.pos] !== undefined) st.pos += 1;
        if (st.pos >= GAME_ROUND_SIZE) st.phase = "done";
      }
      st.result = null;
      st.picked = null;
      st.tilePicked = [];
    }
    dailyRender(st);
  }).catch(function (e) {
    var box = document.getElementById("dailyBox");
    if (box && parseHash().tail === "daily") {
      setHtml(box, loadFailHtml("每日小挑戰載入唔到，可能係網絡問題。"));
    }
    logError(e);
  });
}
function dailyProgressHtml(st) {
  var s = Store.dailyStatus();
  var doneN = st.practice ? st.pos : s.doneN;
  if (st.phase === "done") doneN = GAME_ROUND_SIZE;
  var pct = Math.round(doneN / GAME_ROUND_SIZE * 100);
  var g = (Store.data().gm || {}).daily || { done: 0, correct: 0 };
  return '<div class="ex-panel"><div class="exprogress"><div class="exprogress-row">' +
    '<div class="exprogress-text" role="status">' +
    '<span class="exround">今日 <b>' + doneN + " / " + GAME_ROUND_SIZE + "</b> 題</span>" +
    '<span class="exround-sub">' +
    (st.phase === "done" ? "★ 今日完成！"
      : st.practice ? "練習模式，唔計分"
      : doneN ? "仲差 " + (GAME_ROUND_SIZE - doneN) + " 題完成今日挑戰" : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-daily-reset", "data-daily-reset-cancel", "每日小挑戰") +
    "</div>" +
    '<div class="exbar' + (st.phase === "done" ? " full" : "") +
    '" role="progressbar" aria-label="今日挑戰進度" aria-valuemin="0" aria-valuemax="' + GAME_ROUND_SIZE + '" aria-valuenow="' +
    doneN + '"><span style="' + exbarStyle(pct) + '"></span></div>' +
    '<div class="exprogress-total">連續完成 ' + s.streak + " 日" +
    (s.best ? "・最長連續 " + s.best + " 日" : "") +
    "・累計已做 " + g.done + " 題・答啱 " + g.correct + " 題" +
    (st.weakCats && st.weakCats.length
      ? "・今日題目偏重你錯得較多嘅分類：" +
        st.weakCats.slice(0, 3).map(function (c) { return esc(c[0]); }).join("、")
      : "") +
    "</div></div></div>";
}
function dailyTeachHtml(st, q) {
  if (q.type === "match" || q.type === "listen") return gameTeachCardHtml(q.item);
  if (q.type === "price") {
    var p = thaiPrice(q.value);
    return '<article class="card gcard game-teach"><div class="zh game-zh">' + esc(p.zh) + "</div>" +
      thHtml(p.th) + '<div class="romline rom">' + esc(p.rom) + "</div>" +
      '<div class="spkrow">' + spkBtn(p.th, false, "聽讀音") + spkBtn(p.th, true) + "</div></article>";
  }
  if (q.type === "fill") {
    return QG_DEFS.fill.teachHtml({ current: q.item, completed: st.pos });
  }
  if (q.type === "scenario") {
    var a = q.item.answer;
    return '<article class="card gcard game-teach">' +
      '<div class="xs dim" style="font-weight:700">你答（' + esc(a.when_zh) + "）</div>" +
      gThHtml(a) + gRomHtml(a) + '<div class="small">' + esc(a.zh) + "</div>" +
      '<div class="spkrow">' + spkBtn(answerTh(a), false, null, gPair(a)) +
      spkBtn(answerTh(a), true, null, gPair(a)) + favBtnFx(q.key) + "</div>" +
      (a.words && a.words.length
        ? '<div style="margin-top:6px">' + wordsHtml(a.words, null, true) + "</div>" : "") +
      "</article>";
  }
  var ex = q.item;
  return '<article class="card gcard game-teach">' +
    gThHtml(ex.answer) + gRomHtml(ex.answer) +
    '<div class="small">' + gText("", ex.answer.zh, ex.answer.zh_m) + "</div>" +
    '<div class="spkrow">' + spkBtn(phraseTh(ex.answer), false, "聽全句", gPair(ex.answer)) +
    spkBtn(phraseTh(ex.answer), true, null, gPair(ex.answer)) +
    favBtn(ex.favKind, ex.favKey) + "</div>" +
    '<div style="margin-top:6px">' + wordsHtml(ex.tiles, "逐詞拆解", true) + "</div></article>";
}
function dailyQuestionHtml(st) {
  var q = st.questions[st.pos];
  var head = '<div class="xs dim" style="font-weight:700">每日小挑戰・第 ' + (st.pos + 1) +
    " / " + GAME_ROUND_SIZE + " 題・" + esc(DAILY_TYPE_ZH[q.type]) + "</div>";
  var body = "";
  if (q.type === "match") {
    body = '<div class="zh" style="margin:4px 0 8px">' + esc(q.item.zh) + "，拼音係邊個？</div>" +
      q.options.map(function (o) {
        var cls = "optbtn game-opt";
        if (st.result) {
          if (o.key === q.key) cls += " right";
          else if (st.picked === o.key) cls += " wrong";
        }
        return '<button class="' + cls + '" data-daily-opt="' + esc(o.key) + '"' +
          (st.result ? " disabled" : "") + '><span class="romline rom">' + esc(o.rom) + "</span></button>";
      }).join("");
  } else if (q.type === "listen") {
    body = '<div class="zh" style="margin:4px 0 8px">撳「聽讀音」，再揀返啱嘅中文意思</div>' +
      '<div class="spkrow" style="margin:0 0 10px">' +
      '<button class="spk speak game-listen" data-daily-speak>' + ICON_SPK + "聽讀音</button>" +
      '<button class="spk slow" data-daily-speak-slow>' + ICON_SLOW + "慢速</button></div>" +
      q.options.map(function (o) {
        var cls = "optbtn game-opt";
        if (st.result) {
          if (o.key === q.key) cls += " right";
          else if (st.picked === o.key) cls += " wrong";
        }
        return '<button class="' + cls + '" data-daily-opt="' + esc(o.key) + '"' +
          (st.result ? " disabled" : "") + '><span class="zh">' + esc(gameLabel(o)) + "</span></button>";
      }).join("");
  } else if (q.type === "price") {
    var p = thaiPrice(q.value);
    if (q.mode === "listen") {
      body = '<div class="zh" style="margin:4px 0 8px">撳「聽讀音」，再揀返啱嘅金額</div>' +
        '<div class="spkrow" style="margin:0 0 10px">' +
        spkBtn(p.th, false, "聽讀音") + spkBtn(p.th, true) + "</div>" +
        q.options.map(function (v) {
          var cls = "optbtn game-opt";
          if (st.result) {
            if (v === q.value) cls += " right";
            else if (st.picked === "pr:" + v) cls += " wrong";
          }
          return '<button class="' + cls + '" data-daily-opt="pr:' + v + '"' +
            (st.result ? " disabled" : "") + '><span class="zh">' + v + " 泰銖</span></button>";
        }).join("");
    } else {
      body = '<div class="zh" style="margin:4px 0 8px">' + esc(p.zh) + "，拼音係邊個？</div>" +
        q.options.map(function (v) {
          var cls = "optbtn game-opt";
          if (st.result) {
            if (v === q.value) cls += " right";
            else if (st.picked === "pr:" + v) cls += " wrong";
          }
          return '<button class="' + cls + '" data-daily-opt="pr:' + v + '"' +
            (st.result ? " disabled" : "") + '><span class="romline rom">' +
            esc(thaiPrice(v).rom) + "</span></button>";
        }).join("");
    }
  } else if (q.type === "fill") {
    body = QG_DEFS.fill.questionHtml({ current: q.item, completed: st.pos }) +
      q.options.map(function (o) {
        var cls = "optbtn game-opt";
        if (st.result) {
          if (o.right) cls += " right";
          else if (st.picked === o.id) cls += " wrong";
        }
        return '<button class="' + cls + '" data-daily-opt="' + esc(o.id) + '"' +
          (st.result ? " disabled" : "") + '><span class="romline rom">' + esc(o.rom) + "</span></button>";
      }).join("");
    /* fill questionHtml 自己有「第 N 題」標題，唔好同上面重複 */
    head = '<div class="xs dim" style="font-weight:700">每日小挑戰・第 ' + (st.pos + 1) +
      " / " + GAME_ROUND_SIZE + " 題・填空功能詞</div>";
  } else if (q.type === "scenario") {
    var it = q.item, ask = it.ask;
    body = '<p class="note" style="margin:4px 0 8px">' + esc(it.setting) + "</p>" +
      '<div class="xs dim" style="font-weight:700">' + esc(ask.who_zh) + "</div>" +
      thHtml(ask.th) + '<div class="romline rom">' + esc(ask.rom) + "</div>" +
      '<div class="small">' + esc(ask.zh) + "</div>" +
      '<div class="spkrow" style="margin:6px 0 10px">' +
      spkBtn(ask.th, false, "聽對方問") + spkBtn(ask.th, true) + "</div>" +
      '<div class="zh" style="margin:4px 0 8px">你嘅情況：' + esc(it.answer.when_zh) +
      "。揀啱嘅回覆：</div>" +
      q.options.map(function (o) {
        var cls = "optbtn game-opt";
        if (st.result) {
          if (o.id === it.answer.id) cls += " right";
          else if (st.picked === o.id) cls += " wrong";
        }
        return '<button class="' + cls + '" data-daily-opt="' + esc(o.id) + '"' +
          (st.result ? " disabled" : "") + ">" + gText("romline rom", o.rom, o.rom_m) + "</button>";
      }).join("");
  } else {
    var ex = q.item;
    var tileHtml = function (w) {
      return (Prefs.showThai ? gText("", w.th, w.th_m) + " · " : "") + gText("r rom", w.rom, w.rom_m);
    };
    var pickedHtml = st.tilePicked.map(function (wi, pos) {
      var w = ex.tiles[wi];
      return '<button class="wchip picked" data-daily-unpick="' + pos +
        '" aria-label="移除呢個詞：' + esc(Prefs.gender === "m" && w.rom_m ? w.rom_m : w.rom) + '">' +
        tileHtml(w) + "</button>";
    }).join("");
    var chipsHtml = q.order.filter(function (wi) { return st.tilePicked.indexOf(wi) < 0; })
      .map(function (wi) {
        return '<button class="wchip" data-daily-pick="' + wi + '"' +
          (st.result ? " disabled" : "") + ">" + tileHtml(ex.tiles[wi]) + "</button>";
      }).join("");
    body = '<div class="zh" style="margin:4px 0 8px">' + gText("", ex.promptZh, ex.promptZhM) + "</div>" +
      '<p class="note" style="margin:0 0 4px">撳詞牌按泰文語序砌返句句子出嚟</p>' +
      '<div class="buildarea" style="margin-top:8px">' +
      (pickedHtml || '<span class="dim small">撳下面啲詞，按語序砌返句句子出嚟</span>') + "</div>" +
      '<div class="wordchips">' + chipsHtml + "</div>";
  }
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = st.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢題當未識，入咗錯題本聽日再溫。"
      : right
        ? (st.redoAttempt || st.practice ? "答啱！成績照第一次作答計，唔會重複計分。" : "啱晒！")
        : "未啱，睇下正解，呢題入咗錯題本聽日再溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" + dailyTeachHtml(st, q);
  }
  var actions = "";
  if (st.result) {
    actions = '<button class="spk speak" data-daily-next>' +
      (st.pos >= GAME_ROUND_SIZE - 1 ? "睇成績" : "下一題") + "</button>" +
      '<button class="spk plain" data-daily-redo>↻ 重做本題</button>';
  } else if (q.type === "sentence") {
    actions = '<button class="spk speak" data-daily-check>檢查答案</button>' +
      '<button class="spk plain" data-daily-reveal>顯示答案</button>' +
      '<button class="spk plain" data-daily-clear>清除重砌</button>';
  } else {
    actions = '<button class="spk plain" data-daily-reveal>顯示答案</button>' +
      '<button class="spk plain" data-daily-redo>↻ 重做本題</button>';
  }
  return '<article class="card gcard">' + head + body + resultHtml +
    '<div class="spkrow">' + actions + "</div></article>";
}
function dailyRender(st) {
  var box = document.getElementById("dailyBox");
  if (!box) return;
  var html = dailyProgressHtml(st);
  if (st.phase === "done") {
    var s = Store.dailyStatus();
    var wrongN = GAME_ROUND_SIZE - s.correctN;
    html += '<div class="card flat game-done"><div class="zh">今日挑戰完成！</div>' +
      '<p class="note">今日答啱 ' + s.correctN + " / " + GAME_ROUND_SIZE + " 題，連續完成 " + s.streak + " 日" +
      (s.best > s.streak ? "（最長連續 " + s.best + " 日）" : "") + "。" +
      (wrongN ? "答錯嗰 " + wrongN + " 題入咗錯題本，聽日喺今日溫習再出俾你溫。"
              : "全對，好勁。") +
      "聽日會有新一組 " + GAME_ROUND_SIZE + " 題。</p>" +
      '<div class="spkrow"><button class="spk speak" data-daily-again>再練一次（唔計分）</button>' +
      '<a class="spk plain" href="#/practice/mistakes">去錯題本</a></div></div>';
  } else {
    html += dailyQuestionHtml(st);
  }
  setHtml(box, html);
}
function dailyRecord(st, right) {
  var q = st.questions[st.pos];
  if (st.practice) return;
  var s = Store.dailyStatus();
  if (s.answered[st.pos] !== undefined) return; /* 已計過（重做／接住做）唔重複 */
  var saved = Store.recordGame("daily", q.key, right);
  var marked = Store.markDailyAnswered(st.pos, right);
  if (!saved || !marked.saved) {
    toastSaveFail();
  }
  if (marked.completedNow) {
    var s2 = Store.dailyStatus();
    toast({ type: "success", title: "今日挑戰完成！",
      detail: "連續完成 " + s2.streak + " 日，撳「睇成績」睇下今日點。" });
  }
}
function dailyAnswer(st, right, pickedId) {
  st.picked = pickedId || null;
  st.result = right ? "right" : "wrong";
  dailyRecord(st, right);
  dailyRender(st);
}
function dailyClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "daily") return;
  var st = dailyState;
  if (!st || !st.questions.length) return;
  if (ev.target.closest("[data-daily-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "每日小挑戰進度冇郁。" });
    dailyRender(st);
    if (!ev.detail) { var rb = document.querySelector("[data-daily-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-daily-reset]")) {
    var g0 = (Store.data().gm || {}).daily || { done: 0, days: {} };
    if (!g0.done && !Object.keys(g0.days || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有每日小挑戰進度", detail: "唔使重置，照常練習就得。" });
      dailyRender(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？",
        detail: "只會清每日小挑戰進度（已做／答啱／連續日數／今日進度），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      dailyRender(st);
      if (!ev.detail) { var cb = document.querySelector("[data-daily-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame("daily");
    /* 重置清走今日進度連弱項快照；即刻用返同一份快照
       重新鎖定，唔係 reload 之後會用新錯題本計過出第二組題，
       同重置前畫面嗰組對唔返 */
    Store.lockDailyWeak(st.weakCats || []);
    st.practice = false;
    st.phase = "quiz";
    st.pos = 0;
    st.result = null;
    st.picked = null;
    st.tilePicked = [];
    toast(savedReset
      ? { type: "error", title: "每日小挑戰進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    dailyRender(st);
    return;
  }
  if (ev.target.closest("[data-daily-again]")) {
    st.practice = true;
    st.phase = "quiz";
    st.pos = 0;
    st.result = null;
    st.picked = null;
    st.redoAttempt = false;
    st.tilePicked = [];
    dailyRender(st);
    return;
  }
  if (ev.target.closest("[data-daily-speak-slow]")) {
    gameSpeak(st.questions[st.pos].item, true, ev.target.closest("[data-daily-speak-slow]"));
    return;
  }
  if (ev.target.closest("[data-daily-speak]")) {
    gameSpeak(st.questions[st.pos].item, false, ev.target.closest("[data-daily-speak]"));
    return;
  }
  var pick = ev.target.closest("[data-daily-pick]");
  if (pick && !st.result) {
    st.tilePicked.push(+pick.getAttribute("data-daily-pick"));
    dailyRender(st);
    return;
  }
  var unpick = ev.target.closest("[data-daily-unpick]");
  if (unpick && !st.result) {
    st.tilePicked.splice(+unpick.getAttribute("data-daily-unpick"), 1);
    dailyRender(st);
    return;
  }
  if (ev.target.closest("[data-daily-clear]")) {
    st.tilePicked = [];
    dailyRender(st);
    return;
  }
  if (ev.target.closest("[data-daily-check]")) {
    var q = st.questions[st.pos];
    if (st.tilePicked.length < q.item.tiles.length) {
      toast({ type: "warning", title: "未砌完", detail: "砌埋全部詞牌先檢查，唔會當答錯。" });
      return;
    }
    var right = st.tilePicked.every(function (wi, i) { return wi === i; });
    dailyAnswer(st, right, null);
    return;
  }
  if (ev.target.closest("[data-daily-reveal]")) {
    if (st.result) return;
    st.picked = null;
    st.result = "revealed";
    dailyRecord(st, false);
    dailyRender(st);
    return;
  }
  if (ev.target.closest("[data-daily-redo]")) {
    st.picked = null;
    st.result = null;
    st.redoAttempt = true;
    st.tilePicked = [];
    /* 重做唔自動播音、選項次序唔變（每日固定一組） */
    dailyRender(st);
    return;
  }
  if (ev.target.closest("[data-daily-next]")) {
    if (st.pos >= GAME_ROUND_SIZE - 1) {
      st.phase = "done";
      st.practice = false;
      dailyRender(st);
      return;
    }
    st.pos += 1;
    st.result = null;
    st.picked = null;
    st.redoAttempt = false;
    st.tilePicked = [];
    dailyRender(st);
    return;
  }
  var opt = ev.target.closest("[data-daily-opt]");
  if (opt && !st.result) {
    var q2 = st.questions[st.pos];
    var pickedId = opt.getAttribute("data-daily-opt");
    var right2 = false;
    if (q2.type === "match" || q2.type === "listen") right2 = pickedId === q2.key;
    else if (q2.type === "price") right2 = pickedId === "pr:" + q2.value;
    else if (q2.type === "fill") right2 = pickedId === q2.item.fw.th;
    else if (q2.type === "scenario") right2 = pickedId === q2.item.answer.id;
    dailyAnswer(st, right2, pickedId);
  }
}
viewEl().addEventListener("click", dailyClick);

