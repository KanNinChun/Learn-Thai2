/* ================================================================
   assets/js/store.js — 開站守衛、小工具、全域設定 Prefs、學習進度 Store、進度 key 同 toast。
     第一個載入：其他檔案全部靠呢度嘅 $／esc／Prefs／Store。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";
/* ================================================================
   泰文學習網站（靜態版）— 資料得一個來源：assets/data/*.json，
   開頁嗰陣用 fetch 載入（改內容淨係改嗰邊就得）。全部相對路徑，
   唔使任何伺服器：成個資料夾可以直接 deploy 上 Cloudflare Pages
   等靜態主機。
   朗讀全部用裝置本身嘅泰文語音（speechSynthesis）即場讀：逐句、
   逐詞、分類慢速跟讀同自然對話都係，冇任何預錄 MP3、唔經任何
   伺服器或線上串流；裝置冇泰文語音就提示加裝，唔會出聲。
   學習進度（學咗／收藏／繼續學習／測驗成績）存喺瀏覽器 localStorage。
   ================================================================ */

/* ---------- boot guard：起唔到嗰陣顯示重載掣，唔好成版黑 ---------- */
var __booted = false;
function showBootError() {
  setTimeout(function () {
    var v = document.getElementById("view");
    if (!v) return;
    /* 開站後淨係畫面空白或者仲停喺載入骨架先換友善畫面；
       正常用緊嗰陣嘅小錯誤唔好成頁冚走。 */
    var stuck = !v.innerHTML || v.querySelector(".skel");
    if (!__booted || stuck) {
      setHtml(v, loadFailHtml("網站載入唔到，可能係網絡問題。"));
    }
  }, 300);
}
window.addEventListener("error", showBootError);
window.addEventListener("unhandledrejection", showBootError);

/* ---------- 小工具 ---------- */
/** @param {*} s @returns {string} HTML escape 後嘅文字 */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
/* 全站 HTML 寫入統一經呢度：所有動態文字入 HTML 前必須 esc()，
   資料係同源 assets/data/*.json，備份匯入經 validate/sane 清洗，
   用戶輸入（搜尋字、產生器名字）顯示前 esc() 或 textContent。 */
/** 全站 HTML 寫入入口。@param {Element} el @param {string} html 已 esc() 動態文字嘅 HTML */
function setHtml(el, html) {
  /* 誤報抑制：動態文字入 HTML 前已 esc()，資料係同源 JSON，
     備份匯入經清洗；抑制指令要獨立一行、正確 query id。 */
  // codeql[js/xss]
  el.innerHTML = html;
}
function $(sel, el) { return (el || document).querySelector(sel); }
function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }

var ICON_SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.6 5.4a9 9 0 0 1 0 13.2"/></svg>';
var ICON_SLOW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><circle cx="17" cy="17" r="3.2"/><path d="M17 15.4V17l1.2 1"/></svg>';
var ICON_CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';

/* ---------- 全域設定常數（集中一處，改值只改呢度） ----------
   重複出現／會調整／跨檔案共用嘅設定先入呢度；一次性、
   就地易明嘅數字唔抽。呼叫處用常數名，唔散寫數字。 */
var DEFAULT_SPEED = 0.75;              /* 朗讀速度預設（用戶可改） */
var SPEAK_RATE = { slow: 0.6, sentence: 0.85, shortWord: 1.0,
                   sequence: 0.95, min: 0.5, max: 1.1 }; /* 朗讀基速同上下限 */
var SEQ_PAUSE_MS = { slow: 900, normal: 450 }; /* 成段朗讀行與行之間停頓 */
var GAME_ROUND_SIZE = 10;              /* 練習每輪題數（全站共用，造句/每日挑戰跟呢個） */
var MATCH_BOARD_SIZE = 5;              /* 認詞配對每板對數 */
var GAME_OPTION_COUNT = 4;             /* 挑戰模式選項數 */
var TODAY_SENTENCE_COUNT = 10;         /* 今日溫習每日新句數（同每輪題數係兩回事） */
var LABEL_ZH_MAX = 10;                 /* 標籤用中文意思嘅長度上限，長過用核心意思 */
var WAIT_TIMEOUT_MS = 2500;            /* 等裝置語音清單／等進度遷移嘅共用等待上限 */
var DAILY_WEAK_QUOTA = 4;              /* 每日挑戰弱項題最多佔幾題 */
var SCEN_RECENT_KEY = "thai-scen-recent-v1"; /* 情景頁「最近睇過」id 清單 */
var SCEN_RECENT_MAX = 6;               /* 最近睇過最多記幾多個情景 */
var TAP_DEBOUNCE_MS = 300;             /* 同一張卡連撳防重複朗讀間隔 */
var TOAST_LEN = { short: 24, mid: 60 }; /* toast 按文字長度揀顯示時間嘅界線 */
/* 遊戲 id 係進度 schema（gm 欄位名、備份白名單）：只准加、唔准改名唔准刪，
   改名等於用戶嗰個遊戲成績變無主。唯一來源喺呢度，唔好再抄清單。 */
var GAME_IDS = ["match", "listen", "tone", "dict", "scenario", "fill", "price", "order", "daily", "shadow"];
/* 錯題本出處：review/quiz/exercises 加全部遊戲，次序係顯示次序唔好調 */
var MB_SOURCES = ["review", "match", "listen", "tone", "quiz", "exercises", "dict", "scenario", "fill", "price", "order", "daily", "shadow"];

/* 共用小工具：錯誤記錄、載入失敗畫面、常用 toast（全站一份，唔複製貼上） */
function logError(e) { if (window.console && console.error) console.error(e); }
function loadFailHtml(msg) {
  return '<div class="errbox" role="alert">' + esc(msg) +
    '<br><br><button class="btn" onclick="location.reload()">重新載入</button> ' +
    '<a class="btn ghost" href="#/">返回主頁</a></div>';
}
function toastSaveFail() {
  toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
}
/* 進度條填色 style：用 transform scaleX 唔用 width，
   郁嗰陣唔觸發 reflow（audit 版面動畫零容忍守衛）。
   pct 夾返 0–100，壞值當 0，唔好條 bar 爆出軌道。 */
function exbarStyle(pct) {
  var n = Number(pct);
  if (!isFinite(n)) n = 0;
  n = Math.max(0, Math.min(100, n));
  return "transform:scaleX(" + (n / 100) + ")";
}
function toastRoundDone() {
  toast({ type: "success", title: "完成一輪 " + GAME_ROUND_SIZE + " 題！", detail: "撳「睇成績」睇下今輪點。" });
}

/* ---------- 全域設定（存 localStorage，見下面 Store） ---------- */
var Prefs = { gender: "f", showThai: true, speed: DEFAULT_SPEED };

/* ================================================================
   學習進度 Store（全部存瀏覽器 localStorage，唔經任何伺服器）：
   - lp 學咗嘅句子、lw 學咗嘅詞語、fp 收藏句子、fw 收藏詞語
   - fx 其他收藏（情景問答、對話句、文法、俚語、歌曲、附錄、
     測驗題、造句練習、逐詞拆解詞）：key 帶類型前綴，見下面
     各 *Key 函數同「逐詞拆解收藏」一段
   - last 上次睇到邊頁（主頁「繼續學習」用）、quiz 測驗成績記錄
   【進度 key 規則・維護必讀】key 係資料入面嘅「穩定 ID」，唔係位置、
   唔係內容：句子 key = "ph:" + 條目 id（例如 ph:p-0001），詞語 key =
   "wd:" + 條目 id（例如 wd:w-0001），見下面 phraseKey／wordKey。
   每條句子／詞語／情景答案喺 assets/data 入面都有一個永久唔變嘅
   id（p-／w-／a- 加號碼），由 tools/assign-ids.js 自動派發，唔好
   人手改、唔好重用已刪條目嘅 id。因為 key 只認 id，改泰文、改
   中文翻譯、改拼音、刪其他條目、調位、搬分類，進度全部唔郁；
   淨係刪走嗰條本身，佢嘅進度先會變成無主記錄俾遷移靜靜清走。
   舊格式會自動遷移（migrateProgress()，見第二段 script）：v1 係
   位置序號 key（"p:分類id:序號" 等），v2 係內容 hash key
   （"ph:" + hash(泰文＋中文)）；開站嗰陣兩種都會按現行資料對返
   條目 id 轉做 v3，轉唔到（條目已刪）就靜靜忽略。data.v 係進度
   結構版本號，而家係 3。日後喺 assets/data 加詞、刪詞、調位都
   唔會整爛用戶進度，絕對唔使叫用戶清 localStorage。
   localStorage 用唔到（被瀏覽器封鎖等）嗰陣，自動退返做今次開啟
   期間有效，唔會出錯、唔會拖死成頁。讀到損壞／唔識嘅資料一律
   忽略兼回復預設，唔會成頁死。
   ================================================================ */
