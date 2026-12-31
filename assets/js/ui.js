/* ================================================================
   assets/js/ui.js — parseHash／setChrome（讀 routes.js 路由表）、漢堡選單、全屏／安裝（PWA）、男女聲切換同捲動手感
     （chip 行拖拉／滾輪、頁面滾輪緩動、返頂掣）。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";
/* 捲動物理／時間常數（檔頭集中，唔散寫）： */
var CHIP_CLICK_BLOCK_MS = 350; /* chip 拖拉後封鎖誤觸點擊（同更新條 350 唔同意） */
var CHIP_EASE_TAU_MS = 110;    /* chip 行緩動時間常數 */
var CHIP_INERTIA_TAU_MS = 420; /* chip 行慣性衰減時間常數 */
var HEADER_OFFSET_PX = 56;     /* 耦合 header 高度 52 + 4 間距，改 header 要跟住改 */

/* ---------- 路由 ---------- */
function parseHash() {
  var path = (location.hash || "#/").replace(/^#\/?/, "");
  var parts = path.split("/");
  var tail = "";
  if (parts[1]) { try { tail = decodeURIComponent(parts[1]); } catch (e) { tail = parts[1]; } }
  return { head: parts[0] || "", tail: tail };
}
function setChrome(route) {
  var def = routeFor(route.head, route.tail);
  var title = (def && def.title) || "泰文學習";
  if (route.head === "grammar" && route.tail === "patterns") title = "基本句型";
  if (route.head === "grammar" && route.tail === "function-words") title = "實用功能詞";
  /* 練習十四項各自一頁：標題跟嗰項（PRACTICE_TITLES 喺
     routes.js），返回掣一律返練習列表。未知 tail 落返
     列表（標題「練習」），返回就返主頁。 */
  /* tail 嚟自網址：ownValue 查自有 key，"constructor" 呢啲
     prototype key 唔可以扮練習標題（見 store.js ownValue） */
  var practiceTitle = route.head === "practice"
    ? ownValue(PRACTICE_TITLES, route.tail) : undefined;
  if (practiceTitle) title = practiceTitle;
  $("#hdrTitle").textContent = title;
  var back = $("#backBtn");
  if (practiceTitle) { back.style.display = ""; back.setAttribute("aria-label", "返回練習列表"); back.onclick = function () { location.hash = "#/practice"; }; }
  else if (route.head === "scenarios" && route.tail) { back.style.display = ""; back.setAttribute("aria-label", "返回情景分類"); back.onclick = function () {
      /* 返回情景主頁還原離開嗰陣嘅捲動位置（搜尋字照保留）：
         restoreOnReturn 係 writer，app.js 路由讀一次即清 */
      if (typeof ScenNav !== "undefined") ScenNav.restoreOnReturn = "#/scenarios";
      location.hash = "#/scenarios";
    }; }
  else if (route.head === "scenario") { back.style.display = ""; back.setAttribute("aria-label", "返回情景清單"); back.onclick = function () {
      var target = (typeof ScenNav !== "undefined" && ScenNav.lastList) || "#/scenarios";
      /* 返回清單還原入情景之前嘅捲動位置，分類／搜尋字保留：
         冇呢行 writer，app.js 嘅還原分支永遠行唔到（死路） */
      if (typeof ScenNav !== "undefined") ScenNav.restoreOnReturn = target;
      location.hash = target;
    }; }
  else if (def && def.back) { back.style.display = ""; back.setAttribute("aria-label", "返回"); back.onclick = function () { location.hash = def.back; }; }
  else if (route.head !== "") { back.style.display = ""; back.setAttribute("aria-label", "返回"); back.onclick = function () { location.hash = "#/"; }; }
  else back.style.display = "none";
  var nav = (def && def.nav) || "";
  $all("#bottomNav a").forEach(function (a) { var on = a.getAttribute("data-nav") === nav; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
}

/* ---------- chip 行共用產生器 ----------
   全站分類 chip 行同一副骨架，唔好逐頁手砌字串（esc／aria
   漏一個就係 bug）。items 每項：
     label 顯示字（自動 esc）；count 有就跟「（count）」
     href 有就 <a>，冇就 <button>（dataName/dataValue 出 data- 屬性）
     on 選中（.on）；aria "current" 選中先出 aria-current="page"，
        "pressed" 一律出 aria-pressed="true/false"
   opts：wrapClass 加喺 .chiprowwrap、rowId 出 id、bare 淨返 chips
   （外層自己包）。分類 bar 捲動位置保存靠 .chiprowwrap/.chiprow
   結構同 rowId，改呢度要連 captureChipState 一齊諗。 */
function chipRowHtml(items, opts) {
  opts = opts || {};
  var chips = items.map(function (it) {
    var cls = "chip" + (it.on ? " on" : "");
    var aria = "";
    if (it.aria === "current" && it.on) aria = ' aria-current="page"';
    else if (it.aria === "pressed") aria = ' aria-pressed="' + !!it.on + '"';
    var label = esc(it.label) + (it.count !== undefined ? "（" + it.count + "）" : "");
    if (it.href) return '<a class="' + cls + '" href="' + esc(it.href) + '"' + aria + ">" + label + "</a>";
    var data = it.dataName ? " data-" + it.dataName + '="' + esc(it.dataValue) + '"' : "";
    return '<button class="' + cls + '"' + data + aria + ">" + label + "</button>";
  }).join("");
  if (opts.bare) return chips;
  return '<div class="chiprowwrap' + (opts.wrapClass ? " " + opts.wrapClass : "") +
    '"><div class="chiprow"' + (opts.rowId ? ' id="' + esc(opts.rowId) + '"' : "") +
    ">" + chips + "</div></div>";
}

/* ---------- 漢堡選單 ---------- */
function buildDrawer(meta) {
  var d = $("#drawer");
  setHtml(d, '<div style="display:flex;align-items:center;gap:4px;height:42px">' +
      '<div style="flex:1;font-weight:700;font-size:16px">選單</div>' +
      '<button class="iconbtn" id="drawerClose" aria-label="關閉選單"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
    "</div>" +
    "<h4>主要分頁</h4>" +
    '<a class="ditem" href="#/">主頁</a>' +
    '<a class="ditem" href="#/vocab">詞語<span class="n">' + meta.vocabStats.words + ' 詞</span></a>' +
    '<a class="ditem" href="#/sentences">句子<span class="n">' + meta.stats.phrases + ' 句</span></a>' +
    '<a class="ditem" href="#/grammar">文法教室<span class="n">' + meta.grammarSectionCount + ' 節</span></a>' +
    '<a class="ditem" href="#/scenarios">情景問答<span class="n">' + meta.scenarios.length + ' 個</span></a>' +
    '<a class="ditem" href="#/practice">練習<span class="n">溫習・遊戲・測驗・造句</span></a>' +
    '<a class="ditem" href="#/path">學習路線<span class="n">新手次序</span></a>' +
    '<a class="ditem" href="#/favorites">我嘅收藏<span class="n" data-drawer-fav>' + favTotalCount() + ' 項</span></a>' +
    "<h4>探索</h4>" +
    '<a class="ditem" href="#/culture">泰國小知識<span class="n">' + meta.cultureCount + ' 則</span></a>' +
    '<a class="ditem" href="#/slang">俚語聽得明<span class="n">' + meta.slangCount + ' 則</span></a>' +
    '<a class="ditem" href="#/songs">歌曲學泰文<span class="n">' + meta.songCount + ' 首</span></a>' +
    '<a class="ditem" href="#/guide">發音同附錄<span class="n">聲調・拼音・字母速查</span></a>' +
    '<a class="ditem" href="#/backup">進度備份／還原<span class="n">搬網址・換手機</span></a>' +
    "<h4>全屏同安裝</h4>" +
    '<button class="btn" id="drawerFsBtn" style="width:100%" hidden>全屏模式（收埋網址列）</button>' +
    '<button class="btn" id="drawerInstallBtn" style="width:100%;margin-top:8px" hidden>安裝做 App（之後全屏開）</button>' +
    '<p class="small dim" id="installHint" style="margin:8px 0 0">想長期冇網址列：手機 Chrome 撳右上角 ⋮ →「加到主畫面／安裝應用程式」，之後由主畫面嘅「泰文學習」圖示開；電腦 Chrome 撳地址列右邊嘅安裝圖示（或者 ⋮ →「安裝泰文學習」）。安裝之後開出嚟就係全屏 app，唔使再撳全屏掣。</p>' +
    "<h4>講法同顯示</h4>" +
    '<p class="small dim" style="margin:4px 0 6px">講法（ครับ 男／ค่ะ 女）</p>' +
    '<div class="seg" id="segGender"><button data-g="f">女聲 ค่ะ</button><button data-g="m">男聲 ครับ</button></div>' +
    '<p class="small dim" style="margin:12px 0 6px">顯示泰文字</p>' +
    '<div class="seg" id="segThai"><button data-t="1">顯示</button><button data-t="0">隱藏（淨睇拼音）</button></div>' +
    '<p class="small dim" style="margin:12px 0 6px">朗讀語速</p>' +
    '<select class="sel" id="selSpeed" aria-label="朗讀語速">' +
      '<option value="0.5">0.5× 好慢</option><option value="0.6">0.6×</option><option value="0.7">0.7×</option>' +
      '<option value="0.75">0.75×（預設）</option><option value="0.8">0.8×</option><option value="1">1× 正常</option>' +
    "</select>" +
    '<p class="small dim" style="margin:14px 0 0">設定同學習進度（學咗／收藏／測驗成績）會存喺呢部裝置嘅瀏覽器入面，唔經任何伺服器。搬去新網址或者換手機之前，先喺舊網址備份，再喺新網址還原。</p>' +
    '<a class="btn ghost" href="#/backup" style="margin-top:10px;width:100%">進度備份／還原</a>' +
    '<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">' +
    '<button class="spk plain" id="clearProg">清除全部學習進度</button>' +
    '<button class="spk plain" id="clearProgCancel" hidden>取消</button></div>' +
    '<p class="small" id="clearProgMsg" style="margin:6px 0 0"></p>');
  $("#drawerClose").addEventListener("click", closeDrawer);
  syncDrawerSettings();
  /* 全屏／安裝掣每次重建選單都要重新綁＋同步顯示狀態 */
  var dfs = $("#drawerFsBtn"); if (dfs) dfs.addEventListener("click", function () { closeDrawer(); toggleFullscreen(); });
  var din = $("#drawerInstallBtn"); if (din) din.addEventListener("click", promptInstall);
  syncFullscreenUI();
  $("#segGender").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-g]"); if (!b) return;
    Prefs.gender = b.getAttribute("data-g"); Store.savePrefs(); applyGender();
  });
  $("#segThai").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-t]"); if (!b) return;
    Prefs.showThai = b.getAttribute("data-t") === "1"; Store.savePrefs(); syncDrawerSettings(); var _y = window.scrollY; render(); window.scrollTo(0, _y);
  });
  $("#selSpeed").addEventListener("change", function (ev) { Prefs.speed = parseFloat(ev.target.value) || DEFAULT_SPEED; Store.savePrefs(); });
  $all("#drawer a").forEach(function (a) { a.addEventListener("click", closeDrawer); });
  /* 清除全部進度：兩步確認＋取消出口（同重置進度同一規矩，
     2026-12-28 用戶要求每個確認都要有「否」掣）。
     閂選單再開會重建選單，確認狀態自動還原。 */
  var cp = $("#clearProg"), cpCancel = $("#clearProgCancel");
  function disarmClearProg(msg) {
    if (!cp) return;
    cp.removeAttribute("data-arm");
    cp.textContent = "清除全部學習進度";
    if (cpCancel) cpCancel.hidden = true;
    var m = $("#clearProgMsg"); if (m) m.textContent = msg || "";
  }
  if (cpCancel) cpCancel.addEventListener("click", function (ev) {
    disarmClearProg("已取消，學習進度冇郁。");
    if (!ev.detail && cp) cp.focus();
  });
  if (cp) cp.addEventListener("click", function (ev) {
    if (cp.getAttribute("data-arm")) {
      Store.clearAll();
      disarmClearProg("已清除晒學咗、收藏同測驗記錄。");
      refreshProgressBits();
      render();
    } else {
      cp.setAttribute("data-arm", "1");
      cp.textContent = "確認清除";
      if (cpCancel) cpCancel.hidden = false;
      var m = $("#clearProgMsg");
      if (m) m.textContent = "真係清除全部學習進度？撳「確認清除」先清，撳「取消」唔清。";
      if (!ev.detail && cpCancel) cpCancel.focus();
    }
  });
}
function syncSegThumb(seg, buttons) {
  if (!seg) return;
  var idx = 0;
  buttons.forEach(function (b, i) { if (b.classList.contains("on")) idx = i; });
  seg.style.setProperty("--seg-i", idx);
  seg.style.setProperty("--seg-n", buttons.length || 2);
}
function syncDrawerSettings() {
  $all("#segGender button").forEach(function (b) { var on = b.getAttribute("data-g") === Prefs.gender; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  $all("#segThai button").forEach(function (b) { var on = (b.getAttribute("data-t") === "1") === Prefs.showThai; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  syncSegThumb($("#segGender"), $all("#segGender button"));
  syncSegThumb($("#segThai"), $all("#segThai button"));
  var sel = $("#selSpeed"); if (sel) sel.value = String(Prefs.speed);
}
function syncGenderBtn() { var b = $("#genderBtn"); b.textContent = Prefs.gender === "m" ? "男聲 ครับ" : "女聲 ค่ะ"; b.setAttribute("aria-pressed", Prefs.gender === "m" ? "true" : "false"); }
/* 開合選單：CSS transition 做 fade＋slide（見 style.css），
   呢度只切 class 同無障礙狀態。閂嗰陣即刻 inert＋aria-hidden，
   退場途中入面啲掣撳唔到、Tab 唔到；focus 喺選單入面就先
   還返俾漢堡掣，唔好俾 focus 跌去隱形元素或者成頁唔見。 */
function openDrawer() {
  if (META) buildDrawer(META);
  var d = $("#drawer");
  d.removeAttribute("inert");
  d.setAttribute("aria-hidden", "false");
  d.classList.add("show");
  $("#scrim").classList.add("show");
  $("#menuBtn").setAttribute("aria-expanded", "true");
}
function closeDrawer() {
  var d = $("#drawer");
  if (!d.classList.contains("show")) return;
  if (d.contains(document.activeElement)) $("#menuBtn").focus();
  d.setAttribute("inert", "");
  d.setAttribute("aria-hidden", "true");
  d.classList.remove("show");
  $("#scrim").classList.remove("show");
  $("#menuBtn").setAttribute("aria-expanded", "false");
}
$("#menuBtn").addEventListener("click", openDrawer);
$("#scrim").addEventListener("click", closeDrawer);
document.addEventListener("keydown", function (ev) {
  if (ev.key === "Escape") closeDrawer();
});
$("#genderBtn").addEventListener("click", function () {
  Prefs.gender = Prefs.gender === "m" ? "f" : "m";
  Store.savePrefs();
  applyGender();
});

/* ================================================================
   全屏＋安裝做 app（PWA）
   兩條路收埋網址列同瀏覽器介面：
   1. 全屏掣（header＋選單）：requestFullscreen 即刻全屏，
      Esc／再撳一次退出。唔支援嘅環境（例如 iPhone Safari、
      嵌入式 webview）成粒掣收埋，唔出死掣。
   2. 安裝做 app：assets/manifest.webmanifest（display fullscreen）
      ＋ icon，手機「加到主畫面」／電腦 Chrome 安裝之後，
      由圖示開就係全屏，冇網址列。Chrome 俾安裝提示嗰陣
      選單會多粒「安裝做 App」一撳就裝。
   已經用 app 模式開緊（standalone／fullscreen）就唔使再出
   全屏同安裝掣，選單淨係講返而家已經全屏。
   離線 service worker 見檔案尾 registerServiceWorker：有網永遠載最新版。
   ================================================================ */
var FS_ICON_EXPAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
var FS_ICON_COMPRESS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';
var deferredInstallPrompt = null;

function isInstalledApp() {
  if (window.navigator && navigator.standalone) return true; /* iOS 主畫面開 */
  if (!window.matchMedia) return false;
  return window.matchMedia("(display-mode: fullscreen)").matches ||
         window.matchMedia("(display-mode: standalone)").matches ||
         window.matchMedia("(display-mode: minimal-ui)").matches;
}
function fullscreenSupported() {
  var el = document.documentElement;
  return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
            (el.requestFullscreen || el.webkitRequestFullscreen));
}
function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}
function toggleFullscreen() {
  if (fullscreenElement()) {
    var exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) { var p = exit.call(document); if (p && p.catch) p.catch(function () {}); }
    return;
  }
  var el = document.documentElement;
  var req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  try {
    /* navigationUI hide：支援嘅瀏覽器連導覽列都收埋，投入感再多啲；
       唔支援 options 嘅舊瀏覽器會 throw，退返無參數再試 */
    var r = el.requestFullscreen ? req.call(el, { navigationUI: "hide" }) : req.call(el);
    if (r && r.catch) r.catch(function () {
      try { var r2 = req.call(el); if (r2 && r2.catch) r2.catch(fsFailed); } catch (e) { fsFailed(); }
    });
  } catch (e) {
    try { var r3 = req.call(el); if (r3 && r3.catch) r3.catch(fsFailed); } catch (e2) { fsFailed(); }
  }
}
function fsFailed() {
  toast({ type: "error", title: "呢個瀏覽器唔俾全屏", detail: "可以喺選單睇「全屏同安裝」，加到主畫面／安裝做 App 之後開就係全屏。" });
}
function syncFullscreenUI() {
  var installed = isInstalledApp();
  var canFs = fullscreenSupported() && !installed;
  var inFs = !!fullscreenElement();
  var hb = $("#fsBtn");
  if (hb) {
    hb.hidden = !canFs;
    setHtml(hb, inFs ? FS_ICON_COMPRESS : FS_ICON_EXPAND);
    hb.setAttribute("aria-label", inFs ? "退出全屏" : "進入全屏");
    hb.title = inFs ? "退出全屏（Esc）" : "全屏";
  }
  var db = $("#drawerFsBtn");
  if (db) { db.hidden = !canFs; db.textContent = inFs ? "退出全屏" : "全屏模式（收埋網址列）"; }
  var ib = $("#drawerInstallBtn");
  if (ib) ib.hidden = !(deferredInstallPrompt && !installed);
  var hint = $("#installHint");
  if (hint && installed) hint.textContent = "而家已經係全屏 app 模式開緊，冇網址列。想退出就用系統嘅返回／主畫面手勢。";
}
function promptInstall() {
  if (!deferredInstallPrompt) return;
  var ev = deferredInstallPrompt;
  deferredInstallPrompt = null;
  closeDrawer();
  /* 彈 Chrome 嘅安裝確認（BeforeInstallPromptEvent 嘅方法，唔係 window 嗰個） */
  var showInstallPrompt = ev.prompt.bind(ev);
  showInstallPrompt();
  if (ev.userChoice && ev.userChoice.then) {
    ev.userChoice.then(function (choice) {
      if (choice && choice.outcome === "accepted") {
        toast({ type: "success", title: "安裝好喇", detail: "之後撳主畫面／桌面嘅「泰文學習」圖示開，就係全屏，冇網址列。" });
      }
      syncFullscreenUI();
    }).catch(function () { syncFullscreenUI(); });
  } else syncFullscreenUI();
}
$("#fsBtn").addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", syncFullscreenUI);
document.addEventListener("webkitfullscreenchange", syncFullscreenUI);
window.addEventListener("beforeinstallprompt", function (ev) {
  ev.preventDefault(); /* 唔好彈瀏覽器自己嗰個提示，改喺選單出「安裝做 App」掣 */
  deferredInstallPrompt = ev;
  syncFullscreenUI();
});
window.addEventListener("appinstalled", function () {
  deferredInstallPrompt = null;
  syncFullscreenUI();
});
if (window.matchMedia) {
  ["fullscreen", "standalone"].forEach(function (mode) {
    var mq = window.matchMedia("(display-mode: " + mode + ")");
    if (mq.addEventListener) mq.addEventListener("change", syncFullscreenUI);
  });
}
syncFullscreenUI();

/* ================================================================
   男女聲切換：原地換字，唔成頁重繪。
   唔可以嗌 render() — render() 會 scrollTo(0,0) 兼重寫成頁
   innerHTML，用戶碌到邊、展開咗邊啲卡都會冇晒。
   做法：句子卡／情景答案／例句（句子例句、詞庫例句、文法例句、
   造句練習答案）渲染嗰陣，將女版同男版泰文＋拼音一齊
   寫入 data-gth-f/m、data-grom-f/m 屬性（逐詞卡入面嘅禮貌尾／
   代詞卡就用 data-gf/gm 標記泰文、拼音同中文解釋），朗讀掣就喺
   SPK 登記表留低兩版文本；切換嗰陣淨係換 textContent 同
   登記表文本，捲動位置、展開狀態、輸入緊嘅嘢全部原封不動。
   產生器頁嘅句子係即場砌出嚟、冇得逐行標記，嗰頁改用佢自己嘅
   soft 重繪（唔跳頂、保留輸入焦點）。 */
function gThHtml(o) {
  if (!Prefs.showThai) return "";
  return '<div class="thline th" lang="th" data-gth-f="' + esc(o.th) + '" data-gth-m="' + esc(o.th_m || o.th) + '">' + esc(phraseTh(o)) + "</div>";
}
function gRomHtml(o) {
  return '<div class="romline rom" data-grom-f="' + esc(o.rom) + '" data-grom-m="' + esc(o.rom_m || o.rom) + '">' + esc(phraseRom(o)) + "</div>";
}
function gPair(o) { return { f: o.th, m: o.th_m || o.th }; }
/* 逐詞卡入面細 span 嘅男女版標記（泰文／拼音／中文解釋共用）：
   冇男版或者兩版一樣就出普通 span，唔加屬性。 */
function gText(cls, f, m) {
  if (!m || m === f) return '<span class="' + cls + '">' + esc(f) + "</span>";
  return '<span class="' + cls + '" data-gf="' + esc(f) + '" data-gm="' + esc(m) + '">' +
    esc(Prefs.gender === "m" ? m : f) + "</span>";
}
function applyGender() {
  syncGenderBtn();
  syncDrawerSettings();
  var m = Prefs.gender === "m";
  $all("[data-gth-f]").forEach(function (el) { el.textContent = m ? el.getAttribute("data-gth-m") : el.getAttribute("data-gth-f"); });
  $all("[data-grom-f]").forEach(function (el) { el.textContent = m ? el.getAttribute("data-grom-m") : el.getAttribute("data-grom-f"); });
  $all("[data-gf]").forEach(function (el) { el.textContent = m ? el.getAttribute("data-gm") : el.getAttribute("data-gf"); });
  SPK.forEach(function (it) { if (it.textF != null) it.text = m ? it.textM : it.textF; });
  if (parseHash().head === "generator" && EXTRAS) renderGeneratorSoft(EXTRAS);
  /* 跟讀頁：切男女聲清舊錄音同發音檢查結果（practice-shadow.js） */
  if (typeof shadowGenderChanged === "function") shadowGenderChanged();
}

/* ---------- 平滑捲動小工具 ----------
   用戶開咗系統「減少動態」就全部即時跳，唔好夾硬平滑。 */
function reduceMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
function smoothBehavior() { return reduceMotion() ? "auto" : "smooth"; }

/* ---------- 返頂掣 ---------- */
var toTopShown = false;
window.addEventListener("scroll", function () {
  /* 捲動每幀都觸發，狀態冇變就唔好掂 DOM，唔好同捲動搶主線程 */
  var show = window.scrollY > 600;
  if (show === toTopShown) return;
  toTopShown = show;
  $("#toTop").classList.toggle("show", show);
}, { passive: true });
$("#toTop").addEventListener("click", function () {
  stopPageScrollAnim(); /* 停咗滾輪緩動先，唔好兩邊搶捲動位置 */
  window.scrollTo({ top: 0, behavior: smoothBehavior() });
});

/* ---------- 分類 chip 行：桌面拖拉＋滾輪橫移 ----------
   chip 行本身 overflow-x:auto，手機觸控橫掃原生支援；但桌面
   滑鼠冇得拖、滾輪又只識直移，所以補返兩樣。用事件委派
   （document 層）一次過覆蓋所有頁嘅 .chiprow（主頁、句子／
   分類頁、詞語頁 stage／group 行），之後 render 出嚟嘅新行
   唔使再綁。觸控（pointerType touch）完全唔掂，交返俾
   瀏覽器原生橫掃，chip 點擊照舊。 */
var chipDrag = null;         /* 進行中嘅滑鼠拖拉狀態 */
var chipClickBlockUntil = 0; /* 拖完放手嗰下 click 要吞咗，唔好誤觸 chip */
/* chip 行平滑動畫：滾輪唔再一格格跳，改做向目標位置緩動（target）；
   拖拉放手就用放手速度慣性滑行（vel，px/ms）慢慢減速。
   每行一個狀態存 WeakMap，render 換走舊行會自動回收。 */
var chipAnim = typeof WeakMap === "function" ? new WeakMap() : null;
function chipAnimOf(row) {
  var st = chipAnim ? chipAnim.get(row) : row.__chipAnim;
  if (!st) {
    st = { raf: 0, target: null, vel: 0, lastT: 0 };
    if (chipAnim) chipAnim.set(row, st); else row.__chipAnim = st;
  }
  return st;
}
function stopChipAnim(row) {
  var st = chipAnim ? chipAnim.get(row) : row.__chipAnim;
  if (!st) return;
  if (st.raf) cancelAnimationFrame(st.raf);
  st.raf = 0; st.target = null; st.vel = 0;
}
function runChipAnim(row) {
  var st = chipAnimOf(row);
  if (st.raf) return;
  st.lastT = performance.now();
  var step = function (now) {
    st.raf = 0;
    if (!row.isConnected) { st.target = null; st.vel = 0; return; }
    var dt = Math.min(50, Math.max(1, now - st.lastT));
    st.lastT = now;
    var max = row.scrollWidth - row.clientWidth;
    if (st.target != null) {
      var diff = st.target - row.scrollLeft;
      if (Math.abs(diff) < 0.4) { row.scrollLeft = st.target; st.target = null; return; }
      /* 指數緩動，時間常數約 110ms：起步唔會一格彈出去，
         收尾慢慢貼埋目標；dt 正規化，60Hz／120Hz 手感一致 */
      row.scrollLeft += diff * (1 - Math.exp(-dt / CHIP_EASE_TAU_MS));
    } else if (st.vel) {
      row.scrollLeft += st.vel * dt;
      st.vel *= Math.exp(-dt / CHIP_INERTIA_TAU_MS); /* 慣性衰減，約 0.42 秒時間常數，滑得耐啲先停 */
      if (Math.abs(st.vel) < 0.012 || row.scrollLeft <= 0 || row.scrollLeft >= max) { st.vel = 0; return; }
    } else return;
    st.raf = requestAnimationFrame(step);
  };
  st.raf = requestAnimationFrame(step);
}

/* ---------- 分類 bar 位置保留（2026-12-28 用戶 bug） ----------
   手機橫掃分類 bar 去到後面分類，撳完 re-render 唔准將 bar
   snap 返開頭（scrollLeft 重置 0），亦唔准 scrollIntoView
   center 亂跳：active chip 本來可見就完全唔郁條 bar，唔可見
   先用最少移動捲到啱啱可見。同頁切換分類同時保留頁面
   垂直位置；真換頁先去頁頂（app.js render 分辨）。 */
function captureChipState() {
  var rows = {};
  $all(".chiprow").forEach(function (row, i) { rows[row.id || ("row" + i)] = row.scrollLeft; });
  var wrap = $(".chiprowwrap");
  /* chip bar 係 sticky，捲到好深都撳到分類；切換後停喺內容
     開頭（bar 下面）先即刻睇到新分類，唔好停喺新內容中間 */
  var contentStart = wrap ? Math.max(0, wrap.offsetTop - HEADER_OFFSET_PX) : window.scrollY;
  return { y: window.scrollY, rows: rows, contentStart: contentStart };
}
function restoreChipState(state) {
  if (!state) return;
  $all(".chiprow").forEach(function (row, i) {
    var v = state.rows[row.id || ("row" + i)];
    if (typeof v === "number") { stopChipAnim(row); row.scrollLeft = v; }
  });
  window.scrollTo(0, state.y);
  ensureActiveChipsVisible();
}
function ensureActiveChipsVisible() {
  $all(".chiprow").forEach(function (row) {
    var chip = row.querySelector(".chip.on");
    if (!chip) return;
    var left = chip.offsetLeft, right = left + chip.offsetWidth;
    if (left >= row.scrollLeft && right <= row.scrollLeft + row.clientWidth) return; /* 已可見：唔郁 */
    stopChipAnim(row);
    row.scrollLeft = left < row.scrollLeft ? Math.max(0, left - 8) : right - row.clientWidth + 8;
  });
}
/* 非同步 render（分類頁等數據）完成前內容未夠高，捲唔到目標
   位置：短時間內逐幀重試，內容夠高即停；用戶一掂即取消，
   唔同用戶搶捲動。 */
var pendingScrollCancel = null;
function restoreChipStateSoon(state) {
  if (!state) return;
  if (pendingScrollCancel) pendingScrollCancel();
  var frames = 0, done = false;
  var cancel = function () { done = true; window.removeEventListener("touchstart", cancel); window.removeEventListener("wheel", cancel); window.removeEventListener("pointerdown", cancel); };
  pendingScrollCancel = cancel;
  window.addEventListener("touchstart", cancel, { passive: true });
  window.addEventListener("wheel", cancel, { passive: true });
  window.addEventListener("pointerdown", cancel);
  var tick = function () {
    if (done) return;
    restoreChipState(state);
    frames += 1;
    var tallEnough = document.documentElement.scrollHeight >= state.y + window.innerHeight * 0.5;
    if ((tallEnough && Math.abs(window.scrollY - state.y) < 2) || frames > 240) { cancel(); return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function chipRowOf(ev) {
  var t = ev.target;
  return t && t.closest ? t.closest(".chiprow") : null;
}
document.addEventListener("pointerdown", function (ev) {
  var row = chipRowOf(ev);
  if (row) stopChipAnim(row); /* 撳住嗰行就停慣性，唔好同手指／滑鼠打交 */
  if (ev.pointerType !== "mouse" || ev.button !== 0) return;
  if (!row || row.scrollWidth <= row.clientWidth) return;
  chipDrag = {
    row: row, id: ev.pointerId, startX: ev.clientX, startLeft: row.scrollLeft,
    moved: false, lastT: ev.timeStamp, vel: 0,
    samples: [{ t: ev.timeStamp, left: row.scrollLeft }]
  };
});
document.addEventListener("pointermove", function (ev) {
  if (!chipDrag || ev.pointerId !== chipDrag.id) return;
  var dx = ev.clientX - chipDrag.startX;
  if (!chipDrag.moved) {
    if (Math.abs(dx) < 5) return; /* 未過門檻當普通點擊，唔好郁 */
    chipDrag.moved = true;
    chipDrag.row.classList.add("dragging");
    try { chipDrag.row.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  ev.preventDefault();
  /* 高更新率滑鼠一幀入面有幾個 move 事件，攞最新嗰個位置跟手最貼 */
  var coalesced = ev.getCoalescedEvents ? ev.getCoalescedEvents() : null;
  var lastEv = coalesced && coalesced.length ? coalesced[coalesced.length - 1] : ev;
  chipDrag.row.scrollLeft = chipDrag.startLeft - (lastEv.clientX - chipDrag.startX); /* 1:1 跟手，唔緩動 */
  /* 放手速度用最近約 120ms 嘅位置樣本計平均，唔好俾單幀抖動
     或者拖拉初期嘅慢速污染，慣性先至跟返放手嗰下嘅真速度 */
  var now = ev.timeStamp;
  chipDrag.samples.push({ t: now, left: chipDrag.row.scrollLeft });
  while (chipDrag.samples.length > 2 && now - chipDrag.samples[0].t > 120) chipDrag.samples.shift();
  var first = chipDrag.samples[0];
  if (now - first.t >= 30) chipDrag.vel = (chipDrag.row.scrollLeft - first.left) / (now - first.t);
  chipDrag.lastT = now;
});
function endChipDrag(ev) {
  if (!chipDrag || ev.pointerId !== chipDrag.id) return;
  var drag = chipDrag;
  chipDrag = null;
  drag.row.classList.remove("dragging");
  if (!drag.moved) return;
  chipClickBlockUntil = Date.now() + CHIP_CLICK_BLOCK_MS;
  /* 放手慣性：啱啱仲郁緊先滑（停低超過 90ms 先放手就唔好自己走） */
  if (ev.type === "pointerup" && !reduceMotion() &&
      ev.timeStamp - drag.lastT < 90 && Math.abs(drag.vel) > 0.08) {
    var st = chipAnimOf(drag.row);
    st.target = null;
    st.vel = Math.max(-3, Math.min(3, drag.vel));
    runChipAnim(drag.row);
  }
}
document.addEventListener("pointerup", endChipDrag);
document.addEventListener("pointercancel", endChipDrag);
/* 拖完放手瀏覽器會補發 click：capture 階段吞咗佢，
   唔俾佢觸發 chip 連結／詞語頁 stage、group 掣。 */
document.addEventListener("click", function (ev) {
  if (Date.now() < chipClickBlockUntil && chipRowOf(ev)) {
    chipClickBlockUntil = 0;
    ev.preventDefault();
    ev.stopPropagation();
  }
}, true);
/* chip 多數係 <a>，唔阻止嘅話拖拉會變成拖連結（ghost 圖）。 */
document.addEventListener("dragstart", function (ev) {
  if (chipRowOf(ev)) ev.preventDefault();
});
/* 滾輪喺 chip 行上面：直碌轉橫移。已經捲到盡頭嗰個方向就
   放返俾頁面直捲，唔好困住滾輪；Ctrl+滾輪（縮放）唔掂。 */
document.addEventListener("wheel", function (ev) {
  if (ev.ctrlKey) return;
  var row = chipRowOf(ev);
  if (!row) return;
  var max = row.scrollWidth - row.clientWidth;
  if (max <= 0) return;
  var delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
  if (ev.deltaMode === 1) delta *= 16;                    /* 行數模式（Firefox 滾輪） */
  else if (ev.deltaMode === 2) delta *= row.clientWidth;  /* 頁數模式 */
  if (!delta) return;
  var st = chipAnimOf(row);
  var base = st.target != null ? st.target : row.scrollLeft;
  if ((delta < 0 && base <= 0) || (delta > 0 && base >= max)) return;
  ev.preventDefault();
  var target = Math.max(0, Math.min(max, base + delta));
  if (reduceMotion()) { stopChipAnim(row); row.scrollLeft = target; return; }
  st.vel = 0;
  st.target = target; /* 連續碌會累積目標，動畫器緩動追上去，手感順滑 */
  runChipAnim(row);
}, { passive: false });

/* ---------- 頁面直捲：滾輪緩動 ----------
   滑鼠滾輪一格格跳（每格約 100px 即時到位）係捲動唔順嘅主因，
   所以同 chip 行一樣：滾輪只累積目標位置，rAF 用指數緩動
   （時間常數約 90ms）追上去，連續碌會疊加，停碌就慢慢貼埋，
   唔一格格、又唔會拖泥帶水 lag。
   只接管滾輪：觸控橫掃／直掃、鍵盤、拖 scrollbar 全部交返
   原生（原生觸控慣性本身已經順，唔好同佢打交）。
   唔用 CSS scroll-behavior:smooth——嗰個會令換頁 scrollTo(0,0)
   同自動收合補償都變慢慢碌；呢度換頁／撳掣／鍵盤捲動一律即刻
   停咗緩動（stopPageScrollAnim），跳頂照舊即時。
   用戶開咗「減少動態」就完全唔接管，交返瀏覽器。 */
var pageScroll = { raf: 0, target: null, lastT: 0, lastY: 0 };
var drawerEl = $("#drawer"); /* 滾輪事件好密，唔好每次 querySelector */
function pageMaxScroll() {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}
function stopPageScrollAnim() {
  if (pageScroll.raf) cancelAnimationFrame(pageScroll.raf);
  pageScroll.raf = 0;
  pageScroll.target = null;
}
/* 版面高度喺緩動途中變咗（例如展開區喺畫面上方自動收合，
   JS 補償咗捲動位置）：目標同預期位置一齊平移返同等距離，
   動畫先至會去返同一段內容，唔會彈返轉頭。 */
function adjustPageScrollAnim(dy) {
  if (pageScroll.target == null) return;
  pageScroll.target = Math.max(0, pageScroll.target + dy);
  pageScroll.lastY += dy;
}
function runPageScrollAnim() {
  if (pageScroll.raf) return;
  pageScroll.lastT = performance.now();
  pageScroll.lastY = window.scrollY;
  var step = function (now) {
    pageScroll.raf = 0;
    if (pageScroll.target == null) return;
    /* 實際位置同我哋上一幀 set 嘅差太遠 = 有其他嘢郁咗捲動
       （拖 scrollbar、觸控、鍵盤、換頁跳頂、原生平滑捲動），
       即刻放手，唔好同用戶搶。 */
    if (Math.abs(window.scrollY - pageScroll.lastY) > 3) { pageScroll.target = null; return; }
    var dt = Math.min(50, Math.max(1, now - pageScroll.lastT));
    pageScroll.lastT = now;
    /* 內容高度可能啱啱變咗（收合／換組），每幀夾返目標入範圍 */
    pageScroll.target = Math.max(0, Math.min(pageMaxScroll(), pageScroll.target));
    var diff = pageScroll.target - window.scrollY;
    if (Math.abs(diff) < 0.4) {
      window.scrollTo(0, pageScroll.target);
      pageScroll.target = null;
      return;
    }
    window.scrollTo(0, window.scrollY + diff * (1 - Math.exp(-dt / 90)));
    pageScroll.lastY = window.scrollY;
    pageScroll.raf = requestAnimationFrame(step);
  };
  pageScroll.raf = requestAnimationFrame(step);
}
/* 呢個 handler 要排喺 chip 行 wheel handler 之後登記：
   chip 行食咗嘅滾輪會 defaultPrevented，呢度直接跳過；
   chip 行捲到盡頭放返出嚟嗰啲，先至由頁面緩動接手。 */
document.addEventListener("wheel", function (ev) {
  if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
  if (reduceMotion()) return;
  if (!ev.deltaY || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
  /* 抽屜開住嗰陣唔好捲後面頁面；textarea／select 入面嘅滾輪
     係佢哋自己嘅（捲內容／揀選項），唔好搶。 */
  if (drawerEl.classList.contains("show")) return;
  var t = ev.target;
  if (t && t.closest && t.closest("textarea, select, [contenteditable]")) return;
  var delta = ev.deltaY;
  if (ev.deltaMode === 1) delta *= 32;                     /* 行數模式（Firefox）：一格 3 行 ≈ 96px，同 Chrome 一格睇齊 */
  else if (ev.deltaMode === 2) delta *= window.innerHeight * 0.9; /* 頁數模式 */
  var max = pageMaxScroll();
  var base = pageScroll.target != null ? pageScroll.target : window.scrollY;
  /* 已經喺頂／底再向外碌：放返原生（overscroll 回彈等），唔好困住 */
  if ((delta < 0 && base <= 0) || (delta > 0 && base >= max)) return;
  ev.preventDefault();
  pageScroll.target = Math.max(0, Math.min(max, base + delta));
  runPageScrollAnim();
}, { passive: false });
/* 用戶用其他方法捲動（撳住拖、觸控、鍵盤）嗰陣即刻停緩動 */
document.addEventListener("pointerdown", stopPageScrollAnim);
document.addEventListener("touchstart", stopPageScrollAnim, { passive: true });
document.addEventListener("keydown", function (ev) {
  var t = ev.target;
  if (t && t.closest && t.closest("input, textarea, select, [contenteditable]")) return;
  if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].indexOf(ev.key) >= 0) {
    stopPageScrollAnim();
  }
});
