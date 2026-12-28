/* ================================================================
   assets/js/practice.js — 練習列表（十一張卡）同學習遊戲
     （認詞配對／聽音揀意思／聽寫拼音）、造句練習獨立頁。
     今日溫習畫面喺 favourites.js、詞彙測驗畫面喺 extras.js，
     路由統一經 app.js 入 #/practice/review 同 #/practice/quiz。
   2026-12-28 由 pages.js 拆出打底（造句練習原有邏輯行為零改變，
   見下面造句一段），跟住加學習遊戲套裝，全部動態抽全站詞彙
   出題，唔 hardcode 題目，加詞即刻多題。
   載入次序固定（見 index.html 底部 script 標籤次序）：pages 之後、
   extras 之前；搜尋結果嘅造句卡共用呢度嘅 exerciseHtml，
   practiceClick 開頁即綁，唔可以等入造句頁先綁。
   ================================================================ */
"use strict";

/* ================================================================
   練習列表：由易到難排（2026-12-28 用戶批准次序）
   今日溫習 → 錯題本 → 每日小挑戰 → 認詞配對 → 聽音揀意思 → 數字價錢
   → 詞彙測驗 → 填空功能詞 → 造句練習 → 情景對話 → 點餐模擬 → 跟讀錄音
   → 聽寫拼音（跟讀要開口讀成句，難過點餐揀選項；聽寫要聽音辨拼音
   最難，排最尾）。
   列表淨係十三張卡（每張帶進度摘要），
   唔預載任何遊戲／題池；撳邊張先入邊頁載邊樣，唔影響
   其他嘢：#/practice/review、/mistakes、/daily、/match、/listen、/price、
   /quiz、/fill、/exercises、/scenario、/order、/shadow、/dict 各自一頁，header 返回掣／底 tab「練習」返嚟呢個列表
   （2026-12-28 用戶要求刪走頁頂「← 返練習列表」文字掣，唔好加返）。
   ================================================================ */
var GAME_DEFS = [
  { id: "match", title: "認詞配對", desc: "將中文同拼音配返一對" },
  { id: "listen", title: "聽音揀意思", desc: "聽泰文讀音，揀返啱嘅中文意思" },
  { id: "dict", title: "聽寫拼音", desc: "聽泰文讀音，揀或者打返羅馬拼音" },
  { id: "scenario", title: "情景對話", desc: "對方問，你揀啱嘅回覆" }
];
function gameDef(id) {
  return GAME_DEFS.filter(function (g) { return g.id === id; })[0] || null;
}
/* 列表卡進度摘要：未開始都講明，唔好留空俾用戶估。
   數字全部讀返現有進度欄（lp／gm／quiz／ex），唔郁儲存格式。 */
function gameProgressText(id) {
  var g = (Store.data().gm || {})[id];
  if (!g || !g.done) return "・未開始";
  var wrongN = Object.keys(g.wrong || {}).length;
  return "・已做 " + g.done + " 題，答啱 " + g.correct + " 題" +
    (wrongN ? "，有 " + wrongN + " 個錯詞等溫" : "");
}
function reviewProgressText(meta) {
  /* 用分類 key 清單實數已學句數，同溫習頁「仲有 N 句未學」
     對得返；無主舊記錄唔計入，唔好同主頁數字打架嗰陣
     呢度仲大過總數。登記表未到就退返總數封頂。 */
  var learned = null;
  if (typeof PROGRESS_INDEX !== "undefined" && PROGRESS_INDEX.catKeys) {
    learned = 0;
    Object.keys(PROGRESS_INDEX.catKeys).forEach(function (cid) {
      PROGRESS_INDEX.catKeys[cid].forEach(function (k) { if (Store.has("lp", k)) learned += 1; });
    });
  }
  if (learned === null) learned = Math.min(Store.count("lp"), meta.stats.phrases);
  return "・已學 " + learned + " / " + meta.stats.phrases + " 句";
}
function quizProgressText(meta) {
  var q = Store.data().quiz || { runs: 0, best: 0, total: 0 };
  if (!q.runs) return "・未開始";
  return "・做過 " + q.runs + " 次，最佳 " + q.best + " / " + (q.total || meta.quizCount) + " 題";
}
function exerciseProgressText() {
  var ex = Store.data().ex || { done: 0, correct: 0 };
  if (!ex.done) return "・未開始";
  return "・已做 " + ex.done + " 題，答啱 " + ex.correct + " 題";
}
/* 重置兩步確認掣（遊戲＋造句共用）：第一撳變「取消」＋
   「確認清零」兩個掣，撳取消即還原唔清零（2026-12-28
   用戶指出冇「否」掣）。唔好改返得一粒確認掣。 */
function resetButtonsHtml(armed, confirmAttr, cancelAttr, whatZh) {
  if (!armed) {
    return '<button class="spk plain ex-reset" ' + confirmAttr +
      ' aria-pressed="false">重置進度</button>';
  }
  return '<span class="ex-reset-actions">' +
    '<button class="spk plain ex-reset ex-reset-cancel" ' + cancelAttr +
    ' aria-label="取消重置' + esc(whatZh) + '進度">取消</button>' +
    '<button class="spk plain ex-reset armed" ' + confirmAttr +
    ' aria-pressed="true" aria-label="確認清零' + esc(whatZh) + '進度">確認清零</button></span>';
}
function mistakeProgressText() {
  var c = Store.mistakeCounts();
  if (!c.total) return "・未有錯題";
  return "・到期 " + c.due + " 項・未到期 " + c.upcoming + " 項・已畢業 " + c.grad + " 項";
}
function renderPractice(meta, focus) {
  if (focus === "daily") { renderDailyPage(); return; }
  if (focus === "scenario") { renderScenarioGamePage(); return; }
  if (focus === "order") { renderOrderPage(); return; }
  if (focus === "shadow") { renderShadowPage(); return; }
  if (QG_DEFS[focus]) { renderQgPage(focus); return; }
  if (gameDef(focus)) { renderGamePage(focus); return; }
  if (focus === "exercises") { renderExercisePage(); return; }
  if (focus === "mistakes") { renderMistakesPage(); return; }
  /* 列表頁：淨係十三張卡，唔載任何題池／遊戲資料（錯題數字
     直接讀進度，唔使載內容）；未知 tail 都落返列表，
     唔好誤載某個遊戲。次序跟學習先後：今日溫習（到期錯題
     喺嗰度溫）→ 錯題本 → 遊戲／測驗／造句由易到難。 */
  var dueN = Store.mistakeCounts().due;
  viewEl().innerHTML = '<h2 class="page">練習</h2>' +
    '<p class="lead">由易到難揀一項嚟練，撳入去先開始嗰項。全部冇計時、唔扣分；答錯會入錯題本，隔 1、3、7、14 日再出俾你溫，答啱先升級。</p>' +
    '<div class="grid2">' +
      navCard("#/practice/review", "今日溫習", "先溫到期錯題，再每日抽 10 句未學／未熟嘅句子" +
        (dueN ? "・有 " + dueN + " 項錯題到期" : "") + reviewProgressText(meta)) +
      navCard("#/practice/mistakes", "錯題本", "全部練習答錯嘅詞同句集中一處，按到期日排" + mistakeProgressText()) +
      navCard("#/practice/daily", "每日小挑戰", "今日 10 題混合練習，由易到難" + dailyProgressText()) +
      navCard("#/practice/match", "認詞配對", GAME_DEFS[0].desc + gameProgressText("match")) +
      navCard("#/practice/listen", "聽音揀意思", GAME_DEFS[1].desc + gameProgressText("listen")) +
      navCard("#/practice/price", "數字價錢", QG_DEFS.price.desc + gameProgressText("price")) +
      navCard("#/practice/quiz", "詞彙測驗", "睇中文揀泰文・" + meta.quizCount + " 題即時批改" + quizProgressText(meta)) +
      navCard("#/practice/fill", "填空功能詞", QG_DEFS.fill.desc + gameProgressText("fill")) +
      navCard("#/practice/exercises", "造句練習", "睇中文，撳詞牌按泰文語序砌句；檢查後先出正解同講解" + exerciseProgressText()) +
      navCard("#/practice/scenario", "情景對話", GAME_DEFS[3].desc + gameProgressText("scenario")) +
      navCard("#/practice/order", "點餐模擬", "一步步砌成個 order，最後成句讀出嚟" + gameProgressText("order")) +
      navCard("#/practice/shadow", "跟讀錄音", "聽原句，錄低自己讀，A/B 對比" + shadowProgressText()) +
      navCard("#/practice/dict", "聽寫拼音", GAME_DEFS[2].desc + gameProgressText("dict")) +
    "</div>";
}
/* 造句練習獨立頁：入頁先載全站資料抽題，列表頁唔預載。
   離開再返嚟保留而家嗰題同已砌詞牌（exerciseCards），
   唔會因為返去列表睇一眼就換走題目；重置確認狀態唔保留，
   返嚟唔好仲停喺「確認清零」等撳錯。 */
