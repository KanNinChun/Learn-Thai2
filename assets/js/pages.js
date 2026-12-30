/* ================================================================
   assets/js/pages.js — 句子分類／分類頁、全部對話、發音同附錄、學習路線、
     詞語三階段、情景問答、文法教室（基本句型／功能詞／講解）。
     練習列表同學習遊戲喺 assets/js/practice-*.js 十份（2026-12-28 拆出）。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   句子：分類列表 + 分類頁（句子／分類詞彙／對話／分類朗讀）
   ================================================================ */
function chipRow(meta, activeId) {
  return '<div class="chiprowwrap"><div class="chiprow">' +
    '<a class="chip' + (!activeId ? " on" : "") + '" href="#/sentences"' + (!activeId ? ' aria-current="page"' : "") + '>全部</a>' +
    meta.categories.map(function (c) {
      return '<a class="chip' + (c.id === activeId ? " on" : "") + '" href="#/category/' + esc(c.id) + '"' + (c.id === activeId ? ' aria-current="page"' : "") + '>' + esc(c.title_zh) + "</a>";
    }).join("") + "</div></div>";
}
function renderSentences(meta) {
  setHtml(viewEl(), chipRow(meta, null) +
    '<p class="lead">' + meta.stats.categories + " 個分類、" + meta.stats.phrases + ' 句日常對話句。每個分類入面撳「分類朗讀」，就可以成段跟讀（慢速逐句＋自然對話），用裝置語音即場讀出。撳分類入去學。</p>' +
    meta.categories.map(function (c) {
      return '<a class="rowlink" href="#/category/' + esc(c.id) + '"><span class="grow"><span class="t">' + esc(c.title_zh) + '</span><br><span class="d">' + esc(c.desc_zh) + "・" + c.phraseCount + " 句・" + c.vocabCount + ' 詞</span></span>' + ICON_CHEV + "</a>";
    }).join("") +
    "<h3 class='sec'>全部對話</h3>" +
    '<a class="rowlink" href="#/dialogues"><span class="grow"><span class="t">全部對話</span><br><span class="d">' + meta.stats.dialogues + ' 段分類對話，一次睇晒，撳掣成段讀出嚟</span></span>' + ICON_CHEV + "</a>");
}
function renderCategory(meta, data, id) {
  var cat = null;
  data.categories.forEach(function (c) { if (c.id === id) cat = c; });
  if (!cat) { setHtml(viewEl(), '<p class="dim">搵唔到呢個分類。</p>'); return; }
  $("#hdrTitle").textContent = cat.title_zh;
  var vocabHtml = cat.vocab.map(function (v) { return catVocabCard(cat, v); }).join("");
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
    "<h3 class='sec'>本分類詞彙（" + cat.vocab.length + "）</h3>" + vocabHtml +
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
  setHtml(viewEl(), '<h2 class="page">' + esc(bank.title_zh) + "</h2>" +
    '<p class="lead">' + bank.groups.reduce(function (n, g) { return n + g.words.length; }, 0) + ' 個詞，分三個階段學：先骨架詞，再動詞形容詞，最後主題名詞。</p>' +
    '<div class="chiprowwrap"><div class="chiprow" id="stageRow">' + stageChips + "</div></div>" +
    (stageInfo ? '<p class="note" style="margin:2px 0 8px">' + esc(stageInfo.desc_zh) + " 目標：" + esc(stageInfo.goal_zh) + "</p>" : "") +
    '<div class="chiprowwrap"><div class="chiprow" id="groupRow">' + groupChips + "</div></div>" +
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
   情景問答
   ================================================================ */
/* 情景分類（UI 分組，唔改資料）：40 個情景平鋪一條長清單好難搵，
   入頁先俾分類格仔＋搜尋，揀咗分類先出嗰類緊湊清單。
   新情景未入分組會自動落「其他情景」，唔會唔見咗。 */
var SCEN_GROUPS = [
  { id: "social", title: "社交傾計", desc: "閒聊、約人、關心" },
  { id: "food", title: "飲食點餐", desc: "點餐、飲品、外賣" },
  { id: "life", title: "生活服務", desc: "便利店、按摩、洗衣、剪髮" },
  { id: "transport", title: "交通出行", desc: "搭車、買飛、問路" },
  { id: "travel", title: "機場住宿", desc: "入境、酒店、登機" },
  { id: "health", title: "健康求助", desc: "藥房、睇醫生、唔見嘢" },
  { id: "money", title: "金錢通訊", desc: "換錢、銀行、SIM" },
  { id: "sightseeing", title: "觀光居住", desc: "門票、寺廟、租屋" }
];
var scenSearchQ = "";
/* 情景 state 地圖：scenLastList 由清單 render 寫、ui.js 返回掣讀；
   scenRestoreOnReturn 由 ui.js 寫、app.js 路由讀一次即清；
   scenSearchQ 只留記憶體（唔入 hash、唔記錄查詢），清單 render 讀寫。 */
var scenLastList = "#/scenarios";
var scenRestoreOnReturn = null;
function scenGroupsOf(pack) {
  var groups = SCEN_GROUPS.map(function (g) {
    return { id: g.id, title: g.title, desc: g.desc,
      items: pack.scenarios.filter(function (s) { return s.category === g.id; }) };
  }).filter(function (g) { return g.items.length; });
  var known = {};
  SCEN_GROUPS.forEach(function (g) { known[g.id] = 1; });
  var rest = pack.scenarios.filter(function (s) { return !known[s.category]; });
  if (rest.length) groups.push({ id: "other", title: "其他情景", desc: "未分類嘅情景", items: rest });
  return groups;
}
function scenAnswers(s) { return s.exchanges.reduce(function (n, e) { return n + e.answers.length; }, 0); }
function scenRow(s, snippet) {
  var fx = (Store.data() && Store.data().fx) || {};
  var hasFav = s.exchanges.some(function (e) {
    return fx[askKey(e.ask)] || e.answers.some(function (a) { return fx[answerKey(a)]; });
  });
  return '<a class="rowlink scenrow" href="#/scenario/' + esc(s.id) + '"><span class="grow"><span class="t">' + esc(s.title_zh) +
    (hasFav ? ' <span class="scenfav" role="img" aria-label="有收藏">★</span>' : "") + '</span>' +
    '<span class="d scen-d">' + esc(snippet || s.setting_zh) + '</span></span>' +
    '<span class="badge">' + s.exchanges.length + " 問・" + scenAnswers(s) + " 答</span>" + ICON_CHEV + "</a>";
}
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
function scenFavCount(pack) {
  var fx = (Store.data() && Store.data().fx) || {};
  var seen = {};
  var add = function (key, item) {
    if (fx[key]) seen[item.th + "\u0000" + item.zh] = true;
  };
  pack.scenarios.forEach(function (s) {
    s.exchanges.forEach(function (e) {
      add(askKey(e.ask), e.ask);
      e.answers.forEach(function (a) { add(answerKey(a), a); });
    });
    (s.full_dialogue || []).forEach(function (l) { add(dialogueKey(l), l); });
  });
  return Object.keys(seen).length;
}
function scenNorm(t) {
  return String(t || "").toLowerCase().replace(/[\u00e0-\u1ef9]/g, function (c) {
    return c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }).replace(/[\s-]+/g, "");
}
var SCEN_RANK = { title: 0, setting: 1, qa: 2, other: 3 };
var SCEN_ALIASES = { taxi: "出租車", "的士": "出租車", hotel: "酒店", cafe: "咖啡",
  "埋單": "結賬", "廁所": "洗手間", sim: "SIM" };
function scenSearch(pack, q) {
  var raw = q.trim();
  var needle = scenNorm(SCEN_ALIASES[raw.toLowerCase()] || SCEN_ALIASES[raw] || raw);
  if (!needle) return [];
  var groupOf = {};
  scenGroupsOf(pack).forEach(function (g) {
    g.items.forEach(function (s) { groupOf[s.id] = g.title; });
  });
  var hits = [];
  pack.scenarios.forEach(function (s) {
    var zhFields = [s.setting_zh];
    var otherFields = [s.id, groupOf[s.id] || ""];
    s.exchanges.forEach(function (e) {
      zhFields.push(e.ask.zh);
      otherFields.push(e.ask.th, e.ask.rom);
      e.answers.forEach(function (a) {
        zhFields.push(a.zh, a.when_zh || "");
        otherFields.push(a.th, a.rom, a.th_m || "", a.rom_m || "");
      });
    });
    var rank = -1, snippet = s.setting_zh;
    if (scenNorm(s.title_zh).indexOf(needle) >= 0) rank = SCEN_RANK.title;
    else {
      for (var i = 0; i < zhFields.length; i++) {
        if (scenNorm(zhFields[i]).indexOf(needle) >= 0) { rank = i === 0 ? SCEN_RANK.setting : SCEN_RANK.qa; snippet = zhFields[i]; break; }
      }
      if (rank < 0) {
        for (var j = 0; j < otherFields.length; j++) {
          if (scenNorm(otherFields[j]).indexOf(needle) >= 0) { rank = SCEN_RANK.other; break; }
        }
      }
    }
    if (rank >= 0) hits.push({ s: s, snippet: (groupOf[s.id] ? groupOf[s.id] + "・" : "") + snippet, rank: rank });
  });
  hits.sort(function (a, b) { return a.rank - b.rank; });
  return hits;
}
function renderScenarios(pack, groupId) {
  var groups = scenGroupsOf(pack);
  if (groupId === "all") {
    scenLastList = "#/scenarios/all";
    setHtml(viewEl(), '<h2 class="page">全部情景（' + pack.scenarios.length + '）</h2>' +
      '<p class="lead">想逐個睇晒先用呢頁；平時返上一頁揀分類或者搜尋會快啲。</p>' +
      pack.scenarios.map(function (s) { return scenRow(s); }).join(""));
    return;
  }
  var group = null;
  groups.forEach(function (g) { if (g.id === groupId) group = g; });
  if (group) {
    scenLastList = "#/scenarios/" + group.id;
    var chips = '<div class="chiprowwrap"><div class="chiprow">' +
      '<a class="chip" href="#/scenarios">分類主頁</a>' +
      groups.map(function (g) {
        return '<a class="chip' + (g.id === group.id ? " on" : "") + '" href="#/scenarios/' + esc(g.id) + '"' +
          (g.id === group.id ? ' aria-current="page"' : "") + ">" + esc(g.title) + "（" + g.items.length + "）</a>";
      }).join("") + "</div></div>";
    setHtml(viewEl(), chips +
      '<h2 class="page">' + esc(group.title) + "（" + group.items.length + ' 個情景）</h2>' +
      '<p class="lead">' + esc(group.desc) + "。撳一個情景入去練對答。</p>" +
      group.items.map(function (s) { return scenRow(s); }).join(""));
    ensureActiveChipsVisible();
    return;
  }
  if (groupId) {
    setHtml(viewEl(), '<p class="dim">搵唔到呢個情景分類。</p><p><a class="btn ghost" href="#/scenarios">返回情景分類</a></p>');
    return;
  }
  scenLastList = "#/scenarios";
  var byId = {};
  pack.scenarios.forEach(function (s) { byId[s.id] = s; });
  var recent = scenRecentIds().map(function (id) { return byId[id]; }).filter(Boolean);
  var favN = scenFavCount(pack);
  setHtml(viewEl(), '<h2 class="page">情景問答</h2>' +
    '<p class="lead">' + pack.scenarios.length + ' 個真實場景。先揀分類，或者搜尋你想練嘅嘢，唔使碌晒成條清單。</p>' +
    '<form class="searchbox" id="scenSearchForm"><span class="search-field">' +
      '<input class="txt" id="scenSearchInput" type="search" aria-label="搜尋情景" placeholder="搜尋情景：中文／泰文／拼音，例如 咖啡、taxi" autocomplete="off" value="' + esc(scenSearchQ) + '">' +
      '<button class="search-clear" id="scenSearchClear" type="button" aria-label="清除搜尋" title="清除搜尋">✕</button></span></form>' +
    '<div id="scenSearchResults"></div>' +
    '<div id="scenHome">' +
    (recent.length ? '<h3 class="sec">最近睇過</h3><div class="chiprowwrap scenrecentwrap"><div class="chiprow">' +
      recent.map(function (s) { return '<a class="chip" href="#/scenario/' + esc(s.id) + '">' + esc(s.title_zh) + "</a>"; }).join("") + "</div></div>" : "") +
    '<h3 class="sec">揀分類</h3><div class="scengrid">' +
    groups.map(function (g) {
      return '<a class="scencard" href="#/scenarios/' + esc(g.id) + '"><span class="t">' + esc(g.title) + '</span>' +
        '<span class="d">' + esc(g.desc) + '</span><span class="badge">' + g.items.length + ' 個情景</span></a>';
    }).join("") + "</div>" +
    (favN ? '<a class="rowlink scenrow" href="#/favorites"><span class="grow"><span class="t">我收藏咗嘅情景句</span>' +
      '<span class="d scen-d">去收藏頁睇返收藏咗嘅問句同答句</span></span><span class="badge">' + favN + " 項</span>" + ICON_CHEV + "</a>" : "") +
    '<a class="rowlink scenrow" href="#/scenarios/all"><span class="grow"><span class="t">全部情景</span>' +
      '<span class="d scen-d">逐個睇晒 ' + pack.scenarios.length + ' 個情景</span></span>' + ICON_CHEV + "</a>" +
    "</div>");
  var input = $("#scenSearchInput"), clear = $("#scenSearchClear");
  var paint = function () {
    var q = input.value;
    scenSearchQ = q;
    clear.classList.toggle("show", !!q);
    var box = $("#scenSearchResults"), home = $("#scenHome");
    if (!q.trim()) { setHtml(box, ""); home.hidden = false; return; }
    home.hidden = true;
    var hits = scenSearch(pack, q);
    if (!hits.length) {
      setHtml(box, '<div class="card flat"><div class="zh">搵唔到「' + esc(q.trim()) + '」</div>' +
        '<p class="note">試下打短啲，例如「咖啡」「酒店」「taxi」，或者清除搜尋揀分類。</p>' +
        '<button class="btn ghost" type="button" data-scen-clear>清除搜尋</button></div>');
      return;
    }
    setHtml(box, '<p class="small dim" role="status">搵到 ' + hits.length + ' 個情景</p>' +
      hits.map(function (h) { return scenRow(h.s, h.snippet); }).join(""));
  };
  input.addEventListener("input", function (ev) { if (!ev.isComposing) paint(); });
  input.addEventListener("compositionend", paint);
  clear.addEventListener("click", function () { input.value = ""; paint(); input.focus(); });
  $("#scenSearchForm").addEventListener("submit", function (ev) { ev.preventDefault(); paint(); });
  $("#scenSearchResults").addEventListener("click", function (ev) {
    if (ev.target.closest && ev.target.closest("[data-scen-clear]")) { input.value = ""; paint(); input.focus(); }
  });
  paint();
}
function renderScenario(pack, id) {
  var sc = null;
  pack.scenarios.forEach(function (s) { if (s.id === id) sc = s; });
  if (!sc) { setHtml(viewEl(), '<p class="dim">搵唔到呢個情景。</p><p><a class="btn ghost" href="#/scenarios">返回情景分類</a></p>'); return; }
  $("#hdrTitle").textContent = sc.title_zh;
  scenRemember(sc.id);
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
  var grp = scenGroupsOf(pack).filter(function (g) {
    return g.items.some(function (x) { return x.id === sc.id; });
  })[0];
  var next = null;
  if (grp) {
    var idx = grp.items.map(function (x) { return x.id; }).indexOf(sc.id);
    next = grp.items[idx + 1] || null;
  }
  setHtml(viewEl(), '<p class="lead">' + esc(sc.setting_zh) + "</p>" + exHtml + dialogueHtml(dlg, true) +
    (next ? '<h3 class="sec">同組下一個情景</h3>' + scenRow(next)
      : grp ? '<p class="scen-backrow"><a class="btn ghost" href="#/scenarios/' + esc(grp.id) + '">返' + esc(grp.title) + '清單</a></p>' : ""));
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
var grammarBound = false;
/* 文法頁三個大區塊嘅開合狀態。每次入文法頁預設全部收合，
   入頁一眼睇晒有咩學；由「基本句型」／「實用功能詞」入口入嚟
   就自動展開嗰個區塊。開合淨係切換 hidden，唔成頁重繪，
   捲動位置、已展開嘅卡、男女聲原地換字全部唔受影響。
   造句練習 2026-12-28 搬咗去練習頁自己一頁（#/practice/exercises），
   文法頁唔放入口（用戶要求刪走，練習頁已有，唔重複）。 */
var grammarOpen = { fw: false, patterns: false, sections: false };
/* 文法頁 lazy render（2026-12-28 P3：三個區塊一次過起晒有
   約 7,000 個 DOM 節點，手機入頁窒）：收合緊嘅區塊唔起內容，
   第一次展開先起，之後收合唔拆（展開過嘅卡狀態保留）。
   同「全部對話」頁展開先渲染同一做法。builder 用嗰刻嘅
   Prefs.gender 出男女版，之後切換照 applyGender 原地換字。 */
var grammarPack = null;
var grammarRendered = { fw: false, patterns: false, sections: false };
function grammarBodyHtml(key) {
  var pack = grammarPack;
  if (!pack) return "";
  if (key === "patterns") {
    return '<p class="lead">記熟公式，換走入面嘅名詞／動詞／地方，就講到自己想講嘅嘢。</p>' +
      (pack.sentence_patterns || []).map(sentencePatternCard).join("");
  }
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
  if (open && !grammarRendered[key]) {
    setHtml(body, grammarBodyHtml(key));
    grammarRendered[key] = true;
  }
  if (open) body.removeAttribute("hidden"); else body.setAttribute("hidden", "");
  syncGallBtn();
}
/* focus：由「基本句型」（#/grammar/patterns）或者「實用功能詞」
   （#/grammar/function-words）入口入嚟嗰陣，自動展開嗰個區塊
   兼捲去嗰度，唔使用戶自己碌搵。舊造句連結
   #/grammar/exercises 喺 app.js 路由跳去造句頁，唔入到呢度。 */
function renderGrammar(pack, focus) {
  var patterns = pack.sentence_patterns || [];
  var fwCount = ((pack.function_words && pack.function_words.groups) || []).reduce(function (n, gr) { return n + gr.items.length; }, 0);
  grammarPack = pack;
  grammarRendered = { fw: false, patterns: false, sections: false };
  grammarOpen = { fw: focus === "function-words", patterns: focus === "patterns", sections: false };
  setHtml(viewEl(), '<h2 class="page">文法教室</h2>' +
    '<div class="gleadrow"><p class="lead">順住三個區塊學：基本句型 → 砌句零件 → 文法講解。撳標題展開／收合。</p>' +
    '<button class="toggle" data-gall>全部展開</button></div>' +
    gblockHtml("patterns", "basic-patterns", 1, "基本句型", patterns.length + " 個",
      "新手最常用嘅句型公式，換個詞就砌到新句，逐個有例句、朗讀同逐詞拆解") +
    gblockHtml("fw", "function-words", 2,
      (pack.function_words && pack.function_words.title_zh) || "實用功能詞（砌句零件）", fwCount + " 個",
      "時間狀態・加強語氣・日常實用三組 — 加喺動詞前後或者句尾，成句意思即刻唔同，識用就自己變到好多句") +
    gblockHtml("sections", "grammar-sections", 3, "文法講解", pack.sections.length + " 節",
      "語序、問句、時態、量詞…講清泰文點砌句、同中文有咩唔同，逐節有拆解例句") +
    '<div style="margin-top:12px">' +
      navCard("#/generator", "產生器", "砌你自己嘅自我介紹，同即揀即砌造句") +
    "</div>");
  syncGallBtn();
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
}
/* grammarClick 開頁即綁喺固定容器 viewEl，綁一次全站生效；
   renderGrammar 入面嗰句保留做保險，grammarBound 旗保證
   唔會重複綁。 */
grammarBound = true;
viewEl().addEventListener("click", grammarClick);
