/* ================================================================
   assets/js/pages.js — 練習頁入口、句子分類／分類頁、全部對話、發音同附錄、學習路線、
     詞語三階段、情景問答、文法教室（基本句型／功能詞／講解）同練習頁造句練習。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   句子：分類列表 + 分類頁（句子／分類詞彙／對話／分類朗讀）
   ================================================================ */
/* 練習頁：現有練習集中一頁，由易到難排（溫習 → 測驗 → 造句）。
   造句練習 2026-12-28 由文法頁搬嚟呢度（用戶要求）：題目唔再
   hardcode，入頁先載全站資料即場抽例句出題（見下面
   loadExercisePool），唔阻住上面兩張卡先顯示。
   focusExercises=true 係舊連結 #/grammar/exercises 跳過嚟，
   載完直接捲去造句區。將來加學習遊戲都插入啱嘅難度位置。 */
function renderPractice(meta, focusExercises) {
  viewEl().innerHTML = '<h2 class="page">練習</h2>' +
    '<p class="lead">由易到難：先溫習學過嘅，再做測驗，最後自己砌句。</p>' +
    '<div class="grid2">' +
      navCard("#/review", "今日溫習", "每日抽 10 句未學／未熟嘅句子出嚟練，學識就標記學咗") +
      navCard("#/quiz", "詞彙測驗", "睇中文揀泰文・" + meta.quizCount + " 題即時批改") +
    "</div>" +
    '<section id="sentence-exercises" style="scroll-margin-top:calc(60px + env(safe-area-inset-top, 0px))">' +
    "<h3 class='sec'>造句練習</h3>" +
    '<p class="lead ex-lead">睇中文，撳詞牌按泰文語序砌句；檢查後先出正解同講解。</p>' +
    '<div id="exerciseBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>' +
    "</section>";
  loadExercisePool().then(function () {
    if (parseHash().head !== "practice") return;
    renderExerciseSection();
    if (focusExercises) {
      var el = document.getElementById("sentence-exercises");
      if (el) el.scrollIntoView({ block: "start", behavior: smoothBehavior() });
    }
  }).catch(function (e) {
    var box = document.getElementById("exerciseBox");
    if (box && parseHash().head === "practice") {
      box.innerHTML = '<div class="errbox">造句練習載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function chipRow(meta, activeId) {
  return '<div class="chiprowwrap"><div class="chiprow">' +
    '<a class="chip' + (!activeId ? " on" : "") + '" href="#/sentences"' + (!activeId ? ' aria-current="page"' : "") + '>全部</a>' +
    meta.categories.map(function (c) {
      return '<a class="chip' + (c.id === activeId ? " on" : "") + '" href="#/category/' + esc(c.id) + '"' + (c.id === activeId ? ' aria-current="page"' : "") + '>' + esc(c.title_zh) + "</a>";
    }).join("") + "</div></div>";
}
function renderSentences(meta) {
  viewEl().innerHTML = chipRow(meta, null) +
    '<p class="lead">' + meta.stats.categories + " 個分類、" + meta.stats.phrases + ' 句日常對話句。每個分類入面撳「分類朗讀」，就可以成段跟讀（慢速逐句＋自然對話），用裝置語音即場讀出。撳分類入去學。</p>' +
    meta.categories.map(function (c) {
      return '<a class="rowlink" href="#/category/' + esc(c.id) + '"><span class="grow"><span class="t">' + esc(c.title_zh) + '</span><br><span class="d">' + esc(c.desc_zh) + "・" + c.phraseCount + " 句・" + c.vocabCount + ' 詞</span></span>' + ICON_CHEV + "</a>";
    }).join("") +
    "<h3 class='sec'>全部對話</h3>" +
    '<a class="rowlink" href="#/dialogues"><span class="grow"><span class="t">全部對話</span><br><span class="d">' + meta.stats.dialogues + ' 段分類對話，一次睇晒，撳掣成段讀出嚟</span></span>' + ICON_CHEV + "</a>";
}
function renderCategory(meta, data, id) {
  var cat = null;
  data.categories.forEach(function (c) { if (c.id === id) cat = c; });
  if (!cat) { viewEl().innerHTML = '<p class="dim">搵唔到呢個分類。</p>'; return; }
  $("#hdrTitle").textContent = cat.title_zh;
  var vocabHtml = cat.vocab.map(function (v) { return catVocabCard(cat, v); }).join("");
  viewEl().innerHTML = chipRow(meta, id) +
    '<p class="lead">' + esc(cat.desc_zh) + "</p>" +
    '<p class="small dim" data-prog-cat="' + esc(cat.id) + '" data-prog-total="' + cat.phrases.length + '">已學 ' + catLearned(cat.id) + " / " + cat.phrases.length + " 句</p>" +
    '<div class="card flat"><div style="font-weight:700">分類朗讀</div>' +
      '<p class="small dim" style="margin:4px 0 2px">用裝置泰文語音即場讀出，唔使載入任何錄音檔。讀緊嗰陣撳多次個掣就會停。</p>' +
      seqBlock("慢速跟讀（成個分類逐句慢讀）", cat.phrases.map(function (p) { return phraseTh(p); }), "slow",
        { f: cat.phrases.map(function (p) { return p.th; }), m: cat.phrases.map(function (p) { return p.th_m || p.th; }) }) +
      seqBlock("自然對話（成段對話讀出）", cat.dialogue.lines.map(function (l) { return l.th; }), "natural") +
    "</div>" +
    "<h3 class='sec'>句子（" + cat.phrases.length + "）</h3>" +
    cat.phrases.map(function (p) { return phraseCard(p, null, phraseKey(p)); }).join("") +
    "<h3 class='sec'>本分類詞彙（" + cat.vocab.length + "）</h3>" + vocabHtml +
    dialogueHtml(cat.dialogue, true);
  var chip = $('.chiprow .chip.on');
  if (chip && chip.scrollIntoView) chip.scrollIntoView({ inline: "center", block: "nearest", behavior: smoothBehavior() });
}

/* ---------- 全部對話 ---------- */
/* 全部對話：64 段共 500+ 句，如果開頁就 render 晒全部句子＋詞卡，
   DOM 會去到幾千個節點，手機開頁明顯窒。所以每段只起殼，第一次
   展開嗰陣先起入面啲句子（lazy render），起過就唔再起。 */
function renderDialogues(data) {
  viewEl().innerHTML = '<h2 class="page">全部對話</h2><p class="lead">' + data.categories.length + ' 個分類各一段情境對話。撳開一段，撳「成段讀出」就會用裝置泰文語音以自然語速成段讀出嚟。</p>' +
    data.categories.map(function (c, i) {
      return '<details class="card catd" data-dlg="' + i + '"><summary><span class="zh">' + esc(c.title_zh) + '</span> <span class="dim small">・ ' + c.dialogue.lines.length + ' 句對話</span></summary>' +
        '<div class="dlg-body"><p class="dim small">載入緊…</p></div></details>';
    }).join("");
  $all("details[data-dlg]").forEach(function (det) {
    det.addEventListener("toggle", function () {
      if (!det.open || det.getAttribute("data-done")) return;
      det.setAttribute("data-done", "1");
      var c = data.categories[parseInt(det.getAttribute("data-dlg"), 10)];
      if (!c) return;
      det.querySelector(".dlg-body").innerHTML =
        seqBlock("自然對話", c.dialogue.lines.map(function (l) { return l.th; }), "natural") +
        c.dialogue.lines.map(function (l) {
          return '<div class="dline"><div class="who">' + esc(l.speaker) + '</div><div style="flex:1;min-width:0">' + thHtml(l.th) +
            '<div class="romline rom">' + esc(l.rom) + '</div><div class="small">' + esc(l.zh) + "</div>" +
            '<div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(dialogueKey(l)) + "</div>" +
            (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") +
            "</div></div>";
        }).join("");
    });
  });
}

/* ---------- 發音同附錄（舊 #/guide 同 #/appendix 都入呢頁） ---------- */
function renderGuideAppendix(data, extras, focusAppendix) {
  var g = data.pronunciation_guide;
  var a = extras.appendix;
  viewEl().innerHTML = '<h2 class="page">發音同附錄</h2>' +
    "<h3 class='sec'>" + esc(g.title_zh) + "</h3>" +
    g.sections.map(function (sec) {
      return '<div class="card flat prose"><h4 style="margin-top:0">' + esc(sec.heading_zh) + "</h4><p>" + esc(sec.body_zh) + "</p></div>";
    }).join("") +
    "<h3 class='sec' id='appendixPart'>" + esc(a.title_zh) + "</h3>" +
    a.sections.map(appendixSectionHtml).join("");
  if (focusAppendix) {
    var el = document.getElementById("appendixPart");
    if (el) el.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }
}
function renderPath(data, meta) {
  var catId = function (id, fallback) {
    for (var i = 0; i < data.categories.length; i++) if (data.categories[i].id === id) return "#/category/" + id;
    return fallback;
  };
  var steps = [
    ["先學識聽同讀拼音", "睇發音同附錄入面嘅發音指南：五個聲調、拼音點拼，之後所有句子都靠拼音嚟讀。", "#/guide", "去發音同附錄"],
    ["打招呼同基本禮貌", "學識講你好、多謝、唔好意思，泰國人最睇重禮貌尾音。", catId("greetings", "#/sentences"), "去學打招呼"],
    ["記熟骨架詞", "第一階段詞語：代詞、疑問詞、連接詞呢啲砌句必用嘅細詞。", "#/vocab", "去詞語第一階段"],
    ["學識砌句", "先睇文法頁嘅 " + meta.grammarPatternCount + " 個基本句型公式，再學主詞＋動詞＋受詞嘅語序同中文有咩唔同。", "#/grammar/patterns", "去基本句型"],
    ["食嘢點餐全套", "由叫嘢食、辣度甜度冰量，到埋單，一次學晒。", catId("food", "#/sentences"), "去食物分類"],
    ["練情景問答", meta.scenarios.length + " 個真實情景：店員會問咩、你點答，逐個練熟。", "#/scenarios", "去情景問答"],
    ["試下自己幾多分", "詞彙測驗＋造句練習，check 下自己學到邊。", "#/quiz", "去做測驗"]
  ];
  viewEl().innerHTML = '<h2 class="page">學習路線</h2><p class="lead">零基礎唔使諗學咩先，跟住呢條次序行：每一步都係細細步，學完一步先下一步。</p>' +
    steps.map(function (s, i) {
      return '<div class="card flat"><div class="zh"><span class="badge" style="margin-right:6px">第 ' + (i + 1) + " 步</span>" + esc(s[0]) + '</div><p class="note">' + esc(s[1]) + '</p><div style="margin-top:8px"><a class="btn ghost" href="' + s[2] + '">' + esc(s[3]) + "</a></div></div>";
    }).join("") +
    "<h3 class='sec'>" + esc(data.roadmap.title_zh) + "（進階參考）</h3>" +
    data.roadmap.weeks.map(function (w) {
      return '<div class="card flat"><div class="zh">第 ' + w.week + " 週：" + esc(w.focus_zh) + '</div>' +
        "<ul style='margin:6px 0;padding-left:20px;font-size:14px'>" + w.goals_zh.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
        '<p class="note">每日練習：' + esc(w.daily_practice_zh) + "</p></div>";
    }).join("");
}

/* ================================================================
   詞語：三個階段詞庫（基本句型喺文法頁，見 renderGrammar）
   ================================================================ */
var vocabState = { stage: 1, groupId: null };
function renderVocab(bank) {
  if (!vocabState.groupId) {
    var first = bank.groups.filter(function (g) { return g.stage === vocabState.stage; })[0];
    if (first) vocabState.groupId = first.id;
  }
  var stageChips = bank.stages.map(function (s) {
    return '<button class="chip' + (s.stage === vocabState.stage ? " on" : "") + '" data-stage="' + s.stage + '" aria-pressed="' + (s.stage === vocabState.stage) + '">' + esc(s.title_zh) + "</button>";
  }).join("");
  var groups = bank.groups.filter(function (g) { return g.stage === vocabState.stage; });
  var groupChips = groups.map(function (g) {
    return '<button class="chip' + (g.id === vocabState.groupId ? " on" : "") + '" data-group="' + esc(g.id) + '" aria-pressed="' + (g.id === vocabState.groupId) + '">' + esc(g.title_zh) + "（" + g.words.length + "）</button>";
  }).join("");
  var cur = null;
  groups.forEach(function (g) { if (g.id === vocabState.groupId) cur = g; });
  var stageInfo = bank.stages.filter(function (s) { return s.stage === vocabState.stage; })[0];
  viewEl().innerHTML =
    '<h2 class="page">' + esc(bank.title_zh) + "</h2>" +
    '<p class="lead">' + bank.groups.reduce(function (n, g) { return n + g.words.length; }, 0) + ' 個詞，分三個階段學：先骨架詞，再動詞形容詞，最後主題名詞。</p>' +
    '<div class="chiprowwrap"><div class="chiprow" id="stageRow">' + stageChips + "</div></div>" +
    (stageInfo ? '<p class="note" style="margin:2px 0 8px">' + esc(stageInfo.desc_zh) + " 目標：" + esc(stageInfo.goal_zh) + "</p>" : "") +
    '<div class="chiprowwrap"><div class="chiprow" id="groupRow">' + groupChips + "</div></div>" +
    (cur ? '<h3 class="sec">' + esc(cur.title_zh) + '</h3><p class="lead">' + esc(cur.desc_zh) + "</p>" + cur.words.map(function (w) { return bankWordCard(w, null, wordKey(w)); }).join("") : "");
  $("#stageRow").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-stage]"); if (!b) return;
    vocabState.stage = parseInt(b.getAttribute("data-stage"), 10);
    vocabState.groupId = null;
    renderVocab(bank);
    window.scrollTo(0, 0);
  });
  $("#groupRow").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-group]"); if (!b) return;
    vocabState.groupId = b.getAttribute("data-group");
    renderVocab(bank);
  });
}

