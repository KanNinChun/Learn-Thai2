/* ================================================================
   assets/js/practice-fill-price.js — 填空功能詞（#/practice/fill）＋數字價錢（#/practice/price）。
   兩隻遊戲共用 qg 引擎（出題／作答／顯示答案／重做／換一題／進度條）。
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
   填空功能詞＋數字價錢（2026-12-28 加，效益優先下一項）
   兩隻遊戲共用一個細引擎（出題／作答／顯示答案／重做／
   換一題／重置／進度條流程同其他遊戲一致），各自一頁：
   #/practice/fill、#/practice/price。共同規矩（用戶定死）：
   - 作答前唔俾答案，泰文／拼音選項一律唔帶中文解釋
     （2026-12-28 用戶截圖捉到情景對話選項 show 中文，
     係重犯）；中文淨係喺中文本身係答案選項嗰陣先出
     （數字價錢聽音揀金額），解釋答完正解卡先出。
   - 入題／換題／重做／換難度一律唔自動播音，撳播放掣先出聲。
   - 每輪 10 題，入門 3 選項、挑戰 4 選項；顯示答案當未識
     入錯題本；重做唔重複計分；換一題唔計分；答錯隔三題再出。
   - 成績存 gm.fill／gm.price，答錯入錯題本（出處 fill／price），
     到期喺今日溫習再出，排程同其他練習一樣。
   ================================================================ */

/* ---------- 填空功能詞 ----------
   題目動態抽造句題池（全站句子／例句，唔 hardcode）：句入面
   有功能詞拆解卡先入池，嗰張卡挖空，俾中文句＋挖空拼音，
   揀返啱嘅功能詞拼音。場景邏輯係成敗關鍵：中文要釘死意思
   （已經…咗 → แล้ว、仲未 → ยัง、啱啱 → เพิ่ง），干擾項
   意思唔可以同時啱中文——入池三重把關：
   1. 目標詞喺中文有標記（mark）而且拆解卡解釋對得返（gloss）；
   2. 干擾項嘅中文標記唔可以喺題目中文出現（出現咗即係
      嗰個意思都講得通，唔用）；
   3. 語義鄰居唔做干擾項（เลย／จัง 都係加強、นะ／หน่อย
      都係軟化、แล้ว／จะ 時間相連、ด้วย／อีก 都係「仲要」、
      ยัง／อยู่ 都係進行中），句入面有鄰居詞亦唔出題。
   固定講法唔出（แล้วเจอกัน 遲啲見、อยู่แล้ว 一定）。
   key 係出處句子穩定 id（同造句／錯題本同一套），內容
   加刪調位都對得返；同一句唔同功能詞係唔同題，但錯題本
   同一句只記一條（溫返成句就得）。 */
var FILL_WORDS = [
  { th: "แล้ว", rom: "láew", zh: "咗／已經", cls: "post", mark: /咗|已經/, gloss: /咗|已經/ },
  { th: "ยัง", rom: "yang", zh: "未／仲", cls: "pre", mark: /未|仲/, gloss: /未|仲/ },
  { th: "เพิ่ง", rom: "phôeng", zh: "啱啱", cls: "pre", mark: /啱啱/, gloss: /啱啱/ },
  { th: "จะ", rom: "jà", zh: "會／就嚟", cls: "pre", mark: /會|就嚟|就快|將/, gloss: /會|就嚟|將/ },
  { th: "ก่อน", rom: "gòon", zh: "先", cls: "post", mark: /先/, gloss: /先|之前/ },
  { th: "เลย", rom: "loei", zh: "真係／完全", cls: "final", mark: /真係|完全/, gloss: /真係|完全|加強/ },
  { th: "จัง", rom: "jang", zh: "好／真係", cls: "final", mark: /真係|好[^，。？！]{0,6}呀/, gloss: /好|真係/ },
  { th: "เหรอ", rom: "rǒe", zh: "真嘅？／係咩？", cls: "final", mark: /係咩|真㗎|真嘅/, gloss: /係咩|真/ },
  { th: "นะ", rom: "ná", zh: "啦／呀（軟化句尾）", cls: "final", mark: /啦|呀/, gloss: /啦|呀|軟化|親切/ },
  { th: "หน่อย", rom: "nòi", zh: "一下／少少", cls: "post", mark: /一下|少少/, gloss: /一下|少少/ },
  { th: "ด้วย", rom: "dûai", zh: "都／一齊", cls: "post", mark: /都|一齊|埋/, gloss: /都|一齊|埋/ },
  { th: "อีก", rom: "ìik", zh: "再／又", cls: "post", mark: /再|又|添/, gloss: /再|又/ },
  { th: "อยู่", rom: "yùu", zh: "緊／喺", cls: "post", mark: /緊|喺/, gloss: /緊|喺/ }
];
var FILL_NEIGHBOURS = {
  "เลย": ["จัง"], "จัง": ["เลย"], "นะ": ["หน่อย"], "หน่อย": ["นะ"],
  "แล้ว": ["จะ"], "จะ": ["แล้ว"], "ด้วย": ["อีก"], "อีก": ["ด้วย"],
  "ยัง": ["อยู่"], "อยู่": ["ยัง"]
};
/* 入門先練意思最分明嗰批（時間狀態＋請求），加強／軟化
   語氣詞（เลย／จัง／เหรอ／นะ）挑戰先出。 */
