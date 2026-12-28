/* ================================================================
   assets/js/practice-mistakes.js — 錯題本＋間隔重複（#/practice/mistakes、今日溫習到期錯題）。
   全部練習答錯入本；到期溫習出題、錯題本清單、移除／清空確認都喺呢度。
   2026-12-28 由 practice.js（4326 行）按原 code 次序拆出，
   行為零改變：九份 practice-*.js 串連（去檔頭同 strict）同原檔逐行一致，
   event listener 綁定次序都冇郁。練習模組載入次序（index.html 底部）：
   list → games-basic → tone → scenario → order → shadow → sentence → fill-price → daily → mistakes；
   之後先 extras → favourites → app。全站共用全域變數，唔用
   module／import／build 工具；調次序或者搬函數之前，諗清楚邊個
   喺載入嗰陣即刻行（綁 listener）、邊個淨係撳掣先行。
   ================================================================ */
"use strict";
/* ================================================================
   錯題本＋間隔重複（2026-12-28 加，排程規則見 store.js
   recordMistake）：全部練習答錯／顯示答案入本，同一項唔同
   遊戲錯都係一條記錄。到期錯題喺今日溫習最頂先溫（出題
   考，作答前唔顯示答案，唔自動播音）；錯題本頁（練習列表
   第二張卡）列晒到期／未到期／已畢業，可以聽、收藏、移除。
   內容用穩定 id 對返資料（mbIndex），條目刪走咗對唔返就
   顯示唔到嗰項、俾用戶自己移除，唔會 crash、唔會靜靜刪。
   ================================================================ */