/* ================================================================
   情景問答
   ================================================================ */
function renderScenarios(pack) {
  viewEl().innerHTML = '<h2 class="page">情景問答</h2><p class="lead">' + pack.scenarios.length + ' 個真實場景：當地人／店員會問咩，你可以點答。逐個情景入去練熟你嗰邊嘅對答。</p>' +
    pack.scenarios.map(function (s) {
      var answers = s.exchanges.reduce(function (n, e) { return n + e.answers.length; }, 0);
      return '<a class="rowlink" href="#/scenario/' + esc(s.id) + '"><span class="grow"><span class="t">' + esc(s.title_zh) + '</span><br><span class="d">' + esc(s.setting_zh) + "・" + s.exchanges.length + " 問・" + answers + ' 答</span></span>' + ICON_CHEV + "</a>";
    }).join("");
}
function renderScenario(pack, id) {
  var sc = null;
  pack.scenarios.forEach(function (s) { if (s.id === id) sc = s; });
  if (!sc) { viewEl().innerHTML = '<p class="dim">搵唔到呢個情景。</p>'; return; }
  $("#hdrTitle").textContent = sc.title_zh;
  var exHtml = sc.exchanges.map(function (e, i) {
    var answers = e.answers.map(function (a) {
      return '<div style="margin-top:8px"><div class="xs dim" style="font-weight:700">你答' + (a.when_zh ? "（" + esc(a.when_zh) + "）" : "") + "</div>" +
        gThHtml(a) + gRomHtml(a) + '<div class="small">' + esc(a.zh) + "</div>" +
        '<div class="spkrow">' + spkBtn(answerTh(a), false, null, gPair(a)) + spkBtn(answerTh(a), true, null, gPair(a)) + favBtnFx(answerKey(a)) + "</div>" +
        (a.words && a.words.length ? '<div style="margin-top:6px">' + wordsHtml(a.words, null, true) + "</div>" : "") +
        "</div>";
    }).join("");
    return '<article class="card"><div class="xs dim" style="font-weight:700">第 ' + (i + 1) + " 問・" + esc(e.ask.who_zh) + "</div>" +
      thHtml(e.ask.th) + '<div class="romline rom">' + esc(e.ask.rom) + '</div><div class="small">' + esc(e.ask.zh) + "</div>" +
      '<div class="spkrow">' + spkBtn(e.ask.th, false) + spkBtn(e.ask.th, true) + favBtnFx(askKey(e.ask)) + "</div>" +
      (e.ask.words && e.ask.words.length ? '<div style="margin-top:6px">' + wordsHtml(e.ask.words, null) + "</div>" : "") +
      answers +
      (e.note_zh ? '<p class="note">' + esc(e.note_zh) + "</p>" : "") + "</article>";
  }).join("");
  var dlg = { title_zh: "完整對話示範", lines: sc.full_dialogue };
  viewEl().innerHTML = '<p class="lead">' + esc(sc.setting_zh) + "</p>" + exHtml + dialogueHtml(dlg, true);
}