var FILL_EASY_WORDS = { "แล้ว": 1, "ยัง": 1, "เพิ่ง": 1, "จะ": 1, "ก่อน": 1, "หน่อย": 1, "ด้วย": 1, "อีก": 1, "อยู่": 1 };
var fillPool = null;
var fillPoolPromise = null;
var fillUsage = {};
function fillWordOf(th) {
  return FILL_WORDS.filter(function (w) { return w.th === th; })[0] || null;
}
/* 干擾項候選（未洗牌）：同位置類別優先，其他類別補位；
   鄰居、中文標記出現咗、句入面已經有嘅詞，一律唔用。
   返唔夠 n 個就代表呢題唔可以喺呢個難度出（入池嗰陣擋走）。 */
function fillDistractorCands(item) {
  var zh = item.ex.promptZh + (item.ex.promptZhM || "");
  var inSent = {};
  item.ex.tiles.forEach(function (t) { inSent[t.th] = 1; });
  var neigh = FILL_NEIGHBOURS[item.fw.th] || [];
  var ok = FILL_WORDS.filter(function (w) {
    return w.th !== item.fw.th && neigh.indexOf(w.th) < 0 &&
      !inSent[w.th] && !w.mark.test(zh);
  });
  return gameShuffle(ok.filter(function (w) { return w.cls === item.fw.cls; }))
    .concat(gameShuffle(ok.filter(function (w) { return w.cls !== item.fw.cls; })));
}
function loadFillPool() {
  if (fillPool) return Promise.resolve(fillPool);
  if (fillPoolPromise) return fillPoolPromise;
  fillPoolPromise = Promise.all([loadExercisePool(), loadGrammar()]).then(function (arr) {
    var pool = arr[0], gram = arr[1];
    ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
      g.items.forEach(function (w) { fillUsage[w.th] = w.usage_zh || ""; });
    });
    var items = [], seen = {};
    pool.forEach(function (ex) {
      if (!ex.tiles || ex.tiles.length < 3 || ex.tiles.length > 8) return;
      ex.tiles.forEach(function (tile, idx) {
        var fw = fillWordOf(tile.th);
        if (!fw) return;
        /* 同一句同一功能詞出現兩次，挖邊個都含糊，唔出 */
        if (ex.tiles.filter(function (t) { return t.th === fw.th; }).length > 1) return;
        /* 鄰居詞喺句入面，意思會撈亂，唔出 */
        var neigh = FILL_NEIGHBOURS[fw.th] || [];
        if (ex.tiles.some(function (t) { return neigh.indexOf(t.th) >= 0; })) return;
        var zh = ex.promptZh + (ex.promptZhM || "");
        if (!fw.mark.test(zh) || !fw.gloss.test(tile.zh || "")) return;
        /* 固定講法／標記唔可靠嗰啲逐個擋 */
        if (fw.th === "แล้ว" && (/然後/.test(tile.zh || "") || /就快/.test(zh))) return;
        if (fw.th === "อยู่" && /一定|梗/.test(tile.zh || "")) return;
        if (fw.th === "ก่อน" && /首先|先生/.test(zh)) return;
        if (fw.th === "เหรอ" && !/[？?]/.test(zh)) return;
        if (fw.th === "นะ" && !/(啦|呀)[。！？?]?$/.test(ex.promptZh)) return;
        var key = ex.progressKey + "|" + fw.th;
        if (seen[key]) return;
        seen[key] = 1;
        var item = { key: ex.progressKey, ex: ex, fw: fw, blankIdx: idx };
        /* 挑戰要 3 個干擾項，唔夠就成題唔入池，唔好出到
           嗰陣先發現選項唔夠或者要夾硬用唔啱嘅干擾項 */
        if (fillDistractorCands(item).length < 3) return;
        items.push(item);
      });
    });
    fillPool = items;
    return fillPool;
  }).catch(function (e) { fillPoolPromise = null; throw e; });
  return fillPoolPromise;
}
function fillLevelPool(level) {
  return (fillPool || []).filter(function (it) {
    if (level !== "easy") return true;
    return !!FILL_EASY_WORDS[it.fw.th] && it.ex.tiles.length <= 5;
  });
}

