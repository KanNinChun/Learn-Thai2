/* ================================================================
   assets/js/practice-tone.js — 聲調辨音（#/practice/tone）。
   練習模組載入次序（index.html 底部）：
   list → games-basic → tone → scenario → order → shadow →
   sentence → fill-price → daily → mistakes；之後先
   extras → favourites → app。題池同朗讀共用
   practice-games-basic.js 嘅 loadGamePool／gameSpeak，
   所以要排喺佢後面。全站共用全域變數，唔用
   module／import／build 工具。
   ================================================================ */
"use strict";
/* ================================================================
   聲調辨音（2026-12-28 加，排聽音揀意思之後、數字價錢之前：
   聽音揀意思係聽成個詞揀意思，呢項再收窄到淨係分聲調——
   同一個音節、淨係聲調唔同，意思就唔同（maa 嚟／mǎa 狗／
   máa 馬）。要專心聽音高變化，難過一般聽音；但入門有教
   學步、得兩個選項，又易過要聽價錢／填空／砌句，所以排
   喺聽音之後）。

   題池唔 hardcode、唔作新詞：由現有詞彙（loadGamePool：
   詞庫三階段＋分類詞彙＋實用功能詞）即場砌 minimal pair
   ——單音節拼音去掉聲調符號之後完全一樣（母音長短都一樣，
   naam 水同 nam 帶領唔算）、聲調唔同、意思唔同，先入池。
   同一音節同一聲調只留一個代表詞（唔係聽到 mâi 揀「唔」
   定「燒燶」根本分唔到，嗰啲同音同調詞唔做選項）。
   以下詞唔入池，原因寫明，唔好加返：
   - ชา 茶／麻痺同字兩個意思，齋聽音分唔到邊個意思；
   - ฉัน 我（女講）／เค้า 我・佢係講者性別／口語代詞，
     唔應該用嚟考聲調，免得男女聲設定撈亂；
   - ป่ะ／ปะ／จะ／จ้ะ／ล่ะ／ละ 係語氣／功能詞，齋聽
     一個音冇意思好揀；นี่ 呢個／นี้ 呢意思太近，หนี้ 債
     又同 นี่ 同音同調，成組唔出；
   - ตัว 量詞解釋太長又多義；ไลน์ LINE／ไซซ์ 碼數係
     外來詞，เหรอย 好食係口語變體，唔夠常用；
   - ไหม้ 燒燶同 ไม่ 唔同音同調（mâi），หญ้า 草同
     ย่า 嫲嫲同音同調（yâa），留常用嗰個做代表。
   代表詞揀法：聲調易混詞組（tone-pairs，本身就係教呢樣）
   優先，其次階段早、解釋短、解釋冇數字（「五」唔用
   「五 5」），key 細嘅行先，全部寫死規則唔靠隨機。

   玩法（零基礎，逐步加難）：
   - 入門：先教後考——出示一對詞（拼音＋中文＋聲調名＋
     朗讀掣，撳先播，唔自動出聲），用戶聽熟兩個音有咩
     唔同，先撳「開始作答」；作答淨係播其中一個，喺兩個
     中文意思入面揀（中文係答案選項，可以出中文）。
     教嗰陣兩個候選都出齊，冇講邊個係今題答案，唔係
     教完即刻考同一題俾答案嗰種。
   - 初階：成組出（兩至三個聲調），教學步照有，作答
     交替揀中文意思／揀拼音；揀拼音嗰陣選項淨係拼音，
     唔准帶中文解釋（作答前選項規則）。
   - 挑戰：唔教直接考，優先三個聲調嗰啲組，揀意思／
     揀拼音交替。
   每輪 10 題進度條，冇計時、唔扣分；答錯／顯示答案
   （當未識）入錯題本（出處 tone，key 係詞穩定 id）兼
   隔三題再出；重做唔重複計分；換一題唔計分。成績
   gm.tone（done／correct／seen／wrong），舊進度／舊
   備份冇 tone 當零，備份驗證收 wd: key 同 tone 出處。
   詞本身冇男女版（ฉัน 嗰啲已經剔走），男女聲設定
   唔影響呢項，唔好加禮貌尾入朗讀。
   ================================================================ */