/* ================================================================
   文法教室（造句練習喺練習頁，見上面動態出題一段）
   ================================================================ */
/* 文法／附錄例句嘅角色拆解詞片（同逐詞小卡分開：呢啲多咗角色標籤）。
   同逐詞卡一樣：撳詞片朗讀，右上角細星收藏（bdFavBtn）。 */
function bdChipsHtml(breakdown, genderSwitch) {
  if (!breakdown || !breakdown.length) return "";
  ensureBreakdownIndex();
  return '<div class="wordchips" style="margin-top:6px">' + breakdown.map(function (b) {
    var sw = genderSwitch && b.th_m;
    var id = regSpk(sw ? phraseTh(b) : b.th, false, sw ? gPair(b) : null);
    return '<span class="wchip bdchip"><button class="wchip-speak" data-spk="' + id + '" aria-label="聽呢個詞：' + esc(b.zh) + '"><span class="badge" style="margin-right:4px">' + esc(b.role_zh) + "</span>" +
      (Prefs.showThai ? gText("", b.th, sw ? b.th_m : null) + " · " : "") +
      gText("r rom", b.rom, sw ? b.rom_m : null) + " " + gText("", b.zh, sw ? b.zh_m : null) + "</button>" + bdFavBtn(b) + "</span>";
  }).join("") + "</div>";
}
/* 基本句型卡（文法頁基本句型區塊＋搜尋結果共用）：公式＋例句＋逐詞拆解。
   有禮貌尾／代詞嘅句型全部有 th_m／rom_m，跟男女聲切換原地換字
   換朗讀文本；中性句型冇男女版，gThHtml／gPair 退返用同一版。 */