var MB_SOURCE_ZH = {
  review: "今日溫習", match: "認詞配對", listen: "聽音揀意思",
  quiz: "詞彙測驗", exercises: "造句練習", dict: "聽寫拼音",
  scenario: "情景對話", fill: "填空功能詞", price: "數字價錢",
  order: "點餐模擬", daily: "每日小挑戰", shadow: "跟讀錄音", tone: "聲調辨音"
};
var mbIndex = null;
var mbIndexPromise = null;
function loadMistakeIndex() {
  if (mbIndex) return Promise.resolve(mbIndex);
  if (mbIndexPromise) return mbIndexPromise;
  mbIndexPromise = Promise.all([
    loadData(), loadVocab(), loadScenarios(), loadGrammar(), loadExtras(),
    ensureProgressReady(), loadGamePool(), loadExercisePool()
  ]).then(function (arr) {
    var data = arr[0], bank = arr[1], scen = arr[2], gram = arr[3], extras = arr[4];
    var index = {};
    function put(key, entry) { if (key && !index[key]) index[key] = entry; }
    function wordEntry(w, favKind, key, label) {
      return { key: key, kind: "word", th: w.th, rom: w.rom, th_m: w.th_m || null,
        rom_m: w.rom_m || null, zh: w.zh, zh_m: w.zh_m || null,
        core: bdCore(w.zh), favKind: favKind, favKey: key, label: label };
    }
    function sentEntry(s, favKind, favKey, key, label, explainZh) {
      return { key: key, kind: "sentence", th: s.th, rom: s.rom, th_m: s.th_m || null,
        rom_m: s.rom_m || null, zh: s.zh, zh_m: s.zh_m || null,
        favKind: favKind, favKey: favKey, label: label, explainZh: explainZh || "" };
    }
    bank.groups.forEach(function (g) {
      g.words.forEach(function (w) {
        put(wordKey(w), wordEntry(w, "fw", wordKey(w), "詞語・" + g.title_zh));
        if (w.example) put(wordKey(w) + ":example",
          sentEntry(w.example, "fw", wordKey(w), wordKey(w) + ":example", "詞語例句・" + g.title_zh));
      });
    });
    data.categories.forEach(function (c) {
      (c.vocab || []).forEach(function (w) {
        put(wordKey(w), wordEntry(w, "fw", wordKey(w), "分類詞彙・" + c.title_zh));
        if (w.example) put(wordKey(w) + ":example",
          sentEntry(w.example, "fw", wordKey(w), wordKey(w) + ":example", "詞語例句・" + c.title_zh));
      });
      c.phrases.forEach(function (p) {
        put(phraseKey(p), sentEntry(p, "fp", phraseKey(p), phraseKey(p), c.title_zh + "・句子", p.note_zh));
        if (p.example) put(phraseKey(p) + ":example",
          sentEntry(p.example, "fp", phraseKey(p), phraseKey(p) + ":example", c.title_zh + "・例句"));
      });
    });
    scen.scenarios.forEach(function (sc) {
      sc.exchanges.forEach(function (e) {
        e.answers.forEach(function (a) {
          put(answerKey(a), sentEntry(a, "fx", answerKey(a), answerKey(a), "情景答案・" + sc.title_zh));
        });
      });
    });
    (gram.exercises || []).forEach(function (ex) {
      put(exerciseKey(ex), sentEntry(
        { th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m, zh: ex.answer_zh },
        "fx", exerciseKey(ex), exerciseKey(ex), "精選造句", ex.explain_zh));
    });
    (gram.sentence_patterns || []).forEach(function (sp) {
      put(patternKey(sp), sentEntry(sp, "fx", patternKey(sp), patternKey(sp),
        "文法・基本句型", (sp.pattern_zh ? "句型：" + sp.pattern_zh + "。" : "") + (sp.note_zh || "")));
    });
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
      g.items.forEach(function (fw) {
        put(funcWordKey(fw), wordEntry(fw, "fx", funcWordKey(fw), "實用功能詞"));
        (fw.examples || []).forEach(function (e) {
          put(funcWordKey(fw) + ":example",
            sentEntry(e, "fx", funcWordKey(fw), funcWordKey(fw) + ":example",
              "文法・功能詞", fw.zh + "：" + (fw.usage_zh || "")));
        });
      });
    });
    (gram.sections || []).forEach(function (sec) {
      (sec.examples || []).forEach(function (e, ei) {
        var k = grammarSectionKey(sec) + ":example" + ei;
        put(k, sentEntry(e, "fx", grammarSectionKey(sec), k, "文法・" + sec.title_zh, sec.pattern_zh));
      });
    });
    (extras.quiz.questions || []).forEach(function (q) {
      var ans = q.options[q.answer_index];
      if (!ans) return;
      put(quizKey(q), { key: quizKey(q), kind: "quiz", th: ans.th, rom: ans.rom,
        th_m: null, rom_m: null, zh: ans.zh, zh_m: null, questionZh: q.question_zh,
        options: q.options, answerIndex: q.answer_index,
        favKind: "fx", favKey: quizKey(q), label: "詞彙測驗", explainZh: q.explain_zh || "" });
    });
    mbIndex = index;
    return mbIndex;
  }).catch(function (e) { mbIndexPromise = null; throw e; });
  return mbIndexPromise;
}
function mbEntryOf(key) {
  /* 數字價錢係生成題，key pr:<金額> 本身砌得返內容，
     唔使入 mbIndex；冇收藏（唔係資料條目）。 */
  var pm = /^pr:(\d{1,7})$/.exec(key || "");
  if (pm) {
    var p = thaiPrice(+pm[1]);
    return { key: key, kind: "price", value: p.value, th: p.th, rom: p.rom,
      th_m: null, rom_m: null, zh: p.zh, zh_m: null,
      favKind: null, favKey: null, label: "數字價錢", explainZh: "" };
  }
  return (mbIndex && mbIndex[key]) || null;
}
function mbDueKeys() {
  var today = Store.mbToday(0);
  var mb = Store.data().mb || {};
  return Object.keys(mb).filter(function (k) {
    var e = mb[k];
    return !e.grad && e.due && e.due <= today;
  }).sort(function (a, b) {
    if (mb[a].due !== mb[b].due) return mb[a].due < mb[b].due ? -1 : 1;
    return (mb[b].wrong || 0) - (mb[a].wrong || 0);
  });
}
function mbSourceText(e) {
  var names = Store.MB_SOURCES.filter(function (s) { return e.src && e.src[s]; })
    .map(function (s) { return MB_SOURCE_ZH[s]; });
  return names.length ? names.join("、") : "練習";
}
function mbScheduleText(e) {
  if (e.grad) return "已畢業";
  var today = Store.mbToday(0);
  if (e.due && e.due <= today) return "今日到期・隔 " + Store.MB_INTERVALS[e.stage] + " 日嗰級";
  return "下次 " + e.due + " 到期・隔 " + Store.MB_INTERVALS[e.stage] + " 日嗰級";
}
/* 正解卡（到期溫習答完／錯題本清單共用）：中文＋泰文＋拼音＋
   朗讀＋收藏。朗讀淨係撳掣先播，入頁／答題一律唔自動出聲。
   noteText 有俾就用嗰句（詞彙溫習嘅排程說明），冇就出錯題
   出處嗰句。 */