function renderExercisePage() {
  exerciseUi.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">造句練習</h2>' +
    '<p class="lead ex-lead">睇中文，撳詞牌按泰文語序砌句；檢查後先出正解同講解。</p>' +
    '<div id="exerciseBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>';
  loadExercisePool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "exercises") return;
    renderExerciseSection(!!exerciseCards["dyn-current"]);
  }).catch(function (e) {
    var box = document.getElementById("exerciseBox");
    if (box && parseHash().head === "practice" && parseHash().tail === "exercises") {
      box.innerHTML = '<div class="errbox">造句練習載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}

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
var GAME_ROUND_SIZE = 10;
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

/* ================================================================
   點餐模擬（2026-12-28 用戶授權效益優先加）
   一步步砌成個 order：揀菜式／飲品 → 辣度（食物）或者
   甜度＋冰度（飲品）→ 份量／杯量 → 堂食定外賣，最後砌成
   完整禮貌句連逐詞拆解，撳朗讀掣先讀（唔自動播音）。
   全部材料嚟自現有數據，唔作新菜式／新句：菜式飲品用
   dish-names／drink-names 詞條，辣度甜度冰度用
   spice-sweet-ice 句子，份量杯量堂食外賣用 sizes-portions
   詞條；下面張表淨係記 id 同分類（邊啲餸調得辣、邊啲
   飲品調得甜／加冰），泰文／拼音／中文全部喺數據攞，
   改數據即刻跟。組合要合場景：辣度淨係俾調得辣嘅餸、
   甜度冰度杯量淨係飲品、份量淨係食物，唔合嘅步驟唔出。
   題目用中文講明你想點咩（目標），每步店員問句有中文＋
   拼音＋朗讀掣，選項淨係拼音，唔准帶中文解釋（2026-12-28
   用戶捉咗兩次：作答前 show 中文等於俾答案；中文答完
   先喺糾正／完成卡出）。揀錯唔扣分，溫柔糾正兼入錯題本
   （出處 order，key 係嗰步正解嘅穩定 id），照行落去，
   呢個係模擬唔係考試。成績存 gm.order（每步一題）。
   ================================================================ */
var ORDER_MENU = {
  /* 調得辣嘅餸（spice）／唔使問辣度嘅餸 */
  foodSpice: ["w-0825", "w-0882", "w-0833", "w-0837", "w-0846", "w-0848", "w-0849", "w-0835"],
  foodPlain: ["w-0826", "w-0829", "w-0843", "w-0850", "w-0852"],
  /* 調得甜又加得冰嘅飲品（sweet）／唔使問甜度冰度嘅飲品 */
  drinkSweet: ["w-0900", "w-0901", "w-0896", "w-0905", "w-0931", "w-0895"],
  drinkPlain: ["w-0920", "w-0909", "w-0915", "w-0908"]
};
var ORDER_SPICE = ["p-0315", "p-0313", "p-0317", "p-0318"]; /* 唔辣／小辣／中辣／大辣 */
var ORDER_SWEET = ["p-0320", "p-0322", "p-0324", "p-0325"]; /* 唔甜／少甜／正常甜／好甜 */
var ORDER_ICE = ["p-0327", "p-0326", "p-0328"]; /* 唔加冰／少冰／多冰 */
var ORDER_PORTION = ["w-0980", "w-0979"]; /* 普通份量／大份加料 */
var ORDER_CUP = ["w-0982", "w-0983", "w-0984"]; /* 細杯／中杯／大杯 */
var ORDER_HERE = ["w-0996", "w-0995"]; /* 堂食／外賣 */
var ORDER_ASK = {
  item: { who_zh: "店員問", th: "รับอะไรดีคะ", rom: "ráp à-rai dii khá", zh: "要啲咩呀？" },
  spice: { who_zh: "店員問", th: "เผ็ดระดับไหนคะ", rom: "phèt rá-dàp nǎi khá", zh: "要幾辣？" },
  sweet: { who_zh: "店員問", th: "หวานระดับไหนคะ", rom: "wǎan rá-dàp nǎi khá", zh: "要幾甜？" },
  ice: { who_zh: "店員問", th: "ใส่น้ำแข็งไหมคะ", rom: "sài náam-khǎeng mǎi khá", zh: "加唔加冰呀？" },
  portion: { who_zh: "店員問", th: "ธรรมดาหรือพิเศษคะ", rom: "tham-má-daa rǔue phí-sèet khá", zh: "普通份量定大份加料？" },
  cup: { who_zh: "店員問", th: "แก้วเล็ก กลาง หรือใหญ่คะ", rom: "gâaew lék, glaang, rǔue yài khá", zh: "細杯、中杯定大杯呀？" },
  here: { who_zh: "店員問", th: "ทานที่นี่หรือกลับบ้านคะ", rom: "thaan thîi-nîi rǔue glàp bâan khá", zh: "喺度食定拎走？" }
};
var orderPool = null;
var orderPoolPromise = null;
var orderState = null;
function orderStripParticle(p) {
  /* 辣度甜度冰度句本身帶ค่ะ，砌入成句嗰陣拎走句尾禮貌詞，
     成句最後先加返一次（跟男女聲）。 */
  return {
    id: p.id, key: phraseKey(p),
    th: p.th.replace(/\s*ค่ะ$/, ""), rom: p.rom.replace(/\s*khâ$/, ""),
    zh: p.zh.replace(/。$/, "")
  };
}
function loadOrderPool() {
  if (orderPool) return Promise.resolve(orderPool);
  if (orderPoolPromise) return orderPoolPromise;
  orderPoolPromise = Promise.all([loadVocab(), loadData(), ensureProgressReady()])
    .then(function (arr) {
      var words = {}, phrases = {};
      arr[0].groups.forEach(function (g) {
        g.words.forEach(function (w) { if (w.id) words[w.id] = w; });
      });
      arr[1].categories.forEach(function (c) {
        (c.vocab || []).forEach(function (w) { if (w.id && !words[w.id]) words[w.id] = w; });
        (c.phrases || []).forEach(function (p) { if (p.id) phrases[p.id] = p; });
      });
      function word(id) {
        var w = words[id];
        if (!w) throw new Error("點餐模擬數據唔見咗詞條 " + id);
        return { id: w.id, key: wordKey(w), th: w.th, rom: w.rom, zh: w.zh };
      }
      function phrase(id) {
        var p = phrases[id];
        if (!p) throw new Error("點餐模擬數據唔見咗句子 " + id);
        return orderStripParticle(p);
      }
      orderPool = {
        foodSpice: ORDER_MENU.foodSpice.map(word),
        foodPlain: ORDER_MENU.foodPlain.map(word),
        drinkSweet: ORDER_MENU.drinkSweet.map(word),
        drinkPlain: ORDER_MENU.drinkPlain.map(word),
        spice: ORDER_SPICE.map(phrase),
        sweet: ORDER_SWEET.map(phrase),
        ice: ORDER_ICE.map(phrase),
        portion: ORDER_PORTION.map(word),
        cup: ORDER_CUP.map(word),
        here: ORDER_HERE.map(word),
        khǒo: word("w-2157")
      };
      return orderPool;
    }).catch(function (e) { orderPoolPromise = null; throw e; });
  return orderPoolPromise;
}
/* 抽一個 order 目標：食物飲品各半；步驟按類型砌，唔合場景
   嘅步驟唔出（唔辣嘅餸唔問辣度、清水唔問甜度冰度）。 */
function orderNewGoal() {
  var p = orderPool;
  var kinds = ["foodSpice", "foodPlain", "drinkSweet", "drinkPlain"];
  var kind = kinds[Math.floor(Math.random() * kinds.length)];
  var items = p[kind];
  var item = items[Math.floor(Math.random() * items.length)];
  var isFood = kind.indexOf("food") === 0;
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  var steps = [{ type: "item", answer: item, pool: items }];
  if (kind === "foodSpice") steps.push({ type: "spice", answer: pick(p.spice), pool: p.spice });
  if (kind === "drinkSweet") {
    steps.push({ type: "sweet", answer: pick(p.sweet), pool: p.sweet });
    steps.push({ type: "ice", answer: pick(p.ice), pool: p.ice });
  }
  steps.push(isFood
    ? { type: "portion", answer: pick(p.portion), pool: p.portion }
    : { type: "cup", answer: pick(p.cup), pool: p.cup });
  steps.push({ type: "here", answer: pick(p.here), pool: p.here });
  return { kind: kind, isFood: isFood, item: item, steps: steps };
}
function orderGoalZh(goal) {
  return goal.steps.map(function (s) { return s.answer.zh; }).join("・");
}
/* 砌完整禮貌句：ขอ＋菜式（＋份量）＋辣度／甜度（＋冰度）
   ＋杯量＋ค่ะ／ครับ，堂食外賣另起一句。泰文／拼音／中文
   全部由組件砌，男女版淨係差禮貌尾。 */
function orderAssemble(goal) {
  var by = {};
  goal.steps.forEach(function (s) { by[s.type] = s.answer; });
  var parts = [orderPool.khǒo, by.item];
  if (by.portion) parts.push(by.portion);
  if (by.spice) parts.push(by.spice);
  if (by.sweet) parts.push(by.sweet);
  if (by.ice) parts.push(by.ice);
  if (by.cup) parts.push(by.cup);
  var th = parts.map(function (x) { return x.th; }).join("");
  var rom = parts.map(function (x) { return x.rom; }).join(" ");
  var zhParts = [by.item.zh];
  if (by.portion) zhParts.push(by.portion.zh);
  if (by.spice) zhParts.push(by.spice.zh);
  if (by.sweet) zhParts.push(by.sweet.zh);
  if (by.ice) zhParts.push(by.ice.zh);
  if (by.cup) zhParts.push(by.cup.zh);
  return {
    th: th + "ค่ะ " + by.here.th + "ค่ะ",
    th_m: th + "ครับ " + by.here.th + "ครับ",
    rom: rom + " khâ " + by.here.rom + " khâ",
    rom_m: rom + " khráp " + by.here.rom + " khráp",
    zh: "唔該要" + zhParts.join("，") + "。" + by.here.zh + "。",
    words: parts.concat([by.here]).map(function (x) {
      return { th: x.th, rom: x.rom, zh: x.zh };
    })
  };
}
function orderNewState() {
  return {
    phase: "loading", goal: null, step: 0, options: [],
    picked: null, result: null, confirmReset: false, ordersDone: 0
  };
}
function renderOrderPage() {
  if (!orderState) orderState = orderNewState();
  var st = orderState;
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">點餐模擬</h2>' +
    '<p class="lead">一步步砌成個 order：揀菜式／飲品、辣度甜度、份量杯量、堂食定外賣，最後成句讀出嚟。' +
    "唔自動出聲，撳朗讀掣先播；揀錯唔扣分，會提你啱嗰個點講。</p>" +
    '<div id="orderBox"><div class="skel"></div><p class="dim small" style="text-align:center">準備緊餐牌…</p></div>';
  loadOrderPool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "order") return;
    if (st.phase === "loading" || !st.goal) orderStart(st);
    else renderOrderSection(st);
  }).catch(function (e) {
    var box = document.getElementById("orderBox");
    if (box && parseHash().tail === "order") {
      box.innerHTML = '<div class="errbox">點餐模擬載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function orderStart(st) {
  st.goal = orderNewGoal();
  st.step = 0;
  st.picked = null;
  st.result = null;
  st.phase = "step";
  orderMakeOptions(st);
  renderOrderSection(st);
}
function orderMakeOptions(st) {
  var step = st.goal.steps[st.step];
  var others = gameShuffle(step.pool.filter(function (o) { return o.id !== step.answer.id; }));
  st.options = gameShuffle([step.answer].concat(others.slice(0, 3)));
}
function orderProgressHtml(st) {
  var g = (Store.data().gm || {}).order || { done: 0, correct: 0, wrong: {} };
  var total = st.goal ? st.goal.steps.length : 0;
  var doneSteps = st.phase === "done" ? total : st.step + (st.result ? 1 : 0);
  var pct = total ? Math.round(doneSteps / total * 100) : 0;
  return '<div class="ex-panel"><div class="exprogress"><div class="exprogress-row">' +
    '<div class="exprogress-text" role="status"><span class="exround">點餐 <b>' +
    doneSteps + " / " + total + "</b> 步</span>" +
    '<span class="exround-sub">' + (st.phase === "done" ? "★ 點完啦！" : "跟住店員問題一步步揀") + "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-order-reset", "data-order-reset-cancel", "點餐模擬") + "</div>" +
    '<div class="exbar' + (st.phase === "done" ? " full" : "") + '" role="progressbar" aria-label="點餐進度" aria-valuemin="0" aria-valuemax="' +
    total + '" aria-valuenow="' + doneSteps + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 步・揀啱 " + g.correct + " 步" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") + "</div></div></div>";
}
function renderOrderSection(st) {
  var box = document.getElementById("orderBox");
  if (!box || !st.goal) return;
  var html = orderProgressHtml(st);
  html += st.phase === "done" ? orderDoneHtml(st) : orderStepHtml(st);
  box.innerHTML = html;
}
function orderStepHtml(st) {
  var step = st.goal.steps[st.step];
  var ask = ORDER_ASK[step.type];
  var opts = st.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (st.result) {
      if (o.id === step.answer.id) cls += " right";
      else if (st.picked === o.id) cls += " wrong";
    }
    /* 選項淨係拼音，唔准帶中文解釋（作答前 show 中文等於
       俾答案，用戶捉咗兩次；中文答完先喺糾正訊息出。
       目標中文同店員問句中文係題目，保留。） */
    return '<button class="' + cls + '" data-order-opt="' + esc(o.id) + '"' +
      (st.result ? " disabled" : "") + '><span class="romline rom">' + esc(o.rom) + "</span></button>";
  }).join("");
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = right
      ? "啱，就係咁講。"
      : "唔緊要，你想講嘅係「" + step.answer.zh + "」，拼音係 " + step.answer.rom +
        "。呢個入咗錯題本，之後會再溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-order-next>' +
      (st.step + 1 >= st.goal.steps.length ? "睇成句" : "下一步") + "</button></div>";
  }
  return '<article class="card gcard">' +
    '<div class="zh" style="margin:4px 0 8px">你想點：' + esc(orderGoalZh(st.goal)) + "</div>" +
    '<div class="xs dim" style="font-weight:700">' + esc(ask.who_zh) + "（第 " +
    (st.step + 1) + " / " + st.goal.steps.length + " 步）</div>" +
    thHtml(ask.th) +
    '<div class="romline rom">' + esc(ask.rom) + "</div>" +
    '<div class="small">' + esc(ask.zh) + "</div>" +
    '<div class="spkrow" style="margin:6px 0 10px">' +
    spkBtn(ask.th, false, "聽店員問") + spkBtn(ask.th, true) + "</div>" +
    opts + resultHtml + "</article>";
}
function orderDoneHtml(st) {
  var s = orderAssemble(st.goal);
  return '<article class="card gcard game-teach">' +
    '<div class="xs dim" style="font-weight:700">你個 order（' + esc(orderGoalZh(st.goal)) + "）</div>" +
    gThHtml(s) + gRomHtml(s) +
    '<div class="small">' + esc(s.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(phraseTh(s), false, null, gPair(s)) +
    spkBtn(phraseTh(s), true, null, gPair(s)) +
    favBtn("fw", st.goal.item.key) + "</div>" +
    '<div style="margin-top:6px">' + wordsHtml(s.words, "逐詞拆解（撳卡朗讀，撳星收藏）", true) + "</div>" +
    '<div class="spkrow"><button class="spk speak" data-order-again>再點一次</button></div></article>';
}
function orderAnswer(st, pickedId) {
  if (st.result) return;
  var step = st.goal.steps[st.step];
  var right = pickedId === step.answer.id;
  st.picked = pickedId;
  st.result = right ? "right" : "wrong";
  var saved = Store.recordGame("order", step.answer.key, right);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  renderOrderSection(st);
}
function orderClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "order") return;
  var st = orderState;
  if (!st) return;
  if (ev.target.closest("[data-order-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "點餐模擬進度冇郁。" });
    renderOrderSection(st);
    if (!ev.detail) { var rb = document.querySelector("[data-order-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-order-reset]")) {
    var g0 = (Store.data().gm || {}).order || { done: 0, seen: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有點餐模擬進度", detail: "唔使重置，照常練習就得。" });
      renderOrderSection(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清點餐模擬進度（已做／揀啱／錯題記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderOrderSection(st);
      if (!ev.detail) { var cb = document.querySelector("[data-order-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame("order");
    toast(savedReset
      ? { type: "error", title: "點餐模擬進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    if (orderPool) orderStart(st);
    return;
  }
  if (ev.target.closest("[data-order-again]")) { orderStart(st); return; }
  if (ev.target.closest("[data-order-next]")) {
    if (!st.result) return;
    if (st.step + 1 >= st.goal.steps.length) {
      st.phase = "done";
      st.ordersDone += 1;
      renderOrderSection(st);
    } else {
      st.step += 1;
      st.picked = null;
      st.result = null;
      orderMakeOptions(st);
      renderOrderSection(st);
    }
    return;
  }
  var opt = ev.target.closest("[data-order-opt]");
  if (opt && !st.result) orderAnswer(st, opt.getAttribute("data-order-opt"));
}
viewEl().addEventListener("click", orderClick);

/* ================================================================
   跟讀錄音（2026-12-28 用戶授權效益優先加，#/practice/shadow，
   排點餐模擬之後、聽寫拼音之前：要開口讀成句，難過揀選項；
   聽寫要聽音辨拼音最難，排最尾）
   句子直接抽 64 個分類主句（唔 hardcode、唔作新句），分類
   用返造句嗰個分組下拉（EX_CAT_GROUPS），難度按拼音詞數：
   入門 ≤4 詞、初階 5–7 詞、挑戰 ≥8 詞。流程：聽原句
   （正常＋慢速，撳掣先播，入頁／換句一律唔自動播音）→
   撳「開始錄音」先開咪（入頁絕對唔要求咪高峰權限）→
   停止 → A/B 對比（聽原句／聽我嘅錄音）→ 自己判斷
   「識讀／未識」→ 下一句。未識入錯題本（出處 shadow，
   key 係句子穩定 id ph:），識讀跟錯題排程升級規則。
   私隱：錄音淨係留喺記憶體（Blob URL），唔上傳、唔存
   localStorage、唔入備份；換句／離開頁面即刻釋放
   （停咪軌、revoke URL）。成績 gm.shadow：done＝判斷過
   幾多句、correct＝識讀幾多句、seen＝錄過邊啲句、
   wrong＝未識嗰啲（下次優先再出）。
   唔支援錄音／冇權限／唔係安全連線：出清楚中文訊息，
   照可以聽原句跟住讀（唔錄都練到），唔 crash、唔重複
   彈權限要求——再試要用戶自己撳掣。
   ================================================================ */
var SHADOW_LEVELS = [
  { id: "easy", title: "入門", desc: "短句" },
  { id: "mid", title: "初階", desc: "中句" },
  { id: "hard", title: "挑戰", desc: "長句" },
  { id: "all", title: "全部", desc: "" }
];
var shadowPool = null;
var shadowPoolPromise = null;
var shadowState = null;
function shadowLevelOf(p) {
  var n = String(p.rom || "").split(/\s+/).filter(Boolean).length;
  return n <= 4 ? "easy" : n <= 7 ? "mid" : "hard";
}
function loadShadowPool() {
  if (shadowPool) return Promise.resolve(shadowPool);
  if (shadowPoolPromise) return shadowPoolPromise;
  shadowPoolPromise = Promise.all([loadData(), ensureProgressReady()])
    .then(function (arr) {
      var items = [], cats = [];
      arr[0].categories.forEach(function (c) {
        var list = (c.phrases || []).filter(function (p) { return p.id && p.th && p.rom; });
        if (!list.length) return;
        cats.push({ id: c.id, title: c.title_zh, count: list.length });
        list.forEach(function (p) {
          items.push({
            id: p.id, key: phraseKey(p), catId: c.id, catTitle: c.title_zh,
            th: p.th, rom: p.rom, th_m: p.th_m || null, rom_m: p.rom_m || null,
            zh: p.zh, zh_m: p.zh_m || null, level: shadowLevelOf(p)
          });
        });
      });
      shadowPool = { items: items, cats: cats };
      return shadowPool;
    }).catch(function (e) { shadowPoolPromise = null; throw e; });
  return shadowPoolPromise;
}
function shadowProgressText() {
  var g = (Store.data().gm || {}).shadow;
  if (!g || (!g.done && !Object.keys(g.seen || {}).length)) return "・未開始";
  return "・跟讀咗 " + Object.keys(g.seen || {}).length + " 句，識讀 " + g.correct + " 句";
}
/* 錄音支援檢查（淨係睇能力，唔要求權限）：安全連線＋
   getUserMedia＋MediaRecorder 三樣齊先錄到。 */
function shadowMicSupport() {
  if (typeof window === "undefined") return "unsupported";
  if (window.isSecureContext === false) return "insecure";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia ||
      typeof window.MediaRecorder === "undefined") return "unsupported";
  return "ok";
}
function shadowNewState() {
  return {
    cat: "all", level: "easy", item: null,
    phase: "idle", /* idle／recording／recorded／judged */
    judgedRight: null, confirmReset: false,
    micError: "", recorder: null, stream: null,
    chunks: [], recUrl: "", audio: null, sessionDone: 0
  };
}
/* 釋放錄音：停咪軌、停播放、revoke Blob URL。換句、換
   分類／難度、離開頁面、重新錄音之前都要叫，錄音唔可以
   留低過一題。 */
function shadowReleaseRecording(st) {
  if (!st) return;
  if (st.audio) { try { st.audio.pause(); } catch (e) {} st.audio = null; }
  if (st.recorder && st.recorder.state !== "inactive") {
    st.recorder.onstop = null;
    try { st.recorder.stop(); } catch (e) {}
  }
  st.recorder = null;
  if (st.stream) {
    st.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
    st.stream = null;
  }
  if (st.recUrl) {
    try { URL.revokeObjectURL(st.recUrl); } catch (e) {}
    st.recUrl = "";
  }
  st.chunks = [];
}
function shadowCatMatch(st, item) {
  var sel = st.cat;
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
function shadowPickNext(st) {
  var g = (Store.data().gm || {}).shadow || { seen: {}, wrong: {} };
  var pool = shadowPool.items.filter(function (it) {
    return shadowCatMatch(st, it) && (st.level === "all" || it.level === st.level);
  });
  if (!pool.length) return null;
  var curKey = st.item ? st.item.key : "";
  function pickFrom(list) {
    var cands = list.filter(function (it) { return it.key !== curKey; });
    if (!cands.length) cands = list;
    return cands[Math.floor(Math.random() * cands.length)];
  }
  var wrong = pool.filter(function (it) { return g.wrong && g.wrong[it.key]; });
  if (wrong.length) return pickFrom(wrong);
  var unseen = pool.filter(function (it) { return !(g.seen && g.seen[it.key]); });
  if (unseen.length) return pickFrom(unseen);
  return pickFrom(pool);
}
function shadowStart(st) {
  shadowReleaseRecording(st);
  st.item = shadowPickNext(st);
  st.phase = "idle";
  st.judgedRight = null;
  st.micError = "";
  renderShadowSection(st);
}
function renderShadowPage() {
  if (!shadowState) shadowState = shadowNewState();
  var st = shadowState;
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">跟讀錄音</h2>' +
    '<p class="lead">聽原句，跟住讀，錄低自己把聲同原句 A/B 對比。' +
    "唔自動出聲，撳朗讀掣先播；撳「開始錄音」先會開咪。</p>" +
    '<div id="shadowBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊句子…</p></div>';
  loadShadowPool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "shadow") return;
    if (!st.item) shadowStart(st);
    else renderShadowSection(st);
  }).catch(function (e) {
    var box = document.getElementById("shadowBox");
    if (box && parseHash().tail === "shadow") {
      box.innerHTML = '<div class="errbox">跟讀錄音載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function shadowProgressHtml(st) {
  var g = (Store.data().gm || {}).shadow || { done: 0, correct: 0, seen: {} };
  var seenN = Object.keys(g.seen || {}).length;
  return '<div class="ex-panel"><div class="exprogress"><div class="exprogress-row">' +
    '<div class="exprogress-text" role="status"><span class="exround">今次跟讀 <b>' +
    st.sessionDone + '</b> 句</span>' +
    '<span class="exround-sub">聽原句 → 錄自己 → A/B 對比 → 自己判斷</span></div>' +
    resetButtonsHtml(!!st.confirmReset, "data-shadow-reset", "data-shadow-reset-cancel", "跟讀錄音") + "</div>" +
    '<div class="exprogress-total">累計跟讀咗 ' + seenN + " 句・判斷 " + g.done +
    " 句・識讀 " + g.correct + " 句</div></div></div>";
}
function renderShadowSection(st) {
  var box = document.getElementById("shadowBox");
  if (!box || !shadowPool) return;
  var levelChips = SHADOW_LEVELS.map(function (lv) {
    var n = shadowPool.items.filter(function (it) {
      return shadowCatMatch(st, it) && (lv.id === "all" || it.level === lv.id);
    }).length;
    return '<button class="chip ex-chip' + (st.level === lv.id ? " on" : "") +
      '" data-shadow-level="' + lv.id + '" aria-pressed="' + (st.level === lv.id) + '">' +
      esc(lv.title) + (lv.desc ? ' <span class="ex-chip-desc">' + esc(lv.desc) + "</span>" : "") +
      ' <span class="ex-chip-n">' + n + "</span></button>";
  }).join("");
  var catById = {};
  shadowPool.cats.forEach(function (c) { catById[c.id] = c; });
  var grouped = {};
  var optHtml = function (value, label) {
    return '<option value="' + esc(value) + '"' +
      (st.cat === value ? " selected" : "") + ">" + esc(label) + "</option>";
  };
  var catOptions = optHtml("all", "全部分類（" + shadowPool.items.length + " 句）");
  EX_CAT_GROUPS.forEach(function (g) {
    var members = g.cats.filter(function (id) { return catById[id]; });
    if (!members.length) return;
    members.forEach(function (id) { grouped[id] = 1; });
    var groupCount = members.reduce(function (sum, id) { return sum + catById[id].count; }, 0);
    catOptions += '<optgroup label="' + esc(g.title) + '">' +
      optHtml("grp:" + g.id, g.title + "・全部（" + groupCount + " 句）") +
      members.map(function (id) {
        return optHtml(id, catById[id].title + "（" + catById[id].count + " 句）");
      }).join("") + "</optgroup>";
  });
  var others = shadowPool.cats.filter(function (c) { return !grouped[c.id]; });
  if (others.length) {
    var otherCount = others.reduce(function (sum, c) { return sum + c.count; }, 0);
    catOptions += '<optgroup label="其他">' +
      optHtml("grp:other", "其他・全部（" + otherCount + " 句）") +
      others.map(function (c) {
        return optHtml(c.id, c.title + "（" + c.count + " 句）");
      }).join("") + "</optgroup>";
  }
  box.innerHTML = '<div class="ex-panel">' + shadowProgressHtml(st) +
    '<div class="ex-levels">' + levelChips + "</div>" +
    '<div class="ex-cat-row">' +
    '<select class="sel ex-select" data-shadow-cat-select aria-label="揀跟讀分類">' +
    catOptions + "</select></div></div>" +
    (st.item ? shadowCardHtml(st)
      : '<div class="card flat"><p class="lead" style="margin:0">呢個分類＋難度暫時冇句子，試下揀「全部」難度或者其他分類。</p></div>');
}
function shadowCardHtml(st) {
  var it = st.item;
  var support = shadowMicSupport();
  var html = '<article class="card gcard">' +
    '<div class="xs dim" style="font-weight:700">' + esc(it.catTitle) + "・跟讀</div>" +
    '<div class="zh" style="margin:4px 0 2px">' + gText("", it.zh, it.zh_m) + "</div>" +
    gThHtml(it) + gRomHtml(it) +
    '<div class="spkrow" style="margin:6px 0 10px">' +
    spkBtn(phraseTh(it), false, "聽原句", gPair(it)) +
    spkBtn(phraseTh(it), true, null, gPair(it)) +
    favBtn("fp", it.key) + "</div>";
  if (support !== "ok") {
    html += '<p class="note" role="status">' +
      (support === "insecure"
        ? "而家唔係安全連線（要 https 先開到咪），錄唔到音。可以照聽原句跟住讀出聲，唔錄都練到。"
        : "呢個瀏覽器唔支援錄音，錄唔到音。可以照聽原句跟住讀出聲，唔錄都練到。") +
      "</p>";
  } else if (st.phase === "recording") {
    html += '<p style="font-weight:700;color:var(--danger);margin:8px 0 0" role="status">● 錄緊音，讀出嚟啦…</p>' +
      '<div class="spkrow"><button class="spk speak" data-shadow-stop>■ 停止錄音</button></div>';
  } else {
    if (st.micError) {
      html += '<p class="note" role="status">' + esc(st.micError) + "</p>";
    }
    if (st.phase === "recorded" || st.phase === "judged") {
      html += '<div class="xs dim" style="font-weight:700;margin-top:6px">A/B 對比</div>' +
        '<div class="spkrow">' +
        spkBtn(phraseTh(it), false, "A 聽原句", gPair(it)) +
        '<button class="spk speak" data-shadow-play>B 聽我嘅錄音</button>' +
        '<button class="spk plain" data-shadow-record>重新錄音</button></div>';
    } else {
      html += '<div class="spkrow"><button class="spk speak" data-shadow-record>● 開始錄音</button></div>';
    }
  }
  if (st.phase === "judged") {
    html += '<p style="font-weight:700;color:' +
      (st.judgedRight ? "var(--accent)" : "var(--danger)") +
      ';margin:10px 0 0" role="status">' +
      (st.judgedRight
        ? "識讀，記低咗。下一句繼續。"
        : "未識，入咗錯題本，之後會喺今日溫習再出俾你讀。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-shadow-next>下一句</button></div>';
  } else if (st.phase !== "recording") {
    html += '<div class="xs dim" style="font-weight:700;margin-top:10px">自己判斷讀得點</div>' +
      '<div class="spkrow">' +
      '<button class="spk speak" data-shadow-judge="right">識讀</button>' +
      '<button class="spk plain" data-shadow-judge="wrong">未識</button>' +
      '<button class="spk plain" data-shadow-next>換一句</button></div>';
  }
  html += '<p class="dim small" style="margin:10px 0 0">錄音淨係留喺呢部機嘅記憶體，唔會上傳、唔會儲存、唔入備份；換句或者離開呢頁即刻刪走。</p>' +
    "</article>";
  return html;
}
function shadowMicErrorText(err) {
  var name = err && err.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "冇俾咪高峰權限，錄唔到音。想錄就去瀏覽器設定俾返呢個網站用咪，再撳「開始錄音」；唔錄都可以照聽原句跟住讀。";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "搵唔到咪高峰，錄唔到音。可以照聽原句跟住讀，唔錄都練到。";
  }
  if (name === "NotReadableError") {
    return "咪高峰俾其他程式用緊，錄唔到音。閂咗嗰邊再撳「開始錄音」，或者照聽原句跟住讀。";
  }
  return "開唔到錄音。可以照聽原句跟住讀，唔錄都練到。";
}
/* 撳「開始錄音」先叫呢度：要求權限、開咪、開始錄。
   入頁／換句／換難度一律唔會叫，唔會無端端彈權限。 */
function shadowStartRecording(st) {
  if (st.phase === "recording") return;
  if (shadowMicSupport() !== "ok") { renderShadowSection(st); return; }
  shadowReleaseRecording(st);
  st.micError = "";
  navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
    if (parseHash().head !== "practice" || parseHash().tail !== "shadow") {
      stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      return;
    }
    st.stream = stream;
    st.chunks = [];
    var recorder;
    try { recorder = new window.MediaRecorder(stream); }
    catch (e) {
      shadowReleaseRecording(st);
      st.micError = "呢個瀏覽器唔支援錄音，錄唔到音。可以照聽原句跟住讀，唔錄都練到。";
      renderShadowSection(st);
      return;
    }
    st.recorder = recorder;
    recorder.ondataavailable = function (ev) {
      if (ev.data && ev.data.size) st.chunks.push(ev.data);
    };
    recorder.onstop = function () {
      var type = recorder.mimeType || "audio/webm";
      var blob = new Blob(st.chunks, { type: type });
      if (st.stream) {
        st.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
        st.stream = null;
      }
      st.recorder = null;
      st.chunks = [];
      if (st.recUrl) { try { URL.revokeObjectURL(st.recUrl); } catch (e) {} }
      st.recUrl = URL.createObjectURL(blob);
      if (st.phase !== "judged") st.phase = "recorded";
      var saved = Store.markGameSeen("shadow", st.item.key);
      if (!saved) toast({ type: "error", title: "進度儲存唔到", detail: "瀏覽器唔俾存進度，今次跟讀記錄閂咗會唔見。" });
      renderShadowSection(st);
    };
    recorder.start();
    st.phase = "recording";
    renderShadowSection(st);
  }).catch(function (err) {
    st.micError = shadowMicErrorText(err);
    st.phase = st.phase === "judged" ? "judged" : "idle";
    renderShadowSection(st);
  });
}
function shadowJudge(st, right) {
  if (!st.item || st.phase === "judged" || st.phase === "recording") return;
  st.phase = "judged";
  st.judgedRight = right;
  st.sessionDone += 1;
  var saved = Store.recordGame("shadow", st.item.key, right);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  else toast(right
    ? { type: "success", title: "識讀", detail: "記低咗，下一句繼續。" }
    : { type: "info", title: "入咗錯題本", detail: "之後會喺今日溫習再出俾你讀。" });
  renderShadowSection(st);
}
function shadowClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "shadow") return;
  var st = shadowState;
  if (!st) return;
  if (ev.target.closest("[data-shadow-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "跟讀錄音進度冇郁。" });
    renderShadowSection(st);
    if (!ev.detail) { var rb = document.querySelector("[data-shadow-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-shadow-reset]")) {
    var g0 = (Store.data().gm || {}).shadow || { done: 0, seen: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有跟讀錄音進度", detail: "唔使重置，照常練習就得。" });
      renderShadowSection(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清跟讀錄音進度（跟讀咗邊啲句／識讀次數），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderShadowSection(st);
      if (!ev.detail) { var cb = document.querySelector("[data-shadow-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    st.sessionDone = 0;
    var savedReset = Store.resetGame("shadow");
    toast(savedReset
      ? { type: "error", title: "跟讀錄音進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    if (shadowPool) shadowStart(st);
    return;
  }
  var levelBtn = ev.target.closest("[data-shadow-level]");
  if (levelBtn) {
    if (st.phase === "recording") return;
    st.level = levelBtn.getAttribute("data-shadow-level");
    st.confirmReset = false;
    if (shadowPool) shadowStart(st);
    return;
  }
  if (ev.target.closest("[data-shadow-record]")) { shadowStartRecording(st); return; }
  if (ev.target.closest("[data-shadow-stop]")) {
    if (st.recorder && st.recorder.state !== "inactive") st.recorder.stop();
    return;
  }
  if (ev.target.closest("[data-shadow-play]")) {
    if (!st.recUrl) return;
    if (st.audio) { try { st.audio.pause(); } catch (e) {} }
    st.audio = new Audio(st.recUrl);
    var played = st.audio.play();
    if (played && played.catch) {
      played.catch(function () {
        toast({ type: "warning", title: "播唔到錄音", detail: "試下重新錄一次。" });
      });
    }
    return;
  }
  var judgeBtn = ev.target.closest("[data-shadow-judge]");
  if (judgeBtn) {
    shadowJudge(st, judgeBtn.getAttribute("data-shadow-judge") === "right");
    return;
  }
  if (ev.target.closest("[data-shadow-next]")) {
    if (st.phase === "recording") return;
    st.confirmReset = false;
    if (shadowPool) shadowStart(st);
  }
}
viewEl().addEventListener("click", shadowClick);
document.addEventListener("change", function (ev) {
  var sel = ev.target.closest ? ev.target.closest("[data-shadow-cat-select]") : null;
  if (!sel || !shadowState) return;
  if (shadowState.phase === "recording") { sel.value = shadowState.cat; return; }
  shadowState.cat = sel.value;
  shadowState.confirmReset = false;
  if (shadowPool) shadowStart(shadowState);
});
/* 離開跟讀頁即刻釋放錄音同停咪，唔好錄音留低、咪開住。 */
window.addEventListener("hashchange", function () {
  var route = parseHash();
  if (shadowState && (route.head !== "practice" || route.tail !== "shadow")) {
    shadowReleaseRecording(shadowState);
    if (shadowState.phase === "recording" || shadowState.phase === "recorded") {
      shadowState.phase = "idle";
    }
  }
});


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
  var memo = {};
  function score(seq) {
    var synth = 0;
    seq.forEach(function (c) { if (c.synth) synth += 1; });
    return Math.abs(seq.length - 4) * 10 + synth * 3 + seq.length;
  }
  function solve(pos, usedKey, used) {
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
      var rest = solve(pos + c.th.length,
        Object.keys(nextUsed).sort().join(","), nextUsed);
      if (rest) {
        var seq = [c].concat(rest);
        if (!best || score(seq) < score(best)) best = seq;
      }
    });
    memo[key] = best;
    return best;
  }
  var found = solve(0, "", {});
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
var EX_ROUND_SIZE = 10;
function exProgressHtml() {
  var st = Store.data().ex || { done: 0, correct: 0, seen: {} };
  var poolKeys = {};
  (exercisePool || []).forEach(function (it) { poolKeys[it.progressKey] = 1; });
  var seenCount = Object.keys(st.seen || {}).filter(function (k) { return poolKeys[k]; }).length;
  var pct = st.done ? Math.round(st.correct / st.done * 100) : 0;
  /* 本輪進度：做滿嗰下停喺 10／10 俾用戶睇到完成，
     下一題先跳返 1／10 開新一輪，唔好滿完即刻歸零。 */
  var inRound = st.done ? ((st.done - 1) % EX_ROUND_SIZE) + 1 : 0;
  var roundNo = st.done ? Math.floor((st.done - 1) / EX_ROUND_SIZE) + 1 : 1;
  var roundPct = Math.round(inRound / EX_ROUND_SIZE * 100);
  var roundDone = inRound === EX_ROUND_SIZE;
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
    '<span class="exround">練習 <b>' + inRound + " / " + EX_ROUND_SIZE + "</b> 題</span>" +
    '<span class="exround-sub">' +
    (roundDone ? "★ 完成第 " + roundNo + " 輪！再做一題開新一輪"
      : st.done ? "第 " + roundNo + " 輪・仲差 " + (EX_ROUND_SIZE - inRound) + " 題完成一輪"
      : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(armed, "data-ex-reset-progress", "data-ex-reset-cancel", "造句練習") + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    EX_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + roundPct + '%"></span></div>' +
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
  box.innerHTML = '<div class="ex-panel">' + exProgressHtml() +
    '<div class="ex-levels">' + levelChips + "</div>" +
    '<div class="ex-cat-row">' +
    '<select class="sel ex-select" id="exCatSelect" data-ex-cat-select aria-label="揀造句練習分類">' +
    catOptions + "</select></div></div>" +
    (cur ? exerciseHtml(cur.item, "dyn-current")
      : '<div class="card flat"><p class="lead" style="margin:0">呢個分類＋難度暫時冇啱砌嘅題目，試下揀「全部難度」或者其他分類。</p>' +
        '<div class="spkrow"><button class="spk speak" data-ex-reset>睇全部題目</button></div></div>');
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
      if (exerciseCards[k]) { exerciseCards[k].countedDone = false; exerciseCards[k].countedCorrect = false; }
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
      if (!savedReveal) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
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
      if (right && !st.countedCorrect) {
        st.countedCorrect = true;
        saved = Store.recordExerciseCorrect() && saved;
      }
      if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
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


/* ================================================================
   填空功能詞＋數字價錢（2026-12-28 加，效益優先下一項）
   兩隻遊戲共用一個細引擎（出題／作答／顯示答案／重做／
   換一題／重置／進度條流程同其他遊戲一致），各自一頁：
   #/practice/fill、#/practice/price。共同規矩（用戶定死）：
   - 作答前唔俾答案，泰文／拼音選項一律唔帶中文解釋
     （2026-12-28 用戶截圖捉到情景對話選項 show 中文，
     係重犯）；中文淨係喺中文本身係答案選項嗰陣先出
     （數字價錢聽音揀金額），解釋答完正解卡先出。
   - 入題／換題／重做／換難度一律唔自動播音，撳播放掣先出聲。
   - 每輪 10 題，入門 3 選項、挑戰 4 選項；顯示答案當未識
     入錯題本；重做唔重複計分；換一題唔計分；答錯隔三題再出。
   - 成績存 gm.fill／gm.price，答錯入錯題本（出處 fill／price），
     到期喺今日溫習再出，排程同其他練習一樣。
   ================================================================ */

/* ---------- 填空功能詞 ----------
   題目動態抽造句題池（全站句子／例句，唔 hardcode）：句入面
   有功能詞拆解卡先入池，嗰張卡挖空，俾中文句＋挖空拼音，
   揀返啱嘅功能詞拼音。場景邏輯係成敗關鍵：中文要釘死意思
   （已經…咗 → แล้ว、仲未 → ยัง、啱啱 → เพิ่ง），干擾項
   意思唔可以同時啱中文——入池三重把關：
   1. 目標詞喺中文有標記（mark）而且拆解卡解釋對得返（gloss）；
   2. 干擾項嘅中文標記唔可以喺題目中文出現（出現咗即係
      嗰個意思都講得通，唔用）；
   3. 語義鄰居唔做干擾項（เลย／จัง 都係加強、นะ／หน่อย
      都係軟化、แล้ว／จะ 時間相連、ด้วย／อีก 都係「仲要」、
      ยัง／อยู่ 都係進行中），句入面有鄰居詞亦唔出題。
   固定講法唔出（แล้วเจอกัน 遲啲見、อยู่แล้ว 一定）。
   key 係出處句子穩定 id（同造句／錯題本同一套），內容
   加刪調位都對得返；同一句唔同功能詞係唔同題，但錯題本
   同一句只記一條（溫返成句就得）。 */
var FILL_WORDS = [
  { th: "แล้ว", rom: "láew", zh: "咗／已經", cls: "post", mark: /咗|已經/, gloss: /咗|已經/ },
  { th: "ยัง", rom: "yang", zh: "未／仲", cls: "pre", mark: /未|仲/, gloss: /未|仲/ },
  { th: "เพิ่ง", rom: "phôeng", zh: "啱啱", cls: "pre", mark: /啱啱/, gloss: /啱啱/ },
  { th: "จะ", rom: "jà", zh: "會／就嚟", cls: "pre", mark: /會|就嚟|就快|將/, gloss: /會|就嚟|將/ },
  { th: "ก่อน", rom: "gòon", zh: "先", cls: "post", mark: /先/, gloss: /先|之前/ },
  { th: "เลย", rom: "loei", zh: "真係／完全", cls: "final", mark: /真係|完全/, gloss: /真係|完全|加強/ },
  { th: "จัง", rom: "jang", zh: "好／真係", cls: "final", mark: /真係|好[^，。？！]{0,6}呀/, gloss: /好|真係/ },
  { th: "เหรอ", rom: "rǒe", zh: "真嘅？／係咩？", cls: "final", mark: /係咩|真㗎|真嘅/, gloss: /係咩|真/ },
  { th: "นะ", rom: "ná", zh: "啦／呀（軟化句尾）", cls: "final", mark: /啦|呀/, gloss: /啦|呀|軟化|親切/ },
  { th: "หน่อย", rom: "nòi", zh: "一下／少少", cls: "post", mark: /一下|少少/, gloss: /一下|少少/ },
  { th: "ด้วย", rom: "dûai", zh: "都／一齊", cls: "post", mark: /都|一齊|埋/, gloss: /都|一齊|埋/ },
  { th: "อีก", rom: "ìik", zh: "再／又", cls: "post", mark: /再|又|添/, gloss: /再|又/ },
  { th: "อยู่", rom: "yùu", zh: "緊／喺", cls: "post", mark: /緊|喺/, gloss: /緊|喺/ }
];
var FILL_NEIGHBOURS = {
  "เลย": ["จัง"], "จัง": ["เลย"], "นะ": ["หน่อย"], "หน่อย": ["นะ"],
  "แล้ว": ["จะ"], "จะ": ["แล้ว"], "ด้วย": ["อีก"], "อีก": ["ด้วย"],
  "ยัง": ["อยู่"], "อยู่": ["ยัง"]
};
/* 入門先練意思最分明嗰批（時間狀態＋請求），加強／軟化
   語氣詞（เลย／จัง／เหรอ／นะ）挑戰先出。 */
var FILL_EASY_WORDS = { "แล้ว": 1, "ยัง": 1, "เพิ่ง": 1, "จะ": 1, "ก่อน": 1, "หน่อย": 1, "ด้วย": 1, "อีก": 1, "อยู่": 1 };
var fillPool = null;
var fillPoolPromise = null;
var fillUsage = {};
function fillWordOf(th) {
  return FILL_WORDS.filter(function (w) { return w.th === th; })[0] || null;
}
/* 干擾項候選（未洗牌）：同位置類別優先，其他類別補位；
   鄰居、中文標記出現咗、句入面已經有嘅詞，一律唔用。
   返唔夠 n 個就代表呢題唔可以喺呢個難度出（入池嗰陣擋走）。 */
function fillDistractorCands(item) {
  var zh = item.ex.promptZh + (item.ex.promptZhM || "");
  var inSent = {};
  item.ex.tiles.forEach(function (t) { inSent[t.th] = 1; });
  var neigh = FILL_NEIGHBOURS[item.fw.th] || [];
  var ok = FILL_WORDS.filter(function (w) {
    return w.th !== item.fw.th && neigh.indexOf(w.th) < 0 &&
      !inSent[w.th] && !w.mark.test(zh);
  });
  return gameShuffle(ok.filter(function (w) { return w.cls === item.fw.cls; }))
    .concat(gameShuffle(ok.filter(function (w) { return w.cls !== item.fw.cls; })));
}
function loadFillPool() {
  if (fillPool) return Promise.resolve(fillPool);
  if (fillPoolPromise) return fillPoolPromise;
  fillPoolPromise = Promise.all([loadExercisePool(), loadGrammar()]).then(function (arr) {
    var pool = arr[0], gram = arr[1];
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
      g.items.forEach(function (w) { fillUsage[w.th] = w.usage_zh || ""; });
    });
    var items = [], seen = {};
    pool.forEach(function (ex) {
      if (!ex.tiles || ex.tiles.length < 3 || ex.tiles.length > 8) return;
      ex.tiles.forEach(function (tile, idx) {
        var fw = fillWordOf(tile.th);
        if (!fw) return;
        /* 同一句同一功能詞出現兩次，挖邊個都含糊，唔出 */
        if (ex.tiles.filter(function (t) { return t.th === fw.th; }).length > 1) return;
        /* 鄰居詞喺句入面，意思會撈亂，唔出 */
        var neigh = FILL_NEIGHBOURS[fw.th] || [];
        if (ex.tiles.some(function (t) { return neigh.indexOf(t.th) >= 0; })) return;
        var zh = ex.promptZh + (ex.promptZhM || "");
        if (!fw.mark.test(zh) || !fw.gloss.test(tile.zh || "")) return;
        /* 固定講法／標記唔可靠嗰啲逐個擋 */
        if (fw.th === "แล้ว" && (/然後/.test(tile.zh || "") || /就快/.test(zh))) return;
        if (fw.th === "อยู่" && /一定|梗/.test(tile.zh || "")) return;
        if (fw.th === "ก่อน" && /首先|先生/.test(zh)) return;
        if (fw.th === "เหรอ" && !/[？?]/.test(zh)) return;
        if (fw.th === "นะ" && !/(啦|呀)[。！？?]?$/.test(ex.promptZh)) return;
        var key = ex.progressKey + "|" + fw.th;
        if (seen[key]) return;
        seen[key] = 1;
        var item = { key: ex.progressKey, ex: ex, fw: fw, blankIdx: idx };
        /* 挑戰要 3 個干擾項，唔夠就成題唔入池，唔好出到
           嗰陣先發現選項唔夠或者要夾硬用唔啱嘅干擾項 */
        if (fillDistractorCands(item).length < 3) return;
        items.push(item);
      });
    });
    fillPool = items;
    return fillPool;
  }).catch(function (e) { fillPoolPromise = null; throw e; });
  return fillPoolPromise;
}
function fillLevelPool(level) {
  return (fillPool || []).filter(function (it) {
    if (level !== "easy") return true;
    return !!FILL_EASY_WORDS[it.fw.th] && it.ex.tiles.length <= 5;
  });
}

/* ---------- 數字價錢 ----------
   價錢係生成題：金額按泰文數字規則砌泰文＋拼音
   （สิบ／ยี่สิบ／เอ็ด／ร้อย／พัน／หมื่น／แสน／ล้าน＋บาท），
   唔係逐位讀（逐位係電話號碼先用），朗讀 pass 完整
   價錢泰文原文一次。key 係 pr:<金額>——金額本身就係
   身份，唔靠位置／文字，錯題本／備份／今日溫習用返
   同一 key 就砌得返同一題，內容點改都唔會對錯。
   兩種題交替：聽讀音揀金額（中文選項，中文就係答案）、
   睇金額揀拼音（選項淨拼音，唔帶中文解釋）。 */
var PRICE_DIGITS = [
  { th: "ศูนย์", rom: "sǔun" }, { th: "หนึ่ง", rom: "nùeng" },
  { th: "สอง", rom: "sǒong" }, { th: "สาม", rom: "sǎam" },
  { th: "สี่", rom: "sìi" }, { th: "ห้า", rom: "hâa" },
  { th: "หก", rom: "hòk" }, { th: "เจ็ด", rom: "jèt" },
  { th: "แปด", rom: "bpàaet" }, { th: "เก้า", rom: "gâao" }
];
var PRICE_PLACES = [
  { v: 1000000, th: "ล้าน", rom: "láan" }, { v: 100000, th: "แสน", rom: "sǎaen" },
  { v: 10000, th: "หมื่น", rom: "mùuen" }, { v: 1000, th: "พัน", rom: "phan" },
  { v: 100, th: "ร้อย", rom: "róoi" }
];
/* 金額 → 泰文＋拼音（連 บาท／bàat）。
   規則：20 係ยี่สิบ唔係สองสิบ；個位 1 喺十位以上
   後面係เอ็ด唔係หนึ่ง（11 สิบเอ็ด、21 ยี่สิบเอ็ด、
   101 หนึ่งร้อยเอ็ด）；10 淨係สิบ唔加หนึ่ง。 */
function thaiPrice(value) {
  var n = Math.floor(+value) || 0;
  var thParts = [], romParts = [];
  if (n === 0) { thParts.push(PRICE_DIGITS[0].th); romParts.push(PRICE_DIGITS[0].rom); }
  var rest = n;
  PRICE_PLACES.forEach(function (p) {
    var d = Math.floor(rest / p.v);
    if (d > 0) {
      thParts.push(PRICE_DIGITS[d].th + p.th);
      romParts.push(PRICE_DIGITS[d].rom + "-" + p.rom);
      rest -= d * p.v;
    }
  });
  var tens = Math.floor(rest / 10), unit = rest % 10;
  if (tens === 1) { thParts.push("สิบ"); romParts.push("sìp"); }
  else if (tens === 2) { thParts.push("ยี่สิบ"); romParts.push("yîi-sìp"); }
  else if (tens > 2) {
    thParts.push(PRICE_DIGITS[tens].th + "สิบ");
    romParts.push(PRICE_DIGITS[tens].rom + "-sìp");
  }
  if (unit > 0) {
    if (unit === 1 && n > 10) { thParts.push("เอ็ด"); romParts.push("èt"); }
    else { thParts.push(PRICE_DIGITS[unit].th); romParts.push(PRICE_DIGITS[unit].rom); }
  }
  return {
    value: n, key: "pr:" + n,
    th: thParts.join("") + "บาท",
    rom: romParts.join("-") + " bàat",
    zh: n + " 泰銖"
  };
}
function priceValues(level) {
  var vals = [], v;
  if (level === "easy") {
    for (v = 5; v <= 100; v += 5) vals.push(v);
    [1, 2, 3, 4, 6, 7, 8, 9, 11, 21].forEach(function (x) { vals.push(x); });
    return vals;
  }
  for (v = 105; v <= 995; v += 5) vals.push(v);
  for (v = 1000; v <= 9900; v += 100) vals.push(v);
  [101, 111, 121, 201, 1001, 1010, 1100, 1111, 2021, 9999,
   10000, 12000, 15000, 20000, 25000, 50000].forEach(function (x) { vals.push(x); });
  return vals;
}
/* 干擾金額：近價優先（±5／±10／±50／±100、十位個位
   調轉），唔可以同正解撞、唔可以 ≤0。 */
function priceDistractors(value, n) {
  var cands = [];
  [5, -5, 10, -10, 20, -20, 50, -50, 100, -100, 1, -1, 500, -500, 1000, -1000]
    .forEach(function (d) { cands.push(value + d); });
  var tens = Math.floor(value / 10) % 10, unit = value % 10;
  if (tens && unit && tens !== unit) cands.push(value - tens * 10 - unit + unit * 10 + tens);
  var picked = [], used = {};
  used[value] = 1;
  gameShuffle(cands).forEach(function (v) {
    if (picked.length >= n || v <= 0 || used[v]) return;
    used[v] = 1;
    picked.push(v);
  });
  var step = 5;
  while (picked.length < n) {
    var extra = value + step * 7;
    if (!used[extra]) { used[extra] = 1; picked.push(extra); }
    step += 5;
  }
  return picked;
}

/* ---------- 共用引擎 ---------- */
var QG_DEFS = {
  fill: {
    title: "填空功能詞",
    desc: "睇中文，將功能詞填返入句",
    lead: "睇中文句，拼音入面有個空，揀返啱嘅功能詞拼音填入去。選項淨係拼音，唔俾中文解釋；答完先出正解同講解。",
    levels: [
      { id: "easy", title: "入門", desc: "短句・3 選項" },
      { id: "hard", title: "挑戰", desc: "全部・4 選項" }
    ],
    load: loadFillPool,
    poolCount: function (level) { return fillLevelPool(level).length; },
    pickRound: function (st, count) {
      /* 題池อยู่／นะ佔多數，逐詞封頂先抽，唔好成輪都係同一個詞 */
      var byWord = {}, balanced = [];
      gameShuffle(fillLevelPool(st.level)).forEach(function (it) {
        byWord[it.fw.th] = (byWord[it.fw.th] || 0) + 1;
        if (byWord[it.fw.th] <= 40) balanced.push(it);
      });
      return qgPickRound("fill", balanced, count);
    },
    makeOptions: function (st) {
      var n = st.level === "easy" ? 2 : 3;
      var opts = [{ id: st.current.fw.th, right: true, rom: st.current.fw.rom }];
      fillDistractorCands(st.current).slice(0, 6).forEach(function (w) {
        if (opts.length <= n) opts.push({ id: w.th, right: false, rom: w.rom });
      });
      return gameShuffle(opts.slice(0, n + 1));
    },
    optionLabel: function (o) { return '<span class="romline rom">' + esc(o.rom) + "</span>"; },
    questionHtml: function (st) {
      var it = st.current, ex = it.ex;
      var blankRom = ex.tiles.map(function (t, i) {
        if (i === it.blankIdx) return "＿＿＿＿";
        return Prefs.gender === "m" && t.rom_m ? t.rom_m : t.rom;
      }).join(" ");
      return '<div class="xs dim" style="font-weight:700">' + esc(ex.sourceLabel) +
        "・第 " + (st.completed + 1) + " 題</div>" +
        '<div class="zh" style="margin:4px 0 8px">' + gText("", ex.promptZh, ex.promptZhM) + "</div>" +
        '<p class="note" style="margin:0 0 4px">邊個功能詞填入空位先啱中文意思？</p>' +
        '<div class="romline rom" style="margin:0 0 10px">' + esc(blankRom) + "</div>";
    },
    teachHtml: function (st) {
      var it = st.current, ex = it.ex, a = ex.answer;
      return '<article class="card gcard game-teach">' +
        '<div class="xs dim" style="font-weight:700">' + esc(it.fw.rom) + "＝" + esc(it.fw.zh) + "</div>" +
        gThHtml(a) + gRomHtml(a) +
        '<div class="small">' + gText("", a.zh, a.zh_m) + "</div>" +
        (fillUsage[it.fw.th] ? '<p class="note">' + esc(fillUsage[it.fw.th]) + "</p>" : "") +
        '<div class="spkrow">' + spkBtn(phraseTh(a), false, "聽全句", gPair(a)) +
        spkBtn(phraseTh(a), true, null, gPair(a)) + favBtn(ex.favKind, ex.favKey) + "</div>" +
        '<div style="margin-top:6px">' + wordsHtml(ex.tiles, "逐詞拆解", true) + "</div></article>";
    }
  },
  price: {
    title: "數字價錢",
    desc: "聽價錢揀金額，睇金額揀拼音",
    lead: "兩種題交替：撳「聽讀音」聽價錢揀金額，或者睇金額揀拼音。入題唔會自動出聲；拼音選項唔帶中文解釋，答完先出正解。",
    levels: [
      { id: "easy", title: "入門", desc: "100 銖內・3 選項" },
      { id: "hard", title: "挑戰", desc: "大金額・4 選項" }
    ],
    load: function () { return Promise.resolve(null); },
    poolCount: function (level) { return priceValues(level).length; },
    pickRound: function (st, count) {
      var items = priceValues(st.level).map(function (v) {
        return { key: "pr:" + v, value: v };
      });
      return qgPickRound("price", items, count).map(function (it, i) {
        it.mode = i % 2 === 0 ? "listen" : "rom";
        return it;
      });
    },
    makeOptions: function (st) {
      var n = st.level === "easy" ? 2 : 3;
      var vals = [st.current.value].concat(priceDistractors(st.current.value, n));
      return gameShuffle(vals.map(function (v) {
        return { id: "pr:" + v, right: v === st.current.value, value: v };
      }));
    },
    optionLabel: function (o, st) {
      if (st.current.mode === "listen") return '<span class="zh">' + o.value + " 泰銖</span>";
      return '<span class="romline rom">' + esc(thaiPrice(o.value).rom) + "</span>";
    },
    questionHtml: function (st) {
      var p = thaiPrice(st.current.value);
      if (st.current.mode === "listen") {
        return '<div class="xs dim" style="font-weight:700">數字價錢・第 ' + (st.completed + 1) + " 題</div>" +
          '<div class="zh" style="margin:4px 0 8px">撳「聽讀音」，再揀返啱嘅金額</div>' +
          '<div class="spkrow" style="margin:0 0 10px">' +
          spkBtn(p.th, false, "聽讀音") + spkBtn(p.th, true) + "</div>";
      }
      return '<div class="xs dim" style="font-weight:700">數字價錢・第 ' + (st.completed + 1) + " 題</div>" +
        '<div class="zh" style="margin:4px 0 8px">' + p.zh + "，拼音係邊個？</div>";
    },
    teachHtml: function (st) {
      var p = thaiPrice(st.current.value);
      return '<article class="card gcard game-teach">' +
        '<div class="zh game-zh">' + esc(p.zh) + "</div>" +
        thHtml(p.th) +
        '<div class="romline rom">' + esc(p.rom) + "</div>" +
        '<div class="spkrow">' + spkBtn(p.th, false, "聽讀音") + spkBtn(p.th, true) + "</div></article>";
    }
  }
};
var qgState = {};
var qgSessionKeys = {};
function qgNewState(gameId) {
  return {
    gameId: gameId, level: "easy", phase: "loading", queue: [], pos: 0,
    completed: 0, current: null, options: [], picked: null, result: null,
    counted: false, redoAttempt: false, confirmReset: false
  };
}
/* 抽一輪：錯題優先（最多四題，包錯題本到期嗰啲），跟住
   未練過，最後先練過；同一開頁抽過盡量避開。 */
function qgPickRound(gameId, pool, count) {
  var g = (Store.data().gm || {})[gameId] || { seen: {}, wrong: {} };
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
  take(pool.filter(function (it) {
    if (g.wrong && g.wrong[it.key]) return true;
    var e = mb[it.key];
    return !!(e && !e.grad && e.due && e.due <= today);
  }), Math.min(4, count));
  take(pool.filter(function (it) {
    return !(g.seen && g.seen[it.key]) && !qgSessionKeys[gameId + ":" + it.key];
  }));
  take(pool.filter(function (it) { return !qgSessionKeys[gameId + ":" + it.key]; }));
  if (picked.length < count) {
    Object.keys(qgSessionKeys).forEach(function (k) {
      if (k.indexOf(gameId + ":") === 0) delete qgSessionKeys[k];
    });
    take(pool);
  }
  picked.forEach(function (it) { qgSessionKeys[gameId + ":" + it.key] = 1; });
  return gameShuffle(picked);
}
function renderQgPage(gameId) {
  var def = QG_DEFS[gameId];
  if (!qgState[gameId]) qgState[gameId] = qgNewState(gameId);
  var st = qgState[gameId];
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">' + esc(def.title) + "</h2>" +
    '<p class="lead">' + esc(def.lead) +
    "每輪 10 題，冇計時、唔扣分；唔識可以撳「顯示答案」（當未識，隔幾題會再出），或者重做／換一題。</p>" +
    '<div id="qgBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>';
  def.load().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== gameId) return;
    if (st.phase === "loading" || !st.queue.length) qgStartRound(st);
    else qgRender(st);
  }).catch(function (e) {
    var box = document.getElementById("qgBox");
    if (box && parseHash().tail === gameId) {
      box.innerHTML = '<div class="errbox">' + esc(def.title) + '載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function qgStartRound(st) {
  st.queue = QG_DEFS[st.gameId].pickRound(st, GAME_ROUND_SIZE);
  st.pos = 0;
  st.completed = 0;
  qgStartQuestion(st);
}
function qgStartQuestion(st) {
  st.current = st.queue[st.pos] || null;
  st.picked = null;
  st.result = null;
  st.counted = false;
  st.redoAttempt = false;
  if (!st.current) { st.phase = "done"; qgRender(st); return; }
  st.options = QG_DEFS[st.gameId].makeOptions(st);
  st.phase = "quiz";
  /* 入題唔自動播音，等用戶撳播放掣先播 */
  qgRender(st);
}
function qgProgressHtml(st) {
  var def = QG_DEFS[st.gameId];
  var g = (Store.data().gm || {})[st.gameId] || { done: 0, correct: 0, wrong: {} };
  var inRound = Math.min(st.completed, GAME_ROUND_SIZE);
  var roundDone = st.phase === "done";
  var pct = Math.round(inRound / GAME_ROUND_SIZE * 100);
  var wrongN = Object.keys(g.wrong || {}).length;
  var levels = def.levels.map(function (lv) {
    var n = def.poolCount(lv.id);
    return '<button class="chip ex-chip' + (st.level === lv.id ? " on" : "") +
      '" data-qg-level="' + lv.id + '" aria-pressed="' + (st.level === lv.id) + '">' +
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
    resetButtonsHtml(!!st.confirmReset, "data-qg-reset", "data-qg-reset-cancel", def.title) + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    GAME_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 題・答啱 " + g.correct + " 題" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") +
    (wrongN ? "・有 " + wrongN + " 題錯題等溫" : "") + "</div></div>" +
    '<div class="ex-levels game-levels">' + levels + "</div></div>";
}
function qgRender(st) {
  var box = document.getElementById("qgBox");
  if (!box) return;
  var def = QG_DEFS[st.gameId];
  var html = qgProgressHtml(st);
  if (st.phase === "done") {
    var g = (Store.data().gm || {})[st.gameId] || { wrong: {} };
    var wrongN = Object.keys(g.wrong || {}).length;
    html += '<div class="card flat game-done"><div class="zh">完成一輪 10 題！</div>' +
      '<p class="note">' + (wrongN
        ? "仲有 " + wrongN + " 題錯題未溫返，下一輪會優先再出俾你練。"
        : "錯題清晒，好勁。再嚟一輪啦。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-qg-again>再嚟一輪</button></div></div>';
    box.innerHTML = html;
    return;
  }
  var opts = st.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (st.result) {
      if (o.right) cls += " right";
      else if (st.picked === o.id) cls += " wrong";
    }
    return '<button class="' + cls + '" data-qg-opt="' + esc(o.id) + '"' +
      (st.result ? " disabled" : "") + ">" + def.optionLabel(o, st) + "</button>";
  }).join("");
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = st.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢題當未識，隔幾題會再出俾你溫。"
      : right
        ? (st.redoAttempt ? "重做答啱！成績照第一次作答計，唔會重複計分。" : "啱晒！")
        : "未啱，睇下正解，呢題隔幾題會再出俾你溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" + def.teachHtml(st);
  }
  html += '<article class="card gcard">' + def.questionHtml(st) + opts + resultHtml +
    '<div class="spkrow">' +
    (st.result
      ? '<button class="spk speak" data-qg-next>' + (st.completed >= GAME_ROUND_SIZE ? "睇成績" : "下一題") + "</button>" +
        '<button class="spk plain" data-qg-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-qg-reveal>顯示答案</button>' +
        '<button class="spk plain" data-qg-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-qg-skip>↻ 換一題</button>') +
    "</div></article>";
  box.innerHTML = html;
}
function qgRecord(st, right) {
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
}
function qgAnswer(st, right) {
  if (st.counted) {
    st.result = right ? "right" : "wrong";
    qgRender(st);
    return;
  }
  st.counted = true;
  st.result = right ? "right" : "wrong";
  st.completed += 1;
  qgRecord(st, right);
  qgRender(st);
}
function qgClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || !QG_DEFS[route.tail]) return;
  var st = qgState[route.tail];
  if (!st) return;
  var def = QG_DEFS[st.gameId];
  var levelBtn = ev.target.closest("[data-qg-level]");
  if (levelBtn) {
    st.confirmReset = false;
    st.level = levelBtn.getAttribute("data-qg-level");
    qgStartRound(st);
    return;
  }
  if (ev.target.closest("[data-qg-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: def.title + "進度冇郁。" });
    qgRender(st);
    if (!ev.detail) { var rb = document.querySelector("[data-qg-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-qg-reset]")) {
    var g0 = (Store.data().gm || {})[st.gameId] || { done: 0, seen: {}, wrong: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有" + def.title + "進度", detail: "唔使重置，照常練習就得。" });
      qgRender(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清" + def.title + "進度（已做／答啱／錯題記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      qgRender(st);
      if (!ev.detail) { var cb = document.querySelector("[data-qg-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame(st.gameId);
    Object.keys(qgSessionKeys).forEach(function (k) {
      if (k.indexOf(st.gameId + ":") === 0) delete qgSessionKeys[k];
    });
    toast(savedReset
      ? { type: "error", title: def.title + "進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    qgStartRound(st);
    return;
  }
  if (ev.target.closest("[data-qg-again]")) { qgStartRound(st); return; }
  if (ev.target.closest("[data-qg-reveal]")) {
    if (!st.current || st.result) return;
    if (st.counted) { st.result = "revealed"; qgRender(st); return; }
    st.counted = true;
    st.result = "revealed";
    st.picked = null;
    st.completed += 1;
    qgRecord(st, false);
    qgRender(st);
    return;
  }
  if (ev.target.closest("[data-qg-redo]")) {
    if (!st.current) return;
    st.picked = null;
    st.result = null;
    st.redoAttempt = !!st.counted;
    st.options = gameShuffle(st.options);
    qgRender(st);
    return;
  }
  if (ev.target.closest("[data-qg-skip]")) {
    if (st.counted) { qgNext(st); return; }
    var fresh = def.pickRound(st, 1)[0];
    if (fresh) {
      if (st.gameId === "price") fresh.mode = st.current.mode;
      st.queue[st.pos] = fresh;
    }
    qgStartQuestion(st);
    toast({ type: "info", title: "換咗一題", detail: "唔計分，照常練習就得。" });
    return;
  }
  if (ev.target.closest("[data-qg-next]")) { qgNext(st); return; }
  var opt = ev.target.closest("[data-qg-opt]");
  if (opt && !st.result) {
    st.picked = opt.getAttribute("data-qg-opt");
    var pickedOpt = st.options.filter(function (o) { return o.id === st.picked; })[0];
    qgAnswer(st, !!(pickedOpt && pickedOpt.right));
  }
}
function qgNext(st) {
  if (st.completed >= GAME_ROUND_SIZE) {
    st.phase = "done";
    qgRender(st);
    return;
  }
  st.pos += 1;
  qgStartQuestion(st);
}
viewEl().addEventListener("click", qgClick);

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
   換走就唔係今日嗰組）。成績 gm.daily（見 store.js）：
   今日進度存 today，中途離開返嚟接住做唔重複計；做滿
   10 題記完成日同連續日數，斷一日由頭計、唔出懲罰字眼；
   完成後再練係練習模式，唔計分、唔郁錯題本排程。
   冇通知、冇 push（用戶唔要 unsolicited 訊息）。
   ================================================================ */
var dailyState = null;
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
function dailyBuildQuestions(dateStr) {
  var rng = dailyRng("daily:" + dateStr);
  var used = {};
  var questions = [];
  function take(pool) {
    var cands = dailyShuffle(pool.filter(function (it) { return !used[it.key]; }), rng);
    var it = cands[0] || null;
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
  if (s.doneN) return "・今日做咗 " + s.doneN + " / 10 題" + streak;
  return "・今日未做" + streak;
}
function renderDailyPage() {
  var status = Store.dailyStatus();
  if (!dailyState || dailyState.date !== status.date) {
    dailyState = {
      date: status.date, phase: "loading", questions: [], pos: 0,
      practice: false, result: null, picked: null, redoAttempt: false,
      confirmReset: false, tilePicked: []
    };
  }
  var st = dailyState;
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">每日小挑戰</h2>' +
    '<p class="lead">今日 10 題混合練習，由易到難，同一日入幾多次都係同一組題。' +
    "冇計時、唔扣分；入題唔會自動出聲，撳播放掣先播。唔識可以撳「顯示答案」（當未識，入錯題本）。</p>" +
    '<div id="dailyBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊今日題目…</p></div>';
  Promise.all([loadGamePool(), loadScenPool(), loadFillPool()]).then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "daily") return;
    if (!st.questions.length) st.questions = dailyBuildQuestions(st.date);
    if (st.phase === "loading") {
      var s2 = Store.dailyStatus();
      if (s2.completed && !st.practice) {
        st.phase = "done";
      } else {
        st.phase = "quiz";
        st.pos = 0;
        while (st.pos < 10 && s2.answered[st.pos] !== undefined) st.pos += 1;
        if (st.pos >= 10) st.phase = "done";
      }
      st.result = null;
      st.picked = null;
      st.tilePicked = [];
    }
    dailyRender(st);
  }).catch(function (e) {
    var box = document.getElementById("dailyBox");
    if (box && parseHash().tail === "daily") {
      box.innerHTML = '<div class="errbox">每日小挑戰載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function dailyProgressHtml(st) {
  var s = Store.dailyStatus();
  var doneN = st.practice ? st.pos : s.doneN;
  if (st.phase === "done") doneN = 10;
  var pct = Math.round(doneN / 10 * 100);
  var g = (Store.data().gm || {}).daily || { done: 0, correct: 0 };
  return '<div class="ex-panel"><div class="exprogress"><div class="exprogress-row">' +
    '<div class="exprogress-text" role="status">' +
    '<span class="exround">今日 <b>' + doneN + " / 10</b> 題</span>" +
    '<span class="exround-sub">' +
    (st.phase === "done" ? "★ 今日完成！"
      : st.practice ? "練習模式，唔計分"
      : doneN ? "仲差 " + (10 - doneN) + " 題完成今日挑戰" : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-daily-reset", "data-daily-reset-cancel", "每日小挑戰") +
    "</div>" +
    '<div class="exbar' + (st.phase === "done" ? " full" : "") +
    '" role="progressbar" aria-label="今日挑戰進度" aria-valuemin="0" aria-valuemax="10" aria-valuenow="' +
    doneN + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">連續完成 ' + s.streak + " 日" +
    (s.best ? "・最長連續 " + s.best + " 日" : "") +
    "・累計已做 " + g.done + " 題・答啱 " + g.correct + " 題</div></div></div>";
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
    " / 10 題・" + esc(DAILY_TYPE_ZH[q.type]) + "</div>";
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
      " / 10 題・填空功能詞</div>";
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
      (st.pos >= 9 ? "睇成績" : "下一題") + "</button>" +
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
    var wrongN = 10 - s.correctN;
    html += '<div class="card flat game-done"><div class="zh">今日挑戰完成！</div>' +
      '<p class="note">今日答啱 ' + s.correctN + " / 10 題，連續完成 " + s.streak + " 日" +
      (s.best > s.streak ? "（最長連續 " + s.best + " 日）" : "") + "。" +
      (wrongN ? "答錯嗰 " + wrongN + " 題入咗錯題本，聽日喺今日溫習再出俾你溫。"
              : "全對，好勁。") +
      "聽日會有新一組 10 題。</p>" +
      '<div class="spkrow"><button class="spk speak" data-daily-again>再練一次（唔計分）</button>' +
      '<a class="spk plain" href="#/practice/mistakes">去錯題本</a></div></div>';
  } else {
    html += dailyQuestionHtml(st);
  }
  box.innerHTML = html;
}
function dailyRecord(st, right) {
  var q = st.questions[st.pos];
  if (st.practice) return;
  var s = Store.dailyStatus();
  if (s.answered[st.pos] !== undefined) return; /* 已計過（重做／接住做）唔重複 */
  var saved = Store.recordGame("daily", q.key, right);
  var marked = Store.markDailyAnswered(st.pos, right);
  if (!saved || !marked.saved) {
    toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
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
    if (st.pos >= 9) {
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

/* ================================================================
   錯題本＋間隔重複（2026-12-28 加，排程規則見 store.js
   recordMistake）：全部練習答錯／顯示答案入本，同一項唔同
   遊戲錯都係一條記錄。到期錯題喺今日溫習最頂先溫（出題
   考，作答前唔顯示答案，唔自動播音）；錯題本頁（練習列表
   第二張卡）列晒到期／未到期／已畢業，可以聽、收藏、移除。
   內容用穩定 id 對返資料（mbIndex），條目刪走咗對唔返就
   顯示唔到嗰項、俾用戶自己移除，唔會 crash、唔會靜靜刪。
   ================================================================ */
var MB_SOURCE_ZH = {
  review: "今日溫習", match: "認詞配對", listen: "聽音揀意思",
  quiz: "詞彙測驗", exercises: "造句練習", dict: "聽寫拼音",
  scenario: "情景對話", fill: "填空功能詞", price: "數字價錢",
  order: "點餐模擬", daily: "每日小挑戰", shadow: "跟讀錄音"
};
var mbIndex = null;
var mbIndexPromise = null;
function loadMistakeIndex() {
  if (mbIndex) return Promise.resolve(mbIndex);
  if (mbIndexPromise) return mbIndexPromise;
  mbIndexPromise = Promise.all([
    loadData(), loadVocab(), loadScenarios(), loadGrammar(), loadExtras(),
    ensureProgressReady(), loadGamePool(), loadExercisePool()
  ]).then(function (arr) {
    var data = arr[0], bank = arr[1], scen = arr[2], gram = arr[3], extras = arr[4];
    var index = {};
    function put(key, entry) { if (key && !index[key]) index[key] = entry; }
    function wordEntry(w, favKind, key, label) {
      return { key: key, kind: "word", th: w.th, rom: w.rom, th_m: w.th_m || null,
        rom_m: w.rom_m || null, zh: w.zh, zh_m: w.zh_m || null,
        core: bdCore(w.zh), favKind: favKind, favKey: key, label: label };
    }
    function sentEntry(s, favKind, favKey, key, label, explainZh) {
      return { key: key, kind: "sentence", th: s.th, rom: s.rom, th_m: s.th_m || null,
        rom_m: s.rom_m || null, zh: s.zh, zh_m: s.zh_m || null,
        favKind: favKind, favKey: favKey, label: label, explainZh: explainZh || "" };
    }
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) {
        put(wordKey(w), wordEntry(w, "fw", wordKey(w), "詞語・" + g.title_zh));
        if (w.example) put(wordKey(w) + ":example",
          sentEntry(w.example, "fw", wordKey(w), wordKey(w) + ":example", "詞語例句・" + g.title_zh));
      });
    });
    data.categories.forEach(function (c) {
      (c.vocab || []).forEach(function (w) {
        put(wordKey(w), wordEntry(w, "fw", wordKey(w), "分類詞彙・" + c.title_zh));
        if (w.example) put(wordKey(w) + ":example",
          sentEntry(w.example, "fw", wordKey(w), wordKey(w) + ":example", "詞語例句・" + c.title_zh));
      });
      c.phrases.forEach(function (p) {
        put(phraseKey(p), sentEntry(p, "fp", phraseKey(p), phraseKey(p), c.title_zh + "・句子", p.note_zh));
        if (p.example) put(phraseKey(p) + ":example",
          sentEntry(p.example, "fp", phraseKey(p), phraseKey(p) + ":example", c.title_zh + "・例句"));
      });
    });
    scen.scenarios.forEach(function (sc) {
      sc.exchanges.forEach(function (e) {
        e.answers.forEach(function (a) {
          put(answerKey(a), sentEntry(a, "fx", answerKey(a), answerKey(a), "情景答案・" + sc.title_zh));
        });
      });
    });
    (gram.exercises || []).forEach(function (ex) {
      put(exerciseKey(ex), sentEntry(
        { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m, zh: ex.answer_zh },
        "fx", exerciseKey(ex), exerciseKey(ex), "精選造句", ex.explain_zh));
    });
    (gram.sentence_patterns || []).forEach(function (sp) {
      put(patternKey(sp), sentEntry(sp, "fx", patternKey(sp), patternKey(sp),
        "文法・基本句型", (sp.pattern_zh ? "句型：" + sp.pattern_zh + "。" : "") + (sp.note_zh || "")));
    });
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
      g.items.forEach(function (fw) {
        put(funcWordKey(fw), wordEntry(fw, "fx", funcWordKey(fw), "實用功能詞"));
        (fw.examples || []).forEach(function (e) {
          put(funcWordKey(fw) + ":example",
            sentEntry(e, "fx", funcWordKey(fw), funcWordKey(fw) + ":example",
              "文法・功能詞", fw.zh + "：" + (fw.usage_zh || "")));
        });
      });
    });
    (gram.sections || []).forEach(function (sec) {
      (sec.examples || []).forEach(function (e, ei) {
        var k = grammarSectionKey(sec) + ":example" + ei;
        put(k, sentEntry(e, "fx", grammarSectionKey(sec), k, "文法・" + sec.title_zh, sec.pattern_zh));
      });
    });
    (extras.quiz.questions || []).forEach(function (q) {
      var ans = q.options[q.answer_index];
      if (!ans) return;
      put(quizKey(q), { key: quizKey(q), kind: "quiz", th: ans.th, rom: ans.rom,
        th_m: null, rom_m: null, zh: ans.zh, zh_m: null, questionZh: q.question_zh,
        options: q.options, answerIndex: q.answer_index,
        favKind: "fx", favKey: quizKey(q), label: "詞彙測驗", explainZh: q.explain_zh || "" });
    });
    mbIndex = index;
    return mbIndex;
  }).catch(function (e) { mbIndexPromise = null; throw e; });
  return mbIndexPromise;
}
function mbEntryOf(key) {
  /* 數字價錢係生成題，key pr:<金額> 本身砌得返內容，
     唔使入 mbIndex；冇收藏（唔係資料條目）。 */
  var pm = /^pr:(\d{1,7})$/.exec(key || "");
  if (pm) {
    var p = thaiPrice(+pm[1]);
    return { key: key, kind: "price", value: p.value, th: p.th, rom: p.rom,
      th_m: null, rom_m: null, zh: p.zh, zh_m: null,
      favKind: null, favKey: null, label: "數字價錢", explainZh: "" };
  }
  return (mbIndex && mbIndex[key]) || null;
}
function mbDueKeys() {
  var today = Store.mbToday(0);
  var mb = Store.data().mb || {};
  return Object.keys(mb).filter(function (k) {
    var e = mb[k];
    return !e.grad && e.due && e.due <= today;
  }).sort(function (a, b) {
    if (mb[a].due !== mb[b].due) return mb[a].due < mb[b].due ? -1 : 1;
    return (mb[b].wrong || 0) - (mb[a].wrong || 0);
  });
}
function mbSourceText(e) {
  var names = Store.MB_SOURCES.filter(function (s) { return e.src && e.src[s]; })
    .map(function (s) { return MB_SOURCE_ZH[s]; });
  return names.length ? names.join("、") : "練習";
}
function mbScheduleText(e) {
  if (e.grad) return "已畢業";
  var today = Store.mbToday(0);
  if (e.due && e.due <= today) return "今日到期・隔 " + Store.MB_INTERVALS[e.stage] + " 日嗰級";
  return "下次 " + e.due + " 到期・隔 " + Store.MB_INTERVALS[e.stage] + " 日嗰級";
}
/* 正解卡（到期溫習答完／錯題本清單共用）：中文＋泰文＋拼音＋
   朗讀＋收藏。朗讀淨係撳掣先播，入頁／答題一律唔自動出聲。 */
function mbTeachCardHtml(item, entry) {
  return '<article class="card gcard game-teach">' +
    '<div class="xs dim" style="font-weight:700">' + esc(item.label || "錯題") + "</div>" +
    '<div class="zh game-zh">' + gText("", item.zh, item.zh_m) + "</div>" +
    gThHtml(item) + gRomHtml(item) +
    (item.explainZh ? '<p class="note">' + esc(item.explainZh) + "</p>" : "") +
    '<div class="spkrow">' + spkBtn(phraseTh(item), false, "聽讀音", gPair(item)) +
    spkBtn(phraseTh(item), true, null, gPair(item)) +
    (item.favKind ? favBtn(item.favKind, item.favKey) : "") + "</div>" +
    (entry ? '<p class="note">出處：' + esc(mbSourceText(entry)) + "・錯過 " + entry.wrong +
      " 次・" + esc(mbScheduleText(entry)) + "</p>" : "") +
    "</article>";
}

/* ---------- 到期錯題溫習（今日溫習最頂） ---------- */
var mbReview = null; /* { queue, total, done, skipped, cur } */
function mbStartReview() {
  var keys = mbDueKeys();
  var resolvable = keys.filter(function (k) { return !!mbEntryOf(k); });
  mbReview = {
    queue: resolvable.slice(), total: resolvable.length, done: 0,
    skipped: keys.length - resolvable.length, cur: null
  };
  mbNextQuestion();
}
function mbMakeOptions(item) {
  if (item.kind === "price") {
    return gameShuffle([item.value].concat(priceDistractors(item.value, 3))
      .map(function (v) {
        var p = thaiPrice(v);
        return { id: p.key, th: p.th, rom: p.rom, right: v === item.value };
      }));
  }
  if (item.kind === "quiz") {
    return item.options.map(function (o, i) {
      return { id: "q" + i, th: o.th, rom: o.rom, zh: o.zh, right: i === item.answerIndex };
    });
  }
  var opts = [{ id: item.key, th: item.th, rom: item.rom, th_m: item.th_m, rom_m: item.rom_m, right: true }];
  var usedRom = {}, usedTh = {};
  usedRom[normalizeRom(item.rom)] = 1;
  usedTh[item.th] = 1;
  var pool;
  if (item.kind === "word") {
    pool = (gamePool || []).filter(function (it) {
      return it.key !== item.key && it.core !== item.core;
    }).map(function (it) { return { id: it.key, th: it.th, rom: it.rom }; });
  } else {
    pool = (exercisePool || []).map(function (it) {
      return { id: it.progressKey, th: it.answer.th, rom: it.answer.rom,
        th_m: it.answer.th_m, rom_m: it.answer.rom_m };
    });
  }
  gameShuffle(pool).forEach(function (o) {
    if (opts.length >= 4) return;
    if (usedRom[normalizeRom(o.rom)] || usedTh[o.th]) return;
    usedRom[normalizeRom(o.rom)] = 1;
    usedTh[o.th] = 1;
    o.right = false;
    opts.push(o);
  });
  return gameShuffle(opts);
}
function mbNextQuestion() {
  if (!mbReview || !mbReview.queue.length) {
    if (mbReview) mbReview.cur = null;
    mbRenderReview();
    return;
  }
  var key = mbReview.queue[0];
  var item = mbEntryOf(key);
  mbReview.cur = {
    key: key, item: item, options: mbMakeOptions(item),
    picked: null, result: null, counted: false, redoAttempt: false
  };
  mbRenderReview();
}
function mbRenderReview() {
  var box = document.getElementById("mbReviewBox");
  if (!box || !mbReview) return;
  var c = Store.mistakeCounts();
  if (!mbReview.total) {
    box.innerHTML = '<div class="card flat"><div class="zh">到期錯題</div>' +
      '<p class="note">' + (c.total
        ? "今日冇到期錯題。錯題本有 " + c.upcoming + " 項未到期、" + c.grad + " 項已畢業，到期嗰日會喺呢度出。"
        : "錯題本係空嘅。練習答錯或者撳「顯示答案」，嗰項會入錯題本，隔 1、3、7、14 日再出俾你溫。") +
      (mbReview.skipped ? "另有 " + mbReview.skipped + " 項內容已經更新、顯示唔到，去錯題本可以移除。" : "") +
      '</p><div class="spkrow"><a class="spk plain" href="#/practice/mistakes" style="text-decoration:none">睇錯題本</a></div></div>';
    return;
  }
  var pct = Math.round(mbReview.done / mbReview.total * 100);
  var html = '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">到期錯題 <b>' + mbReview.done + " / " + mbReview.total + "</b> 題</span>" +
    '<span class="exround-sub">' + (mbReview.cur ? "答啱升級，答錯聽日再溫" : "★ 今日到期錯題溫晒！") + "</span></div></div>" +
    '<div class="exbar' + (mbReview.cur ? "" : " full") + '" role="progressbar" aria-label="到期錯題溫習進度" aria-valuemin="0" aria-valuemax="' +
    mbReview.total + '" aria-valuenow="' + mbReview.done + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">錯題本：到期 ' + c.due + " 項・未到期 " + c.upcoming + " 項・已畢業 " + c.grad + " 項" +
    (mbReview.skipped ? "・" + mbReview.skipped + " 項內容已更新顯示唔到" : "") + "</div></div></div>";
  if (!mbReview.cur) {
    html += '<div class="card flat"><div class="zh">今日到期錯題溫晒！</div>' +
      '<p class="note">答啱嘅已經排咗下次到期日，答錯嘅聽日會再出。下面係今日嘅 10 句新句。</p></div>';
    box.innerHTML = html;
    return;
  }
  var cur = mbReview.cur, item = cur.item;
  var prompt = item.kind === "quiz" ? item.questionZh
    : item.kind === "price" ? "「" + item.zh + "」嘅拼音係邊個？"
    : item.kind === "word" ? "「" + (item.zh && item.zh.length <= 10 ? item.zh : item.core) + "」嘅拼音係邊個？"
    : gText("", item.zh, item.zh_m);
  var promptHtml = item.kind === "sentence"
    ? '<div class="zh" style="margin:4px 0 8px">' + prompt + "</div>" +
      '<p class="note" style="margin:0 0 8px">揀返啱嘅泰文句子（拼音）：</p>'
    : '<div class="zh" style="margin:4px 0 8px">' + esc(prompt) + "</div>";
  var optsHtml = cur.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (cur.result) {
      if (o.right) cls += " right";
      else if (cur.picked === o.id) cls += " wrong";
    }
    var label = (Prefs.showThai ? gText("th", o.th, o.th_m) + " " : "") +
      gText("romline rom", o.rom, o.rom_m) +
      (cur.result && item.kind === "quiz" ? '<div class="small dim">' + esc(o.zh || "") + "</div>" : "");
    return '<button class="' + cls + '" data-mb-opt="' + esc(o.id) + '"' +
      (cur.result ? " disabled" : "") + ">" + label + "</button>";
  }).join("");
  var resultHtml = "";
  if (cur.result) {
    var entry = (Store.data().mb || {})[cur.key];
    var msg = cur.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢項當未識，聽日會再出。"
      : cur.result === "right"
        ? (cur.redoAttempt ? "重做答啱！排程照第一次作答計，唔會重複升級。"
          : entry && entry.grad ? "啱晒，呢項畢業啦，唔會再到期！"
          : "啱晒！下次 " + (entry ? entry.due : "") + " 再溫。")
        : "未啱，睇下正解，呢項聽日會再出俾你溫。";
    resultHtml = '<p style="font-weight:700;color:' +
      (cur.result === "right" ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" + mbTeachCardHtml(item, entry);
  }
  html += '<article class="card gcard"><div class="xs dim" style="font-weight:700">' +
    esc(item.label || "錯題") + "・到期錯題第 " + (mbReview.done + 1) + " 題</div>" +
    promptHtml + optsHtml + resultHtml +
    '<div class="spkrow">' +
    (cur.result
      ? '<button class="spk speak" data-mb-next>' + (mbReview.queue.length > 1 ? "下一題" : "完成") + "</button>" +
        '<button class="spk plain" data-mb-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-mb-reveal>顯示答案</button>' +
        '<button class="spk plain" data-mb-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-mb-skip>↻ 換一題</button>') +
    "</div></article>";
  box.innerHTML = html;
}
function mbAnswer(right, revealed) {
  var cur = mbReview && mbReview.cur;
  if (!cur) return;
  if (cur.counted) {
    /* 重做：淨係顯示今次啱唔啱，排程照第一次，唔重複計 */
    cur.result = revealed ? "revealed" : right ? "right" : "wrong";
    mbRenderReview();
    return;
  }
  cur.counted = true;
  cur.result = revealed ? "revealed" : right ? "right" : "wrong";
  if (!Store.recordMistake(cur.key, "review", right && !revealed)) {
    toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  }
  mbRenderReview();
}

/* ---------- 錯題本頁 ---------- */
var mbListState = { confirmRemove: null, confirmClear: false };
function renderMistakesPage() {
  mbListState = { confirmRemove: null, confirmClear: false };
  viewEl().innerHTML = '<h2 class="page">錯題本</h2>' +
    '<p class="lead">全部練習答錯或者撳「顯示答案」嘅詞同句都喺呢度，同一項只記一次。排程：答錯聽日到期，到期答啱先升級（隔 1 → 3 → 7 → 14 日），14 日嗰次再答啱就畢業；未到期答啱唔升級，再答錯就重置聽日。</p>' +
    '<div id="mbListBox"><div class="skel"></div><p class="dim small" style="text-align:center">載入緊錯題…</p></div>';
  loadMistakeIndex().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "mistakes") return;
    mbRenderList();
  }).catch(function (e) {
    var box = document.getElementById("mbListBox");
    if (box && parseHash().tail === "mistakes") {
      box.innerHTML = '<div class="errbox">錯題本載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function mbListCardHtml(key, entry) {
  var item = mbEntryOf(key);
  var armed = mbListState.confirmRemove === key;
  var removeHtml = armed
    ? '<span class="ex-reset-actions">' +
      '<button class="spk plain ex-reset ex-reset-cancel" data-mb-remove-cancel aria-label="取消移除呢項錯題">取消</button>' +
      '<button class="spk plain ex-reset armed" data-mb-remove-confirm="' + esc(key) + '" aria-label="確認移除呢項錯題">確認移除</button></span>'
    : '<button class="spk plain" data-mb-remove="' + esc(key) + '" aria-pressed="false">移除</button>';
  if (!item) {
    return '<article class="card gcard"><div class="zh">內容已經更新，呢項顯示唔到</div>' +
      '<p class="note">出處：' + esc(mbSourceText(entry)) + "・" + esc(mbScheduleText(entry)) +
      "。記錄冇自動刪走，你可以自己移除。</p>" +
      '<div class="spkrow">' + removeHtml + "</div></article>";
  }
  return '<article class="card gcard">' +
    '<div class="xs dim" style="font-weight:700">' + esc(item.label || "錯題") + "</div>" +
    '<div class="zh">' + gText("", item.zh, item.zh_m) + "</div>" +
    gThHtml(item) + gRomHtml(item) +
    '<p class="note">出處：' + esc(mbSourceText(entry)) + "・錯過 " + entry.wrong + " 次・答啱 " +
    entry.right + " 次・" + esc(mbScheduleText(entry)) + "</p>" +
    '<div class="spkrow">' + spkBtn(phraseTh(item), false, "聽讀音", gPair(item)) +
    spkBtn(phraseTh(item), true, null, gPair(item)) +
    (item.favKind ? favBtn(item.favKind, item.favKey) : "") + removeHtml + "</div></article>";
}
function mbRenderList() {
  var box = document.getElementById("mbListBox");
  if (!box) return;
  var mb = Store.data().mb || {};
  var today = Store.mbToday(0);
  var groups = [
    { title: "到期（今日要溫）", keys: [] },
    { title: "未到期", keys: [] },
    { title: "已畢業", keys: [] }
  ];
  Object.keys(mb).forEach(function (k) {
    var e = mb[k];
    if (e.grad) groups[2].keys.push(k);
    else if (e.due && e.due <= today) groups[0].keys.push(k);
    else groups[1].keys.push(k);
  });
  groups.forEach(function (g) {
    g.keys.sort(function (a, b) {
      var ea = mb[a], eb = mb[b];
      if ((ea.due || "") !== (eb.due || "")) return (ea.due || "") < (eb.due || "") ? -1 : 1;
      return (eb.wrong || 0) - (ea.wrong || 0);
    });
  });
  var c = Store.mistakeCounts();
  var html = '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">到期 <b>' + c.due + "</b> 項</span>" +
    '<span class="exround-sub">未到期 ' + c.upcoming + " 項・已畢業 " + c.grad + " 項</span></div>" +
    (c.total
      ? (mbListState.confirmClear
        ? '<span class="ex-reset-actions"><button class="spk plain ex-reset ex-reset-cancel" data-mb-clear-cancel aria-label="取消清空錯題本">取消</button>' +
          '<button class="spk plain ex-reset armed" data-mb-clear-confirm aria-label="確認清空錯題本">確認清空</button></span>'
        : '<button class="spk plain ex-reset" data-mb-clear aria-pressed="false">清空錯題本</button>')
      : "") +
    "</div></div></div>";
  if (!c.total) {
    html += '<div class="card flat"><div class="zh">未有錯題</div>' +
      '<p class="note">去練習答錯一題，或者撳「顯示答案」，嗰項就會入嚟呢度，隔日再出俾你溫。</p>' +
      '<div class="spkrow"><a class="spk speak" href="#/practice" style="text-decoration:none">去練習</a></div></div>';
  } else {
    if (c.due) {
      html += '<div class="spkrow" style="margin:0 0 10px"><a class="spk speak" href="#/practice/review" style="text-decoration:none">去今日溫習溫到期錯題（' + c.due + ' 項）</a></div>';
    }
    groups.forEach(function (g) {
      if (!g.keys.length) return;
      html += '<h3 class="sec">' + esc(g.title) + "（" + g.keys.length + "）</h3>" +
        g.keys.map(function (k) { return mbListCardHtml(k, mb[k]); }).join("");
    });
  }
  box.innerHTML = html;
}
/* 錯題本／到期溫習／今日溫習「唔識」掣共用 click handler，
   開頁即綁（同 practiceClick 一樣，唔等入頁先綁）。 */
function mistakeClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice") return;
  /* 今日溫習句子卡下面「唔識，入錯題本」 */
  var unknown = ev.target.closest("[data-mb-unknown]");
  if (unknown) {
    var ukey = unknown.getAttribute("data-mb-unknown");
    var savedU = Store.recordMistake(ukey, "review", false);
    unknown.disabled = true;
    unknown.textContent = "已入錯題本，聽日再溫";
    toast(savedU
      ? { type: "info", title: "已入錯題本", detail: "呢句聽日會喺今日溫習到期錯題再出俾你溫。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次記錄閂咗會唔見。" });
    return;
  }
  if (route.tail === "review" && mbReview && mbReview.cur) {
    var cur = mbReview.cur;
    var opt = ev.target.closest("[data-mb-opt]");
    if (opt && !cur.result) {
      cur.picked = opt.getAttribute("data-mb-opt");
      var pickedOpt = cur.options.filter(function (o) { return o.id === cur.picked; })[0];
      mbAnswer(!!(pickedOpt && pickedOpt.right), false);
      return;
    }
    if (ev.target.closest("[data-mb-reveal]")) { mbAnswer(false, true); return; }
    if (ev.target.closest("[data-mb-redo]")) {
      cur.picked = null;
      cur.result = null;
      cur.redoAttempt = !!cur.counted;
      cur.options = gameShuffle(cur.options);
      mbRenderReview();
      return;
    }
    if (ev.target.closest("[data-mb-skip]")) {
      if (mbReview.queue.length <= 1) {
        toast({ type: "info", title: "得返呢一題到期", detail: "唔識可以撳「顯示答案」，聽日會再出。" });
        return;
      }
      mbReview.queue.push(mbReview.queue.shift());
      toast({ type: "info", title: "換咗一題", detail: "唔計分，呢題排返去最後。" });
      mbNextQuestion();
      return;
    }
    if (ev.target.closest("[data-mb-next]")) {
      mbReview.queue.shift();
      mbReview.done += 1;
      mbNextQuestion();
      return;
    }
    return;
  }
  if (route.tail !== "mistakes") return;
  var removeBtn = ev.target.closest("[data-mb-remove]");
  if (removeBtn) {
    mbListState.confirmRemove = removeBtn.getAttribute("data-mb-remove");
    mbListState.confirmClear = false;
    toast({ type: "warning", title: "確認移除？", detail: "移除之後呢項唔會再到期溫習，收藏同其他進度唔郁。撳「確認移除」先刪，撳「取消」唔刪。" });
    mbRenderList();
    if (!ev.detail) { var cb = document.querySelector("[data-mb-remove-cancel]"); if (cb) cb.focus(); }
    return;
  }
  if (ev.target.closest("[data-mb-remove-cancel]")) {
    mbListState.confirmRemove = null;
    toast({ type: "info", title: "已取消移除", detail: "錯題本冇郁。" });
    mbRenderList();
    if (!ev.detail) { var rb = document.querySelector("[data-mb-remove]"); if (rb) rb.focus(); }
    return;
  }
  var confirmRemove = ev.target.closest("[data-mb-remove-confirm]");
  if (confirmRemove) {
    var rkey = confirmRemove.getAttribute("data-mb-remove-confirm");
    mbListState.confirmRemove = null;
    var savedR = Store.removeMistake(rkey);
    toast(savedR
      ? { type: "error", title: "已移除錯題", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次移除閂咗會唔見。" });
    mbRenderList();
    return;
  }
  if (ev.target.closest("[data-mb-clear]")) {
    mbListState.confirmClear = true;
    mbListState.confirmRemove = null;
    toast({ type: "warning", title: "確認清空錯題本？", detail: "全部錯題同排程會清走，收藏、學咗同各練習成績唔郁。撳「確認清空」先清，撳「取消」唔清。" });
    mbRenderList();
    if (!ev.detail) { var cc = document.querySelector("[data-mb-clear-cancel]"); if (cc) cc.focus(); }
    return;
  }
  if (ev.target.closest("[data-mb-clear-cancel]")) {
    mbListState.confirmClear = false;
    toast({ type: "info", title: "已取消清空", detail: "錯題本冇郁。" });
    mbRenderList();
    if (!ev.detail) { var cl = document.querySelector("[data-mb-clear]"); if (cl) cl.focus(); }
    return;
  }
  if (ev.target.closest("[data-mb-clear-confirm]")) {
    mbListState.confirmClear = false;
    var savedC = Store.clearMistakes();
    toast(savedC
      ? { type: "error", title: "錯題本已清空", detail: "收藏、學咗同各練習成績冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清空閂咗會唔見。" });
    mbRenderList();
  }
}
viewEl().addEventListener("click", mistakeClick);
