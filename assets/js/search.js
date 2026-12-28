/* ================================================================
   assets/js/search.js — 主頁同全站搜尋（配對、排序、命中摘要、「顯示更多」）。
     搜尋唔記錄、唔上傳用戶打嘅字，見 AGENTS.md。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   主頁 + 全站搜尋
   ================================================================ */
function normQ(s) { return String(s || "").toLowerCase().trim(); }
function stripTones(s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
function looseForm(s) { return stripTones(s).replace(/[\s-]+/g, ""); }
/* 全站搜尋配對同排序（2026-12-21 用戶投訴搜「上面」出
   Wi-Fi 密碼、僧侶嗰啲卡，卡面又冇「上面」）：
   真兇唔係拆單字 OR 配對，係舊版將中文翻譯、泰文、拼音、
   備註全部砌埋一串嚟搵——「上面」淨係喺收埋咗嘅備註入面
   （寫喺房卡上面、放喺布上面），卡面睇唔到就似唔關事；
   同時真係教「上面」嘅例句（毛巾喺床上面、書喺枱上面）
   又冇入索引，排唔到出嚟。砌埋一串仲會跨欄砌出假配對
   （上一欄尾＋下一欄頭啱啱砌成搜尋詞）。
   新做法逐欄獨立配對、成個詞／片語連續出現先算中，並按
   相關性計分排序：中文翻譯／詞義（0–1）＞泰文／拼音（2）
   ＞例句／拆詞（3）＞標題／詞性等可見欄（4）＞備註／講解
   （5）。同一區有真結果（<5）嗰陣，淨係備註中嘅唔出；
   命中喺收埋嘅例句／備註嗰陣，卡面加一行摘要講明點解出。
   長中文片語冇完全一樣嘅寫法嗰陣（例如用戶打「本書喺枱
   上面」，資料寫「書喺枱上面」），先用雙字組覆蓋率做
   後備（要中六成以上），有完全配對嗰陣唔用後備，唔好
   將「上……面」分開出現嘅唔關事結果撈埋入嚟。 */
var SEARCH_SYNONYMS = [
  ["但係", "但是"], ["點樣", "怎樣"], ["點解", "為什麼"],
  ["幾多", "多少"], ["而家", "現在"], ["今日", "今天"],
  ["聽日", "明天"], ["尋日", "昨天"], ["呢度", "這裡"],
  ["嗰度", "那裡"], ["咩嘢", "什麼"], ["咩", "什麼"],
  ["冇", "沒有"], ["枱", "桌"],
  /* 2026-12-23 翻譯改普通正常講法之後，用舊香港講法搜尋
     都要搵得返（埋單→結賬、碌卡→刷卡、唱錢→換錢…）。 */
  ["埋單", "結賬"], ["碌卡", "刷卡"], ["唱錢", "換錢"],
  ["唔該晒", "多謝"], ["街市", "市場"], ["銀包", "錢包"],
  ["敏感", "過敏"], ["傾計", "傾偈"], ["嘢食", "食物"],
  ["推介", "介紹"], ["叮熱", "加熱"], ["吉枱", "空枱"],
  ["間舖", "間店"], ["噚日", "尋日"], ["噚晚", "尋晚"],
  ["舊年", "上年"], ["唔係好", "唔太"]
];
function makeSearchQuery(qRaw) {
  var q = normQ(qRaw);
  var variants = [{ q: q, bare: looseForm(q), pen: 0}];
  var seen = {};
  seen[q] = true;
  SEARCH_SYNONYMS.forEach(function (pair) {
      [[pair[0], pair[1]], [pair[1], pair[0]]].forEach(function (dir) {
          if (q.indexOf(dir[0]) < 0) return;
          var v = q.split(dir[0]).join(dir[1]);
          if (seen[v]) return;
          seen[v] = true;
          variants.push({ q: v, bare: looseForm(v), pen: 0.4});
        });
    });
  var cjk = q.replace(/[^\u3400-\u9fff]/g, "");
  var bigrams = [];
  if (cjk.length >= 3 && cjk.length === q.replace(/[\s，。？！、]/g, "").length) {
    for (var i = 0; i + 1 < cjk.length; i++) bigrams.push(cjk.slice(i, i + 2));
  }
  return { q: q, variants: variants, bigrams: bigrams};
}
function stripSearchPunct(s) {
  return s.replace(/[\s，。？！、；：…·・／\/（）()「」『』"'’‘“”.,?!;:~\-—]/g, "");
}
/* fields：[[文字, 種類, 摘要標籤, 是否收埋], …]
   種類 zh＝主中文翻譯／詞義，throm＝主泰文／拼音，
   example＝例句，breakdown＝逐詞拆解，visible＝標題／詞性
   等卡面見到嘅欄，note＝備註／講解。 */
function normalizeSearchFields(fields) {
  var out = [];
  (fields || []).forEach(function (f) {
      if (!f || f[0] === null || f[0] === undefined || String(f[0]) === "") return;
      var raw = String(f[0]);
      var low = raw.toLowerCase();
      out.push({ raw: raw, low: low, loose: looseForm(low), kind: f[1], label: f[2] || "", hidden:!!f[3]});
    });
  return out;
}
function searchFieldScore(f, query) {
  var best = Infinity;
  query.variants.forEach(function (v) {
      if (!v.q) return;
      var idx = f.low.indexOf(v.q);
      var looseIdx = v.bare? f.loose.indexOf(v.bare): -1;
      if (idx < 0 && looseIdx < 0) return;
      var eq = stripSearchPunct(f.low) === stripSearchPunct(v.q) ||
      (v.bare!== "" && f.loose === v.bare);
      var base;
      if (f.kind === "zh") base = eq? 0: 1;
      else if (f.kind === "throm") base = eq? 0: 2;
      else if (f.kind === "example" || f.kind === "breakdown") base = eq? 2.6: 3;
      else if (f.kind === "visible") base = 4;
      else base = 5;
      var score = base + v.pen + (idx < 0? 0.2: 0);
      /* 拼音搜尋要成個音節先算靚配對：bon 中บน（bon）同
         khâang-bon 係音節邊界，中 bong 入面嗰 bon 就排後啲。 */
      if (/^[a-z]+$/.test(v.bare)) {
        var hay = idx >= 0? f.low: f.loose;
        var at = idx >= 0? idx: looseIdx;
        var before = at > 0? hay.charAt(at - 1): "";
        var after = hay.charAt(at + (idx >= 0? v.q.length: v.bare.length));
        if (/[a-z]/.test(before) || /[a-z]/.test(after)) score += 0.5;
      }
      if (score < best) best = score;
    });
  if (best === Infinity && query.bigrams.length &&
    (f.kind === "zh" || f.kind === "example" || f.kind === "breakdown")) {
    var hit = 0;
    query.bigrams.forEach(function (bg) { if (f.low.indexOf(bg) >= 0) hit += 1;});
    var coverage = hit / query.bigrams.length;
    if (coverage >= 0.6) best = 6 - coverage;
  }
  return best;
}
function scoreSearchFields(normFields, query) {
  var best = Infinity, bestField = null, snipField = null;
  normFields.forEach(function (f) {
      var s = searchFieldScore(f, query);
      if (s < best) { best = s; bestField = f;}
      /* 摘要優先用例句中文，講明邊句有搜尋詞；拆詞卡淨係
         寫返搜尋詞本身嗰陣，摘要冇資訊，唔好出。 */
      if (!snipField && f.kind === "example" && f.label === "例句" &&
        f.raw.length > query.q.length && s < 5) snipField = f;
    });
  if (best === Infinity) return null;
  /* 卡面已經見到搜尋詞（主翻譯／泰文／拼音／標題中）就唔使
     摘要，唔好每張卡都加一行重複資訊；淨係命中收埋嘅例句／
     拆詞／備註嗰陣先出摘要講明點解呢張卡會出現。情景／文法嗰啲連結卡面唔會顯示拆詞，
     命中拆詞「上面」或者同義寫法（搜「但係」中拆詞「但是」）
     都要出摘要，先知係點中。 */
  if (!bestField || !bestField.hidden) snipField = null;
  else if (!snipField) snipField = bestField;
  return {
    score: best,
    snipLabel: snipField? snipField.label: "",
    snipText: snipField? snipField.raw: ""
  };
}
/* 大集合（千幾條句子／詞語）專用：正規化後嘅欄位第一次計好
   就快取喺條目物件上（__sf，只喺記憶體，唔會寫返入 JSON
   檔），之後每次搜尋唔使逐條重新 normalize。同一條目每次
   傳入嘅 fields 必須係同一組，唔好換。 */
function scoreSearchCached(obj, fields, query) {
  if (obj.__sf === undefined) obj.__sf = normalizeSearchFields(fields);
  return scoreSearchFields(obj.__sf, query);
}
function primarySearchFields(item) {
  return [
    [item.zh, "zh"], [item.th, "throm"], [item.th_m, "throm"],
    [item.rom, "throm"], [item.rom_m, "throm"]
  ];
}
function wordsSearchFields(words) {
  var out = [];
  (words || []).forEach(function (w) {
      out.push([w.zh, "breakdown", "拆詞", true], [w.zh_m, "breakdown", "拆詞", true],
        [w.th, "breakdown", "拆詞", true], [w.th_m, "breakdown", "拆詞", true],
        [w.rom, "breakdown", "拆詞", true], [w.rom_m, "breakdown", "拆詞", true]);
    });
  return out;
}
function exampleSearchFields(ex) {
  if (!ex) return [];
  return [
    [ex.zh, "example", "例句", true], [ex.zh_m, "example", "例句", true],
    [ex.th, "example", "例句", true], [ex.th_m, "example", "例句", true],
    [ex.rom, "example", "例句", true], [ex.rom_m, "example", "例句", true]
  ].concat(wordsSearchFields(ex.words || ex.breakdown));
}
/* hits：[{score, snipLabel, snipText, len, idx, …}]。
   有真結果（主翻譯／泰文拼音／例句／可見欄）嗰陣，淨係
   備註中或者模糊後備嗰啲唔出，唔好俾唔關事嘅排埋入嚟；
   全部都係備註／模糊嗰陣先保留，起碼搵得到。 */
function collectSearchHits(hits) {
  var kept = hits.filter(function (h) { return h && isFinite(h.score);});
  if (kept.some(function (h) { return h.score < 5;})) {
    kept = kept.filter(function (h) { return h.score < 5;});
  }
  kept.sort(function (a, b) {
      return (a.score - b.score) || ((a.len || 0) - (b.len || 0)) || (a.idx - b.idx);
    });
  return kept;
}
function searchSnippetText(hit, query) {
  var text = hit.snipText || "";
  var low = text.toLowerCase();
  var at = -1, qLen = query.q.length;
  query.variants.forEach(function (v) {
      var i = low.indexOf(v.q);
      if (i >= 0 && (at < 0 || i < at)) { at = i; qLen = v.q.length;}
    });
  if (at < 0 || text.length <= 64) return text;
  var start = Math.max(0, at - 26);
  var end = Math.min(text.length, at + qLen + 26);
  return (start > 0? "…": "") + text.slice(start, end) + (end < text.length? "…": "");
}
function withSearchSnippet(html, hit, query) {
  if (!hit.snipText) return html;
  var snip = '<p class="note" style="margin-top:8px"><b>' + esc(hit.snipLabel) + "：</b>" +
  esc(searchSnippetText(hit, query)) + "</p>";
  var i = html.lastIndexOf("</article>");
  return i >= 0? html.slice(0, i) + snip + html.slice(i): html + snip;
}
function searchSnippetInline(hit, query) {
  if (!hit.snipText) return "";
  return '<br><span class="d">' + esc(hit.snipLabel) + "：" +
  esc(searchSnippetText(hit, query)) + "</span>";
}

/* 搜尋序號：每撳一次搜尋或者清除就加一，未返嘅舊搜尋返到嚟嗰陣
   對唔上序號就唔好再寫結果，唔係清完又會彈返出嚟。 */
var searchSeq = 0;
/* 搜尋結果每區先出頭 10 張，撳「顯示更多」每次再出 20 張
   （2026-12-23 audit 建議 2）。searchSectionsState 記住今次
   搜尋每區出到邊，新搜尋／清除嗰陣重置，唔會記住舊展開。 */
var SEARCH_FIRST = 10, SEARCH_CHUNK = 20;
/* 全域首屏上限（2026-12-28 P3）：每區頭 10 張疊埋十幾區，
   搜「好」首屏出 71 張卡一樣窒。按區相關性次序派額，
   首屏合共最多 30 張，其餘區出標題＋「顯示更多」，
   撳咗先起卡；排序同每區次序唔變，全部命中去得到。 */
var SEARCH_BUDGET = 30;
var searchSectionsState = [];
function renderHome(meta) {
  var st = meta.stats, vs = meta.vocabStats;
  viewEl().innerHTML =
    '<p class="lead" style="margin-top:2px">' + esc(meta.subtitle_zh) + "</p>" +
    '<form class="searchbox" id="searchForm"><span class="search-field"><input class="txt" id="searchInput" type="search" aria-label="搜尋句子、詞語、情景" placeholder="搜尋：中文／泰文／拼音" autocomplete="off"><button class="search-clear" id="searchClear" type="button" aria-label="清除搜尋" title="清除搜尋">✕</button></span><button class="btn" type="submit">搜尋</button></form>' +
    '<div id="searchResults"></div>' +
    '<div class="stats"><span><b>' + st.categories + "</b> 分類</span><span><b>" + st.phrases + "</b> 句</span><span><b>" + vs.words + "</b> 詞</span><span><b>" + meta.scenarios.length + "</b> 情景</span><span><b>" + meta.teachingSectionCount + "</b> 節教學</span><span><b>" + meta.quizCount + "</b> 題測驗</span></div>" +
    '<p class="small" data-prog-home style="margin:0 0 10px">' + homeProgressHtml() + "</p>" +
    continueHtml() +
    '<div class="grid2">' +
      navCard("#/practice/review", "今日溫習", "每日抽 10 句未學／未熟嘅句子出嚟練，學識就標記學咗") +
      navCard("#/path", "學習路線", "零基礎跟住次序學，唔使諗先後") +
      navCard("#/practice", "練習", "每日小挑戰" + (typeof dailyProgressText === "function" ? dailyProgressText() : "") + "；今日溫習、認詞配對、聽音揀意思、測驗、造句同聽寫拼音，由易到難") +
      navCard("#/favorites", "我嘅收藏", "收藏咗嘅句子、詞語、拆詞、情景、文法同俚語，按分類自動分組，集中練最想講嗰啲") +
    "</div>" +
    "<h3 class='sec'>探索</h3>" +
    '<div class="grid2">' +
      navCard("#/slang", "俚語聽得明", meta.slangCount + " 則本地俚語同粗口，聽明唔亂講") +
      navCard("#/songs", "歌曲學泰文", meta.songCount + " 首歌・" + meta.songVocabCount + " 個重點詞") +
    "</div>";
  var sInput = $("#searchInput"), sClear = $("#searchClear");
  /* ✕ 有字或者有結果先出：手動刪晒啲字但結果仲喺度，一樣要俾人清走結果。 */
  function syncSearchClear() {
    sClear.classList.toggle("show", sInput.value !== "" || $("#searchResults").innerHTML !== "");
  }
  function clearSearch() {
    searchSeq += 1; /* 作廢未返嘅搜尋，清完唔好彈返結果出嚟 */
    searchSectionsState = [];
    sInput.value = "";
    $("#searchResults").innerHTML = "";
    syncSearchClear();
    sInput.focus();
  }
  $("#searchForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    runSearch(sInput.value, meta);
    syncSearchClear();
  });
  sInput.addEventListener("input", syncSearchClear);
  sInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && (sInput.value !== "" || $("#searchResults").innerHTML !== "")) {
      ev.preventDefault();
      clearSearch();
    }
  });
  sClear.addEventListener("click", clearSearch);
}
function navCard(href, t, d) {
  return '<a class="card flat navcard" href="' + href + '"><div class="t">' + esc(t) + '</div><div class="d">' + esc(d) + "</div></a>";
}