/* ---------- 數字價錢 ----------
   價錢係生成題：金額按泰文數字規則砌泰文＋拼音
   （สิบ／ยี่สิบ／เอ็ด／ร้อย／พัน／หมื่น／แสน／ล้าน＋บาท），
   唔係逐位讀（逐位係電話號碼先用），朗讀 pass 完整
   價錢泰文原文一次。key 係 pr:<金額>——金額本身就係
   身份，唔靠位置／文字，錯題本／備份／今日溫習用返
   同一 key 就砌得返同一題，內容點改都唔會對錯。
   兩種題交替：聽讀音揀金額（中文選項，中文就係答案）、
   睇金額揀拼音（選項淨拼音，唔帶中文解釋）。 */
var PRICE_DIGITS = [
  { th: "ศูนย์", rom: "sǔun" }, { th: "หนึ่ง", rom: "nùeng" },
  { th: "สอง", rom: "sǒong" }, { th: "สาม", rom: "sǎam" },
  { th: "สี่", rom: "sìi" }, { th: "ห้า", rom: "hâa" },
  { th: "หก", rom: "hòk" }, { th: "เจ็ด", rom: "jèt" },
  { th: "แปด", rom: "bpàaet" }, { th: "เก้า", rom: "gâao" }
];
var PRICE_PLACES = [
  { v: 1000000, th: "ล้าน", rom: "láan" }, { v: 100000, th: "แสน", rom: "sǎaen" },
  { v: 10000, th: "หมื่น", rom: "mùuen" }, { v: 1000, th: "พัน", rom: "phan" },
  { v: 100, th: "ร้อย", rom: "róoi" }
];
/* 金額 → 泰文＋拼音（連 บาท／bàat）。
   規則：20 係ยี่สิบ唔係สองสิบ；個位 1 喺十位以上
   後面係เอ็ด唔係หนึ่ง（11 สิบเอ็ด、21 ยี่สิบเอ็ด、
   101 หนึ่งร้อยเอ็ด）；10 淨係สิบ唔加หนึ่ง。 */
