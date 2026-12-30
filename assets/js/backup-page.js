/* ================================================================
   assets/js/backup-page.js — 進度備份／還原頁畫面。
     extras.js 之後載入；核心驗證／格式喺 backup.js，
     合併還原經 Store.importBackup，行為同搬檔前一樣。
   ================================================================ */
"use strict";

/* ================================================================
   進度備份／還原頁
   ================================================================ */
var ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/></svg>';
var ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
var ICON_UPLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 21h16"/></svg>';
function currentProgressSummary() {
  var q = Store.data().quiz;
  var ex = Store.data().ex || { done: 0, correct: 0 };
  var gm = Store.data().gm || {};
  var gameDone = GAME_IDS.reduce(function (n, id) { return n + ((gm[id] && gm[id].done) || 0); }, 0);
  var gameCorrect = GAME_IDS.reduce(function (n, id) { return n + ((gm[id] && gm[id].correct) || 0); }, 0);
  return {
    learnedPhrases: Store.count("lp"),
    learnedWords: Store.count("lw"),
    favorites: favTotalCount(),
    quizRuns: q.runs,
    quizBest: q.best,
    exerciseDone: ex.done,
    exerciseCorrect: ex.correct,
    gameDone: gameDone,
    gameCorrect: gameCorrect,
    mistakeTotal: Store.mistakeCounts().total,
    srsTotal: Store.srsCounts().total
  };
}
function backupSummaryHtml(s) {
  return '<div class="backup-summary">' +
    "<span>已學句子 <b>" + s.learnedPhrases + "</b></span>" +
    "<span>已學詞語 <b>" + s.learnedWords + "</b></span>" +
    "<span>收藏 <b>" + s.favorites + "</b> 項</span>" +
    "<span>測驗 <b>" + s.quizRuns + "</b> 次・最佳 <b>" + s.quizBest + "</b> 分</span>" +
    "<span>造句 <b>" + (s.exerciseDone || 0) + "</b> 題・答啱 <b>" + (s.exerciseCorrect || 0) + "</b> 題</span>" +
    "<span>遊戲 <b>" + (s.gameDone || 0) + "</b> 題・答啱 <b>" + (s.gameCorrect || 0) + "</b> 題</span>" +
    "<span>錯題本 <b>" + (s.mistakeTotal || 0) + "</b> 項</span>" +
    "<span>詞彙溫習 <b>" + (s.srsTotal || 0) + "</b> 隻詞</span>" +
    "</div>";
}
function formatBackupDate(iso) {
  if (!iso) return "冇記錄";
  var d = new Date(iso);
  if (!isFinite(d.getTime())) return "冇記錄";
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  return d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日 " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
function waitForProgressMigration() {
  /* 等舊進度轉好先備份，令備份盡量係現行 v3；等太耐就照備份舊格式，
     還原嗰邊識得遷移，唔好因為網絡慢就備份唔到。 */
  return Promise.race([
    ensureProgressReady(),
    new Promise(function (resolve) { setTimeout(resolve, WAIT_TIMEOUT_MS); })
  ]).catch(function () {});
}
function makeProgressBackupText() {
  return waitForProgressMigration().then(function () {
    var now = new Date();
    var backup = createProgressBackup(now);
    return { backup: backup, text: JSON.stringify(backup), fileName: progressBackupFileName(now) };
  });
}
function downloadTextFile(text, fileName) {
  if (!window.Blob || !window.URL || !URL.createObjectURL) return false;
  var url = null;
  try {
    url = URL.createObjectURL(new Blob([text], { type: "application/json;charset=utf-8" }));
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    return true;
  } catch (e) {
    if (url) { try { URL.revokeObjectURL(url); } catch (ignore) {} }
    return false;
  }
}
function copyTextFallback(text) {
  var ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  ta.style.top = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
  var ok = false;
  try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
  ta.remove();
  return ok;
}
function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(function () { return true; })
      .catch(function () { return copyTextFallback(text); });
  }
  return Promise.resolve(copyTextFallback(text));
}
function renderBackup() {
  var pendingBackup = null;
  setHtml(viewEl(), '<h2 class="page">進度備份／還原</h2>' +
    '<p class="lead">搬去新網址或者換手機之前，先喺舊網址備份，再喺新網址還原。進度跟住網址分開存，所以唔備份就帶唔過去。</p>' +
    '<div class="card flat"><div class="zh">而家呢個網址嘅進度</div>' +
      '<div id="backupCurrentSummary">' + backupSummaryHtml(currentProgressSummary()) + "</div>" +
      '<p class="note" style="margin-top:0">備份會包含學咗、收藏、測驗／造句／遊戲成績、「繼續學習」位置，同埋男女聲、顯示泰文字、朗讀語速設定。</p></div>' +
    '<h3 class="sec">1. 備份進度（喺舊網址做）</h3>' +
    '<div class="card flat"><p style="margin:0">下載一個 JSON 備份檔，或者複製備份碼，之後去新網址還原。手機唔想處理檔案，就用備份碼。</p>' +
      '<div class="backup-actions">' +
        '<button class="btn" id="backupDownloadBtn" type="button">' + ICON_DOWNLOAD + "下載備份檔</button>" +
        '<button class="btn ghost" id="backupCopyBtn" type="button">' + ICON_COPY + "複製備份碼</button>" +
      "</div>" +
      '<div class="backup-status" id="backupExportStatus" role="status" aria-live="polite"></div>' +
      '<div id="backupCodeWrap" style="display:none"><label class="small" for="backupCodeOut" style="display:block;margin-top:12px;font-weight:700">備份碼（長撳全選再複製）</label>' +
      '<textarea class="backup-code" id="backupCodeOut" readonly spellcheck="false"></textarea></div></div>' +
    '<h3 class="sec">2. 還原進度（喺新網址做）</h3>' +
    '<div class="card flat"><p style="margin:0">揀返備份檔，或者貼上備份碼。系統會先檢查格式，啱先俾你確認；還原用合併方式，唔會刪走呢個網址現有嘅學咗同收藏。</p>' +
      '<div class="backup-file-wrap" style="margin-top:10px">' +
        '<input class="backup-file" id="backupFileInput" type="file" accept=".json,application/json,text/plain" aria-label="揀備份檔還原">' +
        '<label class="btn ghost backup-file-label" for="backupFileInput" style="width:100%;min-height:42px">' + ICON_UPLOAD + "揀備份檔還原</label>" +
      "</div>" +
      '<p class="small dim" style="text-align:center;margin:10px 0 0">或者貼上備份碼</p>' +
      '<label class="small" for="backupPasteInput" style="display:block;margin-top:8px;font-weight:700">備份碼</label>' +
      '<textarea class="backup-code" id="backupPasteInput" placeholder="喺舊網址複製咗嘅備份碼，成段貼喺呢度" spellcheck="false" autocomplete="off"></textarea>' +
      '<button class="btn" id="backupPasteBtn" type="button" style="width:100%;min-height:42px;margin-top:10px">檢查備份碼並還原</button>' +
      '<div class="backup-status" id="backupImportStatus" role="status" aria-live="polite"></div>' +
      '<div class="backup-confirm" id="backupConfirm" role="alertdialog" aria-labelledby="backupConfirmTitle" aria-describedby="backupConfirmDesc"></div>' +
    "</div>" +
    '<p class="note">還原完成後會自動重新載入，進度即刻生效。舊版進度備份都還原到，系統會自動轉做現行格式；唔使清除瀏覽器資料。</p>');

  function showStatus(id, type, message) {
    var el = document.getElementById(id);
    if (!el) return;
    el.className = "backup-status show " + type;
    el.textContent = message;
  }
  function setExportBusy(busy) {
    ["backupDownloadBtn", "backupCopyBtn"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.disabled = busy;
    });
  }
  function revealBackupCode(text) {
    var wrap = document.getElementById("backupCodeWrap");
    var out = document.getElementById("backupCodeOut");
    if (!wrap || !out) return;
    wrap.style.display = "";
    out.value = text;
    out.focus();
    out.select();
    try { out.setSelectionRange(0, out.value.length); } catch (e) {}
  }
  function hideConfirm() {
    pendingBackup = null;
    var box = document.getElementById("backupConfirm");
    if (box) { box.className = "backup-confirm"; setHtml(box, ""); }
  }
  function prepareImport(text, sourceLabel) {
    var backup;
    try {
      backup = validateProgressBackupText(text);
    } catch (e) {
      hideConfirm();
      showStatus("backupImportStatus", "err", e && e.message ? e.message : "備份格式唔啱。冇寫入任何進度。");
      return;
    }
    pendingBackup = backup;
    var s = backup.summary;
    var summary = {
      learnedPhrases: s.learnedPhrases,
      learnedWords: s.learnedWords,
      favorites: s.favoritePhrases + s.favoriteWords + (s.favoriteExtra || 0),
      quizRuns: s.quizRuns,
      quizBest: s.quizBest,
      exerciseDone: s.exerciseDone || 0,
      exerciseCorrect: s.exerciseCorrect || 0,
      gameDone: s.gameDone || 0,
      gameCorrect: s.gameCorrect || 0,
      mistakeTotal: s.mistakeTotal || 0,
      srsTotal: s.srsTotal || 0
    };
    var box = document.getElementById("backupConfirm");
    if (!box) return;
    setHtml(box, '<h3 id="backupConfirmTitle" tabindex="-1">確認合併還原？</h3>' +
      '<p id="backupConfirmDesc">呢份備份嚟自' + esc(sourceLabel) + "，備份時間：" + esc(formatBackupDate(backup.exportedAt)) + "。</p>" +
      backupSummaryHtml(summary) +
      "<p>撳確認後，備份入面嘅學咗同收藏會合併入現時進度，<b>唔會刪走現有記錄</b>；測驗保留較好成績；男女聲、顯示同語速設定會跟備份。完成後會自動重新載入。</p>" +
      (backup.progress.v < Store.VERSION
        ? "<p>呢份係舊版進度格式，還原後會自動轉做現行格式；已經刪走嘅內容記錄會自動略過。</p>"
        : "") +
      '<div class="backup-actions">' +
        '<button class="btn ghost" id="backupCancelBtn" type="button">取消</button>' +
        '<button class="btn" id="backupConfirmBtn" type="button">確認合併還原</button>' +
      "</div>");
    box.className = "backup-confirm show";
    showStatus("backupImportStatus", "ok", "備份格式正確。請睇清楚下面內容，確認先會寫入進度。");
    $("#backupCancelBtn").addEventListener("click", function () {
      hideConfirm();
      showStatus("backupImportStatus", "ok", "已取消還原，現時進度冇改動。");
    });
    $("#backupConfirmBtn").addEventListener("click", function () {
      if (!pendingBackup) return;
      var confirmBtn = document.getElementById("backupConfirmBtn");
      var cancelBtn = document.getElementById("backupCancelBtn");
      if (confirmBtn) confirmBtn.disabled = true;
      if (cancelBtn) cancelBtn.disabled = true;
      try {
        Store.importBackup(pendingBackup);
      } catch (e) {
        if (confirmBtn) confirmBtn.disabled = false;
        if (cancelBtn) cancelBtn.disabled = false;
        showStatus("backupImportStatus", "err", e && e.message ? e.message : "還原失敗，現時進度冇改動。");
        return;
      }
      pendingBackup = null;
      box.className = "backup-confirm";
      setHtml(box, "");
      showStatus("backupImportStatus", "ok", "還原成功，正在重新載入，進度即刻生效…");
      setTimeout(function () { location.reload(); }, 700);
    });
    var title = document.getElementById("backupConfirmTitle");
    if (title) title.focus();
    if (box.scrollIntoView) box.scrollIntoView({ block: "nearest", behavior: smoothBehavior() });
  }

  $("#backupDownloadBtn").addEventListener("click", function () {
    setExportBusy(true);
    showStatus("backupExportStatus", "ok", "整緊備份檔…");
    makeProgressBackupText().then(function (made) {
      if (downloadTextFile(made.text, made.fileName)) {
        showStatus("backupExportStatus", "ok", "已下載 " + made.fileName + "。去新網址開「進度備份／還原」，揀呢個檔還原就得。");
      } else {
        revealBackupCode(made.text);
        showStatus("backupExportStatus", "err", "呢個瀏覽器下載唔到檔案，已經顯示備份碼，長撳複製一樣用到。");
      }
    }).catch(function () {
      showStatus("backupExportStatus", "err", "整備份失敗，請再試一次。現時進度冇改動。");
    }).then(function () { setExportBusy(false); });
  });
  $("#backupCopyBtn").addEventListener("click", function () {
    setExportBusy(true);
    showStatus("backupExportStatus", "ok", "整緊備份碼…");
    makeProgressBackupText().then(function (made) {
      return copyTextToClipboard(made.text).then(function (ok) {
        if (ok) {
          showStatus("backupExportStatus", "ok", "備份碼已複製。去新網址開「進度備份／還原」，貼上還原就得。");
        } else {
          revealBackupCode(made.text);
          showStatus("backupExportStatus", "err", "自動複製唔到，已經顯示備份碼，長撳全選再複製。");
        }
      });
    }).catch(function () {
      showStatus("backupExportStatus", "err", "整備份碼失敗，請再試一次。現時進度冇改動。");
    }).then(function () { setExportBusy(false); });
  });
  $("#backupFileInput").addEventListener("change", function (ev) {
    var input = ev.target;
    var file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > BACKUP_MAX_CHARS) {
      hideConfirm();
      showStatus("backupImportStatus", "err", "呢個檔案太大，唔似係進度備份檔。冇寫入任何進度。");
      return;
    }
    showStatus("backupImportStatus", "ok", "讀緊備份檔「" + file.name + "」…");
    var readPromise;
    if (file.text) {
      readPromise = file.text();
    } else {
      readPromise = new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || "")); };
        reader.onerror = function () { reject(reader.error || new Error("read failed")); };
        reader.readAsText(file);
      });
    }
    readPromise.then(function (text) {
      prepareImport(text, "備份檔「" + file.name + "」");
    }).catch(function () {
      hideConfirm();
      showStatus("backupImportStatus", "err", "讀唔到呢個檔案，請再揀一次，或者改用備份碼。冇寫入任何進度。");
    });
  });
  $("#backupPasteBtn").addEventListener("click", function () {
    prepareImport($("#backupPasteInput").value, "貼上嘅備份碼");
  });
  ensureProgressReady().then(function () {
    var el = document.getElementById("backupCurrentSummary");
    if (el && parseHash().head === "backup") setHtml(el, backupSummaryHtml(currentProgressSummary()));
  }).catch(function () {});
}
