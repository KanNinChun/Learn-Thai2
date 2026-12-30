/* ================================================================
   assets/js/favourites.js — 我嘅收藏頁（按原本分類分組）同今日溫習。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   我嘅收藏 + 今日溫習
   ================================================================ */
/* 收藏頁專用卡：原頁嵌喺其他卡入面嘅內容（情景問答、對話句、
   歌曲詞句、測驗題、造句練習），喺收藏頁獨立成卡，保留出處
   同上文，拆解／朗讀／男女版照用，唔使跳返原頁都溫到。 */
function favAskCard(sc, e) {
  return '<article class="card"><div class="xs dim" style="font-weight:700">' + esc(sc.title_zh) + "・" + esc(e.ask.who_zh) + "</div>" +
    thHtml(e.ask.th) + '<div class="romline rom">' + esc(e.ask.rom) + '</div><div class="small">' + esc(e.ask.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(e.ask.th, false) + spkBtn(e.ask.th, true) + favBtnFx(askKey(e.ask)) + "</div>" +
    (e.ask.words && e.ask.words.length ? '<div style="margin-top:6px">' + wordsHtml(e.ask.words, null) + "</div>" : "") +
    "</article>";
}
function favAnswerCard(sc, e, a) {
  return '<article class="card"><div class="xs dim" style="font-weight:700">' + esc(sc.title_zh) + (a.when_zh ? "・" + esc(a.when_zh) : "") + "</div>" +
    '<div class="small dim">問：' + esc(e.ask.zh) + "</div>" +
    gThHtml(a) + gRomHtml(a) + '<div class="small">' + esc(a.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(answerTh(a), false, null, gPair(a)) + spkBtn(answerTh(a), true, null, gPair(a)) + favBtnFx(answerKey(a)) + "</div>" +
    (a.words && a.words.length ? '<div style="margin-top:6px">' + wordsHtml(a.words, null, true) + "</div>" : "") +
    "</article>";
}
function favDialogueCard(source, l) {
  return '<article class="card"><div class="xs dim" style="font-weight:700">' + esc(source) + "・" + esc(l.speaker) + "</div>" +
    thHtml(l.th) + '<div class="romline rom">' + esc(l.rom) + '</div><div class="small">' + esc(l.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(dialogueKey(l)) + "</div>" +
    (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") +
    "</article>";
}
function favSongVocabCard(song, v) {
  return '<article class="card"><div class="zh">' + esc(v.zh) + ' <span class="badge">歌入面出現 ' + v.count_in_song + " 次</span></div>" +
    thHtml(v.th) + '<div class="romline rom">' + esc(v.rom) + "</div>" +
    '<p class="note">' + esc(song.title) + "</p>" +
    '<div class="spkrow">' + spkBtn(v.th, false) + spkBtn(v.th, true) + favBtnFx(songVocabKey(v)) + "</div>" +
    exampleHtml(v.example, v.th) + "</article>";
}
function favSongLineCard(song, l) {
  return '<article class="card"><div class="xs dim" style="font-weight:700">' + esc(song.title) + "</div>" +
    thHtml(l.th) + '<div class="romline rom">' + esc(l.rom) + '</div><div class="small">' + esc(l.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(songLineKey(l)) + "</div>" +
    (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") +
    "</article>";
}
function favQuizCard(q) {
  var ans = q.options[q.answer_index];
  return '<article class="card"><div class="xs dim" style="font-weight:700">詞彙測驗</div>' +
    '<div class="zh">' + esc(q.question_zh) + "</div>" +
    thHtml(ans.th) + '<div class="romline rom">' + esc(ans.rom) + '</div><div class="small">' + esc(ans.zh) + "</div>" +
    (q.explain_zh ? '<p class="note">' + esc(q.explain_zh) + "</p>" : "") +
    '<div class="spkrow">' + spkBtn(ans.th, false) + spkBtn(ans.th, true) + favBtnFx(quizKey(q)) + "</div></article>";
}
function favExerciseCard(ex) {
  var ans = { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m };
  return '<article class="card"><div class="zh">' + esc(ex.answer_zh) + "</div>" +
    gThHtml(ans) + gRomHtml(ans) +
    (ex.explain_zh ? '<p class="note">' + esc(ex.explain_zh) + "</p>" : "") +
    '<div class="spkrow">' + spkBtn(phraseTh(ans), false, null, gPair(ans)) + spkBtn(phraseTh(ans), true, null, gPair(ans)) + favBtnFx(exerciseKey(ex)) + "</div></article>";
}
/* 拆詞收藏卡：詞庫等條目對唔上嘅拆解獨有詞，顯示泰文＋拼音＋
   中文，連第一次出現嘅出處句子（朗讀／男女版照用），
   唔使跳返原頁都知個詞喺邊句學返嚟。id 係 BD_IDENT 身份。 */
function favBreakdownCard(id) {
  var src = id.src || {};
  return '<article class="card"><div class="xs dim" style="font-weight:700">拆詞收藏・' + esc(id.srcGroup) + "</div>" +
    '<div class="zh">' + gText("", id.zh, id.zh_m) + "</div>" +
    (Prefs.showThai ? '<div class="thline th">' + gText("", id.th, id.th_m) + "</div>" : "") +
    '<div class="romline rom">' + gText("", id.rom, id.rom_m) + "</div>" +
    '<div class="spkrow">' + spkBtn(phraseTh(id), false, null, gPair(id)) + spkBtn(phraseTh(id), true, null, gPair(id)) + favBtnFx(id.key) + "</div>" +
    (src.th ? '<div class="exbox"><div class="xs dim" style="font-weight:700">出處句子</div>' +
      (Prefs.showThai ? '<div class="thline th">' + gText("", src.th, src.th_m) + "</div>" : "") +
      '<div class="romline rom">' + gText("", src.rom, src.rom_m) + "</div>" +
      '<div class="small">' + esc(src.zh || "") + "</div>" +
      '<div class="spkrow">' + spkBtn(phraseTh(src), false, null, gPair(src)) + spkBtn(phraseTh(src), true, null, gPair(src)) + "</div></div>" : "") +
    "</article>";
}

/* 我嘅收藏：全站可收藏內容集中一頁，按內容原本分類自動分組
   （句子跟分類、詞語跟詞組／分類詞彙、情景跟情景主題、文法
   跟功能詞組／句型／講解／練習、俚語跟級別、歌曲跟歌、
   對話跟分類／情景），每組有標題同數量、可以收合，唔使用戶
   手動整理；冇收藏嘅組同大類唔顯示。同一內容（泰文＋中文
   一樣嘅重複條目）只顯示一次。入頁嗰陣順手清理無主記錄
   （條目已刪）同將舊 hash key 收藏搬去 id key，令標題數量
   同實際卡數永遠對得返。 */
function renderFavorites() {
  /* 等埋拆詞索引：對得上詞庫嘅拆詞收藏要先搬去條目 key，
     收藏頁先唔會同詞語組重複顯示同一個詞。 */
  Promise.all([loadData(), loadVocab(), loadScenarios(), loadGrammar(), loadExtras(), ensureProgressReady(), ensureBreakdownIndex()]).then(function (arr) {
    if (parseHash().head !== "favorites") return;
    var data = arr[0], bank = arr[1], scen = arr[2], gram = arr[3], extras = arr[4];
    SPK = [];
    var d = Store.data();
    var liveKeys = { fp: {}, fw: {}, fx: {} };
    var hashToId = {};
    function regLive(kind, key, hashKey) {
      if (key) liveKeys[kind][key] = 1;
      if (key && hashKey && key !== hashKey) hashToId[kind + ":" + hashKey] = key;
    }
    /* 條目描述：key／內容身份／點 render。html 係函數，淨係
       真係收藏咗先 render，唔好為幾千條未收藏內容起卡。 */
    function ent(kind, key, hashKey, th, zh, htmlFn) {
      regLive(kind, key, hashKey);
      return { kind: kind, key: key, th: th, zh: zh, html: htmlFn };
    }
    function entFx(type, item, thField, zhField, htmlFn) {
      var th = item[thField || "th"], zh = item[zhField || "zh"];
      var hashKey = th ? type + ":" + contentHash(String(th) + "" + String(zh || "")) : null;
      return ent("fx", fxKey(type, item, thField, zhField), hashKey, th, zh, htmlFn);
    }
    /* 拆詞收藏：淨係列對唔上詞庫等條目嘅拆解獨有詞（對得上嘅
       已經搬去條目 key，喺詞語／文法／歌曲組顯示一次就夠）。
       按第一次出現嘅出處分類分組，唔使用戶手動整理。 */
    var bdGroups = [], bdGroupByTitle = {};
    if (BD_IDENT) Object.keys(BD_IDENT).forEach(function (k) {
      var id = BD_IDENT[k];
      if (id.target) return;
      var g = bdGroupByTitle[id.srcGroup];
      if (!g) { g = { title: id.srcGroup, entries: [] }; bdGroupByTitle[id.srcGroup] = g; bdGroups.push(g); }
      g.entries.push(ent("fx", k, null, id.th, id.zh, function () { return favBreakdownCard(id); }));
    });
    var sections = [
      { title: "句子", groups: data.categories.map(function (c) {
          return { title: c.title_zh, entries: c.phrases.map(function (p) {
            return ent("fp", phraseKey(p), hashPhraseKey(p), p.th, p.zh, function () { return phraseCard(p, null, phraseKey(p)); });
          }) };
        }) },
      { title: "詞語", groups: bank.groups.map(function (g) {
          return { title: g.title_zh, source: "詞庫", entries: g.words.map(function (w) {
            return ent("fw", wordKey(w), hashWordKey(w), w.th, w.zh, function () { return bankWordCard(w, null, wordKey(w)); });
          }) };
        }).concat(data.categories.map(function (c) {
          return { title: c.title_zh, source: "分類詞彙", entries: (c.vocab || []).map(function (v) {
            return ent("fw", wordKey(v), hashWordKey(v), v.th, v.zh, function () { return catVocabCard(c, v); });
          }) };
        })) },
      { title: "拆詞收藏", groups: bdGroups },
      { title: "情景問答", groups: scen.scenarios.map(function (sc) {
          var entries = [];
          sc.exchanges.forEach(function (e) {
            entries.push(entFx("sq", e.ask, null, null, function () { return favAskCard(sc, e); }));
            e.answers.forEach(function (a) {
              entries.push(entFx("sa", a, null, null, function () { return favAnswerCard(sc, e, a); }));
            });
          });
          return { title: sc.title_zh, entries: entries };
        }) },
      { title: "對話句", groups: data.categories.map(function (c) {
          return { title: c.title_zh, source: "分類對話", entries: (c.dialogue.lines || []).map(function (l) {
            return entFx("dl", l, null, null, function () { return favDialogueCard(c.title_zh, l); });
          }) };
        }).concat(scen.scenarios.map(function (sc) {
          return { title: sc.title_zh, source: "情景對話", entries: (sc.full_dialogue || []).map(function (l) {
            return entFx("dl", l, null, null, function () { return favDialogueCard(sc.title_zh, l); });
          }) };
        })) },
      { title: "文法", groups: ((gram.function_words && gram.function_words.groups) || []).map(function (g) {
          return { title: "功能詞・" + g.title_zh, entries: g.items.map(function (w) {
            return entFx("gf", w, null, null, function () { return functionWordCard(w, null); });
          }) };
        }).concat([
          { title: "基本句型", entries: (gram.sentence_patterns || []).map(function (sp) {
              return entFx("gp", sp, null, null, function () { return sentencePatternCard(sp); });
            }) },
          { title: "文法講解", entries: (gram.sections || []).map(function (sec) {
              return entFx("gs", sec, "title_zh", "pattern_zh", function () { return grammarSectionHtml(sec); });
            }) },
          { title: "造句練習", entries: (gram.exercises || []).map(function (ex) {
              return entFx("ex", ex, "answer_th", "answer_zh", function () { return favExerciseCard(ex); });
            }) }
        ]) },
      /* 俚語收藏跟返俚語頁分類分組（slangGroups），唔再齋分俚語／粗口 */
      { title: "俚語", groups: slangGroups(extras.slang).map(function (g) {
          return { title: g.title_zh, entries: g.entries.map(function (e) {
            return entFx("sg", e, null, null, function () { return slangCard(e); });
          }) };
        }) },
      { title: "歌曲", groups: extras.songs.songs.map(function (song) {
          var entries = (song.chorus_lines || []).concat(song.lines || []).map(function (l) {
            return entFx("sn", l, null, null, function () { return favSongLineCard(song, l); });
          }).concat((song.vocab || []).map(function (v) {
            return entFx("sv", v, null, null, function () { return favSongVocabCard(song, v); });
          }));
          return { title: song.title, entries: entries };
        }) },
      { title: "附錄", groups: [
          { title: "發音同附錄", entries: ((extras.appendix && extras.appendix.sections) || []).map(function (sec) {
              return entFx("ap", sec, "title_zh", "pattern_zh", function () { return appendixSectionHtml(sec); });
            }) }
        ] },
      { title: "測驗題", groups: [
          { title: "詞彙測驗", entries: extras.quiz.questions.map(function (q) {
              return entFx("qz", q, "question_zh", "explain_zh", function () { return favQuizCard(q); });
            }) }
        ] }
    ];
    /* 清理：hash key 收藏搬去 id key；無主記錄（條目已刪）刪走。
       淨係喺全部資料載齊嘅呢度做，唔好喺其他頁誤刪。
       鐵律：驗證唔到就唔准刪。拆詞索引未建好（BD_IDENT 係
       null，例如某份資料載入失敗）嗰陣，bw: 收藏對唔返條目
       唔代表條目冇咗——刪咗就係用戶收藏無聲消失
       （2026-12-21 用戶投訴收藏唔見咗）。呢啲記錄保留，
       下面會出提示叫用戶 refresh，唔會扮「未有收藏」。 */
    var changed = false, unverified = 0;
    ["fp", "fw", "fx"].forEach(function (kind) {
      Object.keys(d[kind]).forEach(function (k) {
        var target = hashToId[kind + ":" + k];
        if (target && target !== k) {
          d[kind][target] = 1;
          (FAV_DUP[kind + ":" + target] || []).forEach(function (x) { d[kind][x] = 1; });
          delete d[kind][k];
          changed = true;
        } else if (!liveKeys[kind][k]) {
          /* bw: 拆詞收藏永遠唔喺呢度刪：索引未建好、或者拆解
             卡改咗寫法令身份對唔返，都唔代表用戶冇收藏過。
             保留記錄兼出提示（下面），俾用戶自己決定清唔清。 */
          if (kind === "fx" && k.indexOf("bw:") === 0) { unverified++; return; }
          delete d[kind][k];
          changed = true;
        }
      });
    });
    if (changed) { Store.save(); refreshProgressBits(); }
    /* 去重顯示：同一內容（同 kind、泰文＋中文一樣）只出一次，
       出邊一組就跟返第一個遇到嘅原本分類。登記咗係同一組嘅
       條目（內容相同嘅重複條目、拆詞寫法變體組）都只出一次。 */
    var seenContent = {}, takenKeys = {};
    function take(en) {
      if (!en.key || !Store.has(en.kind, en.key)) return false;
      var ck = en.kind + "\u0001" + favContentKey(en.kind, en.th, en.zh);
      if (seenContent[ck]) return false;
      var sibs = FAV_DUP[en.kind + ":" + en.key] || [];
      if (sibs.some(function (s) { return takenKeys[en.kind + ":" + s]; })) return false;
      seenContent[ck] = 1;
      takenKeys[en.kind + ":" + en.key] = 1;
      return true;
    }
    var total = 0, body = "";
    sections.forEach(function (sec) {
      var secCount = 0, groupsHtml = "";
      sec.groups.forEach(function (g) {
        var cards = [];
        g.entries.forEach(function (en) { if (take(en)) cards.push(en.html()); });
        if (!cards.length) return;
        secCount += cards.length;
        groupsHtml += '<details class="card favgroup" data-favgroup open><summary><span class="grow"><span class="zh">' +
          esc(g.title) + "</span>" +
          (g.source ? ' <span class="dim small">' + esc(g.source) + "</span>" : "") +
          ' <span class="badge"><span data-favgroup-count>' + cards.length + '</span> 項</span></span>' +
          '<span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></summary>" +
          '<div class="favgroup-body">' + cards.join("") + "</div></details>";
      });
      if (!secCount) return;
      total += secCount;
      body += '<div data-favgroup><h3 class="sec">' + esc(sec.title) +
        '（<span data-favgroup-count>' + secCount + "</span>）</h3>" + groupsHtml + "</div>";
    });
    /* 提示區：存唔到進度、或者有對唔返內容嘅舊拆詞收藏記錄，
       要講清楚，唔好俾用戶以為收藏無聲消失。空狀態唔好一堆字，
       四張卡講明係「去邊度收藏」嘅捷徑，唔係收藏內容本身
       （2026-12-21 用戶投訴一撳就跳去分類、收藏唔知去咗邊）。 */
    var notices = "";
    if (Store.saveFailed()) {
      notices += '<div class="errbox">瀏覽器唔俾呢個網站存進度（可能係私密模式，或者封鎖咗網站資料）：收藏今次開住先有效，閂咗會唔見。唔好用私密模式開，或者去瀏覽器設定容許呢個網站儲存資料。</div>';
    }
    if (unverified) {
      notices += '<div class="errbox">有 ' + unverified + ' 項舊拆詞收藏記錄對唔返而家嘅內容，暫時顯示唔到。記錄冇刪走，重新載入一次再睇；仲係顯示唔到嘅話，可以清除呢啲舊記錄，其他收藏唔受影響。<br><br>' +
        '<span id="clearUnverifiedActions"><button class="btn" id="clearUnverifiedBtn">清除顯示唔到嘅舊記錄</button></span></div>';
    }
    setHtml(viewEl(), '<h2 class="page">我嘅收藏</h2>' + notices +
      (total
        ? '<p class="lead">共 <span data-fav-total>' + total + "</span> 項，按原本分類自動分組。</p>" + body
        : (unverified ? "" :
          '<p class="lead">未有收藏。喺任何卡撳「☆ 收藏」，或者拆詞卡右上角粒星，收藏咗嘅嘢就會喺呢度按分類分組顯示。</p>' +
          '<h3 class="sec">去邊度收藏</h3><div class="grid2">' +
            navCard("#/sentences", "句子", "去句子頁逐句收藏") +
            navCard("#/vocab", "詞語", "去詞語頁逐詞收藏") +
            navCard("#/scenarios", "情景問答", "店員問咩、你點答") +
            navCard("#/grammar", "文法", "基本句型、功能詞、文法講解") +
          "</div>")));
    /* 清除舊記錄係刪除動作：兩步確認＋取消出口，
       同重置進度同一規矩，唔好一撳就刪冇得反悔。 */
    var clearBtn = $("#clearUnverifiedBtn");
    if (clearBtn) clearBtn.addEventListener("click", function (ev) {
      var actions = $("#clearUnverifiedActions");
      setHtml(actions, '<button class="btn ghost" id="clearUnverifiedCancelBtn" type="button">取消</button> ' +
        '<button class="btn" id="clearUnverifiedConfirmBtn" type="button">確認清除</button>');
      $("#clearUnverifiedCancelBtn").addEventListener("click", function (ev2) {
        renderFavorites();
        if (!ev2.detail) { var b = $("#clearUnverifiedBtn"); if (b) b.focus(); }
      });
      $("#clearUnverifiedConfirmBtn").addEventListener("click", function () {
        var dd = Store.data();
        Object.keys(dd.fx).forEach(function (k) {
          if (k.indexOf("bw:") === 0 && !liveKeys.fx[k]) delete dd.fx[k];
        });
        Store.save();
        renderFavorites();
      });
      if (!ev.detail) $("#clearUnverifiedCancelBtn").focus();
    });
  }).catch(loadError);
}
function renderReview() {
  /* 到期錯題要對返內容出題（loadMistakeIndex，practice-mistakes.js），
     跟住先係每日 10 句；錯題載入失敗都唔好拖死成頁，
     下面句子照出，錯題區顯示載入唔到。 */
  Promise.all([loadData(), ensureProgressReady(),
    loadMistakeIndex().catch(function () { return null; })]).then(function (arr) {
    var data = arr[0];
    if (parseHash().head !== "practice" || parseHash().tail !== "review") return;
    SPK = [];
    var d = new Date();
    var s = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    /* 每日固定種子：同一日抽到同一批，聽日先換新一批 */
    var rnd = function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    var unlearned = [], learned = [];
    data.categories.forEach(function (c) {
      c.phrases.forEach(function (p) {
        var item = { c: c, p: p, key: phraseKey(p) };
        (Store.has("lp", item.key) ? learned : unlearned).push(item);
      });
    });
    var shuffle = function (arr) {
      for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      return arr;
    };
    shuffle(unlearned); shuffle(learned);
    var picks = unlearned.slice(0, TODAY_SENTENCE_COUNT);
    if (picks.length < TODAY_SENTENCE_COUNT) picks = picks.concat(learned.slice(0, TODAY_SENTENCE_COUNT - picks.length));
    var dateStr = d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日";
    setHtml(viewEl(), '<h2 class="page">今日溫習</h2>' +
      '<p class="lead">' + dateStr + "：先溫到期錯題同詞彙（學咗嘅詞全部入詞彙溫習池，隔 1、3、7、14 日再溫，每日上限 " + Store.SRS_CAP + " 題，超出嘅聽日再溫），跟住抽咗 " + picks.length + " 句出嚟溫（優先抽未學嘅）。全站仲有 <span data-prog-unlearned>" + unlearned.length + "</span> 句未標記學咗；學識邊句就撳嗰張卡嘅「標記學咗」，唔識就撳「唔識，入錯題本」，聽日會再出俾你溫。</p>" +
      '<div id="mbReviewBox"></div>' +
      '<h3 class="sec">今日句子（' + picks.length + "）</h3>" +
      (picks.length ? picks.map(function (it) {
        var mbEntry = (Store.data().mb || {})[it.key];
        var inBook = !!(mbEntry && !mbEntry.grad); /* 畢業咗再唔識可以再入本 */
        return phraseCard(it.p, it.c.title_zh, it.key) +
          '<div class="spkrow mb-unknown-row"><button class="spk plain" data-mb-unknown="' + esc(it.key) + '"' +
          (inBook ? " disabled" : "") + ">" +
          (inBook ? "已喺錯題本" : "唔識，入錯題本") + "</button></div>";
      }).join("") : '<p class="dim">冇句子可抽。</p>'));
    if (arr[2]) mbStartReview();
    else {
      var mbBox = document.getElementById("mbReviewBox");
      if (mbBox) setHtml(mbBox, '<div class="errbox">到期錯題載入唔到，可能係網絡問題。下面句子照常溫，重新載入一次再試錯題。</div>');
    }
  }).catch(loadError);
}