function sentencePatternCard(sp) {
  /* 公式＋例句＋朗讀常駐，逐詞拆解收埋喺「逐詞拆解」掣後面，
     同句子卡一樣用 data-toggle／.detail，捲離畫面自動收合。 */
  var detail = "";
  if (sp.words && sp.words.length) {
    detailSeq += 1;
    var did = "gp" + detailSeq;
    detail = '<button class="toggle" data-toggle="' + did + '" aria-expanded="false">逐詞拆解 ▾</button>' +
      favBtnFx(patternKey(sp)) +
      '</div><div class="detail" id="' + did + '" style="display:none">' +
      wordsHtml(sp.words, "逐詞拆解（撳卡朗讀，撳星收藏）", true) + "</div>";
  } else {
    detail = favBtnFx(patternKey(sp)) + "</div>";
  }
  return '<article class="card gcard"><div class="zh">' + esc(sp.pattern_zh) + "</div>" + gThHtml(sp) + gRomHtml(sp) +
    '<div class="small">' + esc(sp.zh) + "</div>" +
    '<p class="note">' + esc(sp.note_zh) + '</p><div class="spkrow">' +
      spkBtn(phraseTh(sp), false, null, gPair(sp)) + spkBtn(phraseTh(sp), true, null, gPair(sp)) + detail +
    "</article>";
}
/* 實用功能詞卡（文法頁功能詞區塊＋搜尋結果共用）：中文意思＋用法位置徽章
   ＋泰文／拼音＋用法講解＋例句（連逐詞拆解）。資料喺 grammar.json
   嘅 function_words，分時間狀態／加強語氣／日常實用三組。 */
