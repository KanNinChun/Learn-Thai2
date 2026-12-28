/* ================================================================
   assets/js/extras.js — 詞彙測驗、俚語、歌曲、附錄章節卡、自我介紹／造句產生器
     同進度備份／還原頁（備份邏輯喺 data.js）。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ================================================================
   測驗（選擇題，即時批改；完成成績記錄存 localStorage）
   同其他遊戲統一（2026-12-28）：作答前唔顯示答案（選項
   中文意思答完先出）；唔識撳「顯示答案」當未識唔計分，
   「換一題」跳去下一題唔計分，答完可以「重做本題」
   練習（成績照第一次，唔重複計分）。
   ================================================================ */
var quizState = null;
function renderQuiz(extras) {
  var qs = extras.quiz.questions;
  if (!quizState) {
    var order = qs.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; }
    quizState = { order: order, idx: 0, score: 0, picked: -1, revealed: false, counted: false, recorded: false };
  }
  var total = qs.length;
  if (quizState.idx >= total) {
    if (!quizState.recorded) { quizState.recorded = true; Store.recordQuiz(quizState.score, total); }
    var qz = Store.data().quiz;
    viewEl().innerHTML = '<h2 class="page">' + esc(extras.quiz.title_zh) + "</h2>" +
      '<div class="card flat" style="text-align:center;padding:22px 12px"><div style="font-size:19px;font-weight:700">完成！你答啱 ' + quizState.score + " / " + total + ' 題</div>' +
      '<p class="note">' + (quizState.score === total ? "全對，好勁！" : "返去句子同詞語頁溫多陣，再嚟過。") + '</p>' +
      '<p class="note">最佳成績：' + qz.best + " / " + total + "・共做過 " + qz.runs + ' 次</p>' +
      '<button class="btn" id="quizRestart">再嚟一次</button></div>';
    $("#quizRestart").addEventListener("click", function () { quizState = null; renderQuiz(extras); window.scrollTo(0, 0); });
    return;
  }
  var q = qs[quizState.order[quizState.idx]];
  var answered = quizState.picked >= 0 || quizState.revealed;
  var opts = q.options.map(function (o, i) {
    var cls = "optbtn";
    if (answered) {
      if (i === q.answer_index) cls += " right";
      else if (i === quizState.picked) cls += " wrong";
    }
    /* 答之前唔出中文意思：題目問中文、選項又寫埋中文，
       等於直接俾答案，測驗就冇意思。答完先出嚟對照學習。 */
    return '<button class="' + cls + '" data-opt="' + i + '">' + thHtml(o.th) +
      '<div class="romline rom">' + esc(o.rom) + "</div>" +
      (answered ? '<div class="small dim">' + esc(o.zh) + "</div>" : "") + "</button>";
  }).join("");
  var fb = "";
  if (answered) {
    var right = quizState.picked === q.answer_index;
    var fbMsg = quizState.revealed && quizState.picked < 0
      ? "唔識唔緊要，正解係第 " + (q.answer_index + 1) + " 個，睇下解釋記住佢。"
      : right ? "啱！" : "唔啱，正解係第 " + (q.answer_index + 1) + " 個。";
    fb = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") + '">' + esc(fbMsg) + "</p>" +
      (q.explain_zh ? '<p class="note">' + esc(q.explain_zh) + "</p>" : "") +
      '<div class="spkrow">' + spkBtn(q.options[q.answer_index].th, false) + favBtnFx(quizKey(q)) +
      '<button class="spk" id="quizNext">' + (quizState.idx + 1 >= total ? "睇成績" : "下一題") + "</button>" +
      '<button class="spk plain" id="quizRedo">↻ 重做本題</button></div>';
  } else {
    fb = '<div class="spkrow"><button class="spk plain" id="quizReveal">顯示答案</button>' +
      '<button class="spk regen" id="quizSkip">↻ 換一題</button></div>';
  }
  viewEl().innerHTML = '<h2 class="page">' + esc(extras.quiz.title_zh) + "</h2>" +
    '<p class="lead">' + esc(extras.quiz.desc_zh) + "</p>" +
    '<p class="small dim">第 ' + (quizState.idx + 1) + " / " + total + " 題・目前答啱 " + quizState.score + " 題</p>" +
    (quizState.idx === 0 && Store.data().quiz.runs ? '<p class="small dim">上次成績：' + Store.data().quiz.lastScore + " / " + Store.data().quiz.total + "（" + esc(Store.data().quiz.lastDate) + "）・最佳：" + Store.data().quiz.best + " / " + Store.data().quiz.total + "</p>" : "") +
    '<article class="card flat"><div class="zh" style="margin-bottom:10px">' + esc(q.question_zh) + "</div>" + opts + fb + "</article>" +
    '<p class="small dim">做完測驗，去<a href="#/practice/exercises">造句練習</a>自己砌句，題目抽全站例句出，砌完即刻對答案。</p>';
  $all("[data-opt]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (quizState.picked >= 0 || quizState.revealed) return;
      quizState.picked = parseInt(b.getAttribute("data-opt"), 10);
      /* 第一次作答先記錯題本（重做 counted 已真，唔重複計） */
      if (!quizState.counted) {
        if (quizState.picked === q.answer_index) quizState.score += 1;
        if (!Store.recordMistake(quizKey(q), "quiz", quizState.picked === q.answer_index)) {
          toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
        }
      }
      quizState.counted = true;
      renderQuiz(extras);
    });
  });
  var rv = $("#quizReveal");
  if (rv) rv.addEventListener("click", function () {
    /* 顯示答案當未識入錯題本；重做緊（counted 已真）唔重複計 */
    if (!quizState.counted && !Store.recordMistake(quizKey(q), "quiz", false)) {
      toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
    }
    quizState.revealed = true;
    quizState.counted = true;
    renderQuiz(extras);
  });
  var sk = $("#quizSkip");
  if (sk) sk.addEventListener("click", function () {
    quizState.idx += 1; quizState.picked = -1; quizState.revealed = false; quizState.counted = false;
    renderQuiz(extras); window.scrollTo(0, 0);
  });
  var rd = $("#quizRedo");
  if (rd) rd.addEventListener("click", function () {
    quizState.picked = -1; quizState.revealed = false;
    renderQuiz(extras);
  });
  var nx = $("#quizNext");
  if (nx) nx.addEventListener("click", function () { quizState.idx += 1; quizState.picked = -1; quizState.revealed = false; quizState.counted = false; renderQuiz(extras); window.scrollTo(0, 0); });
}

