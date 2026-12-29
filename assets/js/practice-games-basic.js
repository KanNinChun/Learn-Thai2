/* ================================================================
   assets/js/practice-games-basic.js — 學習遊戲共用引擎＋認詞配對／聽音揀意思／聽寫拼音。
   三隻遊戲共用題池（loadGamePool）、抽題、干擾選項、正解卡同進度面板；
   搜尋／錯題本／每日小挑戰都會用返呢度嘅題池同 gameShuffle。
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
   學習遊戲共用引擎（2026-12-28 用戶要求：零基礎 friendly）
   - 題目動態抽全站詞彙：詞庫三階段＋分類詞彙＋實用功能詞，
     同一泰文＋同一意思去重（詞庫優先），加詞即刻多題。
   - 直接考，作答前唔俾答案（2026-12-28 用戶糾正：唔好
     教完即刻考同一題，咁等於俾答案人睇先再考）：入門難度
     抽簡單短詞、挑戰難度抽全部詞，兩邊都係入題即考——
     聽音／聽寫出選項，唔自動播音，撳「聽讀音」先播，
     唔顯示泰文／拼音／中文
     正解；配對淨係中文↔拼音兩邊題目。答完（或者撳
     「顯示答案」當未識）先出正解卡（中文＋泰文＋拼音＋
     朗讀＋例句）對照學習。唔識可以「顯示答案」（計未識、
     入錯題隔幾題再出）、「重做本題／本板」（唔重複計分）
     或者「換一題／換一板」（唔計分抽新題）。
   - 無計時、無扣分：答錯唔扣分，錯詞隔三題再出（配對就
     下一板再出），同時入進度 wrong 清單，下次開遊戲優先
     再出，答啱先清走。
   - 每輪 10 題：進度條＋「練習 x／10 題」金色大字（跟造句
     練習同款），做滿一輪慶祝，撳「再嚟一輪」開新一輪。
   - 作答前唔俾提示：聽音題唔出泰文／拼音，聽寫選項淨係
     拼音冇中文；配對本身就係中文↔拼音，兩邊都係題目。
   - 進度存 Store.gm（見 store.js），key 係詞語穩定 id，
     舊進度／舊備份冇 gm 當零，唔使遷移。
   ================================================================ */
/* GAME_ROUND_SIZE 集中定義喺 store.js 全域設定常數區 */
var GAME_LEVELS = [
  { id: "easy", title: "入門", desc: "簡單詞" },
  { id: "hard", title: "挑戰", desc: "全部詞" }
];
/* 入門唔抽嘅組：俚語／情侶／抽象感受對零基礎太難或者
   唔啱啱啱開始學就考，挑戰難度先出。 */
var GAME_EASY_SKIP_GROUPS = {
  "colloquial-slang-words": 1, "couple-words": 1, "abstract-feelings": 1,
  "emotion-words": 1, "relationship-words": 1, "colloquial-particles": 1
};
var gamePool = null;
var gamePoolPromise = null;
function gameSyllables(rom) {
  return String(rom || "").split("-").filter(Boolean).length;
}
function loadGamePool() {
  if (gamePool) return Promise.resolve(gamePool);
  if (gamePoolPromise) return gamePoolPromise;
  gamePoolPromise = Promise.all([
    loadVocab(), loadData(), loadGrammar(), ensureProgressReady()
  ]).then(function (arr) {
    var bank = arr[0], data = arr[1], gram = arr[2];
    var items = [], seen = {};
    function add(w, kind, key, stage, groupId, groupTitle) {
      if (!w || !w.th || !w.rom || !w.zh || !key) return;
      if (/[0-9๐-๙]/.test(w.th) || /\.\.\.|…|\//.test(w.th) || /\//.test(w.rom)) return;
      if (/人名/.test(w.zh)) return;
      var core = bdCore(w.zh);
      if (!core || core.length > 14) return;
      var dedup = w.th + "" + core;
      if (seen[dedup]) return;
      seen[dedup] = 1;
      items.push({
        key: key, kind: kind, th: w.th, rom: w.rom, zh: w.zh, core: core,
        stage: stage || 3, groupId: groupId || "", groupTitle: groupTitle || "",
        example: w.example || null
      });
    }
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) { add(w, "fw", wordKey(w), g.stage, g.id, g.title_zh); });
    });
    data.categories.forEach(function (c) {
      (c.vocab || []).forEach(function (w) { add(w, "fw", wordKey(w), 3, "cat-" + c.id, c.title_zh); });
    });
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
      g.items.forEach(function (w) { add(w, "fx", funcWordKey(w), 1, "grammar-fw", "實用功能詞"); });
    });
    gamePool = items;
    return gamePool;
  }).catch(function (e) { gamePoolPromise = null; throw e; });
  return gamePoolPromise;
}
function gameLevelPool(level) {
  return (gamePool || []).filter(function (it) {
    if (level !== "easy") return true;
    if (GAME_EASY_SKIP_GROUPS[it.groupId]) return false;
    return gameSyllables(it.rom) <= 2 && it.core.length <= 8;
  });
}
function gameShuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
/* 抽一輪題目：錯詞優先（最多四個，唔好成輪都係錯題嚇親
   新手），跟住未練過嘅，最後先練過嘅；同一開頁抽過嘅
   盡量避開，抽晒先重置。 */