function functionWordCard(fw, groupTitle) {
  var exs = fw.examples.map(function (e) {
    return '<div class="exbox">' + gThHtml(e) + gRomHtml(e) + '<div class="small">' + esc(e.zh) + "</div>" +
      '<div class="spkrow">' + spkBtn(phraseTh(e), false, null, gPair(e)) + spkBtn(phraseTh(e), true, null, gPair(e)) + "</div>" +
      (e.words && e.words.length ? '<div style="margin-top:8px">' + wordsHtml(e.words, "例句逐詞拆解", true) + "</div>" : "") + "</div>";
  }).join("");
  /* 意思＋用法＋朗讀常駐，例句（連拆詞）收埋喺掣後面，
     同句子卡一樣用 data-toggle／.detail，捲離畫面自動收合。 */
  var detail = "";
  if (fw.examples && fw.examples.length) {
    detailSeq += 1;
    var did = "gf" + detailSeq;
    detail = '<button class="toggle" data-toggle="' + did + '" aria-expanded="false">例句' +
      (fw.examples.length > 1 ? "（" + fw.examples.length + "）" : "") + "＋拆詞 ▾</button>" +
      favBtnFx(funcWordKey(fw)) +
      '</div><div class="detail" id="' + did + '" style="display:none">' + exs + "</div>";
  } else {
    detail = favBtnFx(funcWordKey(fw)) + "</div>";
  }
  return '<article class="card gcard">' +
    (groupTitle ? '<div class="xs dim" style="margin-bottom:2px">' + esc(groupTitle) + "</div>" : "") +
    '<div class="zh">' + esc(fw.zh) + ' <span class="badge">' + esc(fw.pos_zh) + "</span></div>" +
    thHtml(fw.th) +
    '<div class="romline rom">' + esc(fw.rom) + "</div>" +
    '<p class="note">' + esc(fw.usage_zh) + '</p><div class="spkrow">' +
      spkBtn(fw.th, false) + spkBtn(fw.th, true) + detail + "</article>";
}
/* 功能詞區塊嘅內容（唔包大標題，標題由 renderGrammar 嘅收合區塊出） */
function functionWordsHtml(pack) {
  var fw = pack.function_words;
  if (!fw || !fw.groups || !fw.groups.length) return "";
  return '<p class="lead">' + esc(fw.intro_zh) + "</p>" +
    fw.groups.map(function (gr) {
      return '<h4 class="ggroup">' + esc(gr.title_zh) + "（" + gr.items.length + "）</h4>" +
        '<p class="small dim ggroup-desc">' + esc(gr.desc_zh) + "</p>" +
        gr.items.map(function (it) { return functionWordCard(it, null); }).join("");
    }).join("");
}
function grammarSectionHtml(s) {
  var exs = s.examples.map(function (e) {
    var bd = bdChipsHtml(e.breakdown, true);
    return '<div class="exbox">' + gThHtml(e) + gRomHtml(e) + '<div class="small">' + esc(e.zh) + "</div>" + bd +
      '<div class="spkrow">' + spkBtn(phraseTh(e), false, null, gPair(e)) + spkBtn(phraseTh(e), true, null, gPair(e)) + "</div></div>";
  }).join("");
  return '<details class="card catd gsec"><summary><span class="grow"><span class="zh">' + esc(s.title_zh) +
    '</span> <span class="badge">' + s.examples.length + ' 例句</span><br><span class="dim small">' + esc(s.pattern_zh) +
    '</span></span>' + favBtnFx(grammarSectionKey(s), true) +
    '<span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></summary>" +
    '<div style="margin-top:8px"><p style="margin:4px 0;font-size:14px">' + esc(s.rule_zh) + "</p>" +
    (s.vs_chinese_zh ? '<p class="note"><b>同中文比：</b>' + esc(s.vs_chinese_zh) + "</p>" : "") +
    (s.note_zh ? '<p class="note">' + esc(s.note_zh) + "</p>" : "") + exs + "</div></details>";
}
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
/* 練習頁造句區狀態：分類／難度選擇、今次開頁抽過邊啲句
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
     再撳一次先真係清零，唔怕撳錯。 */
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
    '<button class="spk plain ex-reset' + (armed ? " armed" : "") + '" data-ex-reset-progress aria-pressed="' + armed + '">' +
    (armed ? "再撳一次確認清零" : "重置進度") + "</button></div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    EX_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + roundPct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + st.done + " 題・答啱 " + st.correct + " 題" +
    (st.done ? "（" + pct + "%）" : "") +
    "・練過 " + seenCount + " / " + (exercisePool || []).length + " 題</div></div>";
}
/* 練習頁造句區：進度（連重置掣）＋難度 chip＋分類下拉選單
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
/* 一題卡（練習頁動態題＋搜尋結果精選題共用）。
   作答前：中文題目＋詞牌（泰文・拼音，冇中文解釋，唔俾提示）。
   檢查後：正解泰文／拼音／中文＋講解＋逐詞拆解（中文解釋
   呢陣先出）＋朗讀掣讀成句（正常＋慢速）。
   「換一題」regen 掣常駐兼明顯：撳咗即抽新句打亂詞牌，
   唔使 reload；答完變「再嚟一題」。搜尋卡冇得換題，唔出掣。 */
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
var grammarBound = false;
/* 文法頁三個大區塊嘅開合狀態。每次入文法頁預設全部收合，
   入頁一眼睇晒有咩學；由「基本句型」／「實用功能詞」入口入嚟
   就自動展開嗰個區塊。開合淨係切換 hidden，唔成頁重繪，
   捲動位置、已展開嘅卡、男女聲原地換字全部唔受影響。
   造句練習 2026-12-28 搬咗去練習頁（#/practice），文法頁
   淨係留入口連結，唔好兩處重複放同一樣嘢。 */
