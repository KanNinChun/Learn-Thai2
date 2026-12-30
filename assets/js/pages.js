/* ================================================================
   assets/js/pages.js — 句子分類／分類頁、全部對話、發音同附錄、學習路線、
     詞語三階段、文法教室（情景問答喺 scenarios.js）（基本句型／功能詞／講解）。
     練習列表同學習遊戲喺 assets/js/practice-*.js 十份（2026-12-28 拆出）。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   句子：分類列表 + 分類頁（句子／對話／分類朗讀）
   ================================================================ */
function chipRow(meta, activeId) {
  return chipRowHtml([{ label: "全部", href: "#/sentences", on: !activeId, aria: "current" }]
    .concat(meta.categories.map(function (c) {
      return { label: c.title_zh, href: "#/category/" + c.id,
        on: c.id === activeId, aria: "current" };
    })));
}
function renderSentences(meta) {
  setHtml(viewEl(), chipRow(meta, null) +
    '<p class="lead">' + meta.stats.categories + " 個分類、" + meta.stats.phrases + ' 句日常對話句。每個分類入面撳「分類朗讀」，就可以成段跟讀（慢速逐句＋自然對話），用裝置語音即場讀出。撳分類入去學。</p>' +
    meta.categories.map(function (c, ci) {
      return '<a class="rowlink' + (ci < LIST_ENTER_CAP ? ' enter" style="--i:' + ci : "") + '" href="#/category/' + esc(c.id) + '"><span class="grow"><span class="t">' + esc(c.title_zh) + '</span><br><span class="d">' + esc(c.desc_zh) + "・" + c.phraseCount + ' 句</span></span>' + ICON_CHEV + "</a>";
    }).join("") +
    "<h3 class='sec'>全部對話</h3>" +
    '<a class="rowlink" href="#/dialogues"><span class="grow"><span class="t">全部對話</span><br><span class="d">' + meta.stats.dialogues + ' 段分類對話，一次睇晒，撳掣成段讀出嚟</span></span>' + ICON_CHEV + "</a>");
}
function renderCategory(meta, data, id) {
  var cat = null;
  data.categories.forEach(function (c) { if (c.id === id) cat = c; });
  if (!cat) { setHtml(viewEl(), '<p class="dim">搵唔到呢個分類。</p>'); return; }
  $("#hdrTitle").textContent = cat.title_zh;
  setHtml(viewEl(), chipRow(meta, id) +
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
    dialogueHtml(cat.dialogue, true));
  /* active chip 可見就唔郁條 bar（唔好 center 亂跳，見 ui.js） */
  ensureActiveChipsVisible();
}

/* ---------- 全部對話 ---------- */
/* 全部對話：64 段共 500+ 句，如果開頁就 render 晒全部句子＋詞卡，
   DOM 會去到幾千個節點，手機開頁明顯窒。所以每段只起殼，第一次
   展開嗰陣先起入面啲句子（lazy render），起過就唔再起。 */
