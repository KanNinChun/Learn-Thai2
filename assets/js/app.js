/* ================================================================
   assets/js/app.js — 主路由 render()、開站啟動同 service worker 登記（離線學習）。
     最後一個載入：前面啲檔案定義好晒先行啟動。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";
var UPDATE_BAR_REMOVE_MS = 350; /* 更新提示條退場後移除（同 chip 封鎖 350 唔同意，唔合併） */

/* ================================================================
   主路由
   ================================================================ */
var META = null;
var EXTRAS = null;
var prevHash = location.hash || "#/";
/* 捲動位置記憶：返回上一頁還原到離開嗰陣嘅位置（連分類 bar
   橫向位置）；撳 tab／入新頁就照舊去頁頂。scrollRestoration
   交俾我哋自己管，唔好俾瀏覽器同 render 搶。 */
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
var scrollMemory = {};
var backNav = false;
window.addEventListener("popstate", function () { backNav = true; });
function routeFamily(hash) {
  var h = (hash || "").replace(/^#\//, "").split("/")[0];
  /* 句子列表↔分類、分類↔分類係同一版面撳分類 chip 切換 */
  if (h === "sentences" || h === "category") return "sentences";
  if (h === "scenarios") return "scenarios";
  return h;
}
function renderRoute() {
  var route = parseHash();
  var leavingHash = prevHash;
  var samePageSwitch = leavingHash !== (location.hash || "#/") &&
    routeFamily(leavingHash) === routeFamily(location.hash) &&
    (routeFamily(location.hash) === "sentences" ||
     (routeFamily(location.hash) === "scenarios" &&
      /#\/scenarios\/.+/.test(leavingHash) && /#\/scenarios\/.+/.test(location.hash)));
  /* 離開嗰頁嘅捲動位置記低，返回嗰陣還原 */
  if (leavingHash && leavingHash !== (location.hash || "#/")) {
    scrollMemory[leavingHash] = captureChipState();
  }
  /* 記低離開嗰頁做「繼續學習」：hash + 當時頁頂標題（分類名等） */
  if (prevHash && prevHash !== location.hash && prevHash !== "#/" && prevHash !== "#") {
    Store.setLast(prevHash, $("#hdrTitle").textContent);
  }
  if (routeFamily(leavingHash) === "scenarios" || routeFamily(leavingHash) === "scenario") {
    if (routeFamily(location.hash) !== "scenarios" && routeFamily(location.hash) !== "scenario" &&
        typeof scenSearchQ !== "undefined") scenSearchQ = "";
  }
  prevHash = location.hash || "#/";
  setChrome(route);
  Speak.stop();
  stopPageScrollAnim(); /* 換頁跳頂要即時，唔好俾滾輪緩動拉返落去 */
  /* 2026-12-28 用戶 bug：以前無條件 scrollTo(0,0)，撳分類 chip
     （hash route）成頁跳頂、分類 bar snap 返開頭，要重新橫掃。
     而家：同頁切換分類保留垂直位置＋bar 橫向位置；返回上一頁
     還原離開位置；真換頁（tab／新頁）先去頁頂。 */
  var restore = null;
  if (samePageSwitch && scrollMemory[leavingHash]) {
    var mem = scrollMemory[leavingHash];
    restore = { y: Math.min(mem.y, mem.contentStart), rows: mem.rows };
  }
  else if (backNav && scrollMemory[prevHash]) restore = scrollMemory[prevHash];
  else if (typeof scenRestoreOnReturn !== "undefined" && scenRestoreOnReturn === prevHash && scrollMemory[prevHash]) restore = scrollMemory[prevHash];
  if (typeof scenRestoreOnReturn !== "undefined") scenRestoreOnReturn = null;
  backNav = false;
  if (restore) restoreChipStateSoon(restore);
  else window.scrollTo(0, 0);
  SPK = [];
  detailSeq = 0;
  if (!META) { loading(); return; }
  var head = route.head;
  /* 非同步載入期間用戶可能已經轉咗頁：render 前確認仲喺
     同一頁，唔好俾遲到嘅舊頁 render 蓋過而家嗰頁。 */
  var routeHash = location.hash;
  var stillHere = function () { return location.hash === routeHash; };
  if (head === "" ) { renderHome(META); return; }
  if (head === "search") { renderSearchPage(META, route.tail); return; }
  if (head === "sentences") { renderSentences(META); return; }
  if (head === "category") { loading(); Promise.all([loadData(), ensureProgressReady()]).then(function (a) { if (stillHere()) { SPK = []; renderCategory(META, a[0], route.tail); } }).catch(loadError); return; }
  if (head === "dialogues") { loading(); loadData().then(function (d) { if (stillHere()) { SPK = []; renderDialogues(d); } }).catch(loadError); return; }
  if (head === "guide" || head === "appendix") { loading(); Promise.all([loadData(), loadExtras()]).then(function (a) { EXTRAS = a[1]; if (stillHere()) { SPK = []; renderGuideAppendix(a[0], a[1], head === "appendix"); } }).catch(loadError); return; }
  if (head === "roadmap") { loading(); loadData().then(function (d) { if (stillHere()) renderPath(d, META, route.tail); }).catch(loadError); return; }
  if (head === "path") { loading(); loadData().then(function (d) { if (stillHere()) renderPath(d, META, route.tail); }).catch(loadError); return; }
  if (head === "vocab") { loading(); Promise.all([loadVocab(), ensureProgressReady()]).then(function (a) { if (stillHere()) { SPK = []; renderVocab(a[0], route.tail); } }).catch(loadError); return; }
  if (head === "scenarios") { loading(); Promise.all([loadScenarios(), ensureProgressReady()]).then(function (a) { if (stillHere()) renderScenarios(a[0], route.tail); }).catch(loadError); return; }
  if (head === "scenario") { loading(); loadScenarios().then(function (p) { if (stillHere()) { SPK = []; renderScenario(p, route.tail); } }).catch(loadError); return; }
  /* 練習各項各自一頁（2026-12-28 用戶要求）：#/practice
     淨係列表，撳邊項先入邊頁載邊樣。舊連結跳去對應新頁，
     收藏同進度 id／欄位全部唔受影響：
     #/grammar/exercises → #/practice/exercises（造句）
     #/review → #/practice/review（今日溫習）
     #/quiz → #/practice/quiz（詞彙測驗） */
  if (head === "grammar" && route.tail === "exercises") { location.hash = "#/practice/exercises"; return; }
  if (head === "review") { location.hash = "#/practice/review"; return; }
  if (head === "quiz") { location.hash = "#/practice/quiz"; return; }
  if (head === "grammar") { loading(); loadGrammar().then(function (p) { if (stillHere()) { SPK = []; renderGrammar(p, route.tail === "patterns" || route.tail === "function-words" ? route.tail : null); } }).catch(loadError); return; }
  if (head === "practice" && route.tail === "review") { loading(); renderReview(); return; }
  if (head === "practice" && route.tail === "quiz") { loading(); loadExtras().then(function (x) { EXTRAS = x; if (stillHere()) { SPK = []; renderQuiz(x); } }).catch(loadError); return; }
  if (head === "practice" && !route.tail) {
    /* 列表卡進度摘要要準：等進度登記／遷移好先 render，
       唔好先出錯數字再跳。淨係 registry，唔載題池。 */
    loading();
    ensureProgressReady().then(function () { if (stillHere()) renderPractice(META, ""); }).catch(function () { if (stillHere()) renderPractice(META, ""); });
    return;
  }
  if (head === "practice") { renderPractice(META, route.tail); return; }
  if (head === "favorites") { loading(); renderFavorites(); return; }
  if (head === "backup") { renderBackup(); return; }
  if (head === "slang") { loading(); loadExtras().then(function (x) { EXTRAS = x; if (stillHere()) { SPK = []; renderSlang(x); } }).catch(loadError); return; }
  if (head === "songs") { loading(); loadExtras().then(function (x) { EXTRAS = x; if (stillHere()) { SPK = []; renderSongs(x); } }).catch(loadError); return; }
  if (head === "generator") { loading(); loadExtras().then(function (x) { EXTRAS = x; if (stillHere()) { SPK = []; renderGenerator(x); } }).catch(loadError); return; }
  renderHome(META);
}
/* 錯誤邊界：render 出錯出友善畫面（重載／返回主頁），唔白屏 */
function render() {
  try { renderRoute(); }
  catch (e) { logError(e); setHtml(viewEl(), loadFailHtml("呢頁載入唔到，試下重新載入。")); }
}
window.addEventListener("hashchange", render);

/* ---------- 啟動 ----------
   首屏關鍵路徑淨係載 meta.json（約 20KB）：主頁、選單、統計全部靠佢
   就 render 到。跟住 ensureProgressReady 喺背景登記收藏去重：
   v3 用戶淨載 registry.json（約 58KB），舊格式進度先載
   data＋vocab 遷移（見 ensureProgressReady）。extras／data／
   vocab／scenarios／grammar 全部入到嗰頁先按需載入，唔再
   開頁背景預熱幾 MB。會顯示進度嘅頁面 render 前會等埋
   ensureProgressReady，保證唔會顯示錯進度。 */
syncGenderBtn();
loadMeta().then(function (meta) {
  META = meta;
  buildDrawer(META);
  __booted = true;
  render();
  Speak.updateVoiceHint();
  ensureProgressReady();
}).catch(function () {
  setHtml(viewEl(), loadFailHtml("內容載入失敗，可能係網絡問題。"));
});

/* ---------- service worker（離線學習） ----------
   手寫 sw.js，策略同更新流程見嗰份檔案開頭。呢度只負責登記
   同出更新提示：有新版等緊就出「有新版，撳一下更新」，用戶
   撳更新先啟用新版兼 reload，撳稍後就收起提示繼續學。
   登記唔到（file:// 開、非安全來源、快照環境冇 sw.js、
   舊瀏覽器唔支援）一律靜靜算數，網站照常行，唔好出錯。
   學習進度存 localStorage，同快取分開，更新唔會清走。 */
(function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" &&
      location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return;
  var reloading = false;
  /* 首次安裝嗰陣 sw.js activate 會 clients.claim()，一樣觸發
     controllerchange；嗰陣本來冇舊版控制緊，唔好 reload 打斷
     用戶學緊嘅嘢。只有原本已經有舊版、用戶撳咗更新先 reload。 */
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  function showUpdatePrompt(worker) {
    if (document.getElementById("swUpdate")) return;
    var bar = document.createElement("div");
    bar.id = "swUpdate";
    bar.setAttribute("role", "status");
    setHtml(bar, '<span class="grow">有新版，撳一下更新</span>' +
      '<button type="button" class="btn" id="swUpdateBtn">更新</button>' +
      '<button type="button" class="btn ghost" id="swLaterBtn">稍後</button>');
    document.body.appendChild(bar);
    requestAnimationFrame(function () { bar.classList.add("show"); });
    document.getElementById("swUpdateBtn").addEventListener("click", function () {
      bar.classList.remove("show");
      worker.postMessage({ type: "SKIP_WAITING" });
    });
    document.getElementById("swLaterBtn").addEventListener("click", function () {
      /* 同 toast 一樣向右滑出淡出先移除，唔好突然消失 */
      bar.classList.remove("show");
      setTimeout(function () { bar.remove(); }, UPDATE_BAR_REMOVE_MS);
    });
  }
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      /* 開頁嗰陣已經有新版等緊（上次撳咗稍後） */
      if (reg.waiting && navigator.serviceWorker.controller) showUpdatePrompt(reg.waiting);
      reg.addEventListener("updatefound", function () {
        var worker = reg.installing;
        if (!worker) return;
        worker.addEventListener("statechange", function () {
          /* 第一次安裝（冇舊版行緊）唔使提示；有舊版先係更新 */
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            showUpdatePrompt(worker);
          }
        });
      });
    }).catch(function () { /* 登記唔到照常行，唔好打擾用戶 */ });
  });
})();