var grammarOpen = { fw: false, patterns: false, sections: false };
function gblockHtml(key, id, step, title, count, desc, bodyHtml) {
  var open = !!grammarOpen[key];
  return '<section class="gblock' + (open ? " open" : "") + '" id="' + id + '" data-gblock-wrap="' + key + '">' +
    '<button class="gblock-head" data-gblock="' + key + '" aria-expanded="' + open + '" aria-controls="gbody-' + key + '">' +
      '<span class="gstep" aria-hidden="true">' + step + "</span>" +
      '<span class="grow"><span class="gblock-t">' + esc(title) + ' <span class="badge">' + esc(count) + "</span></span>" +
      '<span class="gblock-d">' + esc(desc) + "</span></span>" +
      '<span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></button>" +
    '<div class="gblock-body" id="gbody-' + key + '"' + (open ? "" : " hidden") + ">" + bodyHtml + "</div></section>";
}
function syncGallBtn() {
  var btn = viewEl().querySelector("[data-gall]");
  if (!btn) return;
  var anyClosed = Object.keys(grammarOpen).some(function (k) { return !grammarOpen[k]; });
  btn.textContent = anyClosed ? "全部展開" : "全部收合";
}
function setGblock(key, open) {
  grammarOpen[key] = open;
  var wrap = viewEl().querySelector('[data-gblock-wrap="' + key + '"]');
  if (!wrap) return;
  if (!open) {
    /* 收合大區塊之前，先靜靜收埋入面已展開嘅卡片詳情：
       唔好等 IntersectionObserver 見到佢哋突然消失，
       誤判做捲離畫面而補償捲動位置搞到彈位。 */
    wrap.querySelectorAll(".detail").forEach(function (el) {
      if (el.style.display === "none") return;
      el.style.display = "none";
      setToggleBtn(el, false);
      if (detailObserver) detailObserver.unobserve(el);
      clearDetailSeen(el);
    });
  }
  wrap.classList.toggle("open", open);
  wrap.querySelector("[data-gblock]").setAttribute("aria-expanded", open ? "true" : "false");
  var body = wrap.querySelector(".gblock-body");
  if (open) body.removeAttribute("hidden"); else body.setAttribute("hidden", "");
  syncGallBtn();
}
/* focus：由「基本句型」（#/grammar/patterns）或者「實用功能詞」
   （#/grammar/function-words）入口入嚟嗰陣，自動展開嗰個區塊
   兼捲去嗰度，唔使用戶自己碌搵。舊造句連結
   #/grammar/exercises 喺 app.js 路由跳去練習頁，唔入到呢度。 */