function renderDialogues(data) {
  setHtml(viewEl(), '<h2 class="page">全部對話</h2><p class="lead">' + data.categories.length + ' 個分類各一段情境對話。撳開一段，撳「成段讀出」就會用裝置泰文語音以自然語速成段讀出嚟。</p>' +
    data.categories.map(function (c, i) {
      return '<details class="card catd" data-dlg="' + i + '"><summary><span class="zh">' + esc(c.title_zh) + '</span> <span class="dim small">・ ' + c.dialogue.lines.length + ' 句對話</span></summary>' +
        '<div class="dlg-body"><p class="dim small">載入緊…</p></div></details>';
    }).join(""));
  $all("details[data-dlg]").forEach(function (det) {
    det.addEventListener("toggle", function () {
      if (!det.open || det.getAttribute("data-done")) return;
      det.setAttribute("data-done", "1");
      var c = data.categories[parseInt(det.getAttribute("data-dlg"), 10)];
      if (!c) return;
      setHtml(det.querySelector(".dlg-body"), seqBlock("自然對話", c.dialogue.lines.map(function (l) { return l.th; }), "natural") +
        c.dialogue.lines.map(function (l) {
          return '<div class="dline"><div class="who">' + esc(l.speaker) + '</div><div style="flex:1;min-width:0">' + thHtml(l.th) +
            '<div class="romline rom">' + esc(l.rom) + '</div><div class="small">' + esc(l.zh) + "</div>" +
            '<div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(dialogueKey(l)) + "</div>" +
            (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") +
            "</div></div>";
        }).join(""));
    });
  });
}

/* ---------- 發音同附錄（舊 #/guide 同 #/appendix 都入呢頁） ---------- */
function renderGuideAppendix(data, extras, focusAppendix) {
  var g = data.pronunciation_guide;
  var a = extras.appendix;
  setHtml(viewEl(), '<h2 class="page">發音同附錄</h2>' +
    "<h3 class='sec'>" + esc(g.title_zh) + "</h3>" +
    g.sections.map(function (sec) {
      return '<div class="card flat prose"><h4 style="margin-top:0">' + esc(sec.heading_zh) + "</h4><p>" + esc(sec.body_zh) + "</p></div>";
    }).join("") +
    "<h3 class='sec' id='appendixPart'>" + esc(a.title_zh) + "</h3>" +
    a.sections.map(appendixSectionHtml).join(""));
  if (focusAppendix) {
    var el = document.getElementById("appendixPart");
    if (el) el.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }
}
function renderPath(data, meta, focusStep) {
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
    ["試下自己幾多分", "詞彙測驗＋造句練習，檢查下自己學到邊。", "#/practice/quiz", "去做測驗"]
  ];
  setHtml(viewEl(), '<h2 class="page">學習路線</h2><p class="lead">零基礎唔使諗學咩先，跟住呢條次序行：每一步都係細細步，學完一步先下一步。</p>' +
    steps.map(function (s, i) {
      return '<div class="card flat" id="pathStep' + (i + 1) + '"><div class="zh"><span class="badge" style="margin-right:6px">第 ' + (i + 1) + " 步</span>" + esc(s[0]) + '</div><p class="note">' + esc(s[1]) + '</p><div style="margin-top:8px"><a class="btn ghost" href="' + s[2] + '">' + esc(s[3]) + "</a></div></div>";
    }).join("") +
    "<h3 class='sec'>" + esc(data.roadmap.title_zh) + "（進階參考）</h3>" +
    data.roadmap.weeks.map(function (w) {
      return '<div class="card flat"><div class="zh">第 ' + w.week + " 週：" + esc(w.focus_zh) + '</div>' +
        "<ul style='margin:6px 0;padding-left:20px;font-size:14px'>" + w.goals_zh.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
        '<p class="note">每日練習：' + esc(w.daily_practice_zh) + "</p></div>";
    }).join(""));
  /* #/path/<步數>（主頁弱項面板／搜尋入口用）：捲去嗰一步，
     步數唔啱就停喺頁頂，唔好出錯。 */
  var focusN = parseInt(focusStep, 10);
  if (focusN >= 1 && focusN <= steps.length) {
    var stepEl = document.getElementById("pathStep" + focusN);
    if (stepEl) stepEl.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }
}

/* ================================================================
   詞語：三個階段詞庫（基本句型喺文法頁，見 renderGrammar）
   ================================================================ */
