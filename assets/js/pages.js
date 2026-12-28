/* ================================================================
   assets/js/pages.js — 練習頁入口、句子分類／分類頁、全部對話、發音同附錄、學習路線、
     詞語三階段、情景問答同文法教室（基本句型／功能詞／講解／造句練習）。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   句子：分類列表 + 分類頁（句子／分類詞彙／對話／分類朗讀）
   ================================================================ */
/* 練習頁：現有練習集中一頁，由易到難排（溫習 → 測驗 → 造句）。
   將來加學習遊戲都插入啱嘅難度位置，唔好堆喺尾。 */
function renderPractice(meta) {
  viewEl().innerHTML = '<h2 class="page">練習</h2>' +
    '<p class="lead">由易到難：先溫習學過嘅，再做測驗，最後自己砌句。</p>' +
    '<div class="grid2">' +
      navCard("#/review", "今日溫習", "每日抽 10 句未學／未熟嘅句子出嚟練，學識就標記學咗") +
      navCard("#/quiz", "詞彙測驗", "睇中文揀泰文・" + meta.quizCount + " 題即時批改") +
      navCard("#/grammar/exercises", "造句練習", meta.grammarExerciseCount + " 題：自己砌完即刻對答案，砌啱先至真係識用") +
    "</div>";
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
   文法教室 + 造句練習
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
function normalizeThai(s) {
  return String(s || "").replace(/\s+/g, "").replace(/(ค่ะ|คะ|ครับ)$/, "");
}
var exState = {};
/* 練習 id 喺資料入面有重複（兩批資料都用 ex1–ex10），所以狀態一律用題目序號做 key，唔用 id */
function exerciseHtml(ex, key) {
  var st = exState[key];
  if (!st) {
    var order = ex.words.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
    st = exState[key] = { order: order, picked: [], result: null };
  }
  /* 砌句詞片同答案跟男女聲：有 th_m 嘅詞片（ค่ะ／ครับ、ฉัน／ผม）
     原地換字，檢查答案嗰陣用返當時模式嘅版本嚟對。 */
  var pickedHtml = st.picked.map(function (wi) {
    var w = ex.words[wi];
    return '<span class="wchip">' + (Prefs.showThai ? gText("", w.th, w.th_m) + " · " : "") + gText("r rom", w.rom, w.rom_m) + "</span>";
  }).join("");
  /* 詞片作答前唔出中文解釋（2026-12-28 用戶要求，同測驗選項
     同一原則）：淨係中文題目＋拼音（開咗顯示泰文字就加泰文），
     逐字意思同講解等檢查完答案先喺正解嗰度出，唔好俾提示。 */
  var chipsHtml = st.order.filter(function (wi) { return st.picked.indexOf(wi) < 0; }).map(function (wi) {
    var w = ex.words[wi];
    return '<button class="wchip" data-pick="' + key + ":" + wi + '">' + (Prefs.showThai ? gText("", w.th, w.th_m) + " · " : "") + gText("r rom", w.rom, w.rom_m) + "</button>";
  }).join("");
  var resultHtml = "";
  if (st.result === "right") resultHtml = '<p style="color:var(--accent);font-weight:700;margin:8px 0 0">啱晒！</p>';
  if (st.result === "wrong") resultHtml = '<p style="color:var(--danger);font-weight:700;margin:8px 0 0">未啱，再試下。正解喺下面對照。</p>';
  if (st.result) {
    var ans = { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m };
    resultHtml += '<div class="exbox">' + gThHtml(ans) + gRomHtml(ans) + '<div class="small">' + esc(ex.answer_zh) + '</div><p class="note">' + esc(ex.explain_zh) + '</p><div class="spkrow">' + spkBtn(phraseTh(ans), false, null, gPair(ans)) + spkBtn(phraseTh(ans), true, null, gPair(ans)) + "</div></div>";
  }
  return '<article class="card gcard" data-ex-card="' + key + '"><div class="zh">砌句：' + esc(ex.prompt_zh) + "</div>" +
    '<div class="buildarea" style="margin-top:8px">' + (pickedHtml || '<span class="dim small">撳下面啲詞，按語序砌返句句子出嚟</span>') + "</div>" +
    '<div class="wordchips">' + chipsHtml + "</div>" +
    '<div class="spkrow"><button class="spk" data-check="' + key + '">檢查答案</button><button class="spk plain" data-clear="' + key + '">清除重砌</button>' + favBtnFx(exerciseKey(ex)) + "</div>" +
    resultHtml + "</article>";
}
var grammarBound = false;
/* 文法頁四個大區塊嘅開合狀態。每次入文法頁預設全部收合，
   入頁一眼睇晒有咩學；由「基本句型」／「實用功能詞」入口入嚟
   就自動展開嗰個區塊。開合淨係切換 hidden，唔成頁重繪，
   捲動位置、已展開嘅卡、男女聲原地換字全部唔受影響。 */
var grammarOpen = { fw: false, patterns: false, sections: false, exercises: false };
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
   兼捲去嗰度，唔使用戶自己碌搵。 */
function renderGrammar(pack, focus) {
  var patterns = pack.sentence_patterns || [];
  var fwCount = ((pack.function_words && pack.function_words.groups) || []).reduce(function (n, gr) { return n + gr.items.length; }, 0);
  grammarOpen = { fw: focus === "function-words", patterns: focus === "patterns", sections: false, exercises: focus === "exercises" };
  viewEl().innerHTML = '<h2 class="page">文法教室</h2>' +
    '<div class="gleadrow"><p class="lead">順住四個區塊學：基本句型 → 砌句零件 → 文法講解 → 造句練習。撳標題展開／收合。</p>' +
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
    gblockHtml("exercises", "grammar-exercises", 4, "造句練習", pack.exercises.length + " 題",
      "自己砌完即刻對答案，砌啱先至真係識用",
      pack.exercises.map(function (ex, i) { return exerciseHtml(ex, "exi" + i); }).join("")) +
    '<div class="grid2" style="margin-top:12px">' +
      navCard("#/generator", "產生器", "砌你自己嘅自我介紹，同即揀即砌造句") +
    "</div>";
  syncGallBtn();
  if (!grammarBound) { grammarBound = true; viewEl().addEventListener("click", grammarClick); }
  if (focus) {
    var el = document.getElementById(focus === "function-words" ? "function-words" : focus === "exercises" ? "grammar-exercises" : "basic-patterns");
    if (el) el.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }
}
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
  var pick = ev.target.closest("[data-pick]");
  var check = ev.target.closest("[data-check]");
  var clear = ev.target.closest("[data-clear]");
  if (!pick && !check && !clear) return;
  loadGrammar().then(function (pack) {
    /* 練習卡 key 有兩種寫法都要認：文法頁用序號「exi<idx>」，
       搜尋結果用收藏 key「ex:e-####」。之前 handler 淨係識 exi，
       搜尋結果入面嘅練習卡詞片／檢查／清除全部撳唔郁
       （2026-12-21 全功能檢查實測到）。data-pick 係
       「key:詞片序號」，key 本身有冒號，要用最後一個冒號切。 */
    var find = function (key) {
      var k = String(key);
      if (k.indexOf("exi") === 0) {
        var idx = parseInt(k.slice(3), 10);
        return isNaN(idx) ? null : (pack.exercises[idx] || null);
      }
      var found = null;
      (pack.exercises || []).forEach(function (ex) { if (exerciseKey(ex) === k) found = ex; });
      return found;
    };
    var key = null;
    if (pick) {
      var rawPick = pick.getAttribute("data-pick");
      var cut = rawPick.lastIndexOf(":");
      key = rawPick.slice(0, cut);
      if (!find(key) || !exState[key]) return;
      exState[key].picked.push(parseInt(rawPick.slice(cut + 1), 10));
      exState[key].result = null;
    } else if (clear) {
      key = clear.getAttribute("data-clear");
      if (!find(key) || !exState[key]) return;
      exState[key].picked = []; exState[key].result = null;
    } else if (check) {
      key = check.getAttribute("data-check");
      var ex3 = find(key); if (!ex3 || !exState[key]) return;
      var st = exState[key];
      /* 未砌完就撳檢查：提用戶砌埋剩低啲詞，唔好當答錯兼
         即刻俾正解——唔小心撳到就冇得自己砌落去。 */
      if (st.picked.length < ex3.words.length) {
        toast("砌埋剩低 " + (ex3.words.length - st.picked.length) + " 個詞先檢查啦。");
        return;
      }
      var built = st.picked.map(function (wi) { return phraseTh(ex3.words[wi]); }).join(" ");
      var answerTh = Prefs.gender === "m" && ex3.answer_th_m ? ex3.answer_th_m : ex3.answer_th;
      st.result = normalizeThai(built) === normalizeThai(answerTh) ? "right" : "wrong";
    }
    /* 淨係重繪嗰一題，唔好成頁重繪：區塊開合、其他卡嘅展開
       狀態同捲動位置全部保留。搵唔到張卡先退返成頁重繪。 */
    var cardEl = viewEl().querySelector('[data-ex-card="' + key + '"]');
    if (cardEl) cardEl.outerHTML = exerciseHtml(find(key), key);
    else renderGrammar(pack);
  });
}
/* grammarClick 要開頁即綁，唔可以等入文法頁先綁：搜尋結果
   都有造句練習卡，用戶未入過文法頁就搜尋，啲詞片會全部
   撳唔郁（2026-12-21 全功能檢查實測到）。viewEl 係固定
   容器，綁一次全站生效；renderGrammar 入面嗰句保留做保險，
   grammarBound 旗保證唔會重複綁。 */
grammarBound = true;
viewEl().addEventListener("click", grammarClick);
