/* ================================================================
   assets/js/practice-scenario.js — 情景對話遊戲（#/practice/scenario）。
   題目抽情景問答資料；對方問句固定講者，你嘅回覆跟男女聲切換。
   2026-12-28 由 practice.js（4326 行）按原 code 次序拆出，
   行為零改變：九份 practice-*.js 串連（去檔頭同 strict）同原檔逐行一致，
   event listener 綁定次序都冇郁。練習模組載入次序（index.html 底部）：
   list → games-basic → tone → scenario → order → shadow → sentence → fill-price → daily → mistakes；
   之後先 extras → favourites → app。全站共用全域變數，唔用
   module／import／build 工具；調次序或者搬函數之前，諗清楚邊個
   喺載入嗰陣即刻行（綁 listener）、邊個淨係撳掣先行。
   ================================================================ */
"use strict";
/* ================================================================
   情景對話遊戲（2026-12-28 加，效益優先下一項）
   題目動態抽情景問答資料（40 情景／232 問／673 答），唔
   hardcode、唔作新對話。出題邏輯要諗清楚先：同一問嘅幾個
   答案全部係合理回覆（問杯大小，大／中／細都答得），齋問
   「揀啱嘅回覆」會有幾個啱，所以題目用答案本身嘅 when_zh
   釘死想答邊句（「你嘅情況：想飲多啲嗰陣」），干擾項用同一
   問其他答案（挑戰再加同情景其他問嘅答案）——佢哋係真回覆
   但唔係你想答嗰句，唔會出現兩個啱。入門抽短答＋3 選項，
   挑戰全部答＋4 選項；作答前唔出正解泰文，答完／顯示答案
   先出正解卡（泰文＋拼音＋中文＋逐詞拆解＋朗讀＋收藏）。
   對方問句係固定講者，男女聲切換唔郁；你嘅回覆（選項拼音、
   正解卡、朗讀）跟男女聲設定一齊切。入題／換題／重做一律
   唔自動播音，撳朗讀掣先出聲。成績存 gm.scenario（key 係
   情景答案穩定 id sa:a-####），答錯／顯示答案入錯題本
   （出處 scenario），到期答啱先升級，規則同其他練習一樣。
   ================================================================ */
var scenPool = null;
var scenPoolPromise = null;
var scenState = null;
var scenSessionKeys = {};
function scenSyllables(rom) {
  return String(rom || "").split(/[\s-]+/).filter(Boolean).length;
}
function loadScenPool() {
  if (scenPool) return Promise.resolve(scenPool);
  if (scenPoolPromise) return scenPoolPromise;
  scenPoolPromise = loadScenarios().then(function (pack) {
    var items = [];
    pack.scenarios.forEach(function (sc) {
      var neighbours = [];
      sc.exchanges.forEach(function (e) {
        e.answers.forEach(function (a) { neighbours.push(a); });
      });
      sc.exchanges.forEach(function (e) {
        e.answers.forEach(function (a) {
          if (!a.id || !a.th || !a.rom || !a.zh || !a.when_zh) return;
          items.push({
            key: answerKey(a), scTitle: sc.title_zh, setting: sc.setting_zh,
            ask: e.ask, answer: a, siblings: e.answers, neighbours: neighbours
          });
        });
      });
    });
    scenPool = items;
    return scenPool;
  }).catch(function (e) { scenPoolPromise = null; throw e; });
  return scenPoolPromise;
}
function scenLevelPool(level) {
  return (scenPool || []).filter(function (it) {
    if (level !== "easy") return true;
    return scenSyllables(it.answer.rom) <= 5;
  });
}
function scenPickRound(level, count) {
  var pool = scenLevelPool(level);
  var g = (Store.data().gm || {}).scenario || { seen: {}, wrong: {} };
  var mb = Store.data().mb || {};
  var today = Store.mbToday(0);
  var used = {}, picked = [];
  function take(cands, limit) {
    gameShuffle(cands).forEach(function (it) {
      if (picked.length >= count || (limit && picked.length >= limit)) return;
      if (used[it.key]) return;
      used[it.key] = 1;
      picked.push(it);
    });
  }
  /* 錯題優先（最多四題）：呢個遊戲答錯過，加埋錯題本到期嘅
     情景答案（喺造句練習錯嘅都一樣要溫）。 */
  take(pool.filter(function (it) {
    if (g.wrong && g.wrong[it.key]) return true;
    var e = mb[it.key];
    return !!(e && !e.grad && e.due && e.due <= today);
  }), Math.min(4, count));
  take(pool.filter(function (it) {
    return !(g.seen && g.seen[it.key]) && !scenSessionKeys[it.key];
  }));
  take(pool.filter(function (it) { return !scenSessionKeys[it.key]; }));
  if (picked.length < count) { scenSessionKeys = {}; take(pool); }
  picked.forEach(function (it) { scenSessionKeys[it.key] = 1; });
  return gameShuffle(picked);
}
/* 干擾項：先同一問其他答案，唔夠先同情景其他問；中文／
   泰文／拼音同正解撞嘅唔用，唔好出兩個睇落都啱嘅選項。 */