var vocabState = { stage: 1, groupId: null };
function renderVocab(bank, focusGroupId) {
  /* #/vocab/<詞組id>（主頁弱項面板撳詞語分類用）：直接開嗰組，
     連階段一齊切；id 唔存在就照舊開而家嗰組，唔好出錯。 */
  if (focusGroupId) {
    var focusGroup = bank.groups.filter(function (g) { return g.id === focusGroupId; })[0];
    if (focusGroup) { vocabState.stage = focusGroup.stage; vocabState.groupId = focusGroup.id; }
  }
  if (!vocabState.groupId) {
    var first = bank.groups.filter(function (g) { return g.stage === vocabState.stage; })[0];
    if (first) vocabState.groupId = first.id;
  }
  var stageChips = chipRowHtml(bank.stages.map(function (s) {
    return { label: s.title_zh, dataName: "stage", dataValue: s.stage,
      on: s.stage === vocabState.stage, aria: "pressed" };
  }), { rowId: "stageRow" });
  var groups = bank.groups.filter(function (g) { return g.stage === vocabState.stage; });
  var groupChips = chipRowHtml(groups.map(function (g) {
    return { label: g.title_zh, count: g.words.length, dataName: "group",
      dataValue: g.id, on: g.id === vocabState.groupId, aria: "pressed" };
  }), { rowId: "groupRow" });
  var cur = null;
  groups.forEach(function (g) { if (g.id === vocabState.groupId) cur = g; });
  var stageInfo = bank.stages.filter(function (s) { return s.stage === vocabState.stage; })[0];
  setHtml(viewEl(), '<h2 class="page">' + esc(bank.title_zh) + "</h2>" +
    '<p class="lead">' + bank.groups.reduce(function (n, g) { return n + g.words.length; }, 0) + ' 個詞，分三個階段學：先骨架詞，再動詞形容詞，最後主題名詞。</p>' +
    stageChips +
    (stageInfo ? '<p class="note" style="margin:2px 0 8px">' + esc(stageInfo.desc_zh) + " 目標：" + esc(stageInfo.goal_zh) + "</p>" : "") +
    groupChips +
    (cur ? '<h3 class="sec">' + esc(cur.title_zh) + '</h3><p class="lead">' + esc(cur.desc_zh) + "</p>" + cur.words.map(function (w) { return bankWordCard(w, null, wordKey(w)); }).join("") : ""));
  $("#stageRow").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-stage]"); if (!b) return;
    var keep = captureChipState();
    vocabState.stage = parseInt(b.getAttribute("data-stage"), 10);
    vocabState.groupId = null;
    renderVocab(bank);
    /* 同頁切換唔跳頂、stage bar 唔 snap 返開頭；group 行係
       新一組分類，由開頭睇起（capture 嘅 groupRow 唔還原） */
    keep.rows.groupRow = 0;
    keep.y = Math.min(keep.y, keep.contentStart);
    restoreChipState(keep);
  });
  $("#groupRow").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-group]"); if (!b) return;
    var keep = captureChipState();
    vocabState.groupId = b.getAttribute("data-group");
    renderVocab(bank);
    keep.y = Math.min(keep.y, keep.contentStart);
    restoreChipState(keep);
  });
}


/* ================================================================
   文法教室（造句練習自己一頁，見 practice-sentence.js）
   ================================================================ */
/* 文法／附錄例句嘅角色拆解詞片（同逐詞小卡分開：呢啲多咗角色標籤）。
   同逐詞卡一樣：撳詞片朗讀，右上角細星收藏（bdFavBtn）。 */
