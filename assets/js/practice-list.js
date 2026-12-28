/* ================================================================
   assets/js/practice-list.js — 練習列表（十四張卡）同造句練習獨立頁入口。
   今日溫習畫面喺 favourites.js、詞彙測驗畫面喺 extras.js，
   路由統一經 app.js 入 #/practice/review 同 #/practice/quiz；
   列表卡嘅進度摘要同重置兩步確認掣（resetButtonsHtml）都喺呢度。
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
   練習列表：由易到難排（2026-12-28 用戶批准次序）
   今日溫習 → 錯題本 → 每日小挑戰 → 認詞配對 → 聽音揀意思 → 聲調辨音 → 數字價錢
   → 詞彙測驗 → 填空功能詞 → 造句練習 → 情景對話 → 點餐模擬 → 跟讀錄音
   → 聽寫拼音（跟讀要開口讀成句，難過點餐揀選項；聽寫要聽音辨拼音
   最難，排最尾）。
   列表淨係十四張卡（每張帶進度摘要），
   唔預載任何遊戲／題池；撳邊張先入邊頁載邊樣，唔影響
   其他嘢：#/practice/review、/mistakes、/daily、/match、/listen、/tone、/price、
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
  if (focus === "tone") { renderTonePage(); return; }
  if (focus === "scenario") { renderScenarioGamePage(); return; }
  if (focus === "order") { renderOrderPage(); return; }
  if (focus === "shadow") { renderShadowPage(); return; }
  if (QG_DEFS[focus]) { renderQgPage(focus); return; }
  if (gameDef(focus)) { renderGamePage(focus); return; }
  if (focus === "exercises") { renderExercisePage(); return; }
  if (focus === "mistakes") { renderMistakesPage(); return; }
  /* 列表頁：淨係十四張卡，唔載任何題池／遊戲資料（錯題數字
     直接讀進度，唔使載內容）；未知 tail 都落返列表，
     唔好誤載某個遊戲。次序跟學習先後：今日溫習（到期錯題
     喺嗰度溫）→ 錯題本 → 遊戲／測驗／造句由易到難。 */
  var dueN = Store.mistakeCounts().due;
  var srsDueN = Store.srsCounts().due;
  var capStatus = Store.reviewCapStatus();
  viewEl().innerHTML = '<h2 class="page">練習</h2>' +
    '<p class="lead">由易到難揀一項嚟練，撳入去先開始嗰項。全部冇計時、唔扣分；答錯會入錯題本，學咗嘅詞入詞彙溫習池，隔 1、3、7、14 日再出俾你溫，答啱先升級。</p>' +
    '<div class="grid2">' +
      navCard("#/practice/review", "今日溫習", "先溫到期錯題同詞彙，再每日抽 10 句未學／未熟嘅句子" +
        "・今日到期 " + (dueN + srsDueN) + " 項（錯題 " + dueN + "・詞彙 " + srsDueN +
        "），溫習上限每日 " + capStatus.cap + " 題" +
        (capStatus.doneToday ? "，今日已溫 " + capStatus.doneToday + " 題" : "") +
        reviewProgressText(meta)) +
      navCard("#/practice/mistakes", "錯題本", "全部練習答錯嘅詞同句集中一處，按到期日排" + mistakeProgressText()) +
      navCard("#/practice/daily", "每日小挑戰", "今日 10 題混合練習，由易到難" + dailyProgressText()) +
      navCard("#/practice/match", "認詞配對", GAME_DEFS[0].desc + gameProgressText("match")) +
      navCard("#/practice/listen", "聽音揀意思", GAME_DEFS[1].desc + gameProgressText("listen")) +
      navCard("#/practice/tone", "聲調辨音", "同一個音聲調唔同意思就唔同，先聽熟一對再分辨" + gameProgressText("tone")) +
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