function thaiPrice(value) {
  var n = Math.floor(+value) || 0;
  var thParts = [], romParts = [];
  if (n === 0) { thParts.push(PRICE_DIGITS[0].th); romParts.push(PRICE_DIGITS[0].rom); }
  var rest = n;
  PRICE_PLACES.forEach(function (p) {
    var d = Math.floor(rest / p.v);
    if (d > 0) {
      thParts.push(PRICE_DIGITS[d].th + p.th);
      romParts.push(PRICE_DIGITS[d].rom + "-" + p.rom);
      rest -= d * p.v;
    }
  });
  var tens = Math.floor(rest / 10), unit = rest % 10;
  if (tens === 1) { thParts.push("สิบ"); romParts.push("sìp"); }
  else if (tens === 2) { thParts.push("ยี่สิบ"); romParts.push("yîi-sìp"); }
  else if (tens > 2) {
    thParts.push(PRICE_DIGITS[tens].th + "สิบ");
    romParts.push(PRICE_DIGITS[tens].rom + "-sìp");
  }
  if (unit > 0) {
    if (unit === 1 && n > 10) { thParts.push("เอ็ด"); romParts.push("èt"); }
    else { thParts.push(PRICE_DIGITS[unit].th); romParts.push(PRICE_DIGITS[unit].rom); }
  }
  return {
    value: n, key: "pr:" + n,
    th: thParts.join("") + "บาท",
    rom: romParts.join("-") + " bàat",
    zh: n + " 泰銖"
  };
}
function priceValues(level) {
  var vals = [], v;
  if (level === "easy") {
    for (v = 5; v <= 100; v += 5) vals.push(v);
    [1, 2, 3, 4, 6, 7, 8, 9, 11, 21].forEach(function (x) { vals.push(x); });
    return vals;
  }
  for (v = 105; v <= 995; v += 5) vals.push(v);
  for (v = 1000; v <= 9900; v += 100) vals.push(v);
  [101, 111, 121, 201, 1001, 1010, 1100, 1111, 2021, 9999,
   10000, 12000, 15000, 20000, 25000, 50000].forEach(function (x) { vals.push(x); });
  return vals;
}
/* 干擾金額：近價優先（±5／±10／±50／±100、十位個位
   調轉），唔可以同正解撞、唔可以 ≤0。 */
function priceDistractors(value, n) {
  var cands = [];
  [5, -5, 10, -10, 20, -20, 50, -50, 100, -100, 1, -1, 500, -500, 1000, -1000]
    .forEach(function (d) { cands.push(value + d); });
  var tens = Math.floor(value / 10) % 10, unit = value % 10;
  if (tens && unit && tens !== unit) cands.push(value - tens * 10 - unit + unit * 10 + tens);
  var picked = [], used = {};
  used[value] = 1;
  gameShuffle(cands).forEach(function (v) {
    if (picked.length >= n || v <= 0 || used[v]) return;
    used[v] = 1;
    picked.push(v);
  });
  var step = 5;
  while (picked.length < n) {
    var extra = value + step * 7;
    if (!used[extra]) { used[extra] = 1; picked.push(extra); }
    step += 5;
  }
  return picked;
}