function mbTeachCardHtml(item, entry, noteText) {
  return '<article class="card gcard game-teach">' +
    '<div class="xs dim" style="font-weight:700">' + esc(item.label || "錯題") + "</div>" +
    '<div class="zh game-zh">' + gText("", item.zh, item.zh_m) + "</div>" +
    gThHtml(item) + gRomHtml(item) +
    (item.explainZh ? '<p class="note">' + esc(item.explainZh) + "</p>" : "") +
    '<div class="spkrow">' + spkBtn(phraseTh(item), false, "聽讀音", gPair(item)) +
    spkBtn(phraseTh(item), true, null, gPair(item)) +
    (item.favKind ? favBtn(item.favKind, item.favKey) : "") + "</div>" +
    (noteText ? '<p class="note">' + esc(noteText) + "</p>"
      : entry ? '<p class="note">出處：' + esc(mbSourceText(entry)) + "・錯過 " + entry.wrong +
        " 次・" + esc(mbScheduleText(entry)) + "</p>" : "") +
    "</article>";
}
function srsScheduleText(e) {
  if (!e) return "";
  if (e.grad) return "詞彙溫習：已畢業，唔會再到期";
  var today = Store.mbToday(0);
  if (e.due && e.due <= today) return "詞彙溫習：今日到期・隔 " + Store.MB_INTERVALS[e.stage] + " 日嗰級";
  return "詞彙溫習：下次 " + e.due + " 到期・隔 " + Store.MB_INTERVALS[e.stage] + " 日嗰級";
}

/* ---------- 到期溫習（今日溫習最頂：錯題＋詞彙 SRS） ----------
   一條隊、一個每日上限（Store.SRS_CAP）：錯題本到期排最前
   （逾期耐嘅先），跟住詞彙溫習到期舊詞（逾期耐嘅先），
   最後新入池未溫過嘅詞。今日到期多過上限，餘下嘅聽日
   再溫（畫面寫明數量，唔會無聲消失）；今日已經溫咗幾多
   題持久化記住（srsDay），離開再入唔會重置上限。溫滿
   上限之後用戶可以自己撳「再溫多一輪」超出上限，唔會
   一入頁就塞幾百題俾人。 */
var mbReview = null; /* { queue, total, done, skipped, cur, dueTotal, mbDue, srsDue, overflow, extra } */
function mbStartReview(extra) {
  var mbKeys = mbDueKeys();
  var srsKeys = Store.srsDueKeys();
  var all = mbKeys.map(function (k) { return { key: k, src: "mb" }; })
    .concat(srsKeys.map(function (k) { return { key: k, src: "srs" }; }))
    .filter(function (it) { return !!mbEntryOf(it.key); });
  var skipped = (mbKeys.length + srsKeys.length) - all.length;
  var cap = Store.reviewCapStatus();
  var limit = extra ? all.length : cap.remaining;
  var queue = all.slice(0, limit);
  mbReview = {
    queue: queue, total: queue.length, done: 0,
    skipped: skipped, cur: null,
    dueTotal: all.length,
    mbDue: all.filter(function (it) { return it.src === "mb"; }).length,
    srsDue: all.filter(function (it) { return it.src === "srs"; }).length,
    overflow: all.length - queue.length,
    cap: cap.cap, doneToday: cap.doneToday, extra: !!extra
  };
  mbNextQuestion();
}
/* 詞彙溫習題型輪換（唔好次次同一種考法）：睇中文揀拼音 →
   睇泰文揀意思 → 聽音揀意思，按詞 hash＋答啱次數定，
   同一隻詞同一級永遠同一種題型，升級先換，refresh 唔跳。
   拼音選項冇中文解釋；中文淨係喺中文本身係答案嗰陣先出。 */