function bdChipsHtml(breakdown, genderSwitch) {
  if (!breakdown || !breakdown.length) return "";
  ensureBreakdownAlias();
  return '<div class="wordchips" style="margin-top:6px">' + breakdown.map(function (b) {
    var sw = genderSwitch && b.th_m;
    var id = regSpk(sw ? phraseTh(b) : b.th, false, sw ? gPair(b) : null);
    return '<span class="wchip bdchip rf' + roleFamily(b.role_zh) + '"><button class="wchip-speak" data-spk="' + id + '" aria-label="聽呢個詞：' + esc(b.zh) + '"><span class="badge" style="margin-right:4px">' + esc(b.role_zh) + "</span>" +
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
/* 錯例對照：錯句唔俾朗讀掣（唔好用耳學錯），正句先有朗讀同拆解。
   情景 chip 直達情景詳情，標題由 META.scenarios 查，唔另抄清單。 */
function grammarMistakesHtml(s) {
  return (s.mistakes || []).map(function (m) {
    var r = m.right || {};
    return '<div class="exbox"><div class="small dim">✕ 中文腦咁講（唔好跟讀）</div>' +
      (Prefs.showThai ? '<div class="th" lang="th">' + esc(m.wrong_th) + "</div>" : "") +
      '<div class="romline rom">' + esc(m.wrong_rom) + "</div>" +
      '<div class="small dim" style="margin-top:6px">✓ 泰文咁講</div>' + gThHtml(r) + gRomHtml(r) +
      '<div class="small">' + esc(r.zh) + "</div>" + bdChipsHtml(r.breakdown, true) +
      '<p class="note">' + esc(m.why_zh) + "</p>" +
      '<div class="spkrow">' + spkBtn(phraseTh(r), false, null, gPair(r)) + spkBtn(phraseTh(r), true, null, gPair(r)) + "</div></div>";
  }).join("");
}
function grammarScenarioChipsHtml(s) {
  var list = (typeof META !== "undefined" && META && META.scenarios) || [];
  var chips = (s.scenarios || []).map(function (id) {
    var sc = list.filter(function (x) { return x.id === id; })[0];
    return sc ? '<a class="chip" href="#/scenario/' + esc(id) + '">' + esc(sc.title_zh) + "</a>" : "";
  }).join("");
  return chips ? '<p class="note" style="margin-top:8px">去情景用：</p><div class="chiprow">' + chips + "</div>" : "";
}
function grammarSectionHtml(s) {
  var exs = s.examples.map(function (e) {
    var bd = bdChipsHtml(e.breakdown, true);
    return '<div class="exbox">' + gThHtml(e) + gRomHtml(e) + '<div class="small">' + esc(e.zh) + "</div>" + bd +
      '<div class="spkrow">' + spkBtn(phraseTh(e), false, null, gPair(e)) + spkBtn(phraseTh(e), true, null, gPair(e)) + "</div></div>";
  }).join("");
  return '<details class="card catd gsec" id="gsec-' + esc(s.id) + '"><summary><span class="grow"><span class="zh">' + esc(s.title_zh) +
    '</span> <span class="badge">' + s.examples.length + ' 例句</span><br><span class="dim small">' + esc(s.pattern_zh) +
    '</span></span>' + favBtnFx(grammarSectionKey(s), true) +
    '<span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></summary>" +
    '<div class="gsec-body"><p style="margin:4px 0;font-size:14px">' + esc(s.rule_zh) + "</p>" +
    (s.vs_chinese_zh ? '<p class="note"><b>同中文比：</b>' + esc(s.vs_chinese_zh) + "</p>" : "") +
    (s.note_zh ? '<p class="note">' + esc(s.note_zh) + "</p>" : "") + exs +
    grammarMistakesHtml(s) + grammarScenarioChipsHtml(s) + "</div></details>";
}
/* 逐課路徑：7 課順住學，每課有講解節跳轉、換詞 drill 同進度。
   進度由 drill 答啱記錄（ex.seen 句型 key，備份格式唔使加新欄）；
   drill 答啱句型入 SRS、答錯入錯題本，唔加造句練習入口。 */
var drillState = {};
/* drill 進度單一來源：badge 同總進度都由呢度計，
   答啱後 updateDrillProgress 一次更新兩處，唔好各自計。 */
function lessonsProgress(pack) {
  var done = 0, total = 0;
  (pack.lessons || []).forEach(function (ls, li) {
    var pr = lessonProgress(pack, li + 1); done += pr.done; total += pr.total;
  });
  return { done: done, total: total };
}
function updateDrillProgress(pack, lessonNo) {
  var badge = document.getElementById("lesson-badge-" + lessonNo);
  if (badge) { var pr = lessonProgress(pack, lessonNo); badge.textContent = "drill " + pr.done + "/" + pr.total; }
  var total = document.getElementById("lessons-progress");
  if (total) {
    var all = lessonsProgress(pack);
    total.textContent = "順住 7 課學，唔鎖課。換詞 drill 進度 " + all.done + "/" + all.total + "，答啱句型入今日溫習。";
  }
}
function lessonProgress(pack, lessonNo) {
  var seen = (Store.data().ex && Store.data().ex.seen) || {};
  var ds = (pack.drills || []).map(function (d, di) { return { d: d, di: di }; })
    .filter(function (x) { return x.d.lesson === lessonNo; });
  var done = ds.filter(function (x) { return seen["gd:" + lessonNo + "-" + x.di]; }).length;
  return { done: done, total: ds.length };
}
/* drill 作答狀態轉移（純函數，tests 直接驗）：
   答錯唔鎖死——錯選記入 wrong、其餘選項即時可以再揀，
   唔使 refresh；未揀啱之前唔出正確答案、解釋同拆解。
   first 只喺第一次作答係 true：錯題本／SRS 只記第一次，
   之後改啱淨係計 drill 進度，同其他練習重做唔重複計一致。
   已答啱或者撳返已揀錯嘅選項，回傳 null 即係唔使處理。 */
function drillAnswerState(prev, oi, answerIndex) {
  if (prev && prev.right) return null;
  var wrong = prev ? (prev.wrong || []).slice() : [];
  if (wrong.indexOf(oi) >= 0) return null;
  var right = oi === answerIndex;
  if (!right) wrong.push(oi);
  return {
    state: { picked: oi, right: right, wrong: wrong },
    first: !prev,
    right: right
  };
}
function drillHtml(pack, d, idx) {
  var seen = (Store.data().ex && Store.data().ex.seen) || {};
  var st = drillState[idx] || (seen["gd:" + d.lesson + "-" + idx] ? { picked: d.answer_index, right: true, restored: true } : null);
  var wrong = st ? (st.wrong || (st.right ? [] : [st.picked])) : [];
  var opts = d.options.map(function (o, oi) {
    var isWrong = wrong.indexOf(oi) >= 0;
    var cls = "chip" + (st && st.right && oi === d.answer_index ? " on" : isWrong ? " wrong" : "");
    var mark = st && st.right && oi === d.answer_index ? "✓ " : (isWrong ? "✕ " : "");
    /* 答錯淨係鎖嗰個錯選，其餘即時再揀；答啱先全部鎖 */
    var dis = (st && st.right) || isWrong;
    var label = (Prefs.showThai ? o.th + " " : "") + o.rom +
      (isWrong ? "（揀錯咗）" : st && st.right && oi === d.answer_index ? "（答啱）" : "");
    return '<button type="button" class="' + cls + '" data-drill="' + idx + '" data-opt="' + oi + '"' +
      ' aria-label="' + esc(label) + '"' + (dis ? " disabled" : "") + ">" + mark +
      (Prefs.showThai ? esc(o.th) + " " : "") + esc(o.rom) + "</button>";
  }).join(" ");
  var fb = "";
  if (st && !st.right) {
    fb = '<p class="note" role="status">✕ 唔啱，再揀一次。揀啱會出解釋同逐詞拆解。</p>';
  } else if (st) {
    fb = '<p class="note" role="status">' + (st.restored ? "✓ 已完成。" :
      wrong.length ? "✓ 啱喇，第一次揀錯咗，呢句會入錯題本溫習。" : "✓ 答啱。") +
      esc(d.explain_zh) + "</p>" + gThHtml(d) + gRomHtml(d) + bdChipsHtml(d.breakdown, true) +
      '<div class="spkrow">' + spkBtn(phraseTh(d), false, null, gPair(d)) + spkBtn(phraseTh(d), true, null, gPair(d)) + "</div>";
  }
  return '<div class="exbox" id="drill-' + idx + '"><div class="small"><b>換詞砌句：</b>' + esc(d.prompt_zh) + '</div>' +
    '<div class="romline rom">' + gText("", d.stem_rom, d.stem_rom_m) +
    '</div><div class="wrapchips" role="group" aria-label="揀啱嘅詞">' + opts + "</div>" + fb + "</div>";
}
function lessonsHtml(pack) {
  var secById = {};
  pack.sections.forEach(function (s) { secById[s.id] = s; });
  var allPr = lessonsProgress(pack);
  var rows = (pack.lessons || []).map(function (ls, li) {
    var pr = lessonProgress(pack, li + 1);
    var chips = ls.sections.map(function (id) {
      return secById[id] ? '<button class="chip" data-gsec="' + esc(id) + '">' + esc(secById[id].title_zh) + "</button>" : "";
    }).join(" ");
    var drills = (pack.drills || []).map(function (d, di) {
      return d.lesson === li + 1 ? drillHtml(pack, d, di) : "";
    }).join("");
    return '<details class="card catd gsec"><summary><span class="grow"><span class="zh">' + esc(ls.title_zh) +
      '</span> <span class="badge" id="lesson-badge-' + (li + 1) + '">drill ' + pr.done + "/" + pr.total + '</span><br><span class="dim small">' +
      esc(ls.desc_zh) + '</span></span><span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></summary>" +
       '<div class="gsec-body"><div class="wrapchips">' + chips + "</div>" + drills + "</div></details>";
  }).join("");
  var contrasts = (pack.contrasts || []).map(function (c) {
    return '<div class="exbox"><div class="small"><b>' + esc(c.title_zh) + '</b></div>' +
      '<div class="small">A ' + (Prefs.showThai ? esc(c.a_th) + " " : "") + '<span class="rom">' + esc(c.a_rom) + "</span> " + esc(c.a_zh) + "</div>" +
      '<div class="small">B ' + (Prefs.showThai ? esc(c.b_th) + " " : "") + '<span class="rom">' + esc(c.b_rom) + "</span> " + esc(c.b_zh) + "</div>" +
      '<p class="note">' + esc(c.note_zh) + "</p></div>";
  }).join("");
  return '<p class="lead" id="lessons-progress">順住 7 課學，唔鎖課。換詞 drill 進度 ' + allPr.done + "/" + allPr.total +
    '，答啱句型入今日溫習。</p>' + rows +
    '<h4 class="ggroup">對比小卡（最易撈亂）</h4>' + contrasts;
}
var grammarBound = false;
/* 文法頁三個大區塊嘅開合狀態。每次入文法頁預設全部收合，
   入頁一眼睇晒有咩學；由「基本句型」／「實用功能詞」入口入嚟
   就自動展開嗰個區塊。開合淨係切換 hidden，唔成頁重繪，
   捲動位置、已展開嘅卡、男女聲原地換字全部唔受影響。
   造句練習 2026-12-28 搬咗去練習頁自己一頁（#/practice/exercises），
   文法頁唔放入口（用戶要求刪走，練習頁已有，唔重複）。 */
var grammarOpen = { lessons: false, fw: false, patterns: false, sections: false };
/* 文法頁 lazy render（2026-12-28 P3：三個區塊一次過起晒有
   約 7,000 個 DOM 節點，手機入頁窒）：收合緊嘅區塊唔起內容，
   第一次展開先起，之後收合唔拆（展開過嘅卡狀態保留）。
   同「全部對話」頁展開先渲染同一做法。builder 用嗰刻嘅
   Prefs.gender 出男女版，之後切換照 applyGender 原地換字。 */
var grammarPack = null;
var grammarRendered = { lessons: false, fw: false, patterns: false, sections: false };
function grammarBodyHtml(key) {
  var pack = grammarPack;
  if (!pack) return "";
  if (key === "patterns") {
    return '<p class="lead">記熟公式，換走入面嘅名詞／動詞／地方，就講到自己想講嘅嘢。</p>' +
      (pack.sentence_patterns || []).map(sentencePatternCard).join("");
  }
  if (key === "lessons") return lessonsHtml(pack);
  if (key === "fw") return functionWordsHtml(pack);
  return pack.sections.map(grammarSectionHtml).join("");
}
function gblockHtml(key, id, step, title, count, desc) {
  var open = !!grammarOpen[key];
  var bodyHtml = "";
  if (open) { bodyHtml = grammarBodyHtml(key); grammarRendered[key] = true; }
  return '<section class="gblock' + (open ? " open" : "") + '" id="' + id + '" data-gblock-wrap="' + key + '">' +
    '<button class="gblock-head" data-gblock="' + key + '" aria-expanded="' + open + '" aria-controls="gbody-' + key + '">' +
      '<span class="gstep" aria-hidden="true">' + step + "</span>" +
      '<span class="grow"><span class="gblock-t">' + esc(title) + ' <span class="badge">' + esc(count) + "</span></span>" +
      '<span class="gblock-d">' + esc(desc) + "</span></span>" +
      '<span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></button>" +
    '<div class="gblock-body" id="gbody-' + key + '"' + (open ? "" : " hidden") + ">" + bodyHtml + "</div></section>";
}
function setGblock(key, open) {
  grammarOpen[key] = open;
  var wrap = viewEl().querySelector('[data-gblock-wrap="' + key + '"]');
  if (!wrap) return;
  if (!open) {
    /* 收合大區塊之前，先靜靜收埋入面已展開嘅卡片詳情：
       唔好等 IntersectionObserver 見到佢哋突然消失，
       誤判做捲離畫面而補償捲動位置搞到彈位。 */
    closeAutoCollapseInside(wrap);
  }
  wrap.classList.toggle("open", open);
  wrap.querySelector("[data-gblock]").setAttribute("aria-expanded", open ? "true" : "false");
  var body = wrap.querySelector(".gblock-body");
  if (open && !grammarRendered[key]) {
    setHtml(body, grammarBodyHtml(key));
    grammarRendered[key] = true;
  }
  if (open) body.removeAttribute("hidden"); else body.setAttribute("hidden", "");
}
/* focus：由「基本句型」（#/grammar/patterns）或者「實用功能詞」
   （#/grammar/function-words）入口入嚟嗰陣，自動展開嗰個區塊
   兼捲去嗰度，唔使用戶自己碌搵。舊造句連結
   #/grammar/exercises 喺 app.js 路由跳去造句頁，唔入到呢度。 */
function renderGrammar(pack, focus) {
  var patterns = pack.sentence_patterns || [];
  var fwCount = ((pack.function_words && pack.function_words.groups) || []).reduce(function (n, gr) { return n + gr.items.length; }, 0);
  grammarPack = pack;
  grammarRendered = { lessons: false, fw: false, patterns: false, sections: false }; drillState = {};
  grammarOpen = { lessons: false, fw: focus === "function-words", patterns: focus === "patterns", sections: false };
  setHtml(viewEl(), '<h2 class="page">文法教室</h2>' +
    '<p class="lead">新手順住逐課路徑學；想查邊樣就開下面三個區塊。</p>' +
    gblockHtml("lessons", "grammar-lessons", 1, "逐課路徑", (pack.lessons || []).length + " 課",
      "7 課順住學：每課講解跳轉＋換詞 drill＋對比小卡，答啱句型入今日溫習") +
    gblockHtml("patterns", "basic-patterns", 2, "基本句型", patterns.length + " 個",
      "新手最常用嘅句型公式，換個詞就砌到新句，逐個有例句、朗讀同逐詞拆解") +
    gblockHtml("fw", "function-words", 3,
      (pack.function_words && pack.function_words.title_zh) || "實用功能詞（砌句零件）", fwCount + " 個",
      "時間狀態・加強語氣・日常實用三組 — 加喺動詞前後或者句尾，成句意思即刻唔同，識用就自己變到好多句") +
    gblockHtml("sections", "grammar-sections", 4, "文法講解", pack.sections.length + " 節",
      "語序、問句、時態、量詞…講清泰文點砌句、同中文有咩唔同，逐節有拆解例句") +
    '<div style="margin-top:12px">' +
      navCard("#/generator", "產生器", "砌你自己嘅自我介紹，同即揀即砌造句") +
    "</div>");
  if (!grammarBound) { grammarBound = true; viewEl().addEventListener("click", grammarClick); }
  if (focus) {
    var el = document.getElementById(focus === "function-words" ? "function-words" : "basic-patterns");
    if (el) el.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }
}
/* 文法頁區塊開合 click handler（開頁即綁，見下面）。
   造句練習卡嘅處理 2026-12-28 拆去 assets/js/practice-sentence.js
   嘅 practiceClick，兩邊 selector 唔重疊，行為不變。 */
function grammarClick(ev) {
  if (!ev.target.closest) return;
  var db = ev.target.closest("[data-drill]");
  if (db && grammarPack) {
    var di = +db.getAttribute("data-drill"), oi = +db.getAttribute("data-opt");
    var d = (grammarPack.drills || [])[di];
    var seen = (Store.data().ex && Store.data().ex.seen) || {};
    var next = d && !seen["gd:" + d.lesson + "-" + di] ?
      drillAnswerState(drillState[di], oi, d.answer_index) : null;
    if (next) {
      drillState[di] = next.state;
      /* 錯題本／SRS 只記第一次作答；改啱淨計 drill 進度 */
      var saved = next.first ?
        Store.recordMistake("gp:" + d.pattern_id, "exercises", next.right) : true;
      if (next.right) {
        Store.data().ex.seen["gd:" + d.lesson + "-" + di] = 1;
        saved = Store.save() && saved;
      }
      if (!saved) toastSaveFail();
      /* 原地更新嗰題，唔重繪成課（唔收合）；進度完成嗰刻先更新 */
      var box = document.getElementById("drill-" + di);
      if (box) { var tmp = document.createElement("div"); setHtml(tmp, drillHtml(grammarPack, d, di)); box.replaceWith(tmp.firstChild); }
      if (next.right) updateDrillProgress(grammarPack, d.lesson);
      /* 鍵盤作答先移 focus（答錯去第一個未揀選項、答啱去回饋），
         滑鼠／觸控唔搶 focus 唔捲動 */
      if (ev.detail === 0) {
        var focusEl = next.right ?
          document.querySelector("#drill-" + di + " [role=status]") :
          document.querySelector("#drill-" + di + " [data-drill]:not([disabled])");
        if (focusEl) {
          if (next.right) focusEl.setAttribute("tabindex", "-1");
          focusEl.focus({ preventScroll: true });
        }
      }
    }
    return;
  }
  var gb = ev.target.closest("[data-gsec]");
  if (gb) {
    /* 跳轉前靜靜收埋全頁自動收合區，唔好 smooth scroll 途中
       經過展開區俾自動收合補償打斷落點；目標節之後先開。 */
    closeAutoCollapseInside(viewEl());
    setGblock("sections", true);
    var target = document.getElementById("gsec-" + gb.getAttribute("data-gsec"));
    if (target) {
      target.open = true;
      target.scrollIntoView({ block: "start", behavior: smoothBehavior() });
      var sum = target.querySelector("summary");
      if (sum && sum.focus) sum.focus({ preventScroll: true });
    }
    return;
  }
  var ghead = ev.target.closest("[data-gblock]");
  if (ghead) {
    var gkey = ghead.getAttribute("data-gblock");
    setGblock(gkey, !grammarOpen[gkey]);
    return;
  }
}
/* grammarClick 開頁即綁喺固定容器 viewEl，綁一次全站生效；
   renderGrammar 入面嗰句保留做保險，grammarBound 旗保證
   唔會重複綁。 */
grammarBound = true;
viewEl().addEventListener("click", grammarClick);