/* ================================================================
   俚語 / 歌曲 / 附錄
   ================================================================ */
/* 俚語卡（俚語頁＋收藏頁共用） */
function slangCard(e) {
  var warn = e.severity && e.severity !== "俚語";
  detailSeq += 1;
  var did = "sl" + detailSeq;
  return '<article class="card"><div class="zh">' + esc(e.zh) +
    ' <span class="badge' + (warn ? " warn" : "") + '">' + esc(e.severity) + "</span></div>" +
    thHtml(e.th) + '<div class="romline rom">' + esc(e.rom) + "</div>" +
    '<p class="note"><b>字面／由來：</b>' + esc(e.literal_zh) + "</p>" +
    '<p class="note"><b>幾時用：</b>' + esc(e.usage_zh) + "</p>" +
    (e.warning_zh ? '<p class="note" style="color:var(--danger)">' + esc(e.warning_zh) + "</p>" : "") +
    '<div class="spkrow">' + spkBtn(e.th, false) + spkBtn(e.th, true) +
    '<button class="toggle" data-toggle="' + did + '" aria-expanded="false">例句＋拆詞 ▾</button>' +
    favBtnFx(slangKey(e)) + "</div>" +
    '<div class="detail" id="' + did + '" style="display:none">' + wordsHtml(e.words, "逐詞拆解（撳卡朗讀，撳星收藏）") + exampleHtml(e.example, e.th) +
    (e.note_zh ? '<p class="note">' + esc(e.note_zh) + "</p>" : "") + "</div></article>";
}
/* 俚語分類：分類表喺 extras.json 嘅 slang.categories，
   每則俚語用 cat 指明屬邊組（2026-12-23 用戶要求加分類，
   唔使成版一直 scroll）。冇 cat／cat 對唔返分類表嘅條目
   入「其他」組，唔好靜靜消失；validate-data.js 會捉漏填
   cat，正常唔應該出現「其他」。收藏頁分組共用呢個函數，
   兩邊分類一致。 */