var SRS_FORMS = ["rom", "meaning", "listen"];
function srsFormOf(key) {
  var e = (Store.data().srs || {})[key];
  var n = Store.srsHash(key) + (e ? e.right : 0);
  return SRS_FORMS[n % SRS_FORMS.length];
}
function srsMeaningOptions(item) {
  var opts = [{
    id: item.key, right: true,
    labelHtml: item.zh && item.zh.length <= 10
      ? gText("", item.zh, item.zh_m) : esc(item.core)
  }];
  var usedCore = {};
  usedCore[item.core] = 1;
  gameShuffle((gamePool || []).filter(function (it) {
    return it.key !== item.key && it.core !== item.core;
  })).forEach(function (it) {
    if (opts.length >= 4 || usedCore[it.core]) return;
    usedCore[it.core] = 1;
    opts.push({ id: it.key, right: false, labelHtml: esc(gameLabel(it)) });
  });
  return gameShuffle(opts);
}
function mbMakeOptions(item) {
  if (item.kind === "price") {
    return gameShuffle([item.value].concat(priceDistractors(item.value, 3))
      .map(function (v) {
        var p = thaiPrice(v);
        return { id: p.key, th: p.th, rom: p.rom, right: v === item.value };
      }));
  }
  if (item.kind === "quiz") {
    return item.options.map(function (o, i) {
      return { id: "q" + i, th: o.th, rom: o.rom, zh: o.zh, right: i === item.answerIndex };
    });
  }
  var opts = [{ id: item.key, th: item.th, rom: item.rom, th_m: item.th_m, rom_m: item.rom_m, right: true }];
  var usedRom = {}, usedTh = {};
  usedRom[normalizeRom(item.rom)] = 1;
  usedTh[item.th] = 1;
  var pool;
  if (item.kind === "word") {
    pool = (gamePool || []).filter(function (it) {
      return it.key !== item.key && it.core !== item.core;
    }).map(function (it) { return { id: it.key, th: it.th, rom: it.rom }; });
  } else {
    pool = (exercisePool || []).map(function (it) {
      return { id: it.progressKey, th: it.answer.th, rom: it.answer.rom,
        th_m: it.answer.th_m, rom_m: it.answer.rom_m };
    });
  }
  gameShuffle(pool).forEach(function (o) {
    if (opts.length >= 4) return;
    if (usedRom[normalizeRom(o.rom)] || usedTh[o.th]) return;
    usedRom[normalizeRom(o.rom)] = 1;
    usedTh[o.th] = 1;
    o.right = false;
    opts.push(o);
  });
  return gameShuffle(opts);
}
function mbNextQuestion() {
  if (!mbReview || !mbReview.queue.length) {
    if (mbReview) mbReview.cur = null;
    mbRenderReview();
    return;
  }
  var head = mbReview.queue[0];
  var item = mbEntryOf(head.key);
  var form = head.src === "srs" ? srsFormOf(head.key) : "mb";
  mbReview.cur = {
    key: head.key, src: head.src, form: form, item: item,
    options: (form === "meaning" || form === "listen")
      ? srsMeaningOptions(item) : mbMakeOptions(item),
    picked: null, result: null, counted: false, redoAttempt: false
  };
  mbRenderReview();
}
function mbRenderReview() {
  var box = document.getElementById("mbReviewBox");
  if (!box || !mbReview) return;
  var c = Store.mistakeCounts();
  var sc = Store.srsCounts();
  var capLine = "今日到期 " + mbReview.dueTotal + " 項（錯題 " + mbReview.mbDue +
    "・詞彙 " + mbReview.srsDue + "），溫習上限每日 " + mbReview.cap + " 題" +
    (mbReview.doneToday ? "，今日已經溫咗 " + mbReview.doneToday + " 題" : "") +
    (mbReview.overflow
      ? "；今次溫 " + mbReview.total + " 題，餘下 " + mbReview.overflow + " 項聽日再溫"
      : "");
  if (!mbReview.total) {
    box.innerHTML = '<div class="card flat"><div class="zh">到期溫習</div>' +
      '<p class="note">' + (mbReview.dueTotal
        ? capLine + "。今日已經溫滿上限，餘下嘅聽日會再出；想而家溫埋可以撳下面再溫多一輪。"
        : "今日冇到期嘢要溫。錯題本有 " + c.upcoming + " 項未到期、" + c.grad +
          " 項已畢業；詞彙溫習池有 " + sc.upcoming + " 隻詞未到期、" + sc.grad +
          " 隻已畢業。標記學咗嘅詞同遊戲答啱嘅詞會自動入詞彙溫習池，隔 1、3、7、14 日再出俾你溫。") +
      (mbReview.skipped ? "另有 " + mbReview.skipped + " 項內容已經更新、顯示唔到，去錯題本可以移除。" : "") +
      '</p><div class="spkrow">' +
      (mbReview.dueTotal
        ? '<button class="spk speak" data-mb-extra>再溫多一輪（超出今日上限）</button>'
        : "") +
      '<a class="spk plain" href="#/practice/mistakes" style="text-decoration:none">睇錯題本</a></div></div>';
    return;
  }
  var pct = Math.round(mbReview.done / mbReview.total * 100);
  var html = '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">到期溫習 <b>' + mbReview.done + " / " + mbReview.total + "</b> 題</span>" +
    '<span class="exround-sub">' + (mbReview.cur ? "答啱升級，答錯聽日再溫" : "★ 今次到期溫習做晒！") + "</span></div></div>" +
    '<div class="exbar' + (mbReview.cur ? "" : " full") + '" role="progressbar" aria-label="到期溫習進度" aria-valuemin="0" aria-valuemax="' +
    mbReview.total + '" aria-valuenow="' + mbReview.done + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">' + esc(capLine) +
    "。錯題本到期 " + c.due + " 項・詞彙溫習池 " + sc.total + " 隻詞（到期 " + sc.due +
    "・未到期 " + sc.upcoming + "・已畢業 " + sc.grad + "）" +
    (mbReview.skipped ? "・" + mbReview.skipped + " 項內容已更新顯示唔到" : "") + "</div></div></div>";
  if (!mbReview.cur) {
    html += '<div class="card flat"><div class="zh">今次到期溫習做晒！</div>' +
      '<p class="note">答啱嘅已經排咗下次到期日，答錯嘅入咗錯題本聽日再出。' +
      (mbReview.overflow
        ? "今日到期仲有 " + mbReview.overflow + " 項超出上限，聽日會再出；想而家溫埋可以撳下面再溫多一輪。"
        : "下面係今日嘅 10 句新句。") +
      '</p>' + (mbReview.overflow
        ? '<div class="spkrow"><button class="spk speak" data-mb-extra>再溫多一輪（超出今日上限）</button></div>'
        : "") + "</div>";
    box.innerHTML = html;
    return;
  }
  var cur = mbReview.cur, item = cur.item;
  var promptHtml;
  if (cur.form === "listen") {
    /* 聽音揀意思：入題唔自動播音，撳「聽讀音」先播詞原文一次 */
    promptHtml = '<div class="zh" style="margin:4px 0 8px">聽讀音，揀返啱嘅中文意思：</div>' +
      '<div class="spkrow" style="margin:0 0 8px">' +
      spkBtn(phraseTh(item), false, "聽讀音", gPair(item)) +
      spkBtn(phraseTh(item), true, null, gPair(item)) + "</div>";
  } else if (cur.form === "meaning") {
    promptHtml = '<div class="zh" style="margin:4px 0 8px">呢個詞係咩意思？</div>' +
      gThHtml(item) + gRomHtml(item);
  } else if (item.kind === "sentence") {
    promptHtml = '<div class="zh" style="margin:4px 0 8px">' + gText("", item.zh, item.zh_m) + "</div>" +
      '<p class="note" style="margin:0 0 8px">揀返啱嘅泰文句子（拼音）：</p>';
  } else {
    var prompt = item.kind === "quiz" ? item.questionZh
      : item.kind === "price" ? "「" + item.zh + "」嘅拼音係邊個？"
      : "「" + (item.zh && item.zh.length <= 10 ? item.zh : item.core) + "」嘅拼音係邊個？";
    promptHtml = '<div class="zh" style="margin:4px 0 8px">' + esc(prompt) + "</div>";
  }
  var optsHtml = cur.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (cur.result) {
      if (o.right) cls += " right";
      else if (cur.picked === o.id) cls += " wrong";
    }
    var label = o.labelHtml ? o.labelHtml
      : (Prefs.showThai ? gText("th", o.th, o.th_m) + " " : "") +
        gText("romline rom", o.rom, o.rom_m) +
        (cur.result && item.kind === "quiz" ? '<div class="small dim">' + esc(o.zh || "") + "</div>" : "");
    return '<button class="' + cls + '" data-mb-opt="' + esc(o.id) + '"' +
      (cur.result ? " disabled" : "") + ">" + label + "</button>";
  }).join("");
  var resultHtml = "";
  if (cur.result) {
    var mbEntry = (Store.data().mb || {})[cur.key];
    var srsEntry = (Store.data().srs || {})[cur.key];
    var sched = mbEntry || srsEntry;
    var msg = cur.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢項當未識，入咗錯題本聽日會再出。"
      : cur.result === "right"
        ? (cur.redoAttempt ? "重做答啱！排程照第一次作答計，唔會重複升級。"
          : sched && sched.grad ? "啱晒，呢項畢業啦，唔會再到期！"
          : "啱晒！下次 " + (sched ? sched.due : "") + " 再溫。")
        : "未啱，睇下正解，呢項入咗錯題本聽日會再出俾你溫。";
    resultHtml = '<p style="font-weight:700;color:' +
      (cur.result === "right" ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" +
      mbTeachCardHtml(item, mbEntry, srsEntry && !mbEntry ? srsScheduleText(srsEntry) : null);
  }
  html += '<article class="card gcard"><div class="xs dim" style="font-weight:700">' +
    esc(item.label || "錯題") + "・" + (cur.src === "srs" ? "詞彙溫習" : "到期錯題") +
    "第 " + (mbReview.done + 1) + " 題</div>" +
    promptHtml + optsHtml + resultHtml +
    '<div class="spkrow">' +
    (cur.result
      ? '<button class="spk speak" data-mb-next>' + (mbReview.queue.length > 1 ? "下一題" : "完成") + "</button>" +
        '<button class="spk plain" data-mb-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-mb-reveal>顯示答案</button>' +
        '<button class="spk plain" data-mb-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-mb-skip>↻ 換一題</button>') +
    "</div></article>";
  box.innerHTML = html;
}
function mbAnswer(right, revealed) {
  var cur = mbReview && mbReview.cur;
  if (!cur) return;
  if (cur.counted) {
    /* 重做：淨係顯示今次啱唔啱，排程照第一次，唔重複計 */
    cur.result = revealed ? "revealed" : right ? "right" : "wrong";
    mbRenderReview();
    return;
  }
  cur.counted = true;
  cur.result = revealed ? "revealed" : right ? "right" : "wrong";
  Store.markReviewDone(); /* 今日上限計數：第一次作答先計，重做唔重複 */
  if (!Store.recordMistake(cur.key, "review", right && !revealed)) {
    toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  }
  mbRenderReview();
}

