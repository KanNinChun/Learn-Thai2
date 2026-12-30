/* ================================================================
   assets/js/scenarios.js — 情景問答：分類格仔、頁內搜尋、最近睇過、
     情景詳情（問答卡、完整對話、同組下一個）。
     由 pages.js 原文搬出（行為零改變）；分類定義唯一來源係
     scenarios.json scenario_groups，唔好喺呢度抄清單。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   情景問答
   ================================================================ */
/* 情景分類定義唯一來源係 scenarios.json 頂層 scenario_groups
   （次序即顯示次序，社交第一），assign-ids 鏡像入 meta.scenarioGroups。
   唔好喺 code 再抄一份清單。舊 cache pack 冇 scenario_groups 嗰陣
   用 META 鏡像，再冇就落「其他情景」桶，唔白屏。 */
function scenGroupDefs(pack) {
  if (pack && Array.isArray(pack.scenario_groups) && pack.scenario_groups.length)
    return pack.scenario_groups;
  if (typeof META !== "undefined" && META && Array.isArray(META.scenarioGroups))
    return META.scenarioGroups;
  return [];
}
var scenSearchQ = "";
/* 情景 state 地圖：scenLastList 由清單 render 寫、ui.js 返回掣讀；
   scenRestoreOnReturn 由 ui.js 寫、app.js 路由讀一次即清；
   scenSearchQ 只留記憶體（唔入 hash、唔記錄查詢），清單 render 讀寫。 */
var scenLastList = "#/scenarios";
var scenRestoreOnReturn = null;
function scenGroupsOf(pack, groupDefs) {
  var defs = groupDefs || scenGroupDefs(pack);
  var groups = defs.map(function (g) {
    return { id: g.id, title: g.title, desc: g.desc,
      items: pack.scenarios.filter(function (s) { return s.category === g.id; }) };
  }).filter(function (g) { return g.items.length; });
  var known = {};
  defs.forEach(function (g) { known[g.id] = true; });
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