/* ---------- 共用引擎 ---------- */
var QG_DEFS = {
  fill: {
    title: "填空功能詞",
    desc: "睇中文，將功能詞填返入句",
    lead: "睇中文句，拼音入面有個空，揀返啱嘅功能詞拼音填入去。選項淨係拼音，唔俾中文解釋；答完先出正解同講解。",
    levels: [
      { id: "easy", title: "入門", desc: "短句・3 選項" },
      { id: "hard", title: "挑戰", desc: "全部・4 選項" }
    ],
    load: loadFillPool,
    poolCount: function (level) { return fillLevelPool(level).length; },
    pickRound: function (st, count) {
      /* 題池อยู่／นะ佔多數，逐詞封頂先抽，唔好成輪都係同一個詞 */
      var byWord = {}, balanced = [];
      gameShuffle(fillLevelPool(st.level)).forEach(function (it) {
        byWord[it.fw.th] = (byWord[it.fw.th] || 0) + 1;
        if (byWord[it.fw.th] <= 40) balanced.push(it);
      });
      return qgPickRound("fill", balanced, count);
    },
    makeOptions: function (st) {
      var n = st.level === "easy" ? 2 : 3;
      var opts = [{ id: st.current.fw.th, right: true, rom: st.current.fw.rom }];
      fillDistractorCands(st.current).slice(0, 6).forEach(function (w) {
        if (opts.length <= n) opts.push({ id: w.th, right: false, rom: w.rom });
      });
      return gameShuffle(opts.slice(0, n + 1));
    },
    optionLabel: function (o) { return '<span class="romline rom">' + esc(o.rom) + "</span>"; },
    questionHtml: function (st) {
      var it = st.current, ex = it.ex;
      var blankRom = ex.tiles.map(function (t, i) {
        if (i === it.blankIdx) return "＿＿＿＿";
        return Prefs.gender === "m" && t.rom_m ? t.rom_m : t.rom;
      }).join(" ");
      return '<div class="xs dim" style="font-weight:700">' + esc(ex.sourceLabel) +
        "・第 " + (st.completed + 1) + " 題</div>" +
        '<div class="zh" style="margin:4px 0 8px">' + gText("", ex.promptZh, ex.promptZhM) + "</div>" +
        '<p class="note" style="margin:0 0 4px">邊個功能詞填入空位先啱中文意思？</p>' +
        '<div class="romline rom" style="margin:0 0 10px">' + esc(blankRom) + "</div>";
    },
    teachHtml: function (st) {
      var it = st.current, ex = it.ex, a = ex.answer;
      return '<article class="card gcard game-teach">' +
        '<div class="xs dim" style="font-weight:700">' + esc(it.fw.rom) + "＝" + esc(it.fw.zh) + "</div>" +
        gThHtml(a) + gRomHtml(a) +
        '<div class="small">' + gText("", a.zh, a.zh_m) + "</div>" +
        (fillUsage[it.fw.th] ? '<p class="note">' + esc(fillUsage[it.fw.th]) + "</p>" : "") +
        '<div class="spkrow">' + spkBtn(phraseTh(a), false, "聽全句", gPair(a)) +
        spkBtn(phraseTh(a), true, null, gPair(a)) + favBtn(ex.favKind, ex.favKey) + "</div>" +
        '<div style="margin-top:6px">' + wordsHtml(ex.tiles, "逐詞拆解", true) + "</div></article>";
    }
  },
  price: {
    title: "數字價錢",
    desc: "聽價錢揀金額，睇金額揀拼音",
    lead: "兩種題交替：撳「聽讀音」聽價錢揀金額，或者睇金額揀拼音。入題唔會自動出聲；拼音選項唔帶中文解釋，答完先出正解。",
    levels: [
      { id: "easy", title: "入門", desc: "100 銖內・3 選項" },
      { id: "hard", title: "挑戰", desc: "大金額・4 選項" }
    ],
    load: function () { return Promise.resolve(null); },
    poolCount: function (level) { return priceValues(level).length; },
    pickRound: function (st, count) {
      var items = priceValues(st.level).map(function (v) {
        return { key: "pr:" + v, value: v };
      });
      return qgPickRound("price", items, count).map(function (it, i) {
        it.mode = i % 2 === 0 ? "listen" : "rom";
        return it;
      });
    },
    makeOptions: function (st) {
      var n = st.level === "easy" ? 2 : 3;
      var vals = [st.current.value].concat(priceDistractors(st.current.value, n));
      return gameShuffle(vals.map(function (v) {
        return { id: "pr:" + v, right: v === st.current.value, value: v };
      }));
    },
    optionLabel: function (o, st) {
      if (st.current.mode === "listen") return '<span class="zh">' + o.value + " 泰銖</span>";
      return '<span class="romline rom">' + esc(thaiPrice(o.value).rom) + "</span>";
    },
    questionHtml: function (st) {
      var p = thaiPrice(st.current.value);
      if (st.current.mode === "listen") {
        return '<div class="xs dim" style="font-weight:700">數字價錢・第 ' + (st.completed + 1) + " 題</div>" +
          '<div class="zh" style="margin:4px 0 8px">撳「聽讀音」，再揀返啱嘅金額</div>' +
          '<div class="spkrow" style="margin:0 0 10px">' +
          spkBtn(p.th, false, "聽讀音") + spkBtn(p.th, true) + "</div>";
      }
      return '<div class="xs dim" style="font-weight:700">數字價錢・第 ' + (st.completed + 1) + " 題</div>" +
        '<div class="zh" style="margin:4px 0 8px">' + p.zh + "，拼音係邊個？</div>";
    },
    teachHtml: function (st) {
      var p = thaiPrice(st.current.value);
      return '<article class="card gcard game-teach">' +
        '<div class="zh game-zh">' + esc(p.zh) + "</div>" +
        thHtml(p.th) +
        '<div class="romline rom">' + esc(p.rom) + "</div>" +
        '<div class="spkrow">' + spkBtn(p.th, false, "聽讀音") + spkBtn(p.th, true) + "</div></article>";
    }
  }
};
var qgState = {};
var qgSessionKeys = {};
function qgNewState(gameId) {
  return {
    gameId: gameId, level: "easy", phase: "loading", queue: [], pos: 0,
    completed: 0, current: null, options: [], picked: null, result: null,
    counted: false, redoAttempt: false, confirmReset: false
  };
}
/* 抽一輪：錯題優先（最多四題，包錯題本到期嗰啲），跟住
   未練過，最後先練過；同一開頁抽過盡量避開。 */