var TONE_LEVELS = [
  { id: "easy", title: "入門", desc: "先教一對・揀意思" },
  { id: "mid", title: "初階", desc: "兩三個聲調・交替揀" },
  { id: "hard", title: "挑戰", desc: "唔教直接考" }
];
var TONE_INFO = {
  mid: { zh: "中調", desc: "平平咁讀" },
  low: { zh: "低調", desc: "低低咁讀" },
  falling: { zh: "降調", desc: "由高跌落嚟" },
  high: { zh: "高調", desc: "高高咁讀" },
  rising: { zh: "升調", desc: "由低升上去" }
};
var TONE_ORDER = ["mid", "low", "falling", "high", "rising"];
/* 唔入池嘅詞（原因見檔頭）：key 係泰文字本身 */
var TONE_EXCLUDE_TH = {
  "ชา": 1, "ฉัน": 1, "เค้า": 1, "ป่ะ": 1, "ปะ": 1, "จะ": 1,
  "จ้ะ": 1, "ล่ะ": 1, "ละ": 1, "นี่": 1, "หนี้": 1, "ตัว": 1,
  "ไลน์": 1, "ไซซ์": 1, "เหรอย": 1, "ไหม้": 1, "หญ้า": 1
};
/* 入門唔出嘅組（拼音 base）：詞義／用法對零基礎太偏，
   初階先出——ก่อน／ก้อน（塊）、คัน／คั้น（榨）、
   สาย／ทราย／ซ้าย（沙）、ทำ／ถ้ำ（洞穴）、
   ที่／ที（一下）、ไวน์／ไหว้／ไว้。 */
var TONE_HARD_BASES = { goon: 1, khan: 1, saai: 1, tham: 1, thii: 1, wai: 1 };
/* 拼音聲調：組合符號 ̀ 低、̂ 降、́ 高、̌ 升，冇符號中調。
   全站拼音聲調符號只用呢四個（validator 把關一致性）。 */
function toneOfRom(rom) {
  var nfd = String(rom || "").normalize("NFD");
  if (nfd.indexOf("̀") >= 0) return "low";
  if (nfd.indexOf("̂") >= 0) return "falling";
  if (nfd.indexOf("́") >= 0) return "high";
  if (nfd.indexOf("̌") >= 0) return "rising";
  return "mid";
}
function toneBaseRom(rom) {
  return String(rom || "").normalize("NFD")
    .replace(/[̀-ͯ]/g, "").normalize("NFC");
}
var tonePool = null;
/* 砌聲調組：[{ base, items: [詞…按聲調次序] }]。
   每個詞加 tone 欄；同一 base＋tone 只留一個代表。 */