function renderGrammar(pack, focus) {
  var patterns = pack.sentence_patterns || [];
  var fwCount = ((pack.function_words && pack.function_words.groups) || []).reduce(function (n, gr) { return n + gr.items.length; }, 0);
  grammarOpen = { fw: focus === "function-words", patterns: focus === "patterns", sections: false };
  viewEl().innerHTML = '<h2 class="page">文法教室</h2>' +
    '<div class="gleadrow"><p class="lead">順住三個區塊學：基本句型 → 砌句零件 → 文法講解。撳標題展開／收合。學完去練習頁自己砌句。</p>' +
    '<button class="toggle" data-gall>全部展開</button></div>' +
    gblockHtml("patterns", "basic-patterns", 1, "基本句型", patterns.length + " 個",
      "新手最常用嘅句型公式，換個詞就砌到新句，逐個有例句、朗讀同逐詞拆解",
      '<p class="lead">記熟公式，換走入面嘅名詞／動詞／地方，就講到自己想講嘅嘢。</p>' +
      patterns.map(sentencePatternCard).join("")) +
    gblockHtml("fw", "function-words", 2,
      (pack.function_words && pack.function_words.title_zh) || "實用功能詞（砌句零件）", fwCount + " 個",
      "時間狀態・加強語氣・日常實用三組 — 加喺動詞前後或者句尾，成句意思即刻唔同，識用就自己變到好多句",
      functionWordsHtml(pack)) +
    gblockHtml("sections", "grammar-sections", 3, "文法講解", pack.sections.length + " 節",
      "語序、問句、時態、量詞…講清泰文點砌句、同中文有咩唔同，逐節有拆解例句",
      pack.sections.map(grammarSectionHtml).join("")) +
    '<div class="grid2" style="margin-top:12px">' +
      navCard("#/practice/exercises", "造句練習", "喺練習頁：抽全站例句出題，自己砌完即刻對答案") +
      navCard("#/generator", "產生器", "砌你自己嘅自我介紹，同即揀即砌造句") +
    "</div>";
  syncGallBtn();
  if (!grammarBound) { grammarBound = true; viewEl().addEventListener("click", grammarClick); }
  if (focus) {
    var el = document.getElementById(focus === "function-words" ? "function-words" : "basic-patterns");
    if (el) el.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }
}
/* 全站造句卡＋文法區塊共用 click handler（開頁即綁，見下面）：
   練習頁動態題（dyn-current）、搜尋結果精選題（ex:e-####）
   都經呢度處理砌詞／拎走／清除／檢查／換題／分類／難度。
   data-pick 係「key:詞牌序號」，key 本身有冒號，用最後
   一個冒號切。搜尋卡狀態未登記嗰陣先載 grammar 補返模型，
   唔好出現撳唔郁嘅死卡（2026-12-21 全功能檢查教訓）。 */