var gameSessionKeys = {};
function gamePickRound(gameId, level, count) {
  var pool = gameLevelPool(level);
  var g = (Store.data().gm || {})[gameId] || { seen: {}, wrong: {} };
  var usedTh = {}, usedCore = {}, usedRom = {}, picked = [];
  function take(cands, limit) {
    gameShuffle(cands).forEach(function (it) {
      if (picked.length >= count || (limit && picked.length >= limit)) return;
      /* 同一輪唔可以有兩個同意思或者同拼音嘅詞，唔係配對板
         會出現兩個「我」唔知配邊個拼音（ผม／ฉัน 都係我） */
      if (usedTh[it.th] || usedCore[it.core] || usedRom[normalizeRom(it.rom)]) return;
      usedTh[it.th] = 1;
      usedCore[it.core] = 1;
      usedRom[normalizeRom(it.rom)] = 1;
      picked.push(it);
    });
  }
  /* 錯詞優先：呢個遊戲嘅 wrong，加埋錯題本已經到期嘅詞
     （喺其他遊戲錯嘅都一樣要溫，唔好等入返嗰個遊戲先出） */
  var mb = Store.data().mb || {};
  var today = Store.mbToday(0);
  var wrong = pool.filter(function (it) {
    if (g.wrong && g.wrong[it.key]) return true;
    var e = mb[it.key];
    return !!(e && !e.grad && e.due && e.due <= today);
  });
  take(wrong, Math.min(4, count));
  var fresh = pool.filter(function (it) {
    return !(g.seen && g.seen[it.key]) && !gameSessionKeys[gameId + ":" + it.key];
  });
  take(fresh);
  var rest = pool.filter(function (it) { return !gameSessionKeys[gameId + ":" + it.key]; });
  take(rest);
  if (picked.length < count) {
    Object.keys(gameSessionKeys).forEach(function (k) {
      if (k.indexOf(gameId + ":") === 0) delete gameSessionKeys[k];
    });
    take(pool);
  }
  picked.forEach(function (it) { gameSessionKeys[gameId + ":" + it.key] = 1; });
  return gameShuffle(picked);
}
/* 干擾選項：優先同組、其次同階段，意思／泰文／拼音都唔可以
   同正解撞，唔好出兩個都啱嘅選項。 */