function buildTonePool() {
  if (tonePool) return tonePool;
  var byBase = {};
  (gamePool || []).forEach(function (it) {
    if (it.rom.indexOf("-") >= 0 || it.rom.indexOf(" ") >= 0) return;
    if (TONE_EXCLUDE_TH[it.th]) return;
    var base = toneBaseRom(it.rom);
    var tone = toneOfRom(it.rom);
    if (!byBase[base]) byBase[base] = {};
    var cur = byBase[base][tone];
    if (!cur || toneRepScore(it) < toneRepScore(cur)) {
      var copy = {};
      Object.keys(it).forEach(function (k) { copy[k] = it[k]; });
      copy.tone = tone;
      copy.base = base;
      byBase[base][tone] = copy;
    }
  });
  tonePool = Object.keys(byBase).sort().map(function (base) {
    var items = TONE_ORDER.filter(function (t) { return byBase[base][t]; })
      .map(function (t) { return byBase[base][t]; });
    return { base: base, items: items };
  }).filter(function (g) {
    if (g.items.length < 2) return false;
    /* 意思要分得開：核心意思唔可以相同或者一個包住另一個
       （呢個／呢嗰種），唔係揀邊個都講得通 */
    for (var i = 0; i < g.items.length; i++) {
      for (var j = i + 1; j < g.items.length; j++) {
        var a = g.items[i].core, b = g.items[j].core;
        if (a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0) return false;
      }
    }
    return true;
  });
  return tonePool;
}
function toneRepScore(it) {
  /* 細分行先：tone-pairs 組 → 解釋冇數字 → 階段早 → 解釋短 */
  return (it.groupId === "tone-pairs" ? 0 : 1000) +
    (/[0-9]/.test(it.core) ? 500 : 0) +
    (it.stage || 3) * 100 + it.core.length;
}
function toneLevelGroups(level) {
  return buildTonePool().filter(function (g) {
    return level !== "easy" || !TONE_HARD_BASES[g.base];
  });
}
var toneSessionBases = {};
function tonePickGroups(level, count) {
  var groups = toneLevelGroups(level);
  var g = (Store.data().gm || {}).tone || { seen: {}, wrong: {} };
  var mb = Store.data().mb || {};
  var today = Store.mbToday(0);
  function hasWrong(gr) {
    return gr.items.some(function (it) {
      if (g.wrong && g.wrong[it.key]) return true;
      var e = mb[it.key];
      return !!(e && !e.grad && e.due && e.due <= today);
    });
  }
  function hasFresh(gr) {
    return gr.items.some(function (it) { return !(g.seen && g.seen[it.key]); });
  }
  var picked = [], used = {};
  function take(cands, limit) {
    gameShuffle(cands).forEach(function (gr) {
      if (picked.length >= count || (limit && picked.length >= limit)) return;
      if (used[gr.base] || toneSessionBases[gr.base]) return;
      used[gr.base] = 1;
      picked.push(gr);
    });
  }
  /* 錯詞嗰組優先（最多四組），跟住未練過嘅，最後全部；
     挑戰優先三個聲調嘅組（選項多啲、難啲） */
  var wrong = groups.filter(hasWrong);
  take(level === "hard" ? wrong.filter(function (gr) { return gr.items.length >= 3; }).concat(wrong) : wrong,
    Math.min(4, count));
  var fresh = groups.filter(hasFresh);
  if (level === "hard") {
    take(fresh.filter(function (gr) { return gr.items.length >= 3; }));
  }
  take(fresh);
  take(groups);
  if (picked.length < count) {
    toneSessionBases = {};
    take(groups);
  }
  picked.forEach(function (gr) { toneSessionBases[gr.base] = 1; });
  return gameShuffle(picked);
}
var toneState = null;
function toneNewState() {
  return {
    level: "easy", phase: "loading", queue: [], pos: 0, completed: 0,
    current: null, picked: null, result: null, counted: false,
    redoAttempt: false, confirmReset: false, modeFlip: false
  };
}
function renderTonePage() {
  if (!toneState) toneState = toneNewState();
  var st = toneState;
  viewEl().innerHTML = '<h2 class="page">聲調辨音</h2>' +
    '<p class="lead">同一個音，聲調唔同，意思就唔同。入門會先俾你聽熟一對詞，先至考你聽到邊個；' +
    "每輪 10 題，冇計時、唔扣分，入題唔會自動出聲，撳朗讀掣先播。唔識可以撳「顯示答案」" +
    "（當未識，隔幾題會再出），或者重做／換一題。</p>" +
    '<div id="toneBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>';
  loadGamePool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "tone") return;
    buildTonePool();
    if (st.phase === "loading" || !st.queue.length) toneStartRound(st);
    else renderToneSection(st);
  }).catch(function (e) {
    var box = document.getElementById("toneBox");
    if (box && parseHash().tail === "tone") {
      box.innerHTML = '<div class="errbox">聲調辨音載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function toneMakeQuestion(st, group) {
  var target = group.items[Math.floor(Math.random() * group.items.length)];
  var options = group.items.slice();
  if (st.level === "easy" && options.length > 2) {
    /* 入門得兩個選項：目標加隨機另一個聲調 */
    var others = gameShuffle(options.filter(function (it) { return it.key !== target.key; }));
    options = [target, others[0]];
  }
  st.modeFlip = !st.modeFlip;
  var mode = st.level === "easy" ? "meaning" : (st.modeFlip ? "meaning" : "rom");
  return {
    group: group, target: target, mode: mode,
    options: gameShuffle(options),
    teach: options.slice().sort(function (a, b) {
      return TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone);
    })
  };
}
function toneStartRound(st) {
  st.queue = tonePickGroups(st.level, GAME_ROUND_SIZE)
    .map(function (gr) { return toneMakeQuestion(st, gr); });
  st.pos = 0;
  st.completed = 0;
  toneStartQuestion(st);
}
function toneStartQuestion(st) {
  st.current = st.queue[st.pos] || null;
  st.picked = null;
  st.result = null;
  st.counted = false;
  st.redoAttempt = false;
  if (!st.current) { st.phase = "done"; renderToneSection(st); return; }
  /* 入門／初階先教後考，挑戰直接考；兩邊都唔自動播音 */
  st.phase = st.level === "hard" ? "quiz" : "teach";
  renderToneSection(st);
}
function toneProgressHtml(st) {
  var g = (Store.data().gm || {}).tone || { done: 0, correct: 0, seen: {}, wrong: {} };
  var inRound = Math.min(st.completed, GAME_ROUND_SIZE);
  var roundDone = st.phase === "done";
  var pct = Math.round(inRound / GAME_ROUND_SIZE * 100);
  var wrongN = Object.keys(g.wrong || {}).length;
  var levelChips = TONE_LEVELS.map(function (lv) {
    var n = gamePool ? toneLevelGroups(lv.id).length : 0;
    return '<button class="chip ex-chip' + (st.level === lv.id ? " on" : "") +
      '" data-tone-level="' + lv.id + '" aria-pressed="' + (st.level === lv.id) + '">' +
      esc(lv.title) + ' <span class="ex-chip-desc">' + esc(lv.desc) + "</span>" +
      (n ? ' <span class="ex-chip-n">' + n + " 組</span>" : "") + "</button>";
  }).join("");
  return '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">練習 <b>' + inRound + " / " + GAME_ROUND_SIZE + "</b> 題</span>" +
    '<span class="exround-sub">' +
    (roundDone ? "★ 完成一輪！"
      : inRound ? "仲差 " + (GAME_ROUND_SIZE - inRound) + " 題完成一輪"
      : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-tone-reset", "data-tone-reset-cancel", "聲調辨音") + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    GAME_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 題・答啱 " + g.correct + " 題" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") +
    (wrongN ? "・有 " + wrongN + " 個錯詞等溫" : "") + "</div></div>" +
    '<div class="ex-levels game-levels">' + levelChips + "</div></div>";
}
/* 教學卡：拼音＋聲調名＋中文＋朗讀＋收藏。朗讀掣用
   data-tone-speak，撳先播嗰個詞原文一次。 */
function toneTeachCardHtml(item) {
  var info = TONE_INFO[item.tone];
  return '<article class="card gcard game-teach">' +
    '<div class="xs dim" style="font-weight:700">' + esc(info.zh) + "・" + esc(info.desc) + "</div>" +
    '<div class="zh game-zh">' + esc(item.zh) + "</div>" +
    thHtml(item.th) +
    '<div class="romline rom">' + esc(item.rom) + "</div>" +
    '<div class="spkrow"><button class="spk speak" data-tone-speak="' + esc(item.key) + '">' + ICON_SPK + "聽讀音</button>" +
    '<button class="spk slow" data-tone-speak-slow="' + esc(item.key) + '">' + ICON_SLOW + "慢速</button>" +
    favBtn(item.kind, item.key) + "</div></article>";
}
function renderToneSection(st) {
  var box = document.getElementById("toneBox");
  if (!box) return;
  var html = toneProgressHtml(st);
  if (st.phase === "done") {
    var g = (Store.data().gm || {}).tone || { wrong: {} };
    var wrongN = Object.keys(g.wrong || {}).length;
    html += '<div class="card flat game-done"><div class="zh">完成一輪 10 題！</div>' +
      '<p class="note">' + (wrongN
        ? "仲有 " + wrongN + " 個錯詞未溫返，下一輪會優先再出俾你練。"
        : "錯詞清晒，好勁。再嚟一輪抽新嘅聲調對啦。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-tone-again>再嚟一輪</button></div></div>';
  } else if (st.phase === "teach") {
    var q = st.current;
    html += '<article class="card gcard"><div class="xs dim" style="font-weight:700">第 ' +
      (st.completed + 1) + " 題・先聽下呢" + (q.teach.length > 2 ? "幾個" : "兩個") + "音有咩唔同</div>" +
      '<div class="zh" style="margin:4px 0 8px">撳每個詞嘅「聽讀音」，留意音高點變；聽熟先開始作答</div>' +
      q.teach.map(toneTeachCardHtml).join("") +
      '<div class="spkrow"><button class="spk speak" data-tone-start>開始作答</button>' +
      '<button class="spk regen" data-tone-skip>↻ 換一題</button></div></article>';
  } else {
    html += toneQuizHtml(st);
  }
  box.innerHTML = html;
}
function toneQuizHtml(st) {
  var q = st.current, item = q.target;
  var head = q.mode === "meaning"
    ? "撳「聽讀音」，再揀返啱嘅中文意思"
    : "撳「聽讀音」，再揀返啱嘅羅馬拼音（留意聲調符號）";
  var body = q.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (st.result) {
      if (o.key === item.key) cls += " right";
      else if (st.picked === o.key) cls += " wrong";
    }
    /* 作答前：揀意思淨係中文（中文係答案），揀拼音淨係
       拼音唔帶中文解釋；兩邊都唔出泰文字俾人靠睇字估 */
    var label = q.mode === "meaning"
      ? '<span class="zh">' + esc(gameLabel(o)) + "</span>"
      : '<span class="romline rom">' + esc(o.rom) + "</span>";
    return '<button class="' + cls + '" data-tone-opt="' + esc(o.key) + '"' +
      (st.result ? " disabled" : "") + ">" + label + "</button>";
  }).join("");
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var info = TONE_INFO[item.tone];
    var msg = st.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢個詞當未識，隔幾題會再出俾你溫。"
      : right
        ? (st.redoAttempt ? "重做答啱！成績照第一次作答計，唔會重複計分。" : "啱晒！")
        : "未啱，睇下正解，呢個詞隔幾題會再出俾你溫。";
    var contrast = q.teach.filter(function (o) { return o.key !== item.key; })
      .map(function (o) {
        return o.rom + " " + TONE_INFO[o.tone].zh + "＝" + gameLabel(o);
      }).join("；");
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" +
      '<p class="note">你聽到嘅係 ' + esc(item.rom) + " " + esc(info.zh) +
      "（" + esc(info.desc) + "）＝" + esc(gameLabel(item)) +
      (contrast ? "；唔好同 " + esc(contrast) + " 撈亂。" : "。") + "</p>" +
      toneTeachCardHtml(item) +
      q.teach.filter(function (o) { return o.key !== item.key; })
        .map(toneTeachCardHtml).join("");
  }
  return '<article class="card gcard"><div class="xs dim" style="font-weight:700">第 ' +
    (st.completed + 1) + " 題・" + (q.mode === "meaning" ? "揀意思" : "揀拼音") + "</div>" +
    '<div class="zh" style="margin:4px 0 8px">' + esc(head) + "</div>" +
    '<div class="spkrow" style="margin:0 0 10px">' +
    '<button class="spk speak game-listen" data-tone-speak="' + esc(item.key) + '">' + ICON_SPK + "聽讀音</button>" +
    '<button class="spk slow" data-tone-speak-slow="' + esc(item.key) + '">' + ICON_SLOW + "慢速</button></div>" +
    body + resultHtml +
    '<div class="spkrow">' +
    (st.result
      ? '<button class="spk speak" data-tone-next>' + (st.completed >= GAME_ROUND_SIZE ? "睇成績" : "下一題") + "</button>" +
        '<button class="spk plain" data-tone-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-tone-reveal>顯示答案</button>' +
        '<button class="spk plain" data-tone-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-tone-skip>↻ 換一題</button>') +
    "</div></article>";
}
function toneRequeueWrong(st) {
  var insertAt = st.pos + 4;
  if (insertAt < GAME_ROUND_SIZE) {
    st.queue.splice(insertAt, 0, st.current);
    if (st.queue.length > GAME_ROUND_SIZE) st.queue.pop();
  }
}
function toneAnswer(st, right) {
  if (st.counted) {
    st.result = right ? "right" : "wrong";
    renderToneSection(st);
    return;
  }
  st.counted = true;
  st.result = right ? "right" : "wrong";
  st.completed += 1;
  var saved = Store.recordGame("tone", st.current.target.key, right);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  if (!right) toneRequeueWrong(st);
  if (st.completed >= GAME_ROUND_SIZE) {
    toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
  }
  renderToneSection(st);
}
function toneReveal(st) {
  if (!st.current || st.result) return;
  if (st.counted) { st.result = "revealed"; renderToneSection(st); return; }
  st.counted = true;
  st.result = "revealed";
  st.picked = null;
  st.completed += 1;
  var saved = Store.recordGame("tone", st.current.target.key, false);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  toneRequeueWrong(st);
  if (st.completed >= GAME_ROUND_SIZE) {
    toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
  }
  renderToneSection(st);
}
function toneRedo(st) {
  if (!st.current) return;
  st.picked = null;
  st.result = null;
  st.redoAttempt = !!st.counted;
  st.current.options = gameShuffle(st.current.options);
  st.phase = "quiz";
  /* 重做唔自動播音，等用戶撳「聽讀音」先播 */
  renderToneSection(st);
}
function toneNext(st) {
  if (st.completed >= GAME_ROUND_SIZE) {
    st.phase = "done";
    renderToneSection(st);
    return;
  }
  st.pos += 1;
  toneStartQuestion(st);
}
function toneSkip(st) {
  if (st.counted) { toneNext(st); return; }
  var fresh = tonePickGroups(st.level, 1)[0];
  if (fresh) st.queue[st.pos] = toneMakeQuestion(st, fresh);
  toneStartQuestion(st);
  toast({ type: "info", title: "換咗一題", detail: "唔計分，照常練習就得。" });
}
function toneClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "tone") return;
  var st = toneState;
  if (!st) return;
  var speakBtn = ev.target.closest("[data-tone-speak]");
  var slowBtn = ev.target.closest("[data-tone-speak-slow]");
  if (speakBtn || slowBtn) {
    var btn = speakBtn || slowBtn;
    var key = btn.getAttribute(speakBtn ? "data-tone-speak" : "data-tone-speak-slow");
    gameSpeak(gameFindItem(key), !!slowBtn, btn);
    return;
  }
  var levelBtn = ev.target.closest("[data-tone-level]");
  if (levelBtn) {
    st.confirmReset = false;
    st.level = levelBtn.getAttribute("data-tone-level");
    if (gamePool) { buildTonePool(); toneStartRound(st); }
    return;
  }
  if (ev.target.closest("[data-tone-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "聲調辨音進度冇郁。" });
    renderToneSection(st);
    if (!ev.detail) { var rb = document.querySelector("[data-tone-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-tone-reset]")) {
    var g0 = (Store.data().gm || {}).tone || { done: 0, seen: {}, wrong: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有聲調辨音進度", detail: "唔使重置，照常練習就得。" });
      renderToneSection(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清聲調辨音進度（已做／答啱／錯詞記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderToneSection(st);
      if (!ev.detail) { var cb = document.querySelector("[data-tone-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame("tone");
    toneSessionBases = {};
    toast(savedReset
      ? { type: "error", title: "聲調辨音進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    if (gamePool) toneStartRound(st);
    return;
  }
  if (ev.target.closest("[data-tone-again]")) { toneStartRound(st); return; }
  if (ev.target.closest("[data-tone-start]")) { st.phase = "quiz"; renderToneSection(st); return; }
  if (ev.target.closest("[data-tone-reveal]")) { toneReveal(st); return; }
  if (ev.target.closest("[data-tone-redo]")) { toneRedo(st); return; }
  if (ev.target.closest("[data-tone-skip]")) { toneSkip(st); return; }
  if (ev.target.closest("[data-tone-next]")) { toneNext(st); return; }
  var opt = ev.target.closest("[data-tone-opt]");
  if (opt && !st.result && st.phase === "quiz") {
    st.picked = opt.getAttribute("data-tone-opt");
    toneAnswer(st, st.picked === st.current.target.key);
  }
}
viewEl().addEventListener("click", toneClick);
/* 維護／自動測試用細介面：俾 probe 驗題池係咪真 minimal
   pair，正常使用唔使掂（同 ThaiTTS／ThaiProgressBackup 同類） */
window.ThaiToneGame = {
  pool: function () { return buildTonePool(); },
  toneOfRom: toneOfRom, baseRom: toneBaseRom
};
