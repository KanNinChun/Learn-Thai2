/* ================================================================
   assets/js/toast.js — 全站 toast 提示（定版款式，唔好改款）。
     store.js 之後載入；款式／時間／堆疊行為同搬檔前一模一樣，
     淨係抽 toastMsFor 出嚟俾 unit test 驗時間界線。
   ================================================================ */
"use strict";

var TOAST_LEN = { short: 24, mid: 60 }; /* toast 按文字長度揀顯示時間嘅界線 */
/* 顯示幾耐：呼叫方俾咗 ms 就用佢，冇就按文字長度
   短 1.2s／中 1.5s／長 2.2s（TOAST_MS 定義喺下面）。 */
function toastMsFor(len, msOverride) {
  if (msOverride) return msOverride;
  return len <= TOAST_LEN.short ? TOAST_MS.short
    : len <= TOAST_LEN.mid ? TOAST_MS.mid : TOAST_MS.long;
}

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
  var type = ownValue(TOAST_ICONS, opts.type) ? opts.type : "info";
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
  var wait = toastMsFor(len, opts.ms);
  el._toastTimer = setTimeout(function () { dismissToast(el); }, wait);
}