var Store = (function () {
  var PKEY = "thai-progress-v1", SKEY = "thai-prefs-v1";
  var PROGRESS_VERSION = 3;
  var freshQuiz = function () { return { best: 0, total: 0, lastScore: null, lastDate: "", runs: 0 }; };
  /* 造句練習成績（2026-12-28 動態出題後加）：done 係檢查過答案
     嘅題數、correct 係最終砌啱嘅題數、seen 係練過邊啲題
     （key 係出處條目穩定 id，例句加 :example 後綴）。
     同 fx 一樣係後加欄位：舊記錄冇就當零，唔使遷移、唔升版本。 */
  var freshExercise = function () { return { done: 0, correct: 0, seen: {} }; };
  /* 學習遊戲成績（2026-12-28 加認詞配對／聽音揀意思／聽寫拼音）：
     每個遊戲一份 done（答完題數）／correct（答啱題數）／
     seen（練過邊啲詞，key 係詞語穩定 id wd:w-#### 或者
     功能詞 gf:f-####）／wrong（答錯未溫返嘅詞，答啱就清走，
     下次開遊戲優先再出）。同 ex 一樣係後加欄位 gm：舊記錄
     冇就當零，唔使遷移、唔升版本；備份驗證同合併跟住行。 */
  var freshGame = function () { return { done: 0, correct: 0, seen: {}, wrong: {} }; };
  /* 每日小挑戰（2026-12-28 加）：gm.daily 除咗同其他遊戲一樣
     嘅 done／correct／seen／wrong，仲有 days（完成過邊啲日子，
     key 係本地日期 YYYY-MM-DD）、streak（連續完成日數）、
     best（最長連續）、last（最近完成日）同 today（今日做到
     第幾題，俾中途離開返嚟接住做、唔重複計分）。
     today.weak（2026-12-29 加，弱項加重）：今日第一次開
     每日小挑戰嗰陣，由錯題本計出嚟嘅弱項分類快照
     { cats: [[分類名, 路由, 錯次數, 項數], …] }，鎖定之後
     今日成日用返同一份出題——唔可以直接讀即時錯題本，
     唔係答錯一題、reload 就變題，今日已答題號會對唔返。
     weak=null 即係未鎖定；cats=[] 即係鎖定咗但冇弱項
     （或者升級當日已經答咗幾題，為咗唔變題鎖空）。
     後加欄位：舊記錄冇就當零，唔使遷移、唔升版本。 */
  var freshDaily = function () {
    var g = freshGame();
    g.days = {}; g.streak = 0; g.best = 0; g.last = "";
    g.today = { date: "", answered: {}, correct: 0, weak: null };
    return g;
  };
  /* 弱項快照防呆：形狀唔啱就當未鎖定，唔好成份進度唔要。
     分類最多 5 個（出題只用頭幾個，唔好俾壞資料塞爆）。 */
  function saneDailyWeak(x) {
    if (!x || typeof x !== "object" || !Array.isArray(x.cats)) return null;
    var cats = [];
    x.cats.slice(0, 5).forEach(function (c) {
      if (!Array.isArray(c) || typeof c[0] !== "string" || !c[0] ||
          c[0].length > 60 || typeof c[1] !== "string" ||
          c[1].indexOf("#/") !== 0 || c[1].length > 80) return;
      var wrong = Math.floor(+c[2]), items = Math.floor(+c[3]);
      if (!isFinite(wrong) || wrong < 1 || wrong > 100000) return;
      if (!isFinite(items) || items < 1 || items > 100000) items = 1;
      cats.push([c[0], c[1], wrong, items]);
    });
    return { cats: cats };
  }
  var freshGames = function () { var o = {}; GAME_IDS.forEach(function (id) { o[id] = id === "daily" ? freshDaily() : freshGame(); }); return o; };
  /* 錯題本＋間隔重複（2026-12-28 加）：全部練習（今日溫習／
     認詞配對／聽音揀意思／詞彙測驗／造句練習／聽寫拼音）答錯
     或者撳「顯示答案」，嗰項就入錯題本；同一項喺唔同遊戲錯
     都係同一條記錄（key 係內容穩定 id，同收藏同一套，例句
     加 :example 後綴），出處記喺 src。排程簡單易明：答錯
     聽日到期（stage 0，隔 1 日）；到期嗰日答啱先升級，
     間隔 1 → 3 → 7 → 14 日，14 日嗰次再答啱就畢業（grad=1，
     唔再到期）；未到期就答啱唔升級（唔好同一日狂刷畢業）；
     任何時候再答錯，stage 歸零、聽日再到期。後加欄位 mb：
     舊記錄冇就由 gm 各遊戲 wrong 清單種子入嚟（今日到期），
     唔使遷移、唔升版本；備份驗證同合併跟住行。 */
  var MB_INTERVALS = [1, 3, 7, 14];
  var freshMistakes = function () { return {}; };
  /* 詞彙全量 SRS（2026-12-28 加）：學咗嘅詞全部入間隔重複，
     唔係淨係答錯嗰啲。入池訊號（精確定義，唔估）：
     (1) lw 標記學咗嘅詞（wd:）；(2) 遊戲入面答啱過嘅詞
     （gm seen 有、任何遊戲 wrong 都冇，wd:／gf:）。
     已學句子（lp）入面嘅拆解詞唔入池：標記一句學咗唔等於
     入面每隻功能詞都識，而且拆解詞冇穩定 id；嗰啲詞標記
     學咗或者遊戲答啱嗰陣自然入池，句子本身照舊經每日
     10 句同錯題本循環。
     【單一排程權威】同一隻詞同一時間淨係喺一個排程：
     錯題本 mb（答錯過，優先級最高）或者詞彙溫習 srs，
     唔會兩邊同時到期。recordMistake 係唯一入口：答錯
     即刻由 srs 搬去 mb（刪 srs 記錄、mb 重置聽日到期）；
     答啱喺邊個排程就跟邊個升級；唔喺任何排程嘅詞答啱
     就入 srs（聽日到期）。間隔同錯題本一樣 1 → 3 → 7 →
     14 日，14 日嗰次答啱畢業；未到期答啱唔升級。
     內容相同嘅重複條目（同泰文＋同意思、唔同 id）淨係用
     一個代表 key（同組最細嗰個）入池，唔會同一隻詞出
     兩次題。後加欄位 srs／srsSeeded／srsDay：舊記錄冇就
     當未種子，開站 ensureProgressReady 之後 seedSrs()
     一次過將現有已學詞分散種子（見 seedSrs），唔升版本。 */
  var SRS_CAP = 20; /* 今日溫習每日上限（錯題＋詞彙合計） */
  var SRS_SEED_SPREAD_DAYS = 14; /* 舊已學詞種子分散幾多日 */
  var SRS_KEY_RE = /^(wd:w-\d+|gf:f-\d+)$/;
  var freshSrs = function () { return {}; };
  var freshSrsDay = function () { return { date: "", done: 0 }; };
  function mbToday(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }
  var freshData = function () { return { v: PROGRESS_VERSION, lp: {}, lw: {}, fp: {}, fw: {}, fx: {}, last: null, quiz: freshQuiz(), ex: freshExercise(), gm: freshGames(), mb: freshMistakes(), srs: freshSrs(), srsSeeded: 0, srsDay: freshSrsDay() }; };
  var data = freshData();
  /* 防呆：逐個欄位驗證形狀，壞咗嗰個就回復預設，唔好成份資料唔要 */
  function saneMap(x) {
    if (!x || typeof x !== "object" || Object.prototype.toString.call(x) !== "[object Object]") return {};
    var out = {};
    for (var k in x) if (typeof k === "string" && x[k]) out[k] = 1;
    return out;
  }
  function saneQuiz(x) {
    var q = freshQuiz();
    if (x && typeof x === "object") {
      if (isFinite(+x.best)) q.best = +x.best;
      if (isFinite(+x.total)) q.total = +x.total;
      if (isFinite(+x.runs)) q.runs = +x.runs;
      if (x.lastScore === null || isFinite(+x.lastScore)) q.lastScore = x.lastScore === null ? null : +x.lastScore;
      if (typeof x.lastDate === "string") q.lastDate = x.lastDate;
    }
    return q;
  }
  function saneExercise(x) {
    var e = freshExercise();
    if (x && typeof x === "object") {
      if (isFinite(+x.done) && +x.done > 0) e.done = Math.floor(+x.done);
      if (isFinite(+x.correct) && +x.correct > 0) e.correct = Math.floor(+x.correct);
      if (e.correct > e.done) e.done = e.correct;
      e.seen = saneMap(x.seen);
    }
    return e;
  }
  function saneGame(x) {
    var g = freshGame();
    if (x && typeof x === "object") {
      if (isFinite(+x.done) && +x.done > 0) g.done = Math.floor(+x.done);
      if (isFinite(+x.correct) && +x.correct > 0) g.correct = Math.floor(+x.correct);
      if (g.correct > g.done) g.done = g.correct;
      g.seen = saneMap(x.seen);
      g.wrong = saneMap(x.wrong);
    }
    return g;
  }
  function saneDaily(x) {
    var g = freshDaily();
    var base = saneGame(x);
    g.done = base.done; g.correct = base.correct; g.seen = base.seen; g.wrong = base.wrong;
    if (x && typeof x === "object") {
      if (x.days && typeof x.days === "object") {
        Object.keys(x.days).forEach(function (d) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(d) && x.days[d]) g.days[d] = 1;
        });
      }
      if (isFinite(+x.streak) && +x.streak > 0) g.streak = Math.floor(+x.streak);
      if (isFinite(+x.best) && +x.best > 0) g.best = Math.floor(+x.best);
      if (g.best < g.streak) g.best = g.streak;
      if (typeof x.last === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.last)) g.last = x.last;
      if (x.today && typeof x.today === "object" &&
          typeof x.today.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.today.date)) {
        g.today.date = x.today.date;
        if (x.today.answered && typeof x.today.answered === "object") {
          Object.keys(x.today.answered).forEach(function (k) {
            var idx = Math.floor(+k);
            if (idx >= 0 && idx < 10 && String(idx) === k) {
              g.today.answered[k] = x.today.answered[k] ? 1 : 0;
            }
          });
        }
        g.today.correct = Object.keys(g.today.answered).filter(function (k) {
          return g.today.answered[k];
        }).length;
        g.today.weak = saneDailyWeak(x.today.weak);
      }
    }
    return g;
  }
  function saneGames(x) {
    var o = freshGames();
    if (x && typeof x === "object") GAME_IDS.forEach(function (id) {
      o[id] = id === "daily" ? saneDaily(x[id]) : saneGame(x[id]);
    });
    return o;
  }
  /* 日期加減（本地日期字串）：用 UTC 中午計，避開夏令時間
     令日子差一日。 */
  function dateAdd(dateStr, offsetDays) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
    if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
    d.setUTCDate(d.getUTCDate() + (offsetDays || 0));
    var mm = d.getUTCMonth() + 1, dd = d.getUTCDate();
    return d.getUTCFullYear() + "-" + (mm < 10 ? "0" : "") + mm + "-" + (dd < 10 ? "0" : "") + dd;
  }
  /* 由完成日子清單計連續日數：由最近完成日一路數返轉頭，
     斷咗就停。備份合併後用呢個重計，唔靠兩邊 streak 邊個大。 */
  function dailyStreakOf(days, last) {
    if (!last || !days[last]) return 0;
    var n = 0, cur = last;
    while (days[cur]) { n += 1; cur = dateAdd(cur, -1); }
    return n;
  }
  /* 錯題本防呆：逐條驗形狀，壞咗嗰條唔要，唔好成份唔要。
     key 格式喺備份驗證嗰度嚴查；呢度淨係保底唔俾怪形狀入嚟。 */
  function saneMistakeEntry(x) {
    if (!x || typeof x !== "object" || Object.prototype.toString.call(x) !== "[object Object]") return null;
    var stage = Math.floor(+x.stage);
    if (!isFinite(stage) || stage < 0) stage = 0;
    if (stage > MB_INTERVALS.length - 1) stage = MB_INTERVALS.length - 1;
    var src = {};
    if (x.src && typeof x.src === "object") {
      MB_SOURCES.forEach(function (s) { if (x.src[s]) src[s] = 1; });
    }
    return {
      stage: stage,
      due: (typeof x.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.due)) ? x.due : "",
      grad: x.grad ? 1 : 0,
      wrong: isFinite(+x.wrong) && +x.wrong > 0 ? Math.floor(+x.wrong) : 0,
      right: isFinite(+x.right) && +x.right > 0 ? Math.floor(+x.right) : 0,
      src: src,
      last: (typeof x.last === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.last)) ? x.last : ""
    };
  }
  function saneMistakes(x) {
    var out = {};
    if (x && typeof x === "object" && Object.prototype.toString.call(x) === "[object Object]") {
      Object.keys(x).forEach(function (k) {
        if (typeof k !== "string" || !k || k.length > 80) return;
        var e = saneMistakeEntry(x[k]);
        if (e) out[k] = e;
      });
    }
    return out;
  }
  /* 詞彙溫習防呆：同錯題本一樣逐條驗形狀，壞咗嗰條唔要。
     new=1 係入池之後未溫過（排隊嗰陣排喺到期舊詞之後）。 */
  function saneSrsEntry(x) {
    if (!x || typeof x !== "object" || Object.prototype.toString.call(x) !== "[object Object]") return null;
    var stage = Math.floor(+x.stage);
    if (!isFinite(stage) || stage < 0) stage = 0;
    if (stage > MB_INTERVALS.length - 1) stage = MB_INTERVALS.length - 1;
    return {
      stage: stage,
      due: (typeof x.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.due)) ? x.due : "",
      grad: x.grad ? 1 : 0,
      wrong: isFinite(+x.wrong) && +x.wrong > 0 ? Math.floor(+x.wrong) : 0,
      right: isFinite(+x.right) && +x.right > 0 ? Math.floor(+x.right) : 0,
      last: (typeof x.last === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.last)) ? x.last : "",
      isNew: x.isNew ? 1 : 0
    };
  }
  function saneSrs(x) {
    var out = {};
    if (x && typeof x === "object" && Object.prototype.toString.call(x) === "[object Object]") {
      Object.keys(x).forEach(function (k) {
        if (!SRS_KEY_RE.test(k)) return;
        var e = saneSrsEntry(x[k]);
        if (e) out[k] = e;
      });
    }
    return out;
  }
  function saneSrsDay(x) {
    var out = freshSrsDay();
    if (x && typeof x === "object" &&
        typeof x.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.date)) {
      out.date = x.date;
      if (isFinite(+x.done) && +x.done > 0) out.done = Math.floor(+x.done);
    }
    return out;
  }
  /* 舊記錄冇 mb：用 gm 三個遊戲嘅 wrong 清單做種子，
     今日到期俾用戶溫返，唔好舊錯題無聲消失。 */
  function seedMistakesFromGames(gm) {
    var out = {};
    GAME_IDS.forEach(function (id) {
      var wrong = (gm && gm[id] && gm[id].wrong) || {};
      Object.keys(wrong).forEach(function (k) {
        if (!out[k]) out[k] = { stage: 0, due: mbToday(0), grad: 0, wrong: 1, right: 0, src: {}, last: "" };
        out[k].src[id] = 1;
      });
    });
    return out;
  }
  try {
    var raw = window.localStorage.getItem(PKEY);
    if (raw) {
      var p = JSON.parse(raw);
      if (p && typeof p === "object") {
        data.lp = saneMap(p.lp); data.lw = saneMap(p.lw);
        data.fp = saneMap(p.fp); data.fw = saneMap(p.fw);
        data.fx = saneMap(p.fx); /* 舊記錄冇 fx 就係空，唔使遷移 */
        data.quiz = saneQuiz(p.quiz);
        data.ex = saneExercise(p.ex); /* 舊記錄冇 ex 就係零，唔使遷移 */
        data.gm = saneGames(p.gm); /* 舊記錄冇 gm 就係零，唔使遷移 */
        /* 舊記錄冇 mb：由 gm wrong 種子入嚟；有 mb（包括空
           物件，用戶清過錯題本）就照用，唔好種子返出嚟。 */
        data.mb = (p.mb === undefined) ? seedMistakesFromGames(data.gm) : saneMistakes(p.mb);
        /* 詞彙溫習後加欄：舊記錄冇 srs 就當空、未種子，
           ensureProgressReady 之後 seedSrs() 先種（要等
           重複條目對照登記好，先唔會同一隻詞入兩次池）。 */
        data.srs = saneSrs(p.srs);
        data.srsSeeded = p.srsSeeded ? 1 : 0;
        data.srsDay = saneSrsDay(p.srsDay);
        if (p.last && typeof p.last === "object" && typeof p.last.hash === "string") {
          data.last = { hash: p.last.hash, label: typeof p.last.label === "string" ? p.last.label : "" };
        }
        /* v 缺失／細過現行版本 = 舊格式，留返俾 migrateProgress 轉換，
           呢度唔好搶先改 v，唔係遷移會唔知有舊 key 要轉 */
        data.v = (typeof p.v === "number" && isFinite(p.v)) ? p.v : 1;
      }
    }
    var sraw = window.localStorage.getItem(SKEY);
    if (sraw) {
      var sp = JSON.parse(sraw);
      if (sp) {
        if (sp.gender === "m" || sp.gender === "f") Prefs.gender = sp.gender;
        if (typeof sp.showThai === "boolean") Prefs.showThai = sp.showThai;
        if (sp.speed) Prefs.speed = parseFloat(sp.speed) || Prefs.speed;
      }
    }
  } catch (e) { /* 讀唔到就用預設值 */ data = freshData(); }
  /* save 返 true／false：寫唔到（私密模式、瀏覽器封鎖網站資料、
     空間滿）唔可以靜靜扮成功——用戶撳完收藏以為存咗，閂咗再開
     唔見晒，係最傷信任嗰種。呼叫方（收藏／學咗掣）見到 false
     要即刻提示用戶。saveFailed 俾收藏頁顯示「今次開住先有效」。 */
  var saveFailed = false;
  /* 批次寫入（2026-12-28 效能實測）：開站登記收藏去重嗰陣，
     合併重複條目狀態可以連續 Store.set 幾十次，每次 save()
     都將成份進度 JSON.stringify 再寫 localStorage（實測種子
     200 收藏開站寫 58 次）。batchSave 包住成批同步改動，
     入面嘅 save() 淨係記低「要寫」，出返嚟先一次過寫——
     同步執行、中途冇其他 code 讀 localStorage，最終寫入
     內容同逐次寫完全一樣，saveFailed 都係反映最後一次寫。
     淨係包同步 loop，唔好包跨 await 嘅嘢。 */
  var saveDepth = 0, saveDirty = false;
  var saveFailToasted = false;
  function save() {
    if (saveDepth > 0) { saveDirty = true; return true; }
    try {
      window.localStorage.setItem(PKEY, JSON.stringify(data));
      saveFailed = false; saveFailToasted = false; return true;
    } catch (e) {
      /* 空間滿／瀏覽器封鎖：第一次失敗即刻出聲，之後唔重複轟炸；
         進度今次開住仲喺記憶體，唔會白屏。 */
      saveFailed = true;
      if (!saveFailToasted) { saveFailToasted = true; toastSaveFail(); }
      return false;
    }
  }
  function batchSave(fn) {
    saveDepth += 1;
    try { return fn(); }
    finally {
      saveDepth -= 1;
      if (saveDepth === 0 && saveDirty) { saveDirty = false; save(); }
    }
  }
  function savePrefs() {
    try { window.localStorage.setItem(SKEY, JSON.stringify(Prefs)); return true; }
    catch (e) { return false; }
  }
  function has(kind, key) { return !!(key && data[kind] && data[kind][key]); }
  function toggle(kind, key) {
    if (!key) return false;
    if (data[kind][key]) delete data[kind][key]; else data[kind][key] = 1;
    save();
    return !!data[kind][key];
  }
  /* 直接設定開／關（唔係切換）：內容相同嘅重複條目同步收藏狀態用 */
  function set(kind, key, on) {
    if (!key || !data[kind]) return false;
    var had = !!data[kind][key];
    if (on && !had) { data[kind][key] = 1; save(); return true; }
    if (!on && had) { delete data[kind][key]; save(); return true; }
    return false;
  }
  function count(kind, prefix) {
    var n = 0;
    for (var k in data[kind]) if (!prefix || k.indexOf(prefix) === 0) n++;
    return n;
  }
  function setLast(hash, label) { data.last = { hash: hash, label: label || "" }; save(); }
  function recordQuiz(score, total) {
    var q = data.quiz;
    q.runs += 1; q.lastScore = score; q.total = total;
    if (score > q.best) q.best = score;
    var d = new Date();
    q.lastDate = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
    save();
  }
  /* 造句練習記分：檢查答案嗰下記 done（同一題重砌再檢查
     唔重複計，呼叫方用旗控制），最終砌啱先記 correct。
     seen 用出處穩定 id，內容加刪調位都唔會認錯題。 */
  function recordExerciseDone(key) {
    if (!data.ex) data.ex = freshExercise();
    data.ex.done += 1;
    if (key) data.ex.seen[key] = 1;
    return save();
  }
  function recordExerciseCorrect() {
    if (!data.ex) data.ex = freshExercise();
    if (data.ex.correct < data.ex.done) data.ex.correct += 1;
    return save();
  }
  /* 造句練習進度清零（2026-12-28 用戶要求加 reset 掣）：
     淨係清 ex（done／correct／seen），學咗、收藏、測驗成績、
     繼續學習同設定全部唔郁。 */
  function resetExercise() {
    data.ex = freshExercise();
    return save();
  }
  /* ---------- 詞彙全量 SRS（排程規則見上面 SRS 註解） ---------- */
  /* 內容相同嘅重複條目兄弟 key（FAV_DUP 喺 render.js 登記，
     開站 ensureProgressReady 之後先齊；未登記嗰陣當冇兄弟，
     種子嗰陣唔會行到呢度未登記就種）。wd 詞跟 fw 組，
     gf 功能詞跟 fx 組。 */
  function srsSiblings(key) {
    if (typeof FAV_DUP === "undefined") return [];
    return FAV_DUP["fw:" + key] || FAV_DUP["fx:" + key] || [];
  }
  /* 代表 key：同組最細嗰個，同收藏計數 favCountOf 同一規則，
     令同一隻詞全站淨係一個排程身份。 */
  function srsCanonical(key) {
    var best = key;
    srsSiblings(key).forEach(function (k) { if (k < best) best = k; });
    return best;
  }
  /* 呢隻詞（連兄弟）喺 srs 入面用邊個 key 排緊程，冇就 null */
  function findSrsKey(key) {
    if (!data.srs) data.srs = freshSrs();
    if (data.srs[key]) return key;
    var sibs = srsSiblings(key);
    for (var i = 0; i < sibs.length; i++) if (data.srs[sibs[i]]) return sibs[i];
    return null;
  }
  function inMistakeBook(key) {
    if (!data.mb) data.mb = freshMistakes();
    if (data.mb[key]) return true;
    return srsSiblings(key).some(function (k) { return !!data.mb[k]; });
  }
  /* 確定性 hash（djb2）：種子分散同題型輪換用，同一隻詞
     永遠同一個數，唔靠 Math.random，refresh 唔會跳。 */
  function srsHash(key) {
    var h = 5381;
    for (var i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0;
    return h;
  }
  /* 入池一隻詞：已經喺 mb／srs（連兄弟）就唔重複入。
     dueOffset 日後到期；新入池 isNew=1，第一次作答先清。 */
  function enrollSrs(key, dueOffset) {
    if (!SRS_KEY_RE.test(key || "")) return false;
    if (!data.srs) data.srs = freshSrs();
    if (findSrsKey(key) || inMistakeBook(key)) return false;
    data.srs[srsCanonical(key)] = {
      stage: 0, due: mbToday(dueOffset), grad: 0,
      wrong: 0, right: 0, last: "", isNew: 1
    };
    return true;
  }
  /* 開站種子（淨係行一次，srsSeeded 旗記住）：將現有已學詞
     全部入池，但到期日按 id hash 分散喺未來 14 日，
     唔會第一日就幾百隻詞一齊到期塞爆今日溫習。
     之後新學嘅詞經標記學咗／遊戲答啱即時入池（聽日到期），
     唔使再種子；取消學咗移出池之後唔會俾種子加返。 */
  function seedSrs() {
    if (!data.srs) data.srs = freshSrs();
    if (!data.mb) data.mb = freshMistakes();
    /* 單一排程修復：萬一同一隻詞兩邊都有（舊備份合併、
       手改記錄），錯題本優先，srs 嗰邊刪走。 */
    var changed = false;
    Object.keys(data.srs).forEach(function (k) {
      if (inMistakeBook(k)) { delete data.srs[k]; changed = true; }
    });
    if (data.srsSeeded) { if (changed) save(); return changed; }
    var pool = {};
    Object.keys(data.lw || {}).forEach(function (k) {
      if (SRS_KEY_RE.test(k)) pool[srsCanonical(k)] = 1;
    });
    var wrongAnywhere = {};
    GAME_IDS.forEach(function (id) {
      var g = (data.gm && data.gm[id]) || {};
      Object.keys(g.wrong || {}).forEach(function (k) { wrongAnywhere[k] = 1; });
    });
    GAME_IDS.forEach(function (id) {
      var g = (data.gm && data.gm[id]) || {};
      Object.keys(g.seen || {}).forEach(function (k) {
        if (SRS_KEY_RE.test(k) && !wrongAnywhere[k]) pool[srsCanonical(k)] = 1;
      });
    });
    Object.keys(pool).forEach(function (k) {
      if (enrollSrs(k, srsHash(k) % SRS_SEED_SPREAD_DAYS)) changed = true;
    });
    data.srsSeeded = 1;
    save();
    return true;
  }
  /* 取消學咗：移出詞彙溫習池（連兄弟 key）。錯題本唔郁——
     答錯過嘅詞就算取消學咗都要溫返。 */
  function dropSrs(key) {
    if (!data.srs) data.srs = freshSrs();
    var changed = false;
    [key].concat(srsSiblings(key)).forEach(function (k) {
      if (data.srs[k]) { delete data.srs[k]; changed = true; }
    });
    if (changed) save();
    return changed;
  }
  /* 詞彙溫習統計：到期／未到期／已畢業，練習列表同溫習頁用 */
  function srsCounts() {
    var today = mbToday(0), due = 0, upcoming = 0, grad = 0;
    var srs = data.srs || {};
    Object.keys(srs).forEach(function (k) {
      var e = srs[k];
      if (e.grad) grad += 1;
      else if (e.due && e.due <= today) due += 1;
      else upcoming += 1;
    });
    return { due: due, upcoming: upcoming, grad: grad, total: due + upcoming + grad };
  }
  /* 到期詞彙排隊次序：溫過嘅舊詞先（逾期最耐排最前），
     新入池未溫過嘅排最後（同樣逾期耐嘅先）。錯題本到期
     喺成條隊更前（practice-mistakes 砌隊嗰陣排）。 */
  function srsDueKeys() {
    var today = mbToday(0);
    var srs = data.srs || {};
    return Object.keys(srs).filter(function (k) {
      var e = srs[k];
      return !e.grad && e.due && e.due <= today;
    }).sort(function (a, b) {
      var ea = srs[a], eb = srs[b];
      if (!!ea.isNew !== !!eb.isNew) return ea.isNew ? 1 : -1;
      if (ea.due !== eb.due) return ea.due < eb.due ? -1 : 1;
      return a < b ? -1 : 1;
    });
  }
  /* 今日溫習上限狀態：今日已溫幾多（srsDay 持久化，
     中途離開再入唔會重置上限）、仲可以溫幾多。 */
  function reviewCapStatus() {
    var today = mbToday(0);
    var done = (data.srsDay && data.srsDay.date === today) ? data.srsDay.done : 0;
    return { cap: SRS_CAP, doneToday: done, remaining: Math.max(0, SRS_CAP - done) };
  }
  function markReviewDone() {
    var today = mbToday(0);
    if (!data.srsDay || data.srsDay.date !== today) data.srsDay = { date: today, done: 0 };
    data.srsDay.done += 1;
    return save();
  }
  /* 記一次作答（全部練習共用，呼叫方負責「第一次作答先記」，
     重做唔好再叫，唔係會重複計）。呢度係錯題本＋詞彙溫習
     嘅單一排程入口（見上面 SRS 註解）：
     - 答錯／顯示答案：入錯題本或者重置排程，聽日到期；
       原本喺詞彙溫習池嘅詞即刻搬走（刪 srs 記錄），
       唔會兩邊同時排程。
     - 答啱：喺錯題本就跟錯題本升級，喺詞彙溫習池就跟
       詞彙溫習升級——都係到期先升級（1 → 3 → 7 → 14 日，
       14 日嗰次答啱畢業），未到期答啱淨係記 right，
       排程唔郁，唔俾同一日刷畢業。
     - 唔喺任何排程答啱一隻詞（wd:／gf:）：入詞彙溫習池，
       聽日到期——遊戲答啱過嘅詞全部要溫返，唔係淨係錯嗰啲。
       句子／情景等非詞彙答啱唔入池，冇事發生。
     返 save() 結果，存唔到呼叫方要提示。 */
  /** @param {string} key 穩定進度 key @param {string} source 出處遊戲 id
   *  @param {boolean} right 答啱定錯/顯示答案 @returns {boolean} 儲存成功與否 */
  function recordMistake(key, source, right) {
    if (!key) return true;
    if (!data.mb) data.mb = freshMistakes();
    if (!data.srs) data.srs = freshSrs();
    var today = mbToday(0);
    var e = data.mb[key];
    if (!right) {
      var srsKey = findSrsKey(key);
      if (srsKey) delete data.srs[srsKey];
      if (!e) e = data.mb[key] = { stage: 0, due: "", grad: 0, wrong: 0, right: 0, src: {}, last: "" };
      e.stage = 0;
      e.grad = 0;
      e.due = mbToday(MB_INTERVALS[0]);
      e.wrong += 1;
      e.last = today;
      if (MB_SOURCES.indexOf(source) >= 0) e.src[source] = 1;
      return save();
    }
    if (e) {
      e.right += 1;
      e.last = today;
      if (MB_SOURCES.indexOf(source) >= 0) e.src[source] = 1;
      if (!e.grad && e.due && e.due <= today) {
        if (e.stage >= MB_INTERVALS.length - 1) {
          e.grad = 1;
          e.due = "";
        } else {
          e.stage += 1;
          e.due = mbToday(MB_INTERVALS[e.stage]);
        }
      }
      return save();
    }
    var poolKey = findSrsKey(key);
    if (poolKey) {
      var s = data.srs[poolKey];
      s.right += 1;
      s.last = today;
      s.isNew = 0;
      if (!s.grad && s.due && s.due <= today) {
        if (s.stage >= MB_INTERVALS.length - 1) {
          s.grad = 1;
          s.due = "";
        } else {
          s.stage += 1;
          s.due = mbToday(MB_INTERVALS[s.stage]);
        }
      }
      return save();
    }
    if (enrollSrs(key, MB_INTERVALS[0])) {
      data.srs[findSrsKey(key)].right = 1; /* 入池嗰次答啱照計，isNew 留到第一次溫習 */
      return save();
    }
    return true;
  }
  /* 錯題本統計：到期／未到期／已畢業，練習列表同錯題本頁用 */
  function mistakeCounts() {
    var today = mbToday(0), due = 0, upcoming = 0, grad = 0;
    var mb = data.mb || {};
    Object.keys(mb).forEach(function (k) {
      var e = mb[k];
      if (e.grad) grad += 1;
      else if (e.due && e.due <= today) due += 1;
      else upcoming += 1;
    });
    return { due: due, upcoming: upcoming, grad: grad, total: due + upcoming + grad };
  }
  function removeMistake(key) {
    if (!data.mb || !data.mb[key]) return true;
    delete data.mb[key];
    return save();
  }
  function clearMistakes() {
    data.mb = freshMistakes();
    return save();
  }
  /* 學習遊戲記分：答完一題記 done，答啱記 correct 兼清走
     wrong 入面嗰個詞；答錯就入 wrong，下次優先再出。
     seen 記練過邊啲詞（出題優先未練過）。同時記入錯題本
     （出處係嗰個遊戲），排程跟 recordMistake 規則。 */
  function recordGame(gameId, key, right) {
    if (!data.gm) data.gm = freshGames();
    var g = data.gm[gameId] || (data.gm[gameId] = freshGame());
    g.done += 1;
    if (key) g.seen[key] = 1;
    if (right) {
      if (g.correct < g.done) g.correct += 1;
      if (key) delete g.wrong[key];
    } else if (key) g.wrong[key] = 1;
    var saved = save();
    if (key) saved = recordMistake(key, gameId, right) && saved;
    return saved;
  }
  /* 淨係標記見過（唔計分；遊戲而家直接考，保留俾舊流程／維護用） */
  function markGameSeen(gameId, key) {
    if (!key) return true;
    if (!data.gm) data.gm = freshGames();
    var g = data.gm[gameId] || (data.gm[gameId] = freshGame());
    if (g.seen[key]) return true;
    g.seen[key] = 1;
    return save();
  }
  /* 單個遊戲進度清零：淨清嗰個遊戲，學咗／收藏／測驗／
     造句同其他遊戲全部唔郁。 */
  function resetGame(gameId) {
    if (!data.gm) data.gm = freshGames();
    data.gm[gameId] = gameId === "daily" ? freshDaily() : freshGame();
    return save();
  }
  /* 每日小挑戰狀態（主頁／練習卡／挑戰頁共用）：
     今日做咗幾多題、完成未、連續日數（尋日或者今日完成
     先算數，斷咗一日就由頭計，唔出懲罰字眼）。 */
  function dailyStatus() {
    if (!data.gm) data.gm = freshGames();
    if (!data.gm.daily) data.gm.daily = freshDaily();
    var g = data.gm.daily, today = mbToday(0);
    var answered = (g.today && g.today.date === today) ? g.today.answered : {};
    var doneN = Object.keys(answered).length;
    var completed = !!g.days[today];
    var streak = (g.last === today || g.last === dateAdd(today, -1)) ? g.streak : 0;
    return {
      date: today, answered: answered, doneN: doneN,
      correctN: Object.keys(answered).filter(function (k) { return answered[k]; }).length,
      completed: completed, streak: streak, best: g.best || 0, last: g.last || "",
      weak: (g.today && g.today.date === today) ? (g.today.weak || null) : null
    };
  }
  /* 鎖定今日弱項快照（第一次開每日小挑戰嗰陣叫一次）：
     已鎖定就原封不動返出嚟，今日之內唔會俾新錯題改到出題。
     cats 係 [[分類名, 路由, 錯次數, 項數], …]，可以係空陣列
     （冇弱項，或者升級當日已答咗題要保持舊題組）。 */
  function lockDailyWeak(cats) {
    if (!data.gm) data.gm = freshGames();
    if (!data.gm.daily) data.gm.daily = freshDaily();
    var g = data.gm.daily, today = mbToday(0);
    if (!g.today || g.today.date !== today) {
      g.today = { date: today, answered: {}, correct: 0, weak: null };
    }
    if (g.today.weak) return { weak: g.today.weak, saved: true };
    g.today.weak = saneDailyWeak({ cats: cats || [] }) || { cats: [] };
    return { weak: g.today.weak, saved: save() };
  }
  /* 記今日第 idx 題答啱定錯（第一次作答先叫，重做唔叫）：
     做滿 10 題嗰下先記完成日同連續日數，同一日再練唔會
     重複計。返 { saved, completedNow }。 */
  function markDailyAnswered(idx, right) {
    if (!data.gm) data.gm = freshGames();
    if (!data.gm.daily) data.gm.daily = freshDaily();
    var g = data.gm.daily, today = mbToday(0);
    if (!g.today || g.today.date !== today) {
      g.today = { date: today, answered: {}, correct: 0, weak: null };
    }
    if (g.today.answered[idx] !== undefined) return { saved: true, completedNow: false };
    g.today.answered[idx] = right ? 1 : 0;
    g.today.correct = Object.keys(g.today.answered).filter(function (k) {
      return g.today.answered[k];
    }).length;
    var completedNow = false;
    if (Object.keys(g.today.answered).length >= GAME_ROUND_SIZE && !g.days[today]) {
      g.days[today] = 1;
      g.last = today;
      g.streak = dailyStreakOf(g.days, today);
      if (g.streak > g.best) g.best = g.streak;
      completedNow = true;
    }
    return { saved: save(), completedNow: completedNow };
  }
  /* 情景「最近睇過」：key thai-scen-recent-v1、上限 SCEN_RECENT_MAX、
     去重、新嘅排頭；唔入備份（snapshot 唔包），清除全部進度一齊清。
     壞資料／存唔到靜靜算數，唔阻學習。格式原封，唔好改 key。 */
  function scenRecentIds() {
    try {
      var raw = JSON.parse(localStorage.getItem(SCEN_RECENT_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      var seen = {};
      return raw.filter(function (x) {
        if (typeof x !== "string" || seen[x]) return false;
        seen[x] = 1; return true;
      }).slice(0, SCEN_RECENT_MAX);
    } catch (e) { return []; }
  }
  function scenRemember(id) {
    try {
      var ids = scenRecentIds().filter(function (x) { return x !== id; });
      ids.unshift(id);
      localStorage.setItem(SCEN_RECENT_KEY, JSON.stringify(ids.slice(0, SCEN_RECENT_MAX)));
    } catch (e) { /* 存唔到唔阻學習，唔出聲 */ }
  }
  function clearAll() {
    data = freshData();
    save();
    try { localStorage.removeItem(SCEN_RECENT_KEY); } catch (e) { /* 清唔到唔阻 */ }
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  /* 備份用：攞一份同現時狀態完全分開嘅副本，唔好俾外面改到 Store 本體 */
  /** @returns {{progress:Object, prefs:Object}} 備份副本（同本體分開） */
  function snapshot() { return { progress: clone(data), prefs: clone(Prefs) }; }
  function quizDateValue(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ""));
    return m ? (+m[1] * 10000 + +m[2] * 100 + +m[3]) : 0;
  }
  function mergeQuiz(current, incoming) {
    var out = clone(current);
    if (!incoming) return out;
    if (incoming.best > out.best) { out.best = incoming.best; out.total = incoming.total; }
    else if (incoming.best === out.best) out.total = Math.max(out.total, incoming.total);
    out.runs = Math.max(out.runs, incoming.runs);
    if (quizDateValue(incoming.lastDate) > quizDateValue(out.lastDate) ||
        (quizDateValue(incoming.lastDate) === quizDateValue(out.lastDate) &&
         incoming.lastScore !== null && (out.lastScore === null || incoming.lastScore > out.lastScore))) {
      out.lastScore = incoming.lastScore;
      out.lastDate = incoming.lastDate;
      if (incoming.total) out.total = Math.max(out.total, incoming.total);
    }
    return out;
  }
  /* 還原備份（backup 已經喺外面驗證同正規化好）：
     學咗／收藏用「合併」而唔係覆蓋，備份同現時任何一邊有嘅記錄都保留，
     唔會因為撳錯舊備份就刪走新進度；測驗保留較好成績；設定跟備份。
     兩份 localStorage 一齊寫，寫唔到就還原返原本內容兼報錯，
     唔可以寫一半先 reload。舊版 v1/v2 key 原封不動合併入嚟，
     data.v 取較舊嗰個，reload 後 migrateProgress 會照舊轉做 v3。 */
  /** @param {{progress:Object, prefs:Object}} backup 已驗證正規化嘅備份
   *  @returns {{progress:Object, prefs:Object}} 合併後狀態；寫入失敗 throw，現時進度不變 */
  function importBackup(backup) {
    var incoming = backup.progress;
    var next = clone(data);
    ["lp", "lw", "fp", "fw", "fx"].forEach(function (kind) {
      var src = incoming[kind] || {};
      if (!next[kind]) next[kind] = {};
      Object.keys(src).forEach(function (k) { next[kind][k] = 1; });
    });
    next.v = Math.min(
      (typeof data.v === "number" && isFinite(data.v)) ? data.v : PROGRESS_VERSION,
      (typeof incoming.v === "number" && isFinite(incoming.v)) ? incoming.v : 1
    );
    next.quiz = mergeQuiz(next.quiz, incoming.quiz);
    /* 學習遊戲成績合併：同造句一樣，題數取較多嗰邊、
       練過清單兩邊合併；wrong 兩邊合併（寧願多溫一次，
       唔好唔見錯題）。舊備份冇 gm 就保留現時嘅。 */
    var curGm = saneGames(next.gm), incGm = saneGames(incoming.gm);
    next.gm = freshGames();
    GAME_IDS.forEach(function (id) {
      var merged = {
        done: Math.max(curGm[id].done, incGm[id].done),
        correct: Math.max(curGm[id].correct, incGm[id].correct),
        seen: curGm[id].seen, wrong: curGm[id].wrong
      };
      Object.keys(incGm[id].seen).forEach(function (k) { merged.seen[k] = 1; });
      Object.keys(incGm[id].wrong).forEach(function (k) { merged.wrong[k] = 1; });
      if (merged.correct > merged.done) merged.done = merged.correct;
      next.gm[id] = merged;
    });
    /* 每日小挑戰合併：完成日子兩邊合併，連續日數由合併後
       嘅日子清單重計；今日進度跟較新嗰日（同一日就合併
       已答題目，答啱優先，唔好還原舊備份令今日進度倒退）。 */
    var curDaily = saneDaily(curGm.daily), incDaily = saneDaily(incGm.daily);
    var mergedDaily = next.gm.daily;
    mergedDaily.days = curDaily.days;
    Object.keys(incDaily.days).forEach(function (d) { mergedDaily.days[d] = 1; });
    mergedDaily.last = curDaily.last > incDaily.last ? curDaily.last : incDaily.last;
    mergedDaily.streak = dailyStreakOf(mergedDaily.days, mergedDaily.last);
    mergedDaily.best = Math.max(curDaily.best, incDaily.best, mergedDaily.streak);
    if (incDaily.today.date > curDaily.today.date) {
      mergedDaily.today = incDaily.today;
    } else if (incDaily.today.date === curDaily.today.date && incDaily.today.date) {
      mergedDaily.today = curDaily.today;
      /* 弱項快照：現時嗰份優先（今日題組跟佢出），現時未鎖
         先用備份嗰份；兩邊都鎖咗唔同快照嗰陣，已答題號
         本來就冇可能兩邊都對得返，保留現時嗰份唔變題。 */
      if (!mergedDaily.today.weak) mergedDaily.today.weak = incDaily.today.weak;
      Object.keys(incDaily.today.answered).forEach(function (k) {
        if (mergedDaily.today.answered[k] === undefined || incDaily.today.answered[k]) {
          mergedDaily.today.answered[k] = incDaily.today.answered[k];
        }
      });
      mergedDaily.today.correct = Object.keys(mergedDaily.today.answered).filter(function (k) {
        return mergedDaily.today.answered[k];
      }).length;
    } else {
      mergedDaily.today = curDaily.today;
    }
    /* 造句成績合併：題數取較多嗰邊、練過清單兩邊合併，
       撳錯舊備份都唔會倒退。舊備份冇 ex 就保留現時嘅。 */
    var curEx = saneExercise(next.ex), incEx = saneExercise(incoming.ex);
    next.ex = {
      done: Math.max(curEx.done, incEx.done),
      correct: Math.max(curEx.correct, incEx.correct),
      seen: curEx.seen
    };
    Object.keys(incEx.seen).forEach(function (k) { next.ex.seen[k] = 1; });
    if (next.ex.correct > next.ex.done) next.ex.done = next.ex.correct;
    /* 錯題本合併：兩邊有嘅都保留（寧願多溫一次，唔好唔見
       錯題，同 gm wrong 同一哲學）。同一項兩邊都有：排程跟
       last 較新嗰邊（同日就跟較進階嗰邊，畢業優先），出處
       兩邊合併，次數取較多。舊備份冇 mb：用佢 gm wrong
       種子出嚟再合併，現時錯題唔會俾舊備份刪走。 */
    var curMb = saneMistakes(next.mb);
    var incMb = (incoming.mb === undefined)
      ? seedMistakesFromGames(incGm) : saneMistakes(incoming.mb);
    next.mb = curMb;
    Object.keys(incMb).forEach(function (k) {
      var a = next.mb[k], b = incMb[k];
      if (!a) { next.mb[k] = b; return; }
      var pickB = (b.last > a.last) ||
        (b.last === a.last && ((b.grad && !a.grad) || (b.grad === a.grad && b.stage > a.stage)));
      var keep = pickB ? b : a, other = pickB ? a : b;
      MB_SOURCES.forEach(function (s) { if (other.src[s]) keep.src[s] = 1; });
      keep.wrong = Math.max(a.wrong, b.wrong);
      keep.right = Math.max(a.right, b.right);
      next.mb[k] = keep;
    });
    /* 詞彙溫試合併：同錯題本同一哲學，兩邊有嘅都保留，
       同一隻詞排程跟 last 較新嗰邊（同日跟較進階、畢業
       優先），次數取較多，isNew 兩邊都新先算新。舊備份
       冇 srs：保留現時詞彙溫習，唔刪。合併完修復單一
       排程：同一隻詞 mb 同 srs 都有，錯題本優先刪 srs。
       srsSeeded 兩邊任一邊種過就算種過（唔好還原之後
       將取消學咗嘅詞種返入池）；今日已溫數跟較新嗰日，
       同一日取較多，唔好還原舊備份令今日上限重置。 */
    var curSrs = saneSrs(next.srs);
    var incSrs = (incoming.srs === undefined) ? {} : saneSrs(incoming.srs);
    next.srs = curSrs;
    Object.keys(incSrs).forEach(function (k) {
      var a = next.srs[k], b = incSrs[k];
      if (!a) { next.srs[k] = b; return; }
      var pickB = (b.last > a.last) ||
        (b.last === a.last && ((b.grad && !a.grad) || (b.grad === a.grad && b.stage > a.stage)));
      var keep = pickB ? b : a;
      keep.wrong = Math.max(a.wrong, b.wrong);
      keep.right = Math.max(a.right, b.right);
      keep.isNew = (a.isNew && b.isNew) ? 1 : 0;
      next.srs[k] = keep;
    });
    Object.keys(next.srs).forEach(function (k) {
      if (next.mb[k]) delete next.srs[k];
    });
    next.srsSeeded = (next.srsSeeded || incoming.srsSeeded) ? 1 : 0;
    var curDay = saneSrsDay(next.srsDay), incDay = saneSrsDay(incoming.srsDay);
    next.srsDay = incDay.date > curDay.date ? incDay
      : incDay.date === curDay.date
        ? { date: curDay.date, done: Math.max(curDay.done, incDay.done) }
        : curDay;
    if (!next.last && incoming.last) next.last = clone(incoming.last);
    var nextPrefs = clone(Prefs);
    if (backup.prefs.gender === "m" || backup.prefs.gender === "f") nextPrefs.gender = backup.prefs.gender;
    if (typeof backup.prefs.showThai === "boolean") nextPrefs.showThai = backup.prefs.showThai;
    if (typeof backup.prefs.speed === "number" && isFinite(backup.prefs.speed)) nextPrefs.speed = backup.prefs.speed;
    var oldProgress = null, oldPrefs = null, hadProgress = false, hadPrefs = false;
    try {
      oldProgress = window.localStorage.getItem(PKEY); hadProgress = oldProgress !== null;
      oldPrefs = window.localStorage.getItem(SKEY); hadPrefs = oldPrefs !== null;
      /* 誤報抑制：只存學習進度（學咗／收藏／成績），
         冇密碼、憑證或個人資料。 */
      // codeql[js/clear-text-storage-of-sensitive-data]
      window.localStorage.setItem(PKEY, JSON.stringify(next));
      /* 誤報抑制：只存介面設定（男女聲／顯示泰文／速度）。 */
      // codeql[js/clear-text-storage-of-sensitive-data]
      window.localStorage.setItem(SKEY, JSON.stringify(nextPrefs));
    } catch (e) {
      try {
        if (hadProgress) {
          /* 誤報抑制：還原原本嘅學習進度，內容同上。 */
          // codeql[js/clear-text-storage-of-sensitive-data]
          window.localStorage.setItem(PKEY, oldProgress);
        } else window.localStorage.removeItem(PKEY);
      } catch (ignore1) {}
      try {
        if (hadPrefs) {
          /* 誤報抑制：還原原本嘅介面設定，內容同上。 */
          // codeql[js/clear-text-storage-of-sensitive-data]
          window.localStorage.setItem(SKEY, oldPrefs);
        } else window.localStorage.removeItem(SKEY);
      } catch (ignore2) {}
      throw new Error("瀏覽器唔俾寫入進度（可能係私密模式或者儲存空間已滿），現時進度冇被改動。");
    }
    data = next;
    Prefs.gender = nextPrefs.gender;
    Prefs.showThai = nextPrefs.showThai;
    Prefs.speed = nextPrefs.speed;
    return snapshot();
  }
  return {
    data: function () { return data; },
    has: has, toggle: toggle, set: set, count: count,
    setLast: setLast, recordQuiz: recordQuiz, clearAll: clearAll,
    scenRecentIds: scenRecentIds, scenRemember: scenRemember,
    recordExerciseDone: recordExerciseDone, recordExerciseCorrect: recordExerciseCorrect,
    resetExercise: resetExercise,
    recordGame: recordGame, markGameSeen: markGameSeen, resetGame: resetGame,
    recordMistake: recordMistake, mistakeCounts: mistakeCounts,
    seedSrs: seedSrs, enrollSrs: enrollSrs, dropSrs: dropSrs,
    srsCounts: srsCounts, srsDueKeys: srsDueKeys, srsHash: srsHash,
    reviewCapStatus: reviewCapStatus, markReviewDone: markReviewDone,
    SRS_CAP: SRS_CAP,
    dailyStatus: dailyStatus, markDailyAnswered: markDailyAnswered,
    lockDailyWeak: lockDailyWeak, dateAdd: dateAdd,
    removeMistake: removeMistake, clearMistakes: clearMistakes,
    mbToday: mbToday, MB_INTERVALS: MB_INTERVALS, MB_SOURCES: MB_SOURCES,
    savePrefs: savePrefs, save: save, batchSave: batchSave, snapshot: snapshot, importBackup: importBackup,
    saveFailed: function () { return saveFailed; },
    VERSION: PROGRESS_VERSION
  };
})();