function scenDistractors(item, level, n) {
  var a = item.answer;
  var picked = [], usedZh = {}, usedTh = {};
  usedZh[a.zh] = 1;
  usedTh[a.th] = 1;
  [item.siblings, item.neighbours].forEach(function (cands) {
    gameShuffle(cands).forEach(function (o) {
      if (picked.length >= n) return;
      if (o.id === a.id || usedZh[o.zh] || usedTh[o.th]) return;
      if (normalizeRom(o.rom) === normalizeRom(a.rom)) return;
      usedZh[o.zh] = 1;
      usedTh[o.th] = 1;
      picked.push(o);
    });
  });
  return picked;
}
function scenNewState() {
  return {
    level: "easy", phase: "loading", queue: [], pos: 0, completed: 0,
    current: null, options: [], picked: null, result: null,
    counted: false, redoAttempt: false, confirmReset: false
  };
}
function renderScenarioGamePage() {
  if (!scenState) scenState = scenNewState();
  var st = scenState;
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">情景對話</h2>' +
    '<p class="lead">對方問，你揀啱嘅回覆。每輪 10 題，冇計時、唔扣分；' +
    "入題唔會自動出聲，撳朗讀掣先播。唔識可以撳「顯示答案」（當未識，隔幾題會再出），或者重做／換一題。</p>" +
    '<div id="scenBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>';
  loadScenPool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "scenario") return;
    if (st.phase === "loading" || !st.queue.length) scenStartRound(st);
    else renderScenSection(st);
  }).catch(function (e) {
    var box = document.getElementById("scenBox");
    if (box && parseHash().tail === "scenario") {
      box.innerHTML = '<div class="errbox">情景對話載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function scenStartRound(st) {
  st.queue = scenPickRound(st.level, GAME_ROUND_SIZE);
  st.pos = 0;
  st.completed = 0;
  scenStartQuestion(st);
}
function scenStartQuestion(st) {
  st.current = st.queue[st.pos] || null;
  st.picked = null;
  st.result = null;
  st.counted = false;
  st.redoAttempt = false;
  if (!st.current) { st.phase = "done"; renderScenSection(st); return; }
  var n = st.level === "easy" ? 2 : 3;
  st.options = gameShuffle([st.current.answer].concat(
    scenDistractors(st.current, st.level, n)));
  st.phase = "quiz";
  /* 入題唔自動播音，等用戶撳朗讀掣先播 */
  renderScenSection(st);
}
function scenProgressHtml(st) {
  var g = (Store.data().gm || {}).scenario || { done: 0, correct: 0, wrong: {} };
  var inRound = Math.min(st.completed, GAME_ROUND_SIZE);
  var roundDone = st.phase === "done";
  var pct = Math.round(inRound / GAME_ROUND_SIZE * 100);
  var wrongN = Object.keys(g.wrong || {}).length;
  var levels = [
    { id: "easy", title: "入門", desc: "短答・3 選項" },
    { id: "hard", title: "挑戰", desc: "全部・4 選項" }
  ].map(function (lv) {
    var n = scenPool ? scenLevelPool(lv.id).length : 0;
    return '<button class="chip ex-chip' + (st.level === lv.id ? " on" : "") +
      '" data-scen-level="' + lv.id + '" aria-pressed="' + (st.level === lv.id) + '">' +
      esc(lv.title) + ' <span class="ex-chip-desc">' + esc(lv.desc) + "</span>" +
      (n ? ' <span class="ex-chip-n">' + n + "</span>" : "") + "</button>";
  }).join("");
  return '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">練習 <b>' + inRound + " / " + GAME_ROUND_SIZE + "</b> 題</span>" +
    '<span class="exround-sub">' +
    (roundDone ? "★ 完成一輪！"
      : inRound ? "仲差 " + (GAME_ROUND_SIZE - inRound) + " 題完成一輪"
      : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-scen-reset", "data-scen-reset-cancel", "情景對話") + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    GAME_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 題・答啱 " + g.correct + " 題" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") +
    (wrongN ? "・有 " + wrongN + " 題錯題等溫" : "") + "</div></div>" +
    '<div class="ex-levels game-levels">' + levels + "</div></div>";
}
function renderScenSection(st) {
  var box = document.getElementById("scenBox");
  if (!box) return;
  var html = scenProgressHtml(st);
  if (st.phase === "done") {
    var g = (Store.data().gm || {}).scenario || { wrong: {} };
    var wrongN = Object.keys(g.wrong || {}).length;
    html += '<div class="card flat game-done"><div class="zh">完成一輪 10 題！</div>' +
      '<p class="note">' + (wrongN
        ? "仲有 " + wrongN + " 題錯題未溫返，下一輪會優先再出俾你練。"
        : "錯題清晒，好勁。再嚟一輪抽新情景啦。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-scen-again>再嚟一輪</button></div></div>';
  } else {
    html += scenQuestionHtml(st);
  }
  box.innerHTML = html;
}
function scenQuestionHtml(st) {
  var it = st.current, a = it.answer, ask = it.ask;
  var opts = st.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (st.result) {
      if (o.id === a.id) cls += " right";
      else if (st.picked === o.id) cls += " wrong";
    }
    /* 選項淨係拼音，唔准帶中文解釋（2026-12-28 用戶截圖
       捉到重犯：作答前 show 中文等於俾答案；中文同拆解
       答完喺正解卡先出。題目情況／對方問句中文係題目，
       唔係答案解釋，保留。） */
    return '<button class="' + cls + '" data-scen-opt="' + esc(o.id) + '"' +
      (st.result ? " disabled" : "") + ">" +
      gText("romline rom", o.rom, o.rom_m) + "</button>";
  }).join("");
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = st.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢句當未識，隔幾題會再出俾你溫。"
      : right
        ? (st.redoAttempt ? "重做答啱！成績照第一次作答計，唔會重複計分。" : "啱晒！就係咁答。")
        : "未啱，睇下正解，呢句隔幾題會再出俾你溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" +
      '<article class="card gcard game-teach">' +
      '<div class="xs dim" style="font-weight:700">你答（' + esc(a.when_zh) + "）</div>" +
      gThHtml(a) + gRomHtml(a) +
      '<div class="small">' + esc(a.zh) + "</div>" +
      '<div class="spkrow">' + spkBtn(answerTh(a), false, null, gPair(a)) +
      spkBtn(answerTh(a), true, null, gPair(a)) + favBtnFx(it.key) + "</div>" +
      (a.words && a.words.length
        ? '<div style="margin-top:6px">' + wordsHtml(a.words, null, true) + "</div>" : "") +
      "</article>";
  }
  return '<article class="card gcard"><div class="xs dim" style="font-weight:700">' +
    esc(it.scTitle) + "・第 " + (st.completed + 1) + " 題</div>" +
    '<p class="note" style="margin:4px 0 8px">' + esc(it.setting) + "</p>" +
    '<div class="xs dim" style="font-weight:700">' + esc(ask.who_zh) + "</div>" +
    thHtml(ask.th) +
    '<div class="romline rom">' + esc(ask.rom) + "</div>" +
    '<div class="small">' + esc(ask.zh) + "</div>" +
    '<div class="spkrow" style="margin:6px 0 10px">' +
    spkBtn(ask.th, false, "聽對方問") + spkBtn(ask.th, true) + "</div>" +
    '<div class="zh" style="margin:4px 0 8px">你嘅情況：' + esc(a.when_zh) +
    "。揀啱嘅回覆：</div>" +
    opts + resultHtml +
    '<div class="spkrow">' +
    (st.result
      ? '<button class="spk speak" data-scen-next>' + (st.completed >= GAME_ROUND_SIZE ? "睇成績" : "下一題") + "</button>" +
        '<button class="spk plain" data-scen-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-scen-reveal>顯示答案</button>' +
        '<button class="spk plain" data-scen-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-scen-skip>↻ 換一題</button>') +
    "</div></article>";
}
function scenRecord(st, right) {
  var saved = Store.recordGame("scenario", st.current.key, right);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  if (!right) {
    var insertAt = st.pos + 4;
    if (insertAt < GAME_ROUND_SIZE) {
      st.queue.splice(insertAt, 0, st.current);
      if (st.queue.length > GAME_ROUND_SIZE) st.queue.pop();
    }
  }
  if (st.completed >= GAME_ROUND_SIZE) {
    toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
  }
}
function scenAnswer(st, right) {
  if (st.counted) {
    st.result = right ? "right" : "wrong";
    renderScenSection(st);
    return;
  }
  st.counted = true;
  st.result = right ? "right" : "wrong";
  st.completed += 1;
  scenRecord(st, right);
  renderScenSection(st);
}
function scenReveal(st) {
  if (!st.current || st.result) return;
  if (st.counted) { st.result = "revealed"; renderScenSection(st); return; }
  st.counted = true;
  st.result = "revealed";
  st.picked = null;
  st.completed += 1;
  scenRecord(st, false);
  renderScenSection(st);
}
function scenRedo(st) {
  if (!st.current) return;
  st.picked = null;
  st.result = null;
  st.redoAttempt = !!st.counted;
  st.options = gameShuffle(st.options);
  /* 重做唔自動播音，等用戶撳朗讀掣先播 */
  renderScenSection(st);
}
function scenNext(st) {
  if (st.completed >= GAME_ROUND_SIZE) {
    st.phase = "done";
    renderScenSection(st);
    return;
  }
  st.pos += 1;
  scenStartQuestion(st);
}
function scenSkip(st) {
  if (st.counted) { scenNext(st); return; }
  var fresh = scenPickRound(st.level, 1)[0];
  if (fresh) st.queue[st.pos] = fresh;
  scenStartQuestion(st);
  toast({ type: "info", title: "換咗一題", detail: "唔計分，照常練習就得。" });
}
function scenClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "scenario") return;
  var st = scenState;
  if (!st) return;
  var levelBtn = ev.target.closest("[data-scen-level]");
  if (levelBtn) {
    st.confirmReset = false;
    st.level = levelBtn.getAttribute("data-scen-level");
    if (scenPool) scenStartRound(st);
    return;
  }
  if (ev.target.closest("[data-scen-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "情景對話進度冇郁。" });
    renderScenSection(st);
    if (!ev.detail) { var rb = document.querySelector("[data-scen-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-scen-reset]")) {
    var g0 = (Store.data().gm || {}).scenario || { done: 0, seen: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有情景對話進度", detail: "唔使重置，照常練習就得。" });
      renderScenSection(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清情景對話進度（已做／答啱／錯題記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderScenSection(st);
      if (!ev.detail) { var cb = document.querySelector("[data-scen-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame("scenario");
    scenSessionKeys = {};
    toast(savedReset
      ? { type: "error", title: "情景對話進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    if (scenPool) scenStartRound(st);
    return;
  }
  if (ev.target.closest("[data-scen-again]")) { scenStartRound(st); return; }
  if (ev.target.closest("[data-scen-reveal]")) { scenReveal(st); return; }
  if (ev.target.closest("[data-scen-redo]")) { scenRedo(st); return; }
  if (ev.target.closest("[data-scen-skip]")) { scenSkip(st); return; }
  if (ev.target.closest("[data-scen-next]")) { scenNext(st); return; }
  var opt = ev.target.closest("[data-scen-opt]");
  if (opt && !st.result) {
    st.picked = opt.getAttribute("data-scen-opt");
    scenAnswer(st, st.picked === st.current.answer.id);
  }
}
viewEl().addEventListener("click", scenClick);