function slangGroups(s) {
  var groups = (s.categories || []).map(function (c) {
    return { id: c.id, title_zh: c.title_zh, desc_zh: c.desc_zh, entries: [] };
  });
  var byId = {};
  groups.forEach(function (g) { byId[g.id] = g; });
  var other = { id: "_other", title_zh: "其他", desc_zh: "", entries: [] };
  (s.entries || []).forEach(function (e) { (byId[e.cat] || other).entries.push(e); });
  if (other.entries.length) groups.push(other);
  return groups.filter(function (g) { return g.entries.length; });
}
/* 俚語頁分類篩選：同詞語頁一樣，頁頂一排 chip（sticky，
   觸控／拖拉／滾輪由全站 chip 行 handler 包），撳邊組就
   淨係出嗰組，唔使 scroll 晒 45 則。入頁預設第一組；
   「全部」就逐組出標題列晒。揀過邊組記喺 slangState，
   離開再返嚟保持（同 vocabState 一樣）。 */
var slangState = { cat: null }; /* null=未揀過；"all"=全部；其他=分類 id */
function renderSlang(extras) {
  var s = extras.slang;
  var groups = slangGroups(s);
  var known = slangState.cat === "all" || groups.some(function (g) { return g.id === slangState.cat; });
  if (!known) slangState.cat = groups.length ? groups[0].id : "all";
  function groupHtml(g) {
    return "<h3 class='sec'>" + esc(g.title_zh) + "（" + g.entries.length + "）</h3>" +
      (g.desc_zh ? '<p class="lead">' + esc(g.desc_zh) + "</p>" : "") +
      g.entries.map(slangCard).join("");
  }
  function listHtml() {
    if (slangState.cat === "all") return groups.map(groupHtml).join("");
    var cur = groups.filter(function (g) { return g.id === slangState.cat; })[0];
    return cur ? groupHtml(cur) : "";
  }
  var chips = '<button class="chip' + (slangState.cat === "all" ? " on" : "") +
    '" data-slang-cat="all" aria-pressed="' + (slangState.cat === "all") + '">全部（' + s.entries.length + "）</button>" +
    groups.map(function (g) {
      var on = g.id === slangState.cat;
      return '<button class="chip' + (on ? " on" : "") + '" data-slang-cat="' + esc(g.id) +
        '" aria-pressed="' + on + '">' + esc(g.title_zh) + "（" + g.entries.length + "）</button>";
    }).join("");
  viewEl().innerHTML = '<h2 class="page">' + esc(s.title_zh) + '</h2><p class="lead">' + esc(s.desc_zh) + "</p>" +
    '<div class="chiprowwrap"><div class="chiprow" id="slangRow">' + chips + "</div></div>" +
    '<div id="slangList">' + listHtml() + "</div>";
  /* 之前揀嘅組喺 chip 行右邊嗰陣，入頁捲到俾人見到粒 chip */
  var onChip = $("#slangRow .chip.on");
  if (onChip && onChip.scrollIntoView) onChip.scrollIntoView({ inline: "center", block: "nearest", behavior: smoothBehavior() });
  $("#slangRow").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-slang-cat]");
    if (!b || b.getAttribute("data-slang-cat") === slangState.cat) return;
    slangState.cat = b.getAttribute("data-slang-cat");
    $all("#slangRow .chip").forEach(function (c) {
      var on = c === b;
      c.classList.toggle("on", on);
      c.setAttribute("aria-pressed", on);
    });
    /* 淨係換清單，唔重 render 成頁：chip 行橫捲位置、
       頁面捲動位置都唔跳。已經 scroll 入清單中間嗰陣
       先捲返清單頂，唔好俾人停喺新組嘅中間。 */
    var wrap = $(".chiprowwrap"), list = $("#slangList");
    var wrapRect = wrap.getBoundingClientRect(), listRect = list.getBoundingClientRect();
    var scrolledIntoList = listRect.top < wrapRect.bottom - 1;
    list.innerHTML = listHtml();
    if (scrolledIntoList) {
      stopPageScrollAnim();
      window.scrollTo({ top: window.scrollY + listRect.top - wrapRect.bottom, behavior: smoothBehavior() });
    }
  });
}
function renderSongs(extras) {
  var s = extras.songs;
  viewEl().innerHTML = '<h2 class="page">' + esc(s.title_zh) + "</h2>" +
    s.songs.map(function (song) {
      var chorus = song.chorus_lines.map(function (l) {
        return '<div class="exbox">' + thHtml(l.th) + '<div class="romline rom">' + esc(l.rom) + '</div><div class="small">' + esc(l.zh) + '</div><div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(songLineKey(l)) + "</div>" +
          (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") + "</div>";
      }).join("");
      var lines = song.lines && song.lines.length ? "<h4 style='margin:12px 0 4px;font-size:15px'>歌詞逐句</h4>" + song.lines.map(function (l) {
        return '<div style="padding:6px 0;border-bottom:1px dashed var(--border)">' + thHtml(l.th) + '<div class="romline rom">' + esc(l.rom) + '</div><div class="small">' + esc(l.zh) + '</div><div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(songLineKey(l)) + "</div>" +
          (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") + "</div>";
      }).join("") : "";
      var vocab = '<table class="tbl"><tr><th>泰文</th><th>拼音</th><th>中文</th><th>出現</th><th>收藏</th></tr>' +
        song.vocab.map(function (v) {
          /* 重點詞表之前得收藏星、冇朗讀，新手聽唔到個詞點讀。
             泰文詞本身做朗讀掣（同拆詞卡一樣撳字即讀），
             隱藏泰文字嗰陣顯示拼音照樣撳得。 */
          var spkId = regSpk(v.th, false);
          return '<tr><td><button class="wchip" data-spk="' + spkId + '" aria-label="聽呢個詞：' + esc(v.zh) + '">' +
            esc(Prefs.showThai ? v.th : v.rom) + " " + ICON_SPK + '</button></td><td class="rom">' + esc(v.rom) + "</td><td>" + esc(v.zh) + "</td><td>" + v.count_in_song + ' 次</td><td style="text-align:center">' + favBtnFx(songVocabKey(v), true) + "</td></tr>";
        }).join("") + "</table>";
      return '<article class="card flat"><div class="zh" style="font-size:16px">' + esc(song.title) + '</div>' +
        '<div class="small dim">' + esc(song.artist) + "</div>" +
        '<p class="note">' + esc(song.intro_zh) + "</p>" +
        '<p style="margin:8px 0"><a class="btn ghost" href="' + esc(song.url) + '" target="_blank" rel="noopener">去 YouTube 聽原曲</a></p>' +
        "<h4 style='margin:12px 0 4px;font-size:15px'>副歌重點句</h4>" + chorus + lines +
        "<h4 style='margin:12px 0 4px;font-size:15px'>重點詞（" + song.vocab.length + "）</h4>" + vocab +
        '<p class="note">' + esc(song.note_zh) + "</p></article>";
    }).join("");
}
/* 附錄章節（附錄頁＋收藏頁共用） */
function appendixSectionHtml(s) {
  var tables = (s.tables || []).map(function (t) {
    return '<p class="small" style="font-weight:700;margin:10px 0 2px">' + esc(t.title_zh) + '</p><table class="tbl"><tr>' +
      t.headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr>" +
      t.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
  }).join("");
  return '<details class="card catd gsec"><summary><span class="grow"><span class="zh">' + esc(s.title_zh) + '</span><br><span class="dim small">' + esc(s.pattern_zh) + "</span></span>" +
    favBtnFx(appendixKey(s), true) +
    '<span class="gchev" aria-hidden="true">' + ICON_CHEV + "</span></summary>" +
    '<div style="margin-top:8px"><p style="margin:4px 0;font-size:14px">' + esc(s.rule_zh) + "</p>" +
    (s.vs_chinese_zh ? '<p class="note"><b>同中文比：</b>' + esc(s.vs_chinese_zh) + "</p>" : "") +
    (s.note_zh ? '<p class="note">' + esc(s.note_zh) + "</p>" : "") +
    s.examples.map(function (e) {
      return '<div class="exbox">' + thHtml(e.th) + '<div class="romline rom">' + esc(e.rom) + '</div><div class="small">' + esc(e.zh) + '</div><div class="spkrow">' + spkBtn(e.th, false) + spkBtn(e.th, true) + "</div>" + bdChipsHtml(e.breakdown) + "</div>";
    }).join("") + tables + "</div></details>";
}

/* ================================================================
   產生器：自我介紹 + 造句
   ================================================================ */
var genState = { name: "", country: 0, job: 0, hobby: 0, food: 0, purpose: 0, stay: 0, subj: 0, verb: 0, obj: -1, particle: -1 };
function fillTemplate(tpl, si) {
  var g = Prefs.gender;
  var th = g === "m" ? tpl.th_male : tpl.th_female;
  var rom = g === "m" ? tpl.rom_male : tpl.rom_female;
  var zh = tpl.zh;
  var pick = function (group, idx) { return si.options[group][idx] || si.options[group][0]; };
  var reps = {
    name: { th: genState.name || "（你個名）", rom: genState.name || "(name)", zh: genState.name || "（你的名字）" },
    country: { th: pick("countries", genState.country).th, rom: pick("countries", genState.country).rom, zh: pick("countries", genState.country).cn },
    nat: { th: pick("countries", genState.country).nat || pick("countries", genState.country).th, rom: pick("countries", genState.country).natRom || pick("countries", genState.country).rom, zh: pick("countries", genState.country).cn },
    job: { th: pick("jobs", genState.job).th, rom: pick("jobs", genState.job).rom, zh: pick("jobs", genState.job).cn },
    hobby: { th: pick("hobbies", genState.hobby).th, rom: pick("hobbies", genState.hobby).rom, zh: pick("hobbies", genState.hobby).cn },
    food: { th: pick("foods", genState.food).th, rom: pick("foods", genState.food).rom, zh: pick("foods", genState.food).cn },
    purpose: { th: pick("purposes", genState.purpose).th, rom: pick("purposes", genState.purpose).rom, zh: pick("purposes", genState.purpose).cn },
    stay: { th: pick("stays", genState.stay).th, rom: pick("stays", genState.stay).rom, zh: pick("stays", genState.stay).cn }
  };
  /* 模板三種語言用唔同佔位符：泰文 {country}、拼音 {countryRom}、
     中文 {countryCn}，三種都要換，唔係拼音同中文就會剩返 {…}。
     另外「國籍」句中文係借用 {countryCn}（唔係 {natCn}），
     所以 country 嗰輪替換會順手換埋佢，nat 本身亦有做別名處理。 */
  Object.keys(reps).forEach(function (k) {
    var r = reps[k];
    th = th.split("{" + k + "}").join(r.th).split("{" + k + "Rom}").join(r.th).split("{" + k + "Cn}").join(r.th);
    rom = rom.split("{" + k + "Rom}").join(r.rom).split("{" + k + "}").join(r.rom).split("{" + k + "Cn}").join(r.rom);
    zh = zh.split("{" + k + "Cn}").join(r.zh).split("{" + k + "}").join(r.zh).split("{" + k + "Rom}").join(r.zh);
  });
  /* 保底：萬一將來加新模板漏咗對應選項，唔好俾 {…} 直接出街 */
  th = th.replace(/\{[A-Za-z]+\}/g, "");
  rom = rom.replace(/\{[A-Za-z]+\}/g, "").replace(/\s{2,}/g, " ").trim();
  zh = zh.replace(/\{[A-Za-z]+\}/g, "");
  return { th: th, rom: rom, zh: zh };
}
function optionSelect(label, group, items, cur, key) {
  var opts = items.map(function (o, i) { return '<option value="' + i + '"' + (i === cur ? " selected" : "") + ">" + esc(o.cn) + "</option>"; }).join("");
  return '<label class="small" style="display:block;margin-bottom:10px"><span class="dim">' + esc(label) + '</span><select class="sel" data-gen="' + key + '">' + opts + "</select></label>";
}
function renderGenerator(extras) {
  var si = extras.selfIntro, b = extras.builder;
  var lines = si.templates.map(function (tpl) {
    var f = fillTemplate(tpl, si);
    return '<article class="card"><div class="zh">' + esc(f.zh) + "</div>" + thHtml(f.th) +
      '<div class="romline rom">' + esc(f.rom) + '</div><div class="spkrow">' + spkBtn(f.th, false) + spkBtn(f.th, true) + "</div></article>";
  }).join("");
  var bTh = "", bRom = "", bZh = "";
  var subj = b.subjects[genState.subj], verb = b.verbs[genState.verb];
  if (subj && verb) {
    var parts = [subj, verb];
    if (genState.obj >= 0) parts.push(b.objects[genState.obj]);
    if (genState.particle >= 0) parts.push(b.particles[genState.particle]);
    bTh = parts.map(function (w) { return w.th; }).join(" ");
    bRom = parts.map(function (w) { return w.rom; }).join(" ");
    bZh = parts.map(function (w) { return w.zh; }).join("");
  }
  var pickRow = function (label, items, key, cur, allowNone) {
    var btns = items.map(function (w, i) {
      return '<button class="wchip' + (i === cur ? '" style="border-color:var(--accent);background:var(--accent-soft)' : "") + '" data-build="' + key + ":" + i + '">' + (Prefs.showThai ? esc(w.th) + " · " : "") + '<span class="r rom">' + esc(w.rom) + "</span> " + esc(w.zh) + "</button>";
    }).join("");
    if (allowNone) btns = '<button class="wchip" data-build="' + key + ':-1">（唔用）</button>' + btns;
    return '<p class="small dim" style="margin:10px 0 5px;font-weight:700">' + esc(label) + '</p><div class="wordchips">' + btns + "</div>";
  };
  viewEl().innerHTML =
    '<h2 class="page">' + esc(si.title_zh) + '</h2><p class="lead">' + esc(si.desc_zh) + "</p>" +
    '<div class="card flat"><label class="small" style="display:block;margin-bottom:10px"><span class="dim">你個名（英文拼音照打）</span>' +
    '<input class="txt" id="genName" type="text" placeholder="例如 Peter" value="' + esc(genState.name) + '"></label>' +
    optionSelect("來自邊度", "countries", si.options.countries, genState.country, "country") +
    optionSelect("職業", "jobs", si.options.jobs, genState.job, "job") +
    optionSelect("興趣", "hobbies", si.options.hobbies, genState.hobby, "hobby") +
    optionSelect("鍾意食", "foods", si.options.foods, genState.food, "food") +
    optionSelect("嚟泰國做咩", "purposes", si.options.purposes, genState.purpose, "purpose") +
    optionSelect("會留幾耐", "stays", si.options.stays, genState.stay, "stay") +
    '<p class="note">講法跟頁頂設定（而家係' + (Prefs.gender === "m" ? "男聲 ครับ" : "女聲 ค่ะ") + "），改咗會即刻重砌下面啲句。</p></div>" +
    lines +
    "<h3 class='sec'>造句產生器</h3><p class='lead'>揀主詞＋動詞＋受詞＋語氣尾，即刻砌出一句正確語序嘅泰文。</p>" +
    '<div class="card flat">' + pickRow("主詞", b.subjects, "subj", genState.subj, false) +
    pickRow("動詞", b.verbs, "verb", genState.verb, false) +
    pickRow("受詞（可唔用）", b.objects, "obj", genState.obj, true) +
    pickRow("語氣尾（可唔用）", b.particles, "particle", genState.particle, true) +
    '<div class="exbox" style="margin-top:12px"><div class="zh">' + esc(bZh) + "</div>" + thHtml(bTh) +
    '<div class="romline rom">' + esc(bRom) + '</div><div class="spkrow">' + spkBtn(bTh, false) + spkBtn(bTh, true) + "</div></div></div>";
  $("#genName").addEventListener("input", function (ev) { genState.name = ev.target.value; renderGeneratorSoft(extras); });
  $all("[data-gen]").forEach(function (sel) {
    sel.addEventListener("change", function () { genState[sel.getAttribute("data-gen")] = parseInt(sel.value, 10); renderGenerator(extras); });
  });
  $all("[data-build]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var parts = btn.getAttribute("data-build").split(":");
      genState[parts[0]] = parseInt(parts[1], 10);
      renderGenerator(extras);
    });
  });
}
/* 打名嗰陣唔好成頁重繪（會唔見游標），淨係更新句子部分：簡單起見重繪但保留焦點 */
function renderGeneratorSoft(extras) {
  var active = document.activeElement;
  var wasName = active && active.id === "genName";
  renderGenerator(extras);
  if (wasName) { var n = $("#genName"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
}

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
  var gameDone = ["match", "listen", "tone", "dict", "scenario", "fill", "price", "order", "daily", "shadow"].reduce(function (n, id) { return n + ((gm[id] && gm[id].done) || 0); }, 0);
  var gameCorrect = ["match", "listen", "tone", "dict", "scenario", "fill", "price", "order", "daily", "shadow"].reduce(function (n, id) { return n + ((gm[id] && gm[id].correct) || 0); }, 0);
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
    new Promise(function (resolve) { setTimeout(resolve, 2500); })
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
  viewEl().innerHTML =
    '<h2 class="page">進度備份／還原</h2>' +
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
    '<p class="note">還原完成後會自動重新載入，進度即刻生效。舊版進度備份都還原到，系統會自動轉做現行格式；唔使清除瀏覽器資料。</p>';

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
    if (box) { box.className = "backup-confirm"; box.innerHTML = ""; }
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
    box.innerHTML =
      '<h3 id="backupConfirmTitle" tabindex="-1">確認合併還原？</h3>' +
      '<p id="backupConfirmDesc">呢份備份嚟自' + esc(sourceLabel) + "，備份時間：" + esc(formatBackupDate(backup.exportedAt)) + "。</p>" +
      backupSummaryHtml(summary) +
      "<p>撳確認後，備份入面嘅學咗同收藏會合併入現時進度，<b>唔會刪走現有記錄</b>；測驗保留較好成績；男女聲、顯示同語速設定會跟備份。完成後會自動重新載入。</p>" +
      (backup.progress.v < Store.VERSION
        ? "<p>呢份係舊版進度格式，還原後會自動轉做現行格式；已經刪走嘅內容記錄會自動略過。</p>"
        : "") +
      '<div class="backup-actions">' +
        '<button class="btn ghost" id="backupCancelBtn" type="button">取消</button>' +
        '<button class="btn" id="backupConfirmBtn" type="button">確認合併還原</button>' +
      "</div>";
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
      box.innerHTML = "";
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
    if (el && parseHash().head === "backup") el.innerHTML = backupSummaryHtml(currentProgressSummary());
  }).catch(function () {});
}