/* ---------- 進度 key：用資料入面嘅穩定 ID ----------
   每條句子／詞語／情景答案喺 assets/data 都有一個永久 id
   （p-0001／w-0001／a-0001），由 tools/assign-ids.js 自動派發。
   key = 前綴 + id：改任何文字（泰文／中文／拼音）、刪其他條目、
   調位、搬分類都唔影響 key，進度永遠跟得返條目。
   唔可以用泰文或者泰文＋中文 hash 做 key 代替：全站有唔少條目
   係「同泰文、唔同意思」，齋用內容認人會令唔同意思嘅條目共用
   進度（學咗一個詞義標埋另一個），係錯嘅；而且改中文翻譯就會
   令嗰條進度失聯（呢個正係 v2 嘅 trade-off，v3 已修）。
   contentHash 而家淨係俾兩樣嘢用：(1) 遷移嗰陣認返 v2 舊記錄
   屬於邊條內容；(2) 萬一有條目未派 id（未跑 assign-ids.js），
   key 退返用 hash，唔好成頁死，跑完腳本下次開站會自動轉返 id。 */
function contentHash(str) {
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
function hashPhraseKey(p) { return "ph:" + contentHash(String(p.th) + "" + String(p.zh || "")); }
function hashWordKey(w) { return "wd:" + contentHash(String(w.th) + "" + String(w.zh || "")); }
function phraseKey(p) {
  if (!p || !p.th) return null;
  return p.id ? "ph:" + p.id : hashPhraseKey(p);
}
function wordKey(w) {
  if (!w || !w.th) return null;
  return w.id ? "wd:" + w.id : hashWordKey(w);
}
/* 其他收藏（Store.fx）嘅 key：一律「類型前綴 + 條目穩定 id」，
   同句子／詞語同一套規則 — 只認 id，改字、調位、搬組都唔走位。
   id 由 tools/assign-ids.js 自動派（q/d/f/t/e/m/l 編號）；
   俚語、文法／附錄章節、測驗題本身已有 slug id，直接用。
   萬一有條目未派 id（未跑 assign-ids.js），退返內容 hash，
   跑完腳本之後收藏頁會將 hash key 對返 id key（見 renderFavorites
   嘅無主記錄清理之前嘅對照），唔好成頁死。 */
function fxKey(type, item, thField, zhField) {
  if (!item) return null;
  if (item.id) return type + ":" + item.id;
  var th = item[thField || "th"];
  if (!th) return null;
  return type + ":" + contentHash(String(th) + "" + String(item[zhField || "zh"] || ""));
}
function answerKey(a) { return fxKey("sa", a); }        /* 情景答案 a-#### */
function askKey(a) { return fxKey("sq", a); }           /* 情景問句 q-#### */
function dialogueKey(l) { return fxKey("dl", l); }      /* 對話句 d-#### */
function funcWordKey(w) { return fxKey("gf", w); }      /* 實用功能詞 f-#### */
function patternKey(sp) { return fxKey("gp", sp); }     /* 基本句型 t-#### */
function grammarSectionKey(sec) { return fxKey("gs", sec, "title_zh", "pattern_zh"); } /* 文法講解章節 slug */
function exerciseKey(ex) { return fxKey("ex", ex, "answer_th", "answer_zh"); }         /* 造句練習 e-#### */
function slangKey(e) { return fxKey("sg", e); }         /* 俚語 slang-數字 */
function songVocabKey(v) { return fxKey("sv", v); }     /* 歌曲重點詞 m-#### */
function songLineKey(l) { return fxKey("sn", l); }      /* 歌曲句 l-#### */
function appendixKey(sec) { return fxKey("ap", sec, "title_zh", "pattern_zh"); }       /* 附錄章節 slug */
function quizKey(q) { return fxKey("qz", q, "question_zh", "explain_zh"); }            /* 測驗題 slug */
/* fx 正式 key 嘅樣（備份驗證同遷移清理用）：類型前綴 + id。
   hash 退路 key 係「類型:小寫英數」，一併接受，唔好誤刪。
   bw: 係逐詞拆解詞收藏（拆解詞冇 id，用泰文＋核心意思
   hash，見「逐詞拆解收藏」一段），一併接受。 */
var FX_KEY_RE = /^(sa:a-\d+|sq:q-\d+|dl:d-\d+|gf:f-\d+|gp:t-\d+|ex:e-\d+|sv:m-\d+|sn:l-\d+|sg:slang-\d+|(gs|ap|qz):[a-z0-9]+(-[a-z0-9]+)*|(sa|sq|dl|gf|gp|ex|sg|sv|sn|gs|ap|qz|bw):[a-z0-9]+)$/;
/* v3 正式 key 嘅樣：前綴 + p-/w- 號碼。遷移靠佢分得出邊啲
   key 已經係 v3（留低）、邊啲係 v2 hash key（要轉）。
   fx 嘅 key 唔經呢度，佢哋一出世就係 id key，見 FX_KEY_RE。 */
var ID_KEY_RE = /^(ph:p-\d+|wd:w-\d+|sa:a-\d+)$/;
function isIdKey(k) { return ID_KEY_RE.test(k); }

function phraseTh(p) { return Prefs.gender === "m" && p.th_m ? p.th_m : p.th; }
function phraseRom(p) { return Prefs.gender === "m" && p.rom_m ? p.rom_m : p.rom; }
function answerTh(a) { return Prefs.gender === "m" && a.th_m ? a.th_m : a.th; }

/* ---------- toast ---------- */
/* 全站提示訊息同一款（2026-12-28 用戶俾參考圖定款，同日再改
   位置同堆疊）：左邊彩色直條＋圓形 icon＋標題粗體＋細字說明＋
   右上 ✕，深色底（唔跟淺色主題變白底），緊湊尺寸唔霸屏。
   四種類型，顏色唔可以亂用：
   - "success" 綠 ✓：做成咗（收藏成功、安裝好）
   - "error"   紅 ✕：取消／移除／失敗（取消收藏、取消學咗、
     清零、存唔到、語音播唔到）——用戶要求取消類動作紅色警示
   - "info"    藍 i：中性狀態（未有進度唔使重置）
   - "warning" 黃 !：要留意先再行（確認清零、未砌完就檢查）
   用法：toast({ type, title, detail, ms })
   全部 toast 統一右下角（坐回頂掣上面，唔遮底部導覽），好似
   app 訊息咁疊起：新訊息喺最底由右滑入淡入，舊嘅俾佢平滑
   向上推；每個各自計時，夠鐘（或者撳 ✕）向右滑出、由深
   變淺淡出，淡完先移除，其他訊息順住滑返埋，唔跳位。
   動畫淨係 transform＋opacity（2026-12-28 用戶話之前向下滑
   ＋收高度有 lag feel）：唔 animate height／margin／padding
   逼版面逐格重排兼壓扁內容。堆疊位移用 FLIP（量舊位 →
   改 DOM → transform 倒返舊位 → 滑去新位），每隻 toast 包
   一層 .toast-slot 做直向位移，toast 本身做橫向滑入滑出，
   連續觸發兩邊唔打交。
   同時最多 4 個，超出就最舊嗰個即刻開始淡出讓位，唔會疊到
   霸屏。顯示時間按文字長度：短訊息唔使等咁耐，長警告要夠
   時間睇完。系統開咗「減少動態」就即出即收，唔做動畫。 */
var TOAST_MAX = 4;        /* 同時最多疊幾多個 */
/* 顯示時間集中一處定義：改時間只改呢度，全站呼叫用常數名，唔散寫數字 */
var TOAST_MS = { short: 1200, mid: 1500, long: 2200 };
var TOAST_FADE_MS = 320;  /* 退場滑出時間，要同 style.css .leaving 一致 */
var TOAST_REMOVE_SLACK_MS = 30; /* 退場動畫完先移除節點嘅緩衝 */
var TOAST_FLIP_MS = 360;  /* 堆疊位移（推上／滑埋）時間，同入場滑入一致 */
var TOAST_ICONS = {
  success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 11v6"/><circle cx="12" cy="7.2" r="0.6" fill="currentColor"/></svg>',
  warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 6v7"/><circle cx="12" cy="16.8" r="0.6" fill="currentColor"/></svg>'
};
function toastReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
/* FLIP 堆疊位移：改 DOM 之前量低每隻 slot 而家嘅視覺位置
   （連行緊嘅位移動畫一齊計），改完之後將每隻用 transform
   倒返去舊位，再滑去新位——全程 transform，唔郁版面，
   所以唔 lag、唔跳。連續觸發嗰陣新一輪量到嘅係滑緊嘅
   位置，取消舊動畫再倒返，視覺上接得住唔會彈。 */
function toastSlotTops(stack) {
  var tops = [];
  $all(".toast-slot", stack).forEach(function (slot) {
    tops.push({ slot: slot, top: slot.getBoundingClientRect().top });
  });
  return tops;
}
function flipToastSlots(tops) {
  if (toastReducedMotion()) return;
  tops.forEach(function (item) {
    var slot = item.slot;
    if (!slot.isConnected || !slot.animate) return;
    if (slot.getAnimations) slot.getAnimations().forEach(function (a) { a.cancel(); });
    var dy = item.top - slot.getBoundingClientRect().top;
    if (!dy) return;
    slot.animate(
      [{ transform: "translate3d(0," + dy + "px,0)" },
       { transform: "translate3d(0,0,0)" }],
      { duration: TOAST_FLIP_MS, easing: "cubic-bezier(.22,.61,.36,1)" }
    );
  });
}
/* 移除一隻 toast 嘅 slot，其他 slot FLIP 滑返埋個空位 */
function removeToastSlot(el) {
  var slot = el._toastSlot;
  if (!slot || !slot.isConnected) return;
  var stack = slot.parentNode;
  var tops = toastSlotTops(stack).filter(function (i) { return i.slot !== slot; });
  slot.remove();
  flipToastSlots(tops);
}
/* 閂一個 toast：向右滑出＋淡出（照佔住個位，其他唔郁），
   淡完先移除，其他跟住平滑滑埋，唔會突然跳位或者閃。 */
function dismissToast(el) {
  if (!el || el.classList.contains("leaving")) return;
  if (el._toastTimer) { clearTimeout(el._toastTimer); el._toastTimer = null; }
  if (el.contains(document.activeElement)) document.activeElement.blur();
  if (toastReducedMotion()) { removeToastSlot(el); return; }
  el.classList.add("leaving");
  el._toastTimer = setTimeout(function () { removeToastSlot(el); }, TOAST_FADE_MS + TOAST_REMOVE_SLACK_MS);
}
function toast(opts) {
  opts = opts || {};
  var stack = $("#toastStack");
  if (!stack) return;
  /* 超出上限：最舊嗰個即刻開始淡出讓位（連續撳幾下都唔霸屏）。
     退場中嘅唔計入上限，但總數太多就直接清走最舊退場嗰啲。 */
  var active = $all(".toast:not(.leaving)", stack);
  while (active.length >= TOAST_MAX) { dismissToast(active.shift()); }
  while (stack.children.length >= TOAST_MAX + 2) {
    var oldest = $(".toast", stack.firstElementChild);
    if (oldest && oldest._toastTimer) clearTimeout(oldest._toastTimer);
    if (oldest) removeToastSlot(oldest);
    else stack.firstElementChild.remove();
  }
  var type = TOAST_ICONS[opts.type] ? opts.type : "info";
  var el = document.createElement("div");
  el.className = "toast t-" + type;
  el.setAttribute("role", "status");
  var icon = document.createElement("span");
  icon.className = "toast-icon";
  icon.setAttribute("aria-hidden", "true");
  setHtml(icon, TOAST_ICONS[type]);
  var body = document.createElement("span");
  body.className = "toast-body";
  var title = document.createElement("span");
  title.className = "toast-title";
  title.textContent = opts.title || "";
  body.appendChild(title);
  if (opts.detail) {
    var detail = document.createElement("span");
    detail.className = "toast-detail";
    detail.textContent = opts.detail;
    body.appendChild(detail);
  }
  var close = document.createElement("button");
  close.type = "button";
  close.className = "toast-close";
  close.setAttribute("aria-label", "關閉提示");
  setHtml(close, '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>');
  close.addEventListener("click", function () { dismissToast(el); });
  el.appendChild(icon);
  el.appendChild(body);
  el.appendChild(close);
  /* slot 包住 toast：slot 做直向 FLIP 推位，toast 做橫向
     滑入滑出，兩個 transform 分開唔打交 */
  var slot = document.createElement("div");
  slot.className = "toast-slot";
  slot.appendChild(el);
  el._toastSlot = slot;
  if (toastReducedMotion()) {
    stack.appendChild(slot);
    el.classList.add("show");
  } else {
    /* 入場：先量舊 toast 位置，加新 toast 喺最底由右滑入
       淡入，舊嘅 FLIP 平滑向上推（唔係一下跳上去） */
    var tops = toastSlotTops(stack);
    stack.appendChild(slot);
    void el.offsetHeight; /* 定實入場起點，transition 先有得行 */
    el.classList.add("show");
    flipToastSlots(tops);
  }
  var len = (opts.title || "").length + (opts.detail || "").length;
  var wait = opts.ms || (len <= TOAST_LEN.short ? TOAST_MS.short : len <= TOAST_LEN.mid ? TOAST_MS.mid : TOAST_MS.long);
  el._toastTimer = setTimeout(function () { dismissToast(el); }, wait);
}
