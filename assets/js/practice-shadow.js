/* ================================================================
   assets/js/practice-shadow.js — 跟讀錄音（#/practice/shadow）。
   聽原句、錄自己把聲 A/B 對比；錄音淨係留記憶體，離開頁即釋放。
   2026-12-28 由 practice.js（4326 行）按原 code 次序拆出，
   行為零改變：九份 practice-*.js 串連（去檔頭同 strict）同原檔逐行一致，
   event listener 綁定次序都冇郁。練習模組載入次序（index.html 底部）：
   list → games-basic → tone → scenario → order → shadow → asr → sentence → fill-price → daily → mistakes；
   之後先 extras → backup-page → favourites → app。全站共用全域變數，唔用
   module／import／build 工具；調次序或者搬函數之前，諗清楚邊個
   喺載入嗰陣即刻行（綁 listener）、邊個淨係撳掣先行。
   ================================================================ */
"use strict";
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
   發音檢查（practice-asr.js）：模型載入好之後，同一支咪
   同時餵 A/B 錄音同本機識別，停止後出聽得明程度＋逐詞
   ✓△✕ chips（撳 chip 讀嗰個詞）。結果只係參考：唔計分、
   唔入錯題本／SRS、唔改自己判斷流程；識別失敗照行 A/B。
   換句／換分類難度／離頁／切男女聲清錄音、session 同結果。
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
            zh: p.zh, zh_m: p.zh_m || null, words: p.words || [],
            level: shadowLevelOf(p)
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
    chunks: [], recUrl: "", audio: null, sessionDone: 0,
    asrActive: false, asrChecking: false, asrResult: null,
    asrError: "", asrToken: 0, recTimer: null
  };
}
function shadowAsrReady() {
  return typeof asrReady === "function" && asrReady();
}
/* 清發音檢查結果（模型刪除／切男女聲嗰陣 asr／ui 叫返嚟） */
function shadowClearAsr() {
  var st = shadowState;
  if (!st) return;
  st.asrToken += 1;
  st.asrActive = false;
  st.asrChecking = false;
  st.asrResult = null;
  st.asrError = "";
  if (typeof asrAbortSession === "function") asrAbortSession();
}
/* 釋放錄音：停咪軌、停播放、revoke Blob URL，連發音檢查
   session 同結果一齊清。換句、換分類／難度、離開頁面、
   重新錄音之前都要叫，錄音唔可以留低過一題。 */