function grammarClick(ev) {
  if (!ev.target.closest) return;
  var gall = ev.target.closest("[data-gall]");
  if (gall) {
    var anyClosed = Object.keys(grammarOpen).some(function (k) { return !grammarOpen[k]; });
    Object.keys(grammarOpen).forEach(function (k) { setGblock(k, anyClosed); });
    return;
  }
  var ghead = ev.target.closest("[data-gblock]");
  if (ghead) {
    var gkey = ghead.getAttribute("data-gblock");
    setGblock(gkey, !grammarOpen[gkey]);
    return;
  }
  /* 練習頁造句區控制：換一題（regen）／難度／重置進度
     （分類下拉選單行 change 事件，見下面綁定） */
  if (ev.target.closest("[data-ex-regen]")) { exerciseUi.confirmReset = false; renderExerciseSection(false); return; }
  var levelBtn = ev.target.closest("[data-ex-level]");
  if (levelBtn) {
    exerciseUi.confirmReset = false;
    exerciseUi.level = levelBtn.getAttribute("data-ex-level");
    renderExerciseSection(false);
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
      toast({ type: "warning", title: "確認清零？", detail: "只會清造句練習進度（已做／答啱／練過記錄），收藏同其他學習進度唔郁。再撳一次「確認清零」先清。" });
      renderExerciseSection(true);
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
  if (!pick && !unpick && !check && !clear) return;
  var raw = pick ? pick.getAttribute("data-pick")
    : unpick ? unpick.getAttribute("data-unpick")
    : check ? check.getAttribute("data-check")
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
      }
      if (right && !st.countedCorrect) {
        st.countedCorrect = true;
        saved = Store.recordExerciseCorrect() && saved;
      }
      if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
    }
    /* 練習頁動態題：重繪成個造句區，進度條即刻更新；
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
/* grammarClick 要開頁即綁，唔可以等入文法頁先綁：搜尋結果
   都有造句練習卡，用戶未入過文法頁就搜尋，啲詞牌會全部
   撳唔郁（2026-12-21 全功能檢查實測到）。viewEl 係固定
   容器，綁一次全站生效；renderGrammar 入面嗰句保留做保險，
   grammarBound 旗保證唔會重複綁。 */
grammarBound = true;
viewEl().addEventListener("click", grammarClick);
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