function qgPickRound(gameId, pool, count) {
  var g = (Store.data().gm || {})[gameId] || { seen: {}, wrong: {} };
  var mb = Store.data().mb || {};
  var today = Store.mbToday(0);
  var used = {}, picked = [];
  function take(cands, limit) {
    gameShuffle(cands).forEach(function (it) {
      if (picked.length >= count || (limit && picked.length >= limit)) return;
      if (used[it.key]) return;
      used[it.key] = 1;
      picked.push(it);
    });
  }
  take(pool.filter(function (it) {
    if (g.wrong && g.wrong[it.key]) return true;
    var e = mb[it.key];
    return !!(e && !e.grad && e.due && e.due <= today);
  }), Math.min(4, count));
  take(pool.filter(function (it) {
    return !(g.seen && g.seen[it.key]) && !qgSessionKeys[gameId + ":" + it.key];
  }));
  take(pool.filter(function (it) { return !qgSessionKeys[gameId + ":" + it.key]; }));
  if (picked.length < count) {
    Object.keys(qgSessionKeys).forEach(function (k) {
      if (k.indexOf(gameId + ":") === 0) delete qgSessionKeys[k];
    });
    take(pool);
  }
  picked.forEach(function (it) { qgSessionKeys[gameId + ":" + it.key] = 1; });
  return gameShuffle(picked);
}
function renderQgPage(gameId) {
  var def = QG_DEFS[gameId];
  if (!qgState[gameId]) qgState[gameId] = qgNewState(gameId);
  var st = qgState[gameId];
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">' + esc(def.title) + "</h2>" +
    '<p class="lead">' + esc(def.lead) +
    "每輪 10 題，冇計時、唔扣分；唔識可以撳「顯示答案」（當未識，隔幾題會再出），或者重做／換一題。</p>" +
    '<div id="qgBox"><div class="skel"></div><p class="dim small" style="text-align:center">抽緊題目…</p></div>';
  def.load().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== gameId) return;
    if (st.phase === "loading" || !st.queue.length) qgStartRound(st);
    else qgRender(st);
  }).catch(function (e) {
    var box = document.getElementById("qgBox");
    if (box && parseHash().tail === gameId) {
      box.innerHTML = '<div class="errbox">' + esc(def.title) + '載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function qgStartRound(st) {
  st.queue = QG_DEFS[st.gameId].pickRound(st, GAME_ROUND_SIZE);
  st.pos = 0;
  st.completed = 0;
  qgStartQuestion(st);
}
function qgStartQuestion(st) {
  st.current = st.queue[st.pos] || null;
  st.picked = null;
  st.result = null;
  st.counted = false;
  st.redoAttempt = false;
  if (!st.current) { st.phase = "done"; qgRender(st); return; }
  st.options = QG_DEFS[st.gameId].makeOptions(st);
  st.phase = "quiz";
  /* 入題唔自動播音，等用戶撳播放掣先播 */
  qgRender(st);
}
function qgProgressHtml(st) {
  var def = QG_DEFS[st.gameId];
  var g = (Store.data().gm || {})[st.gameId] || { done: 0, correct: 0, wrong: {} };
  var inRound = Math.min(st.completed, GAME_ROUND_SIZE);
  var roundDone = st.phase === "done";
  var pct = Math.round(inRound / GAME_ROUND_SIZE * 100);
  var wrongN = Object.keys(g.wrong || {}).length;
  var levels = def.levels.map(function (lv) {
    var n = def.poolCount(lv.id);
    return '<button class="chip ex-chip' + (st.level === lv.id ? " on" : "") +
      '" data-qg-level="' + lv.id + '" aria-pressed="' + (st.level === lv.id) + '">' +
      esc(lv.title) + ' <span class="ex-chip-desc">' + esc(lv.desc) + "</span>" +
      (n ? ' <span class="ex-chip-n">' + n + "</span>" : "") + "</button>";
  }).join("");
  return '<div class="ex-panel"><div class="exprogress">' +
    '<div class="exprogress-row"><div class="exprogress-text" role="status">' +
    '<span class="exround">練習 <b>' + inRound + " / " + GAME_ROUND_SIZE + "</b> 題</span>" +
    '<span class="exround-sub">' +
    (roundDone ? "★ 完成一輪！"
      : inRound ? "仲差 " + (GAME_ROUND_SIZE - inRound) + " 題完成一輪"
      : "做一題升一格") +
    "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-qg-reset", "data-qg-reset-cancel", def.title) + "</div>" +
    '<div class="exbar' + (roundDone ? " full" : "") + '" role="progressbar" aria-label="本輪練習進度" aria-valuemin="0" aria-valuemax="' +
    GAME_ROUND_SIZE + '" aria-valuenow="' + inRound + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 題・答啱 " + g.correct + " 題" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") +
    (wrongN ? "・有 " + wrongN + " 題錯題等溫" : "") + "</div></div>" +
    '<div class="ex-levels game-levels">' + levels + "</div></div>";
}
function qgRender(st) {
  var box = document.getElementById("qgBox");
  if (!box) return;
  var def = QG_DEFS[st.gameId];
  var html = qgProgressHtml(st);
  if (st.phase === "done") {
    var g = (Store.data().gm || {})[st.gameId] || { wrong: {} };
    var wrongN = Object.keys(g.wrong || {}).length;
    html += '<div class="card flat game-done"><div class="zh">完成一輪 10 題！</div>' +
      '<p class="note">' + (wrongN
        ? "仲有 " + wrongN + " 題錯題未溫返，下一輪會優先再出俾你練。"
        : "錯題清晒，好勁。再嚟一輪啦。") + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-qg-again>再嚟一輪</button></div></div>';
    box.innerHTML = html;
    return;
  }
  var opts = st.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (st.result) {
      if (o.right) cls += " right";
      else if (st.picked === o.id) cls += " wrong";
    }
    return '<button class="' + cls + '" data-qg-opt="' + esc(o.id) + '"' +
      (st.result ? " disabled" : "") + ">" + def.optionLabel(o, st) + "</button>";
  }).join("");
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = st.result === "revealed"
      ? "唔識唔緊要，睇下正解跟讀一次；呢題當未識，隔幾題會再出俾你溫。"
      : right
        ? (st.redoAttempt ? "重做答啱！成績照第一次作答計，唔會重複計分。" : "啱晒！")
        : "未啱，睇下正解，呢題隔幾題會再出俾你溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" + def.teachHtml(st);
  }
  html += '<article class="card gcard">' + def.questionHtml(st) + opts + resultHtml +
    '<div class="spkrow">' +
    (st.result
      ? '<button class="spk speak" data-qg-next>' + (st.completed >= GAME_ROUND_SIZE ? "睇成績" : "下一題") + "</button>" +
        '<button class="spk plain" data-qg-redo>↻ 重做本題</button>'
      : '<button class="spk plain" data-qg-reveal>顯示答案</button>' +
        '<button class="spk plain" data-qg-redo>↻ 重做本題</button>' +
        '<button class="spk regen" data-qg-skip>↻ 換一題</button>') +
    "</div></article>";
  box.innerHTML = html;
}
function qgRecord(st, right) {
  var saved = Store.recordGame(st.gameId, st.current.key, right);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  if (!right) {
    var insertAt = st.pos + 4;
    if (insertAt < GAME_ROUND_SIZE) {
      st.queue.splice(insertAt, 0, st.current);
      if (st.queue.length > GAME_ROUND_SIZE) st.queue.pop();
    }
  }
  if (st.completed >= GAME_ROUND_SIZE) {
    toast({ type: "success", title: "完成一輪 10 題！", detail: "撳「睇成績」睇下今輪點。" });
  }
}
function qgAnswer(st, right) {
  if (st.counted) {
    st.result = right ? "right" : "wrong";
    qgRender(st);
    return;
  }
  st.counted = true;
  st.result = right ? "right" : "wrong";
  st.completed += 1;
  qgRecord(st, right);
  qgRender(st);
}
function qgClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || !QG_DEFS[route.tail]) return;
  var st = qgState[route.tail];
  if (!st) return;
  var def = QG_DEFS[st.gameId];
  var levelBtn = ev.target.closest("[data-qg-level]");
  if (levelBtn) {
    st.confirmReset = false;
    st.level = levelBtn.getAttribute("data-qg-level");
    qgStartRound(st);
    return;
  }
  if (ev.target.closest("[data-qg-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: def.title + "進度冇郁。" });
    qgRender(st);
    if (!ev.detail) { var rb = document.querySelector("[data-qg-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-qg-reset]")) {
    var g0 = (Store.data().gm || {})[st.gameId] || { done: 0, seen: {}, wrong: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有" + def.title + "進度", detail: "唔使重置，照常練習就得。" });
      qgRender(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清" + def.title + "進度（已做／答啱／錯題記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      qgRender(st);
      if (!ev.detail) { var cb = document.querySelector("[data-qg-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame(st.gameId);
    Object.keys(qgSessionKeys).forEach(function (k) {
      if (k.indexOf(st.gameId + ":") === 0) delete qgSessionKeys[k];
    });
    toast(savedReset
      ? { type: "error", title: def.title + "進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    qgStartRound(st);
    return;
  }
  if (ev.target.closest("[data-qg-again]")) { qgStartRound(st); return; }
  if (ev.target.closest("[data-qg-reveal]")) {
    if (!st.current || st.result) return;
    if (st.counted) { st.result = "revealed"; qgRender(st); return; }
    st.counted = true;
    st.result = "revealed";
    st.picked = null;
    st.completed += 1;
    qgRecord(st, false);
    qgRender(st);
    return;
  }
  if (ev.target.closest("[data-qg-redo]")) {
    if (!st.current) return;
    st.picked = null;
    st.result = null;
    st.redoAttempt = !!st.counted;
    st.options = gameShuffle(st.options);
    qgRender(st);
    return;
  }
  if (ev.target.closest("[data-qg-skip]")) {
    if (st.counted) { qgNext(st); return; }
    var fresh = def.pickRound(st, 1)[0];
    if (fresh) {
      if (st.gameId === "price") fresh.mode = st.current.mode;
      st.queue[st.pos] = fresh;
    }
    qgStartQuestion(st);
    toast({ type: "info", title: "換咗一題", detail: "唔計分，照常練習就得。" });
    return;
  }
  if (ev.target.closest("[data-qg-next]")) { qgNext(st); return; }
  var opt = ev.target.closest("[data-qg-opt]");
  if (opt && !st.result) {
    st.picked = opt.getAttribute("data-qg-opt");
    var pickedOpt = st.options.filter(function (o) { return o.id === st.picked; })[0];
    qgAnswer(st, !!(pickedOpt && pickedOpt.right));
  }
}
function qgNext(st) {
  if (st.completed >= GAME_ROUND_SIZE) {
    st.phase = "done";
    qgRender(st);
    return;
  }
  st.pos += 1;
  qgStartQuestion(st);
}
viewEl().addEventListener("click", qgClick);