function runSearch(qRaw, meta) {
  var box = $("#searchResults");
  var q = normQ(qRaw);
  var seq = ++searchSeq;
  searchSectionsState = [];
  if (!q) { box.innerHTML = ""; return; }
  /* 「顯示更多」掣用事件委派：卡喺撳掣嗰陣先起 HTML，收藏／
     學咗／男女聲全部用嗰一刻嘅最新狀態；掣本身唔走位，
     出晒就變「已顯示全部」停用，鍵盤焦點唔會唔見。 */
  box.onclick = function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-search-more]") : null;
    if (!b || b.disabled) return;
    var secIdx = parseInt(b.getAttribute("data-search-more"), 10);
    var sec = searchSectionsState[secIdx];
    var cardsEl = document.getElementById("searchSecCards-" + secIdx);
    if (!sec || !cardsEl) return;
    var next = sec.hits.slice(sec.shown, sec.shown + SEARCH_CHUNK);
    if (!next.length) return;
    cardsEl.insertAdjacentHTML("beforeend", next.map(sec.renderHit).join(""));
    sec.shown += next.length;
    var remain = sec.hits.length - sec.shown;
    b.setAttribute("aria-expanded", "true");
    if (remain > 0) {
      b.textContent = "顯示更多（仲有 " + remain + " 項）";
    } else {
      b.textContent = "已顯示全部（共 " + sec.hits.length + " 項）";
      b.disabled = true;
    }
  };
  box.innerHTML = '<p class="dim small">搜尋緊…</p>';
  /* 搜尋要搵得到全站內容：俚語／歌曲／附錄／測驗喺 extras，
     唔載埋就會有成個專區搜尋唔到（2026-12-21 最強 audit）。 */
  Promise.all([loadData(), loadVocab(), loadScenarios(), loadGrammar(), loadExtras(), ensureProgressReady()]).then(function (arr) {
    if (seq !== searchSeq) return; /* 用戶已經清走或者搜咗第二樣，唔好寫返舊結果 */
    var data = arr[0], bank = arr[1], scen = arr[2], gram = arr[3], extras = arr[4];
    var query = makeSearchQuery(qRaw);
    /* 每區連同佢最好嗰個分一齊收集，最後按相關性排區：
       詞義完全中嘅區（例如搜「上面」嘅詞語บน）排喺淨係
       例句中嘅區前面；同級就跟返原本次序。 */
    var sections = [];
    /* 每區淨係先起頭 SEARCH_FIRST 張卡，唔好一次過 render
       晒：闊搜尋（例如「好」）以前出 133 張卡、一萬幾個 DOM
       節點，手機明顯窒。其餘命中留喺 hits 入面，撳「顯示
       更多」先逐批起，全部命中都去得到，唔再截斷唔俾睇。 */
    function addSection(order, hits, titleHtml, renderHit, introHtml, bestOverride, allowEmpty) {
      /* 冇命中唔出區（唔好零結果都彈個「（0）」出嚟）；只有
         基本句型（搜「句型」）同測驗連結呢啲入口區先准空 hits。 */
      if (!hits.length && !allowEmpty) return;
      sections.push({
        order: order,
        best: bestOverride != null ? bestOverride : (hits.length ? hits[0].score : 4),
        titleHtml: titleHtml, introHtml: introHtml || "",
        hits: hits, renderHit: renderHit, shown: 0
      });
    }
    function searchSectionHtml(sec, secIdx, budget) {
      var first = sec.hits.slice(0, Math.max(0, Math.min(SEARCH_FIRST, budget)));
      sec.shown = first.length;
      var remain = sec.hits.length - sec.shown;
      return '<div class="search-sec">' + sec.titleHtml + sec.introHtml +
        '<div id="searchSecCards-' + secIdx + '">' +
        first.map(sec.renderHit || function () { return ""; }).join("") + "</div>" +
        (remain > 0
          ? '<button type="button" class="btn ghost search-more" data-search-more="' + secIdx +
            '" aria-expanded="false" aria-controls="searchSecCards-' + secIdx +
            '">顯示更多（仲有 ' + remain + " 項）</button>"
          : "") +
        "</div>";
    }
    var idx = 0;
    function hitOf(scored, len, extra) {
      if (!scored) return null;
      var h = { score: scored.score, snipLabel: scored.snipLabel, snipText: scored.snipText, len: len || 0, idx: idx++ };
      Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
      return h;
    }

    var phraseHits = [];
    data.categories.forEach(function (c) {
      c.phrases.forEach(function (p) {
        var fields = primarySearchFields(p)
          .concat(wordsSearchFields(p.words))
          .concat(exampleSearchFields(p.example))
          .concat([[p.note_zh, "note", "備註", true]]);
        phraseHits.push(hitOf(scoreSearchCached(p, fields, query), (p.zh || "").length, { c: c, p: p }));
      });
    });
    phraseHits = collectSearchHits(phraseHits);
    addSection(0, phraseHits,
      "<h3 class='sec'>句子（" + phraseHits.length + "）</h3>",
      function (h) { return withSearchSnippet(phraseCard(h.p, h.c.title_zh, phraseKey(h.p)), h, query); });

    var wordHits = [];
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) {
        var fields = primarySearchFields(w)
          .concat([[w.pos_zh, "visible"]])
          .concat(exampleSearchFields(w.example))
          .concat([[w.note_zh, "note", "備註", true]]);
        wordHits.push(hitOf(scoreSearchCached(w, fields, query), (w.zh || "").length, { g: g, w: w }));
      });
    });
    wordHits = collectSearchHits(wordHits);
    addSection(1, wordHits,
      "<h3 class='sec'>詞語（" + wordHits.length + "）</h3>",
      function (h) { return withSearchSnippet(bankWordCard(h.w, h.g.title_zh, wordKey(h.w)), h, query); });

    var catVocabHits = [];
    data.categories.forEach(function (c) {
      (c.vocab || []).forEach(function (v) {
        var fields = primarySearchFields(v)
          .concat([[v.example_zh, "example", "例句", false], [v.note_zh, "note", "備註", true]]);
        catVocabHits.push(hitOf(scoreSearchCached(v, fields, query), (v.zh || "").length, { c: c, v: v }));
      });
    });
    catVocabHits = collectSearchHits(catVocabHits);
    addSection(2, catVocabHits,
      "<h3 class='sec'>分類詞彙（" + catVocabHits.length + "）</h3>",
      function (h) { return withSearchSnippet(catVocabCard(h.c, h.v), h, query); });

    var dialogueHits = [];
    data.categories.forEach(function (c) {
      ((c.dialogue && c.dialogue.lines) || []).forEach(function (l) {
        var fields = primarySearchFields(l).concat(wordsSearchFields(l.words));
        dialogueHits.push(hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
          (l.zh || "").length, { c: c, l: l }));
      });
    });
    dialogueHits = collectSearchHits(dialogueHits);
    addSection(3, dialogueHits,
      "<h3 class='sec'>對話（" + dialogueHits.length + "）</h3>",
      function (h) { return withSearchSnippet(favDialogueCard(h.c.title_zh, h.l), h, query); });

    var scenHits = collectSearchHits(scen.scenarios.map(function (s) {
      var fields = [[s.title_zh, "visible"], [s.setting_zh, "visible"]];
      s.exchanges.forEach(function (e) {
        fields.push([e.ask.zh, "example", "情景對話", true], [e.ask.th, "example", "情景對話", true],
          [e.ask.rom, "example", "情景對話", true], [e.note_zh, "note", "備註", true]);
        fields = fields.concat(wordsSearchFields(e.ask.words));
        e.answers.forEach(function (a) {
          fields.push([a.zh, "example", "情景對話", true], [a.th, "example", "情景對話", true],
            [a.th_m, "example", "情景對話", true], [a.rom, "example", "情景對話", true],
            /* when_zh（幾時用）喺搜尋結果卡面冇顯示，唔可以標
               visible——標咗命中嗰陣唔出摘要，張卡睇落唔關事
               （2026-12-21 搜「上面」出酒店／的士／BTS 情景卡，
               命中嘅係 when_zh「俾職員睇手機上面…」）。標 hidden
               先會出「幾時用：…」摘要講明點解出呢張卡。 */
            [a.rom_m, "example", "情景對話", true], [a.when_zh, "example", "幾時用", true]);
          fields = fields.concat(wordsSearchFields(a.words));
        });
      });
      (s.full_dialogue || []).forEach(function (l) {
        fields.push([l.zh, "example", "情景對話", true], [l.th, "example", "情景對話", true],
          [l.rom, "example", "情景對話", true]);
        fields = fields.concat(wordsSearchFields(l.words));
      });
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query), (s.title_zh || "").length, { s: s });
    }));
    addSection(4, scenHits,
      "<h3 class='sec'>情景（" + scenHits.length + "）</h3>",
      function (h) {
        return '<a class="rowlink" href="#/scenario/' + esc(h.s.id) + '"><span class="grow"><span class="t">' +
          esc(h.s.title_zh) + '</span><br><span class="d">' + esc(h.s.setting_zh) + "</span>" +
          searchSnippetInline(h, query) + "</span>" + ICON_CHEV + "</a>";
      });

    var gramHits = collectSearchHits(gram.sections.map(function (s) {
      var fields = [[s.title_zh, "visible"], [s.pattern_zh, "visible"],
        [s.rule_zh, "note", "講解", true], [s.vs_chinese_zh, "note", "講解", true],
        [s.note_zh, "note", "備註", true]];
      s.examples.forEach(function (e) { fields = fields.concat(exampleSearchFields(e)); });
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query), (s.title_zh || "").length, { s: s });
    }));
    addSection(5, gramHits,
      "<h3 class='sec'>文法（" + gramHits.length + "）</h3>",
      function (h) {
        return '<a class="rowlink" href="#/grammar"><span class="grow"><span class="t">' +
          esc(h.s.title_zh) + '</span><br><span class="d">' + esc(h.s.pattern_zh) + "</span>" +
          searchSnippetInline(h, query) + "</span>" + ICON_CHEV + "</a>";
      });

    var patternHits = collectSearchHits((gram.sentence_patterns || []).map(function (sp) {
      var fields = [[sp.pattern_zh, "visible"]]
        .concat(primarySearchFields(sp))
        .concat(wordsSearchFields(sp.words))
        .concat([[sp.note_zh, "note", "備註", false]]);
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query), (sp.zh || "").length, { sp: sp });
    }));
    if (q.indexOf("句型") >= 0 || patternHits.length) {
      addSection(6, patternHits,
        "<h3 class='sec'>基本句型（" + (gram.sentence_patterns || []).length + "）</h3>",
        function (h) { return withSearchSnippet(sentencePatternCard(h.sp), h, query); },
        '<a class="rowlink" href="#/grammar/patterns"><span class="grow"><span class="t">基本句型</span><br><span class="d">喺文法頁第一個區塊，' + (gram.sentence_patterns || []).length + ' 個句型公式連例句同逐詞拆解</span></span>' + ICON_CHEV + "</a>", null, true);
    }

    var fwHits = [];
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (gr) {
      gr.items.forEach(function (fw) {
        var fields = [[gr.title_zh, "visible"]]
          .concat(primarySearchFields(fw))
          .concat([[fw.pos_zh, "visible"], [fw.usage_zh, "note", "用法", false]]);
        fw.examples.forEach(function (e) { fields = fields.concat(exampleSearchFields(e)); });
        fwHits.push(hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
          (fw.zh || "").length, { gr: gr, fw: fw }));
      });
    });
    fwHits = collectSearchHits(fwHits);
    addSection(7, fwHits,
      "<h3 class='sec'>實用功能詞（砌句零件）（" + fwHits.length + "）</h3>",
      function (h) { return withSearchSnippet(functionWordCard(h.fw, h.gr.title_zh), h, query); },
      '<a class="rowlink" href="#/grammar/function-words"><span class="grow"><span class="t">實用功能詞（砌句零件）</span><br><span class="d">喺文法頁第二個區塊，' + meta.grammarFunctionWordCount + ' 個功能詞逐個教用法位置同例句</span></span>' + ICON_CHEV + "</a>");

    var exHits = collectSearchHits((gram.exercises || []).map(function (ex) {
      var fields = [[ex.answer_zh, "zh"],
        [ex.answer_th, "example", "答案", true], [ex.answer_th_m, "example", "答案", true],
        [ex.answer_rom, "example", "答案", true], [ex.answer_rom_m, "example", "答案", true],
        [ex.explain_zh, "note", "講解", true]]
        .concat(wordsSearchFields(ex.words));
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
        (ex.answer_zh || "").length, { ex: ex });
    }));
    /* 造句練習搜尋：精選題逐張出卡即場砌；動態題抽全站例句，
       搜句子本身已經搵到，呢度俾入口去造句練習頁就夠，
       唔好將幾千題塞入搜尋結果。題目用原句中文，唔用
       prompt_zh 情境包裝（2026-12-28 用戶投訴）。 */
    addSection(8, exHits,
      "<h3 class='sec'>造句練習（精選題 " + exHits.length + "）</h3>",
      function (h) { return withSearchSnippet(exerciseHtml(seedExerciseItem(h.ex), exerciseKey(h.ex)), h, query); },
      '<a class="rowlink" href="#/practice/exercises"><span class="grow"><span class="t">造句練習</span><br><span class="d">抽全站句子同例句出題，由短到長，撳「換一題」即抽新句</span></span>' + ICON_CHEV + "</a>");

    var slangHits = collectSearchHits((extras.slang.entries || []).map(function (e) {
      var fields = primarySearchFields(e)
        .concat([[e.literal_zh, "note", "字面／由來", false],
          [e.usage_zh, "note", "幾時用", false],
          [e.warning_zh, "note", "注意", false],
          [e.note_zh, "note", "備註", true]])
        .concat(wordsSearchFields(e.words))
        .concat(exampleSearchFields(e.example));
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query), (e.zh || "").length, { e: e });
    }));
    addSection(9, slangHits,
      "<h3 class='sec'>俚語（" + slangHits.length + "）</h3>",
      function (h) { return withSearchSnippet(slangCard(h.e), h, query); });

    var songVocabHits = [], songLineHits = [];
    (extras.songs.songs || []).forEach(function (song) {
      (song.vocab || []).forEach(function (v) {
        var fields = [[song.title, "visible"]]
          .concat(primarySearchFields(v))
          .concat(exampleSearchFields(v.example));
        songVocabHits.push(hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
          (v.zh || "").length, { song: song, v: v }));
      });
      (song.chorus_lines || []).concat(song.lines || []).forEach(function (l) {
        var fields = [[song.title, "visible"]]
          .concat(primarySearchFields(l))
          .concat(wordsSearchFields(l.words));
        songLineHits.push(hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
          (l.zh || "").length, { song: song, l: l }));
      });
    });
    songVocabHits = collectSearchHits(songVocabHits);
    songLineHits = collectSearchHits(songLineHits);
    if (songVocabHits.length || songLineHits.length) {
      songVocabHits.forEach(function (h) { h.songKind = "vocab"; });
      songLineHits.forEach(function (h) { h.songKind = "line"; });
      addSection(10, songVocabHits.concat(songLineHits),
        "<h3 class='sec'>歌曲學泰文（" + (songVocabHits.length + songLineHits.length) + "）</h3>",
        function (h) {
          return h.songKind === "vocab"
            ? withSearchSnippet(favSongVocabCard(h.song, h.v), h, query)
            : withSearchSnippet(favSongLineCard(h.song, h.l), h, query);
        }, "",
        Math.min(songVocabHits.length ? songVocabHits[0].score : Infinity,
          songLineHits.length ? songLineHits[0].score : Infinity));
    }

    var appHits = collectSearchHits(((extras.appendix && extras.appendix.sections) || []).map(function (sec) {
      var fields = [[sec.title_zh, "visible"], [sec.pattern_zh, "visible"],
        [sec.rule_zh, "note", "講解", true], [sec.vs_chinese_zh, "note", "講解", true],
        [sec.note_zh, "note", "備註", true]];
      (sec.examples || []).forEach(function (e) { fields = fields.concat(exampleSearchFields(e)); });
      (sec.tables || []).forEach(function (t) {
        /* 速查表標題喺搜尋結果卡面冇顯示，同 when_zh 一樣要標
           hidden 出摘要，唔好標 visible 令張卡睇落唔關事。 */
        fields.push([t.title_zh, "note", "速查表", true]);
        (t.rows || []).forEach(function (r) {
          r.forEach(function (cell) { fields.push([cell, "note", "速查表", true]); });
        });
      });
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
        (sec.title_zh || "").length, { sec: sec });
    }));
    addSection(11, appHits,
      "<h3 class='sec'>發音同附錄（" + appHits.length + "）</h3>",
      function (h) {
        return '<a class="rowlink" href="#/appendix"><span class="grow"><span class="t">' +
          esc(h.sec.title_zh) + '</span><br><span class="d">' + esc(h.sec.pattern_zh) + "</span>" +
          searchSnippetInline(h, query) + "</span>" + ICON_CHEV + "</a>";
      });

    var quizHits = collectSearchHits((extras.quiz.questions || []).map(function (qq) {
      var fields = [[qq.question_zh, "example", "測驗題", true],
        [qq.explain_zh, "note", "講解", true]];
      qq.options.forEach(function (o) {
        fields.push([o.zh, "example", "選項", true], [o.th, "example", "選項", true],
          [o.rom, "example", "選項", true]);
      });
      return hitOf(scoreSearchFields(normalizeSearchFields(fields), query),
        (qq.question_zh || "").length, { qq: qq });
    }));
    if (quizHits.length) {
      addSection(12, [], "<h3 class='sec'>詞彙測驗（" + quizHits.length + "）</h3>", null,
        '<a class="rowlink" href="#/practice/quiz"><span class="grow"><span class="t">去做測驗</span><br><span class="d">有 ' +
        quizHits.length + " 題同你搜尋嘅嘢有關</span>" +
        searchSnippetInline(quizHits[0], query) +
        "</span>" + ICON_CHEV + "</a>", quizHits[0].score, true);
    }

    /* 練習入口：搜「遊戲／配對／聽音／聽寫／練習」要搵得到
       十三項各自一頁（由易到難同練習列表同一次序），
       唔好有功能但搜尋唔到（同測驗入口同一做法）。 */
    if (/遊戲|配對|聽音|聽寫|練習|錯題|溫習|情景對話|填空|價錢|數字|點餐|落單|每日|挑戰|跟讀|錄音|讀音練習/.test(qRaw)) {
      var practiceRows = [
        ["#/practice/review", "今日溫習", "先溫到期錯題，再每日抽 10 句未學／未熟嘅句子出嚟練"],
        ["#/practice/mistakes", "錯題本", "全部練習答錯嘅詞同句，隔 1、3、7、14 日再溫"],
        ["#/practice/daily", "每日小挑戰", "今日 10 題混合練習，由易到難，連續日數"],
        ["#/practice/match", "認詞配對", "將中文同拼音配返一對，作答前唔顯示答案"],
        ["#/practice/listen", "聽音揀意思", "聽泰文讀音，揀返啱嘅中文意思"],
        ["#/practice/price", "數字價錢", "聽價錢揀金額，睇金額揀拼音"],
        ["#/practice/quiz", "詞彙測驗", "睇中文揀泰文，即時批改"],
        ["#/practice/fill", "填空功能詞", "睇中文，將功能詞填返入句"],
        ["#/practice/exercises", "造句練習", "睇中文，撳詞牌按泰文語序砌句"],
        ["#/practice/scenario", "情景對話", "對方問，你揀啱嘅回覆"],
        ["#/practice/order", "點餐模擬", "一步步砌成個 order，最後成句讀出嚟"],
        ["#/practice/shadow", "跟讀錄音", "聽原句，錄低自己讀，A/B 對比"],
        ["#/practice/dict", "聽寫拼音", "聽泰文讀音，揀或者打返羅馬拼音"]
      ].map(function (r) {
        return '<a class="rowlink" href="' + r[0] + '"><span class="grow"><span class="t">' + r[1] +
          '</span><br><span class="d">' + r[2] + "</span></span>" + ICON_CHEV + "</a>";
      }).join("");
      addSection(13, [], "<h3 class='sec'>練習</h3>", null, practiceRows, 1, true);
    }

    sections.sort(function (a, b) {
      return (Math.floor(a.best) - Math.floor(b.best)) || (a.order - b.order);
    });
    searchSectionsState = sections;
    var budget = SEARCH_BUDGET;
    var out = sections.map(function (sec, i) {
      var html = searchSectionHtml(sec, i, budget);
      budget -= sec.shown;
      return html;
    }).join("");
    box.innerHTML = out || '<p class="search-empty" role="status"><span class="search-empty-icon" aria-hidden="true">!</span><span>搵唔到「' + esc(qRaw) + "」，試下用中文意思、泰文或者拼音（唔使打聲調符號）。</span></p>";
    box.scrollIntoView({ block: "start", behavior: smoothBehavior() });
  }).catch(function (e) { if (seq === searchSeq) loadError(e); });
}

function bankWordCard(w, groupTitle, key) {
  detailSeq += 1;
  var did = "wd" + detailSeq;
  return '<article class="card">' +
    (groupTitle ? '<div class="xs dim" style="margin-bottom:2px">' + esc(groupTitle) + "</div>" : "") +
    '<div class="zh">' + esc(w.zh) + ' <span class="badge">' + esc(w.pos_zh) + "</span>" + (key && Store.has("lw", key) ? ' <span class="badge gold">學咗</span>' : "") + "</div>" +
    thHtml(w.th) +
    '<div class="romline rom">' + esc(w.rom) + "</div>" +
    '<div class="spkrow">' + spkBtn(w.th, false) + spkBtn(w.th, true) +
      '<button class="toggle" data-toggle="' + did + '" aria-expanded="false">例句＋備註 ▾</button>' +
      (key ? learnBtn("lw", key) + favBtn("fw", key) : "") + "</div>" +
    '<div class="detail" id="' + did + '" style="display:none">' + exampleHtml(w.example, w.th) +
      (w.note_zh ? '<p class="note">' + esc(w.note_zh) + "</p>" : "") + "</div></article>";
}