/* ---------- 錯題本頁 ---------- */
var mbListState = { confirmRemove: null, confirmClear: false };
function renderMistakesPage() {
  mbListState = { confirmRemove: null, confirmClear: false };
  viewEl().innerHTML = '<h2 class="page">錯題本</h2>' +
    '<p class="lead">全部練習答錯或者撳「顯示答案」嘅詞同句都喺呢度，同一項只記一次。排程：答錯聽日到期，到期答啱先升級（隔 1 → 3 → 7 → 14 日），14 日嗰次再答啱就畢業；未到期答啱唔升級，再答錯就重置聽日。學咗但未答錯嘅詞唔喺呢度，喺今日溫習嘅詞彙溫習池到期出題；嗰邊答錯先會搬入嚟錯題本，同一隻詞唔會兩邊同時到期。</p>' +
    '<div id="mbListBox"><div class="skel"></div><p class="dim small" style="text-align:center">載入緊錯題…</p></div>';
  loadMistakeIndex().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "mistakes") return;
    mbRenderList();
  }).catch(function (e) {
    var box = document.getElementById("mbListBox");
    if (box && parseHash().tail === "mistakes") {
      box.innerHTML = '<div class="errbox">錯題本載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function mbListCardHtml(key, entry) {
  var item = mbEntryOf(key);
  var armed = mbListState.confirmRemove === key;
  var removeHtml = armed
    ? '<span class="ex-reset-actions">' +
      '<button class="spk plain ex-reset ex-reset-cancel" data-mb-remove-cancel aria-label="取消移除呢項錯題">取消</button>' +
      '<button class="spk plain ex-reset armed" data-mb-remove-confirm="' + esc(key) + '" aria-label="確認移除呢項錯題">確認移除</button></span>'
    : '<button class="spk plain" data-mb-remove="' + esc(key) + '" aria-pressed="false">移除</button>';
  if (!item) {
    return '<article class="card gcard"><div class="zh">內容已經更新，呢項顯示唔到</div>' +
      '<p class="note">出處：' + esc(mbSourceText(entry)) + "・" + esc(mbScheduleText(entry)) +
      "。記錄冇自動刪走，你可以自己移除。</p>" +
      '<div class="spkrow">' + removeHtml + "</div></article>";
  }
  return '<article class="card gcard">' +
    '<div class="xs dim" style="font-weight:700">' + esc(item.label || "錯題") + "</div>" +
    '<div class="zh">' + gText("", item.zh, item.zh_m) + "</div>" +
    gThHtml(item) + gRomHtml(item) +
    '<p class="note">出處：' + esc(mbSourceText(entry)) + "・錯過 " + entry.wrong + " 次・答啱 " +
    entry.right + " 次・" + esc(mbScheduleText(entry)) + "</p>" +
    '<div class="spkrow">' + spkBtn(phraseTh(item), false, "聽讀音", gPair(item)) +
    spkBtn(phraseTh(item), true, null, gPair(item)) +
    (item.favKind ? favBtn(item.favKind, item.favKey) : "") + removeHtml + "</div></article>";
}
function mbRenderList() {
  var box = document.getElementById("mbListBox");
  if (!box) return;
  var mb = Store.data().mb || {};
  var today = Store.mbToday(0);
  var groups = [
    { title: "到期（今日要溫）", keys: [] },
    { title: "未到期", keys: [] },
    { title: "已畢業", keys: [] }
  ];
  Object.keys(mb).forEach(function (k) {
    var e = mb[k];
    if (e.grad) groups[2].keys.push(k);
    else if (e.due && e.due <= today) groups[0].keys.push(k);
    else groups[1].keys.push(k);
  });
  groups.forEach(function (g) {
    g.keys.sort(function (a, b) {
      var ea = mb[a], eb = mb[b];
      if ((ea.due || "") !== (eb.due || "")) return (ea.due || "") < (eb.due || "") ? -1 : 1;
      return (eb.wrong || 0) - (ea.wrong || 0);
    });
  });
  var c = Store.mistakeCounts();
  var html = '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">到期 <b>' + c.due + "</b> 項</span>" +
    '<span class="exround-sub">未到期 ' + c.upcoming + " 項・已畢業 " + c.grad + " 項</span></div>" +
    (c.total
      ? (mbListState.confirmClear
        ? '<span class="ex-reset-actions"><button class="spk plain ex-reset ex-reset-cancel" data-mb-clear-cancel aria-label="取消清空錯題本">取消</button>' +
          '<button class="spk plain ex-reset armed" data-mb-clear-confirm aria-label="確認清空錯題本">確認清空</button></span>'
        : '<button class="spk plain ex-reset" data-mb-clear aria-pressed="false">清空錯題本</button>')
      : "") +
    "</div></div></div>";
  if (!c.total) {
    html += '<div class="card flat"><div class="zh">未有錯題</div>' +
      '<p class="note">去練習答錯一題，或者撳「顯示答案」，嗰項就會入嚟呢度，隔日再出俾你溫。</p>' +
      '<div class="spkrow"><a class="spk speak" href="#/practice" style="text-decoration:none">去練習</a></div></div>';
  } else {
    if (c.due) {
      html += '<div class="spkrow" style="margin:0 0 10px"><a class="spk speak" href="#/practice/review" style="text-decoration:none">去今日溫習溫到期錯題（' + c.due + ' 項）</a></div>';
    }
    groups.forEach(function (g) {
      if (!g.keys.length) return;
      html += '<h3 class="sec">' + esc(g.title) + "（" + g.keys.length + "）</h3>" +
        g.keys.map(function (k) { return mbListCardHtml(k, mb[k]); }).join("");
    });
  }
  box.innerHTML = html;
}
/* 錯題本／到期溫習／今日溫習「唔識」掣共用 click handler，
   開頁即綁（同 practiceClick 一樣，唔等入頁先綁）。 */
function mistakeClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice") return;
  /* 今日溫習句子卡下面「唔識，入錯題本」 */
  var unknown = ev.target.closest("[data-mb-unknown]");
  if (unknown) {
    var ukey = unknown.getAttribute("data-mb-unknown");
    var savedU = Store.recordMistake(ukey, "review", false);
    unknown.disabled = true;
    unknown.textContent = "已入錯題本，聽日再溫";
    toast(savedU
      ? { type: "info", title: "已入錯題本", detail: "呢句聽日會喺今日溫習到期錯題再出俾你溫。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次記錄閂咗會唔見。" });
    return;
  }
  if (route.tail === "review" && ev.target.closest("[data-mb-extra]")) {
    /* 用戶自己揀超出今日上限再溫一輪，唔係一入頁塞俾人 */
    mbStartReview(true);
    return;
  }
  if (route.tail === "review" && mbReview && mbReview.cur) {
    var cur = mbReview.cur;
    var opt = ev.target.closest("[data-mb-opt]");
    if (opt && !cur.result) {
      cur.picked = opt.getAttribute("data-mb-opt");
      var pickedOpt = cur.options.filter(function (o) { return o.id === cur.picked; })[0];
      mbAnswer(!!(pickedOpt && pickedOpt.right), false);
      return;
    }
    if (ev.target.closest("[data-mb-reveal]")) { mbAnswer(false, true); return; }
    if (ev.target.closest("[data-mb-redo]")) {
      cur.picked = null;
      cur.result = null;
      cur.redoAttempt = !!cur.counted;
      cur.options = gameShuffle(cur.options);
      mbRenderReview();
      return;
    }
    if (ev.target.closest("[data-mb-skip]")) {
      if (mbReview.queue.length <= 1) {
        toast({ type: "info", title: "得返呢一題到期", detail: "唔識可以撳「顯示答案」，聽日會再出。" });
        return;
      }
      mbReview.queue.push(mbReview.queue.shift());
      toast({ type: "info", title: "換咗一題", detail: "唔計分，呢題排返去最後。" });
      mbNextQuestion();
      return;
    }
    if (ev.target.closest("[data-mb-next]")) {
      mbReview.queue.shift();
      mbReview.done += 1;
      mbNextQuestion();
      return;
    }
    return;
  }
  if (route.tail !== "mistakes") return;
  var removeBtn = ev.target.closest("[data-mb-remove]");
  if (removeBtn) {
    mbListState.confirmRemove = removeBtn.getAttribute("data-mb-remove");
    mbListState.confirmClear = false;
    toast({ type: "warning", title: "確認移除？", detail: "移除之後呢項唔會再到期溫習，收藏同其他進度唔郁。撳「確認移除」先刪，撳「取消」唔刪。" });
    mbRenderList();
    if (!ev.detail) { var cb = document.querySelector("[data-mb-remove-cancel]"); if (cb) cb.focus(); }
    return;
  }
  if (ev.target.closest("[data-mb-remove-cancel]")) {
    mbListState.confirmRemove = null;
    toast({ type: "info", title: "已取消移除", detail: "錯題本冇郁。" });
    mbRenderList();
    if (!ev.detail) { var rb = document.querySelector("[data-mb-remove]"); if (rb) rb.focus(); }
    return;
  }
  var confirmRemove = ev.target.closest("[data-mb-remove-confirm]");
  if (confirmRemove) {
    var rkey = confirmRemove.getAttribute("data-mb-remove-confirm");
    mbListState.confirmRemove = null;
    var savedR = Store.removeMistake(rkey);
    toast(savedR
      ? { type: "error", title: "已移除錯題", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次移除閂咗會唔見。" });
    mbRenderList();
    return;
  }
  if (ev.target.closest("[data-mb-clear]")) {
    mbListState.confirmClear = true;
    mbListState.confirmRemove = null;
    toast({ type: "warning", title: "確認清空錯題本？", detail: "全部錯題同排程會清走，收藏、學咗同各練習成績唔郁。撳「確認清空」先清，撳「取消」唔清。" });
    mbRenderList();
    if (!ev.detail) { var cc = document.querySelector("[data-mb-clear-cancel]"); if (cc) cc.focus(); }
    return;
  }
  if (ev.target.closest("[data-mb-clear-cancel]")) {
    mbListState.confirmClear = false;
    toast({ type: "info", title: "已取消清空", detail: "錯題本冇郁。" });
    mbRenderList();
    if (!ev.detail) { var cl = document.querySelector("[data-mb-clear]"); if (cl) cl.focus(); }
    return;
  }
  if (ev.target.closest("[data-mb-clear-confirm]")) {
    mbListState.confirmClear = false;
    var savedC = Store.clearMistakes();
    toast(savedC
      ? { type: "error", title: "錯題本已清空", detail: "收藏、學咗同各練習成績冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清空閂咗會唔見。" });
    mbRenderList();
  }
}
viewEl().addEventListener("click", mistakeClick);