function shadowReleaseRecording(st) {
  if (!st) return;
  if (st.recTimer) { clearTimeout(st.recTimer); st.recTimer = null; }
  st.asrToken += 1;
  st.asrActive = false;
  st.asrChecking = false;
  st.asrResult = null;
  st.asrError = "";
  if (typeof asrAbortSession === "function") asrAbortSession();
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
  setHtml(viewEl(), '<h2 class="page">跟讀錄音</h2>' +
    '<p class="lead">聽原句，跟住讀，錄低自己把聲同原句 A/B 對比；' +
    "下載發音檢查模型之後，仲會即場話你知讀得明唔明。" +
    "唔自動出聲，撳朗讀掣先播；撳「開始錄音」先會開咪。</p>" +
    '<div id="shadowBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊句子…</p></div>');
  loadShadowPool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "shadow") return;
    if (!st.item) shadowStart(st);
    else renderShadowSection(st);
  }).catch(function (e) {
    var box = document.getElementById("shadowBox");
    if (box && parseHash().tail === "shadow") {
      setHtml(box, loadFailHtml("跟讀錄音載入唔到，可能係網絡問題。"));
    }
    logError(e);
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
  setHtml(box, '<div class="ex-panel">' + shadowProgressHtml(st) +
    '<div class="ex-levels">' + levelChips + "</div>" +
    '<div class="ex-cat-row">' +
    '<select class="sel ex-select" data-shadow-cat-select aria-label="揀跟讀分類">' +
    catOptions + "</select></div></div>" +
    (typeof asrPanelHtml === "function" ? asrPanelHtml() : "") +
    (st.item ? shadowCardHtml(st)
      : '<div class="card flat"><p class="lead" style="margin:0">呢個分類＋難度暫時冇句子，試下揀「全部」難度或者其他分類。</p></div>'));
}
/* 發音檢查結果：聽得明程度＋逐詞 chips（✓ 聽到／△ 聽到一部分／
   ✕ 未聽到，撳 chip 讀嗰個詞）。只係參考，唔計分唔入錯題本。 */
function shadowAsrResultHtml(st) {
  if (st.asrChecking) {
    return '<p class="note" role="status" style="font-weight:700">識別緊你讀咗咩…</p>';
  }
  if (st.asrError) {
    return '<p class="note" role="status" style="color:var(--danger)">' +
      esc(st.asrError) + "照可以 A/B 對比，自己判斷識唔識讀。</p>";
  }
  var r = st.asrResult;
  if (!r) return "";
  var sym = { ok: "✓", part: "△", miss: "✕" };
  var symZh = { ok: "聽到", part: "聽到一部分", miss: "未聽到" };
  var chips = r.chips.map(function (c) {
    var id = regSpk(c.th, false, { f: c.thF, m: c.thM });
    return '<button class="asr-chip ' + c.status + '" data-spk="' + id +
      '" aria-label="聽呢個詞：' + esc(c.rom) + " " + esc(c.zh) + "，" +
      symZh[c.status] + '">' +
      '<span class="asr-chip-sym" aria-hidden="true">' + sym[c.status] + "</span>" +
      '<span class="asr-chip-main"><span class="wc-rom rom">' + esc(c.rom) + "</span>" +
      '<span class="wc-zh">' + esc(c.zh) + "</span>" +
      (Prefs.showThai ? '<span class="wc-th th" lang="th">' + esc(c.th) + "</span>" : "") +
      "</span></button>";
  }).join("");
  return '<div class="asr-result" role="status">' +
    '<div class="xs dim" style="font-weight:700">發音檢查</div>' +
    '<div class="asr-band">' + esc(r.band.label) +
    ' <span class="asr-pct">相似度 ' + r.band.pct + "%</span></div>" +
    '<p class="note" style="margin-top:2px">' + esc(r.band.desc) + "</p>" +
    '<p class="note">識別到：' + (r.transcript
      ? '<span lang="th">' + esc(r.transcript) + "</span>"
      : "（冇聽到嘢）") +
    (r.peak < 0.02 && r.transcript
      ? "；錄音好細聲，可能影響結果，近啲部機再讀一次" : "") + "</p>" +
    (chips ? '<div class="asr-chips">' + chips + "</div>" : "") +
    '<p class="dim small" style="margin:8px 0 0">✓ 聽到・△ 聽到一部分・✕ 未聽到，撳詞可以聽返原音。呢個只係參考，唔計分、唔入錯題本，識唔識照自己判斷。</p></div>';
}
/* 自己判斷掣：未判斷之前兩粒同款中性色（spk plain），
   唔可以一粒預設綠色扮已選中；撳咗邊粒，嗰粒先著色
   （識讀綠／未識紅）＋✓／✕＋aria-pressed=true，另一粒
   保持中性 aria-pressed=false，兩粒一齊 disabled 唔俾
   改判重複計分。換句／換分類難度經 shadowStart 重置
   judgedRight，兩粒即刻返中性。 */
function shadowJudgeHtml(st) {
  var judged = st.phase === "judged";
  var btn = function (value, label, selected, selCls, mark) {
    return '<button class="spk plain' + (selected ? " " + selCls : "") +
      '" data-shadow-judge="' + value + '" aria-pressed="' + !!selected + '"' +
      (judged ? " disabled" : "") + ">" +
      (selected ? mark + " " : "") + label + "</button>";
  };
  return '<div class="xs dim" style="font-weight:700;margin-top:10px">自己判斷讀得點</div>' +
    '<div class="spkrow" role="group" aria-label="自己判斷識唔識讀">' +
    btn("right", "識讀", judged && st.judgedRight === true, "on", "✓") +
    btn("wrong", "未識", judged && st.judgedRight === false, "judge-wrong", "✕") +
    (judged ? "" : '<button class="spk plain" data-shadow-next>換一句</button>') +
    "</div>";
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
  if (it.words && it.words.length) {
    detailSeq += 1;
    var did = "pd" + detailSeq;
    html += '<div class="spkrow" style="margin-top:0">' +
      '<button class="toggle" data-toggle="' + did +
      '" aria-expanded="false">逐詞拆解 ▾</button></div>' +
      '<div class="detail" id="' + did + '" style="display:none">' +
      wordsHtml(it.words, "逐詞拆解（撳卡朗讀，撳星收藏）", true) + "</div>";
  }
  if (support !== "ok") {
    html += '<p class="note" role="status">' +
      (support === "insecure"
        ? "而家唔係安全連線（要 https 先開到咪），錄唔到音。可以照聽原句跟住讀出聲，唔錄都練到。"
        : "呢個瀏覽器唔支援錄音，錄唔到音。可以照聽原句跟住讀出聲，唔錄都練到。") +
      "</p>";
  } else if (st.phase === "recording") {
    html += '<p style="font-weight:700;color:var(--danger);margin:8px 0 0" role="status">● 錄緊音，讀出嚟啦…</p>' +
      (st.asrActive
        ? '<div class="asr-meter" aria-hidden="true"><span id="asrMeterFill"></span></div>' +
          '<p class="note" style="margin-top:4px">聽到：<span id="asrLive" lang="th"></span></p>'
        : "") +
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
  html += shadowAsrResultHtml(st);
  if (st.phase === "judged") {
    html += shadowJudgeHtml(st) +
      '<p style="font-weight:700;color:' +
      (st.judgedRight ? "var(--accent)" : "var(--danger)") +
      ';margin:10px 0 0" role="status">' +
      (st.judgedRight
        ? "識讀，記低咗。下一句繼續。"
        : "未識，入咗錯題本，之後會喺今日溫習再出俾你讀。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-shadow-next>下一句</button></div>';
  } else if (st.phase !== "recording") {
    html += shadowJudgeHtml(st);
  }
  html += '<p class="dim small" style="margin:10px 0 0">錄音同發音檢查結果淨係留喺呢部機嘅記憶體，唔會上傳、唔會儲存、唔入備份；換句、切換男女聲或者離開呢頁即刻刪走。</p>' +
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
  /* 發音檢查載入好先用原始音（模型用原始錄音訓練，瀏覽器降噪
     會改咗把聲）；未載入就跟返原本預設，A/B 行為唔變。 */
  var constraints = shadowAsrReady()
    ? { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }
    : { audio: true };
  navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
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
    /* 識別 session 開好先開始錄，A/B 同識別聽到同一段聲；
       開唔到就淨行 A/B，唔阻錄音。 */
    var begin = function () {
      recorder.start();
      st.phase = "recording";
      if (st.asrActive) {
        st.recTimer = setTimeout(function () {
          if (st.phase === "recording") {
            toast({ type: "info", title: "錄音已自動停止",
              detail: "發音檢查一次最多錄 " + ASR_MAX_REC_SEC + " 秒。" });
            shadowStopRecording(st);
          }
        }, ASR_MAX_REC_SEC * 1000);
      }
      renderShadowSection(st);
    };
    if (shadowAsrReady()) {
      asrStartSession(stream).then(function (ok) {
        if (parseHash().head !== "practice" || parseHash().tail !== "shadow") {
          shadowReleaseRecording(st);
          return;
        }
        st.asrActive = !!ok;
        if (!ok) st.asrError = "發音檢查今次開唔到。";
        begin();
      });
    } else begin();
  }).catch(function (err) {
    st.micError = shadowMicErrorText(err);
    st.phase = st.phase === "judged" ? "judged" : "idle";
    renderShadowSection(st);
  });
}
/* 停止錄音：A/B 照舊，發音檢查同時收尾識別。結果唔寫任何
   進度（唔 recordGame、唔入錯題本），淨係顯示俾用戶參考。 */
function shadowStopRecording(st) {
  if (st.recTimer) { clearTimeout(st.recTimer); st.recTimer = null; }
  if (st.recorder && st.recorder.state !== "inactive") st.recorder.stop();
  if (!st.asrActive) return;
  st.asrActive = false;
  st.asrChecking = true;
  var token = st.asrToken;
  asrStopSession().then(function (res) {
    if (token !== st.asrToken) return; /* 已換句／離頁／切男女聲，棄結果 */
    st.asrChecking = false;
    if (!res || res.error) {
      st.asrError = "發音檢查今次識別唔到。";
    } else {
      var target = phraseTh(st.item);
      var chips = asrWordChips(st.item.words, target, res.transcript, Prefs.gender);
      st.asrResult = {
        transcript: res.transcript, peak: res.peak, chips: chips,
        band: asrBandOf(asrSimilarity(res.transcript, target), chips)
      };
    }
    if (st.phase !== "recording" &&
        parseHash().head === "practice" && parseHash().tail === "shadow") {
      renderShadowSection(st);
    }
  });
}
/* 切換男女聲（ui.js applyGender 叫）：原句變咗另一版，舊錄音
   同識別結果對唔返，即刻清走；已判斷嘅保持判斷狀態，唔俾
   同一句重複計分。冇錄音冇結果就唔郁，applyGender 原地換字。 */
function shadowGenderChanged() {
  var st = shadowState;
  if (!st || parseHash().head !== "practice" || parseHash().tail !== "shadow") return;
  if (st.phase === "idle" && !st.asrResult && !st.asrChecking) return;
  var judged = st.phase === "judged";
  shadowReleaseRecording(st);
  if (!judged) { st.phase = "idle"; st.judgedRight = null; }
  renderShadowSection(st);
}
function shadowJudge(st, right) {
  if (!st.item || st.phase === "judged" || st.phase === "recording") return;
  st.phase = "judged";
  st.judgedRight = right;
  st.sessionDone += 1;
  var saved = Store.recordGame("shadow", st.item.key, right);
  if (!saved) toastSaveFail();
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
    shadowStopRecording(st);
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