function gameDistractors(item, level, n) {
  var pool = gameLevelPool(level).filter(function (it) {
    return it.key !== item.key && it.th !== item.th &&
      it.core !== item.core && normalizeRom(it.rom) !== normalizeRom(item.rom);
  });
  var sameGroup = pool.filter(function (it) { return it.groupId === item.groupId; });
  var sameStage = pool.filter(function (it) { return it.stage === item.stage; });
  var picked = [], usedCore = {}, usedRom = {};
  [sameGroup, sameStage, pool].forEach(function (cands) {
    gameShuffle(cands).forEach(function (it) {
      if (picked.length >= n) return;
      if (usedCore[it.core] || usedRom[normalizeRom(it.rom)]) return;
      usedCore[it.core] = 1;
      usedRom[normalizeRom(it.rom)] = 1;
      picked.push(it);
    });
  });
  return picked;
}
var gameSpkN = 0;
/* 朗讀只可以由播放掣觸發（「聽讀音」／「慢速」／正解卡
   朗讀掣）：入題、換題、下一題、重做、換難度、再嚟一輪、
   配對撳牌一律唔出聲（2026-12-28 用戶投訴一入聽寫就
   自動播聲）。唔好加返任何自動播音。 */
function gameSpeak(item, slow, el) {
  if (!item) return;
  gameSpkN += 1;
  Speak.speak("gm" + gameSpkN, item.th, !!slow, el || null);
}
function gameExampleHtml(item) {
  var ex = item.example;
  if (!ex || !ex.th || !ex.rom || !ex.zh) return "";
  return '<div class="exbox"><div class="xs dim" style="font-weight:700">例句</div>' +
    gThHtml(ex) + gRomHtml(ex) + '<div class="small">' + esc(ex.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(phraseTh(ex), false, null, gPair(ex)) +
    spkBtn(phraseTh(ex), true, null, gPair(ex)) + "</div></div>";
}
/* 正解卡：答完／顯示答案之後先出齊中文＋泰文＋拼音＋朗讀＋例句，作答前唔准出 */
function gameTeachCardHtml(item, compact) {
  if (compact) {
    return '<article class="card gcard game-teach game-teach-compact">' +
      '<div class="game-teach-main"><div class="zh">' + esc(item.zh) + "</div>" +
      (Prefs.showThai ? '<span class="th">' + esc(item.th) + "</span> " : "") +
      '<span class="romline rom">' + esc(item.rom) + "</span></div>" +
      '<div class="spkrow"><button class="spk speak" data-game-speak="' + esc(item.key) + '">' + ICON_SPK + "聽讀音</button>" +
      favBtn(item.kind, item.key) + "</div></article>";
  }
  return '<article class="card gcard game-teach">' +
    '<div class="xs dim" style="font-weight:700">' + esc(item.groupTitle || "詞語") + "</div>" +
    '<div class="zh game-zh">' + esc(item.zh) + "</div>" +
    thHtml(item.th) +
    '<div class="romline rom">' + esc(item.rom) + "</div>" +
    '<div class="spkrow"><button class="spk speak" data-game-speak="' + esc(item.key) + '">' + ICON_SPK + "聽讀音</button>" +
    '<button class="spk slow" data-game-speak-slow="' + esc(item.key) + '">' + ICON_SLOW + "慢速</button>" +
    favBtn(item.kind, item.key) + "</div>" +
    gameExampleHtml(item) + "</article>";
}
/* 選項／配對標籤：短解釋用返完整中文（「我（男講）」唔好
   斬到淨返「我」，唔係同ฉัน分唔開），長解釋先用核心意思。 */
function gameLabel(item) {
  return item.zh && item.zh.length <= 10 ? item.zh : item.core;
}
function gameFindItem(key) {
  return (gamePool || []).filter(function (it) { return it.key === key; })[0] || null;
}
/* 進度面板：同造句練習同款（金色 x／10＋進度條＋累計細字
   ＋重置掣兩段確認），加難度 chip。 */
function gameProgressHtml(gameId, st) {
  var g = (Store.data().gm || {})[gameId] || { done: 0, correct: 0, seen: {}, wrong: {} };
  var inRound = Math.min(st.completed, GAME_ROUND_SIZE);
  var roundDone = st.phase === "done";
  var pct = Math.round(inRound / GAME_ROUND_SIZE * 100);
  var wrongN = Object.keys(g.wrong || {}).length;
  var armed = !!st.confirmReset;
  var levelChips = GAME_LEVELS.map(function (lv) {
    var n = gamePool ? gameLevelPool(lv.id).length : 0;
    return '<button class="chip ex-chip' + (st.level === lv.id ? " on" : "") +
      '" data-game-level="' + lv.id + '" aria-pressed="' + (st.level === lv.id) + '">' +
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
    resetButtonsHtml(armed, "data-game-reset", "data-game-reset-cancel", gameDef(gameId).title) + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    GAME_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 題・答啱 " + g.correct + " 題" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") +
    (wrongN ? "・有 " + wrongN + " 個錯詞等溫" : "") + "</div></div>" +
    '<div class="ex-levels game-levels">' + levelChips + "</div></div>";
}

/* ---------- 遊戲狀態同流程 ---------- */
var gameState = {};
function gameNewState(gameId) {
  return {
    gameId: gameId, level: "easy", phase: "loading",
    queue: [], pos: 0, completed: 0, current: null, options: [],
    picked: null, result: null, counted: false, redoAttempt: false, typed: "",
    board: null, boardNo: 0, confirmReset: false, feedback: ""
  };
}
function renderGamePage(gameId) {
  var def = gameDef(gameId);
  if (!gameState[gameId]) gameState[gameId] = gameNewState(gameId);
  var st = gameState[gameId];
  viewEl().innerHTML = '<h2 class="page">' + esc(def.title) + "</h2>" +
    '<p class="lead">' + esc(def.desc) + "。每輪 10 題，冇計時、唔扣分；作答前唔會顯示答案，答完先出正解。" +
    (gameId === "match" ? "撳牌唔會出聲，正解卡撳「聽讀音」先播。" : "入題唔會自動出聲，撳「聽讀音」先播。") +
    "唔識可以撳「顯示答案」（當未識，隔幾題會再出），或者重做／換一題。</p>" +
    '<div id="gameBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>';
  loadGamePool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== gameId) return;
    if (st.phase === "loading" || !st.queue.length) gameStartRound(st);
    else renderGameSection(st);
  }).catch(function (e) {
    var box = document.getElementById("gameBox");
    if (box && parseHash().tail === gameId) {
      box.innerHTML = '<div class="errbox">遊戲載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function gameStartRound(st) {
  st.queue = gamePickRound(st.gameId, st.level, GAME_ROUND_SIZE);
  st.pos = 0;
  st.completed = 0;
  st.boardNo = 0;
  st.feedback = "";
  if (st.gameId === "match") gameStartBoard(st, st.queue.slice(0, 5));
  else gameStartQuestion(st);
}
function gameStartQuestion(st) {
  st.current = st.queue[st.pos] || null;
  st.picked = null;
  st.result = null;
  st.counted = false;
  st.redoAttempt = false;
  st.typed = "";
  st.feedback = "";
  if (!st.current) { st.phase = "done"; renderGameSection(st); return; }
  st.options = gameShuffle([st.current].concat(gameDistractors(st.current, st.level, 3)));
  st.phase = "quiz";
  /* 入題唔自動播音，等用戶撳「聽讀音」先播（見 gameSpeak 說明） */
  renderGameSection(st);
}
function gameStartBoard(st, items) {
  st.boardNo += 1;
  st.board = {
    items: items,
    left: gameShuffle(items),
    right: gameShuffle(items),
    selL: null, selR: null, matched: {}, wrongAttempt: {},
    counted: {}, revealed: false
  };
  st.feedback = "";
  st.phase = "board";
  renderGameSection(st);
}
function renderGameSection(st) {
  var box = document.getElementById("gameBox");
  if (!box) return;
  var html = gameProgressHtml(st.gameId, st);
  if (st.phase === "done") {
    var g = (Store.data().gm || {})[st.gameId] || { wrong: {} };
    var wrongN = Object.keys(g.wrong || {}).length;
    html += '<div class="card flat game-done"><div class="zh">完成一輪 10 題！</div>' +
      '<p class="note">' + (wrongN
        ? "仲有 " + wrongN + " 個錯詞未溫返，下一輪會優先再出俾你練。"
        : "錯詞清晒，好勁。再嚟一輪抽新詞啦。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-game-again>再嚟一輪</button></div></div>';
  } else if (st.gameId === "match") {
    html += gameMatchHtml(st);
  } else {
    html += gameQuizHtml(st);
  }
  box.innerHTML = html;
  var input = box.querySelector("[data-game-input]");
  if (input && st.phase === "quiz" && !st.result) input.focus();
}
function gameQuizHtml(st) {
  var item = st.current;
  var isListen = st.gameId === "listen";
  var head = isListen
    ? "撳「聽讀音」，再揀返啱嘅中文意思"
    : "撳「聽讀音」，再揀返啱嘅羅馬拼音";
  var body = "";
  if (st.gameId === "dict" && st.level === "hard" && !st.result) {
    body = '<form data-game-form><label class="small" for="gameDictInput" style="display:block;font-weight:700;margin-bottom:6px">打低你聽到嘅拼音（聲調符號打唔到都唔緊要）</label>' +
      '<input class="txt" id="gameDictInput" data-game-input type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="例如：khàao" value="' + esc(st.typed) + '">' +
      '<div class="spkrow"><button class="spk speak" type="submit">檢查答案</button></div></form>';
  } else {
    body = st.options.map(function (o) {
      var cls = "optbtn game-opt";
      if (st.result) {
        if (o.key === item.key) cls += " right";
        else if (st.picked === o.key) cls += " wrong";
      }
      var label = isListen
        ? '<span class="zh">' + esc(gameLabel(o)) + "</span>"
        : '<span class="romline rom">' + esc(o.rom) + "</span>";
      return '<button class="' + cls + '" data-game-opt="' + esc(o.key) + '"' +
        (st.result ? " disabled" : "") + ">" + label + "</button>";
    }).join("");
  }
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = st.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢個詞當未識，隔幾題會再出俾你溫。"
      : right
        ? (st.redoAttempt ? "重做答啱！成績照第一次作答計，唔會重複計分。" : "啱晒！")
        : "未啱，睇下正解，呢個詞隔幾題會再出俾你溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") + ';margin:8px 0 0" role="status">' +
      esc(msg) + "</p>" +
      gameTeachCardHtml(item);
  }
  return '<article class="card gcard"><div class="xs dim" style="font-weight:700">' +
    esc(item.groupTitle || "") + "・第 " + (st.completed + 1) + " 題</div>" +
    '<div class="zh" style="margin:4px 0 8px">' + esc(head) + "</div>" +
    '<div class="spkrow" style="margin:0 0 10px">' +
    '<button class="spk speak game-listen" data-game-speak="' + esc(item.key) + '">' + ICON_SPK + "聽讀音</button>" +
    '<button class="spk slow" data-game-speak-slow="' + esc(item.key) + '">' + ICON_SLOW + "慢速</button></div>" +
    body + resultHtml +
    '<div class="spkrow">' +
    (st.result
      ? '<button class="spk speak" data-game-next>' + (st.completed >= GAME_ROUND_SIZE ? "睇成績" : "下一題") + "</button>" +
        '<button class="spk plain" data-game-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-game-reveal>顯示答案</button>' +
        '<button class="spk plain" data-game-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-game-skip>↻ 換一題</button>') +
    "</div></article>";
}
function gameMatchHtml(st) {
  var b = st.board;
  var matchedN = Object.keys(b.matched).length;
  var leftHtml = b.left.map(function (it) {
    var done = !!b.matched[it.key];
    return '<button class="game-tile' + (done ? " matched" : "") + (b.selL === it.key ? " sel" : "") +
      '" data-game-left="' + esc(it.key) + '" aria-pressed="' + (b.selL === it.key) + '"' +
      (done ? " disabled" : "") + '><span class="zh">' + esc(it.core) + "</span>" +
      (done ? '<span class="game-check" aria-hidden="true">✓</span>' : "") + "</button>";
  }).join("");
  var rightHtml = b.right.map(function (it) {
    var done = !!b.matched[it.key];
    return '<button class="game-tile' + (done ? " matched" : "") + (b.selR === it.key ? " sel" : "") +
      '" data-game-right="' + esc(it.key) + '" aria-pressed="' + (b.selR === it.key) + '"' +
      (done ? " disabled" : "") + '><span class="romline rom">' + esc(it.rom) + "</span>" +
      (done && Prefs.showThai ? '<span class="th game-tile-th">' + esc(it.th) + "</span>" : "") +
      (done ? '<span class="game-check" aria-hidden="true">✓</span>' : "") + "</button>";
  }).join("");
  return '<article class="card gcard"><div class="xs dim" style="font-weight:700">第 ' + st.boardNo +
    " 板・配好 " + matchedN + " / " + b.items.length + " 對</div>" +
    '<div class="zh" style="margin:4px 0 8px">撳一個中文，再撳返佢嘅拼音，配成一對</div>' +
    '<div class="game-board"><div class="game-col" aria-label="中文">' + leftHtml + "</div>" +
    '<div class="game-col" aria-label="拼音">' + rightHtml + "</div></div>" +
    (st.feedback ? '<p class="note" role="status" style="font-weight:700">' + esc(st.feedback) + "</p>" : "") +
    '<div class="spkrow">' +
    (matchedN >= b.items.length
      ? '<button class="spk speak" data-game-next>' + (st.completed >= GAME_ROUND_SIZE ? "睇成績" : "下一板") + "</button>" +
        '<button class="spk plain" data-game-redo>↻ 重做本板</button>'
      : '<button class="spk plain" data-game-reveal>顯示答案</button>' +
        '<button class="spk plain" data-game-redo>↻ 重做本板</button>' +
        (matchedN === 0 ? '<button class="spk regen" data-game-skip>↻ 換一板</button>' : "")) +
    "</div></article>" +
    (b.revealed
      ? '<p class="lead ex-lead">正解喺下面，撳「聽讀音」跟讀；未配好嘅詞當未識，下一板會再出。</p>' +
        b.items.map(function (it) { return gameTeachCardHtml(it, true); }).join("")
      : "");
}
/* 答完一題（聽音／聽寫）：記分，答錯隔三題再出（插返入
   本輪隊列，擠走最後一題未答嘅，總數保持 10 題）。 */
function gameAnswer(st, right) {
  if (st.counted) {
    /* 重做本題：淨係顯示今次啱唔啱，成績照第一次作答，
       唔重複計分、唔再插錯題入隊列。 */
    st.result = right ? "right" : "wrong";
    renderGameSection(st);
    return;
  }
  st.counted = true;
  st.result = right ? "right" : "wrong";
  st.completed += 1;
  var saved = Store.recordGame(st.gameId, st.current.key, right);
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
  renderGameSection(st);
}
/* 顯示答案（聽音／聽寫／配對共用）：當未識計——記一題
   答錯入錯題，隔幾題（配對就下一板）再出，先出正解卡
   俾用戶跟讀學習。重做緊嗰陣再撳淨係顯示返，唔重複計。 */
function gameReveal(st) {
  if (st.gameId === "match") {
    var b = st.board;
    if (!b || b.revealed) return;
    var savedAll = true;
    b.items.forEach(function (it) {
      if (b.matched[it.key]) return;
      b.wrongAttempt[it.key] = 1;
      b.matched[it.key] = 1;
      if (!b.counted[it.key]) {
        b.counted[it.key] = 1;
        st.completed += 1;
        if (!Store.recordGame(st.gameId, it.key, false)) savedAll = false;
      }
    });
    b.selL = null;
    b.selR = null;
    b.revealed = true;
    st.feedback = st.completed >= GAME_ROUND_SIZE
      ? "正解喺下面，完成一輪。未配好嘅詞下一輪會優先再出。"
      : "正解喺下面。未配好嘅詞當未識，下一板會再出俾你溫。";
    if (!savedAll) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
    if (st.completed >= GAME_ROUND_SIZE) {
      toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
    }
    renderGameSection(st);
    return;
  }
  if (!st.current || st.result) return;
  if (st.counted) { st.result = "revealed"; renderGameSection(st); return; }
  st.counted = true;
  st.result = "revealed";
  st.picked = null;
  st.completed += 1;
  var saved = Store.recordGame(st.gameId, st.current.key, false);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  var insertAt = st.pos + 4;
  if (insertAt < GAME_ROUND_SIZE) {
    st.queue.splice(insertAt, 0, st.current);
    if (st.queue.length > GAME_ROUND_SIZE) st.queue.pop();
  }
  if (st.completed >= GAME_ROUND_SIZE) {
    toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
  }
  renderGameSection(st);
}
/* 重做本題／本板：清走今次作答再試，已經計咗分嘅唔重複
   計（counted 保留）；未作答就重做等於洗牌／清輸入再嚟。 */
function gameRedo(st) {
  if (st.gameId === "match") {
    var b = st.board;
    if (!b) return;
    b.matched = {};
    b.selL = null;
    b.selR = null;
    b.revealed = false;
    b.left = gameShuffle(b.items);
    b.right = gameShuffle(b.items);
    st.feedback = "重做本板：已經計咗分嘅配對唔會重複計，照配返就得。";
    renderGameSection(st);
    return;
  }
  if (!st.current) return;
  st.picked = null;
  st.result = null;
  st.typed = "";
  st.redoAttempt = !!st.counted;
  st.options = gameShuffle(st.options);
  /* 重做唔自動播音，等用戶撳「聽讀音」先播 */
  renderGameSection(st);
}
function gameNext(st) {
  if (st.completed >= GAME_ROUND_SIZE) {
    st.phase = "done";
    renderGameSection(st);
    return;
  }
  if (st.gameId === "match") {
    /* 第二板：上一板配錯過嘅詞優先再出，唔夠五個就用
       本輪剩低嘅新詞補齊，總數保持 10 對。 */
    var wrongItems = st.board.items.filter(function (it) { return st.board.wrongAttempt[it.key]; });
    var rest = st.queue.slice(5).filter(function (it) {
      return !wrongItems.some(function (w) { return w.key === it.key; });
    });
    var items = wrongItems.concat(rest).slice(0, 5);
    if (items.length < 5) {
      items = items.concat(gamePickRound(st.gameId, st.level, 5 - items.length));
    }
    gameStartBoard(st, items);
    return;
  }
  st.pos += 1;
  gameStartQuestion(st);
}
/* 換一題／換一板：唔計分、唔入錯題，抽新詞頂上 */
function gameSkip(st) {
  if (st.gameId === "match") {
    var items = gamePickRound(st.gameId, st.level, 5);
    st.queue = items.concat(st.queue.slice(5));
    st.boardNo -= 1;
    gameStartBoard(st, items);
    return;
  }
  if (st.counted) { gameNext(st); return; }
  var fresh = gamePickRound(st.gameId, st.level, 1)[0];
  if (fresh) st.queue[st.pos] = fresh;
  gameStartQuestion(st);
  toast({ type: "info", title: "換咗一題", detail: "唔計分，照常練習就得。" });
}
function gameStripTones(s) {
  var t = normalizeRom(s);
  if (t.normalize) t = t.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return t;
}
function gameClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || !gameDef(route.tail)) return;
  var st = gameState[route.tail];
  if (!st) return;
  var speakBtn = ev.target.closest("[data-game-speak]");
  var slowBtn = ev.target.closest("[data-game-speak-slow]");
  if (speakBtn || slowBtn) {
    var btn = speakBtn || slowBtn;
    var key = btn.getAttribute(speakBtn ? "data-game-speak" : "data-game-speak-slow");
    gameSpeak(gameFindItem(key), !!slowBtn, btn);
    return;
  }
  var levelBtn = ev.target.closest("[data-game-level]");
  if (levelBtn) {
    st.confirmReset = false;
    st.level = levelBtn.getAttribute("data-game-level");
    if (gamePool) gameStartRound(st);
    return;
  }
  if (ev.target.closest("[data-game-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: gameDef(st.gameId).title + "進度冇郁。" });
    renderGameSection(st);
    if (!ev.detail) { var rb = document.querySelector("[data-game-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-game-reset]")) {
    var g0 = (Store.data().gm || {})[st.gameId] || { done: 0, seen: {}, wrong: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有" + gameDef(st.gameId).title + "進度", detail: "唔使重置，照常練習就得。" });
      renderGameSection(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清" + gameDef(st.gameId).title + "進度（已做／答啱／錯詞記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderGameSection(st);
      if (!ev.detail) { var cb = document.querySelector("[data-game-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame(st.gameId);
    Object.keys(gameSessionKeys).forEach(function (k) {
      if (k.indexOf(st.gameId + ":") === 0) delete gameSessionKeys[k];
    });
    toast(savedReset
      ? { type: "error", title: gameDef(st.gameId).title + "進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    if (gamePool) gameStartRound(st);
    return;
  }
  if (ev.target.closest("[data-game-again]")) { gameStartRound(st); return; }
  if (ev.target.closest("[data-game-reveal]")) { gameReveal(st); return; }
  if (ev.target.closest("[data-game-redo]")) { gameRedo(st); return; }
  if (ev.target.closest("[data-game-skip]")) { gameSkip(st); return; }
  if (ev.target.closest("[data-game-next]")) { gameNext(st); return; }
  var opt = ev.target.closest("[data-game-opt]");
  if (opt && !st.result) {
    st.picked = opt.getAttribute("data-game-opt");
    gameAnswer(st, st.picked === st.current.key);
    return;
  }
  var left = ev.target.closest("[data-game-left]");
  var right = ev.target.closest("[data-game-right]");
  if ((left || right) && st.board) {
    var b = st.board;
    if (left) b.selL = left.getAttribute("data-game-left");
    /* 撳拼音牌淨係揀牌，唔出聲；朗讀等正解卡撳「聽讀音」 */
    if (right) b.selR = right.getAttribute("data-game-right");
    if (b.selL && b.selR) {
      if (b.selL === b.selR) {
        var item = gameFindItem(b.selL);
        b.matched[b.selL] = 1;
        if (!b.counted[b.selL]) {
          b.counted[b.selL] = 1;
          st.completed += 1;
          var firstTry = !b.wrongAttempt[b.selL];
          var saved = Store.recordGame(st.gameId, b.selL, firstTry);
          if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
        }
        st.feedback = "配啱咗：" + (item ? gameLabel(item) + "＝" + item.rom : "");
        if (Object.keys(b.matched).length >= b.items.length) {
          st.feedback = st.completed >= GAME_ROUND_SIZE
            ? "成板配晒，完成一輪！"
            : "成板配晒，下一板繼續。配錯過嘅詞會喺下一板再出。";
          if (st.completed >= GAME_ROUND_SIZE) {
            toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
          }
        }
      } else {
        b.wrongAttempt[b.selL] = 1;
        b.wrongAttempt[b.selR] = 1;
        st.feedback = "未配啱，再試下。唔扣分，配錯過嘅詞下一板會再出。";
      }
      b.selL = null;
      b.selR = null;
    }
    renderGameSection(st);
  }
}
viewEl().addEventListener("click", gameClick);
/* 聽寫挑戰打拼音：form submit 檢查，聲調符號可有可無，
   但正解會出返啱嘅聲調俾用戶對照。 */
viewEl().addEventListener("submit", function (ev) {
  var form = ev.target.closest ? ev.target.closest("[data-game-form]") : null;
  if (!form) return;
  ev.preventDefault();
  var route = parseHash();
  var st = gameState[route.tail];
  if (!st || !st.current || st.result) return;
  var input = form.querySelector("[data-game-input]");
  st.typed = input ? input.value : "";
  if (!st.typed.trim()) {
    toast({ type: "warning", title: "未打拼音", detail: "聽多一次讀音，打低你聽到嘅拼音先檢查啦。" });
    return;
  }
  st.picked = null;
  gameAnswer(st, gameStripTones(st.typed) === gameStripTones(st.current.rom));
});

