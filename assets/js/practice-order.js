/* ================================================================
   assets/js/practice-order.js — 點餐模擬（#/practice/order）。
   一步步砌 order：菜式／飲品 → 辣度或甜度冰度 → 份量／杯量 → 堂食外賣。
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
   點餐模擬（2026-12-28 用戶授權效益優先加）
   一步步砌成個 order：揀菜式／飲品 → 辣度（食物）或者
   甜度＋冰度（飲品）→ 份量／杯量 → 堂食定外賣，最後砌成
   完整禮貌句連逐詞拆解，撳朗讀掣先讀（唔自動播音）。
   全部材料嚟自現有數據，唔作新菜式／新句：菜式飲品用
   dish-names／drink-names 詞條，辣度甜度冰度用
   spice-sweet-ice 句子，份量杯量堂食外賣用 sizes-portions
   詞條；下面張表淨係記 id 同分類（邊啲餸調得辣、邊啲
   飲品調得甜／加冰），泰文／拼音／中文全部喺數據攞，
   改數據即刻跟。組合要合場景：辣度淨係俾調得辣嘅餸、
   甜度冰度杯量淨係飲品、份量淨係食物，唔合嘅步驟唔出。
   題目用中文講明你想點咩（目標），每步店員問句有中文＋
   拼音＋朗讀掣，選項淨係拼音，唔准帶中文解釋（2026-12-28
   用戶捉咗兩次：作答前 show 中文等於俾答案；中文答完
   先喺糾正／完成卡出）。揀錯唔扣分，溫柔糾正兼入錯題本
   （出處 order，key 係嗰步正解嘅穩定 id），照行落去，
   呢個係模擬唔係考試。成績存 gm.order（每步一題）。
   ================================================================ */
var ORDER_MENU = {
  /* 調得辣嘅餸（spice）／唔使問辣度嘅餸 */
  foodSpice: ["w-0825", "w-0882", "w-0833", "w-0837", "w-0846", "w-0848", "w-0849", "w-0835"],
  foodPlain: ["w-0826", "w-0829", "w-0843", "w-0850", "w-0852"],
  /* 調得甜又加得冰嘅飲品（sweet）／唔使問甜度冰度嘅飲品 */
  drinkSweet: ["w-0900", "w-0901", "w-0896", "w-0905", "w-0931", "w-0895"],
  drinkPlain: ["w-0920", "w-0909", "w-0915", "w-0908"]
};
var ORDER_SPICE = ["p-0315", "p-0313", "p-0317", "p-0318"]; /* 唔辣／小辣／中辣／大辣 */
var ORDER_SWEET = ["p-0320", "p-0322", "p-0324", "p-0325"]; /* 唔甜／少甜／正常甜／好甜 */
var ORDER_ICE = ["p-0327", "p-0326", "p-0328"]; /* 唔加冰／少冰／多冰 */
var ORDER_PORTION = ["w-0980", "w-0979"]; /* 普通份量／大份加料 */
var ORDER_CUP = ["w-0982", "w-0983", "w-0984"]; /* 細杯／中杯／大杯 */
var ORDER_HERE = ["w-0996", "w-0995"]; /* 堂食／外賣 */
var ORDER_ASK = {
  item: { who_zh: "店員問", th: "รับอะไรดีคะ", rom: "ráp à-rai dii khá", zh: "要啲咩呀？" },
  spice: { who_zh: "店員問", th: "เผ็ดระดับไหนคะ", rom: "phèt rá-dàp nǎi khá", zh: "要幾辣？" },
  sweet: { who_zh: "店員問", th: "หวานระดับไหนคะ", rom: "wǎan rá-dàp nǎi khá", zh: "要幾甜？" },
  ice: { who_zh: "店員問", th: "ใส่น้ำแข็งไหมคะ", rom: "sài náam-khǎeng mǎi khá", zh: "加唔加冰呀？" },
  portion: { who_zh: "店員問", th: "ธรรมดาหรือพิเศษคะ", rom: "tham-má-daa rǔue phí-sèet khá", zh: "普通份量定大份加料？" },
  cup: { who_zh: "店員問", th: "แก้วเล็ก กลาง หรือใหญ่คะ", rom: "gâaew lék, glaang, rǔue yài khá", zh: "細杯、中杯定大杯呀？" },
  here: { who_zh: "店員問", th: "ทานที่นี่หรือกลับบ้านคะ", rom: "thaan thîi-nîi rǔue glàp bâan khá", zh: "喺度食定拎走？" }
};
var orderPool = null;
var orderPoolPromise = null;
var orderState = null;
function orderStripParticle(p) {
  /* 辣度甜度冰度句本身帶ค่ะ，砌入成句嗰陣拎走句尾禮貌詞，
     成句最後先加返一次（跟男女聲）。 */
  return {
    id: p.id, key: phraseKey(p),
    th: p.th.replace(/\s*ค่ะ$/, ""), rom: p.rom.replace(/\s*khâ$/, ""),
    zh: p.zh.replace(/。$/, "")
  };
}
function loadOrderPool() {
  if (orderPool) return Promise.resolve(orderPool);
  if (orderPoolPromise) return orderPoolPromise;
  orderPoolPromise = Promise.all([loadVocab(), loadData(), ensureProgressReady()])
    .then(function (arr) {
      var words = {}, phrases = {};
      arr[0].groups.forEach(function (g) {
        g.words.forEach(function (w) { if (w.id) words[w.id] = w; });
      });
      arr[1].categories.forEach(function (c) {
        (c.vocab || []).forEach(function (w) { if (w.id && !words[w.id]) words[w.id] = w; });
        (c.phrases || []).forEach(function (p) { if (p.id) phrases[p.id] = p; });
      });
      function word(id) {
        var w = words[id];
        if (!w) throw new Error("點餐模擬數據唔見咗詞條 " + id);
        return { id: w.id, key: wordKey(w), th: w.th, rom: w.rom, zh: w.zh };
      }
      function phrase(id) {
        var p = phrases[id];
        if (!p) throw new Error("點餐模擬數據唔見咗句子 " + id);
        return orderStripParticle(p);
      }
      orderPool = {
        foodSpice: ORDER_MENU.foodSpice.map(word),
        foodPlain: ORDER_MENU.foodPlain.map(word),
        drinkSweet: ORDER_MENU.drinkSweet.map(word),
        drinkPlain: ORDER_MENU.drinkPlain.map(word),
        spice: ORDER_SPICE.map(phrase),
        sweet: ORDER_SWEET.map(phrase),
        ice: ORDER_ICE.map(phrase),
        portion: ORDER_PORTION.map(word),
        cup: ORDER_CUP.map(word),
        here: ORDER_HERE.map(word),
        khǒo: word("w-2157")
      };
      return orderPool;
    }).catch(function (e) { orderPoolPromise = null; throw e; });
  return orderPoolPromise;
}
/* 抽一個 order 目標：食物飲品各半；步驟按類型砌，唔合場景
   嘅步驟唔出（唔辣嘅餸唔問辣度、清水唔問甜度冰度）。 */
function orderNewGoal() {
  var p = orderPool;
  var kinds = ["foodSpice", "foodPlain", "drinkSweet", "drinkPlain"];
  var kind = kinds[Math.floor(Math.random() * kinds.length)];
  var items = p[kind];
  var item = items[Math.floor(Math.random() * items.length)];
  var isFood = kind.indexOf("food") === 0;
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  var steps = [{ type: "item", answer: item, pool: items }];
  if (kind === "foodSpice") steps.push({ type: "spice", answer: pick(p.spice), pool: p.spice });
  if (kind === "drinkSweet") {
    steps.push({ type: "sweet", answer: pick(p.sweet), pool: p.sweet });
    steps.push({ type: "ice", answer: pick(p.ice), pool: p.ice });
  }
  steps.push(isFood
    ? { type: "portion", answer: pick(p.portion), pool: p.portion }
    : { type: "cup", answer: pick(p.cup), pool: p.cup });
  steps.push({ type: "here", answer: pick(p.here), pool: p.here });
  return { kind: kind, isFood: isFood, item: item, steps: steps };
}
function orderGoalZh(goal) {
  return goal.steps.map(function (s) { return s.answer.zh; }).join("・");
}
/* 砌完整禮貌句：ขอ＋菜式（＋份量）＋辣度／甜度（＋冰度）
   ＋杯量＋ค่ะ／ครับ，堂食外賣另起一句。泰文／拼音／中文
   全部由組件砌，男女版淨係差禮貌尾。 */
function orderAssemble(goal) {
  var by = {};
  goal.steps.forEach(function (s) { by[s.type] = s.answer; });
  var parts = [orderPool.khǒo, by.item];
  if (by.portion) parts.push(by.portion);
  if (by.spice) parts.push(by.spice);
  if (by.sweet) parts.push(by.sweet);
  if (by.ice) parts.push(by.ice);
  if (by.cup) parts.push(by.cup);
  var th = parts.map(function (x) { return x.th; }).join("");
  var rom = parts.map(function (x) { return x.rom; }).join(" ");
  var zhParts = [by.item.zh];
  if (by.portion) zhParts.push(by.portion.zh);
  if (by.spice) zhParts.push(by.spice.zh);
  if (by.sweet) zhParts.push(by.sweet.zh);
  if (by.ice) zhParts.push(by.ice.zh);
  if (by.cup) zhParts.push(by.cup.zh);
  return {
    th: th + "ค่ะ " + by.here.th + "ค่ะ",
    th_m: th + "ครับ " + by.here.th + "ครับ",
    rom: rom + " khâ " + by.here.rom + " khâ",
    rom_m: rom + " khráp " + by.here.rom + " khráp",
    zh: "唔該要" + zhParts.join("，") + "。" + by.here.zh + "。",
    words: parts.concat([by.here]).map(function (x) {
      return { th: x.th, rom: x.rom, zh: x.zh };
    })
  };
}
function orderNewState() {
  return {
    phase: "loading", goal: null, step: 0, options: [],
    picked: null, result: null, confirmReset: false, ordersDone: 0
  };
}
function renderOrderPage() {
  if (!orderState) orderState = orderNewState();
  var st = orderState;
  st.confirmReset = false;
  viewEl().innerHTML = '<h2 class="page">點餐模擬</h2>' +
    '<p class="lead">一步步砌成個 order：揀菜式／飲品、辣度甜度、份量杯量、堂食定外賣，最後成句讀出嚟。' +
    "唔自動出聲，撳朗讀掣先播；揀錯唔扣分，會提你啱嗰個點講。</p>" +
    '<div id="orderBox"><div class="skel"></div><p class="dim small" style="text-align:center">準備緊餐牌…</p></div>';
  loadOrderPool().then(function () {
    if (parseHash().head !== "practice" || parseHash().tail !== "order") return;
    if (st.phase === "loading" || !st.goal) orderStart(st);
    else renderOrderSection(st);
  }).catch(function (e) {
    var box = document.getElementById("orderBox");
    if (box && parseHash().tail === "order") {
      box.innerHTML = '<div class="errbox">點餐模擬載入唔到，可能係網絡問題。<br><br><button class="btn" onclick="location.reload()">重新載入</button></div>';
    }
    if (window.console && console.error) console.error(e);
  });
}
function orderStart(st) {
  st.goal = orderNewGoal();
  st.step = 0;
  st.picked = null;
  st.result = null;
  st.phase = "step";
  orderMakeOptions(st);
  renderOrderSection(st);
}
function orderMakeOptions(st) {
  var step = st.goal.steps[st.step];
  var others = gameShuffle(step.pool.filter(function (o) { return o.id !== step.answer.id; }));
  st.options = gameShuffle([step.answer].concat(others.slice(0, 3)));
}
function orderProgressHtml(st) {
  var g = (Store.data().gm || {}).order || { done: 0, correct: 0, wrong: {} };
  var total = st.goal ? st.goal.steps.length : 0;
  var doneSteps = st.phase === "done" ? total : st.step + (st.result ? 1 : 0);
  var pct = total ? Math.round(doneSteps / total * 100) : 0;
  return '<div class="ex-panel"><div class="exprogress"><div class="exprogress-row">' +
    '<div class="exprogress-text" role="status"><span class="exround">點餐 <b>' +
    doneSteps + " / " + total + "</b> 步</span>" +
    '<span class="exround-sub">' + (st.phase === "done" ? "★ 點完啦！" : "跟住店員問題一步步揀") + "</span></div>" +
    resetButtonsHtml(!!st.confirmReset, "data-order-reset", "data-order-reset-cancel", "點餐模擬") + "</div>" +
    '<div class="exbar' + (st.phase === "done" ? " full" : "") + '" role="progressbar" aria-label="點餐進度" aria-valuemin="0" aria-valuemax="' +
    total + '" aria-valuenow="' + doneSteps + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="exprogress-total">累計已做 ' + g.done + " 步・揀啱 " + g.correct + " 步" +
    (g.done ? "（" + Math.round(g.correct / g.done * 100) + "%）" : "") + "</div></div></div>";
}
function renderOrderSection(st) {
  var box = document.getElementById("orderBox");
  if (!box || !st.goal) return;
  var html = orderProgressHtml(st);
  html += st.phase === "done" ? orderDoneHtml(st) : orderStepHtml(st);
  box.innerHTML = html;
}
function orderStepHtml(st) {
  var step = st.goal.steps[st.step];
  var ask = ORDER_ASK[step.type];
  var opts = st.options.map(function (o) {
    var cls = "optbtn game-opt";
    if (st.result) {
      if (o.id === step.answer.id) cls += " right";
      else if (st.picked === o.id) cls += " wrong";
    }
    /* 選項淨係拼音，唔准帶中文解釋（作答前 show 中文等於
       俾答案，用戶捉咗兩次；中文答完先喺糾正訊息出。
       目標中文同店員問句中文係題目，保留。） */
    return '<button class="' + cls + '" data-order-opt="' + esc(o.id) + '"' +
      (st.result ? " disabled" : "") + '><span class="romline rom">' + esc(o.rom) + "</span></button>";
  }).join("");
  var resultHtml = "";
  if (st.result) {
    var right = st.result === "right";
    var msg = right
      ? "啱，就係咁講。"
      : "唔緊要，你想講嘅係「" + step.answer.zh + "」，拼音係 " + step.answer.rom +
        "。呢個入咗錯題本，之後會再溫。";
    resultHtml = '<p style="font-weight:700;color:' + (right ? "var(--accent)" : "var(--danger)") +
      ';margin:8px 0 0" role="status">' + esc(msg) + "</p>" +
      '<div class="spkrow"><button class="spk speak" data-order-next>' +
      (st.step + 1 >= st.goal.steps.length ? "睇成句" : "下一步") + "</button></div>";
  }
  return '<article class="card gcard">' +
    '<div class="zh" style="margin:4px 0 8px">你想點：' + esc(orderGoalZh(st.goal)) + "</div>" +
    '<div class="xs dim" style="font-weight:700">' + esc(ask.who_zh) + "（第 " +
    (st.step + 1) + " / " + st.goal.steps.length + " 步）</div>" +
    thHtml(ask.th) +
    '<div class="romline rom">' + esc(ask.rom) + "</div>" +
    '<div class="small">' + esc(ask.zh) + "</div>" +
    '<div class="spkrow" style="margin:6px 0 10px">' +
    spkBtn(ask.th, false, "聽店員問") + spkBtn(ask.th, true) + "</div>" +
    opts + resultHtml + "</article>";
}
function orderDoneHtml(st) {
  var s = orderAssemble(st.goal);
  return '<article class="card gcard game-teach">' +
    '<div class="xs dim" style="font-weight:700">你個 order（' + esc(orderGoalZh(st.goal)) + "）</div>" +
    gThHtml(s) + gRomHtml(s) +
    '<div class="small">' + esc(s.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(phraseTh(s), false, null, gPair(s)) +
    spkBtn(phraseTh(s), true, null, gPair(s)) +
    favBtn("fw", st.goal.item.key) + "</div>" +
    '<div style="margin-top:6px">' + wordsHtml(s.words, "逐詞拆解（撳卡朗讀，撳星收藏）", true) + "</div>" +
    '<div class="spkrow"><button class="spk speak" data-order-again>再點一次</button></div></article>';
}
function orderAnswer(st, pickedId) {
  if (st.result) return;
  var step = st.goal.steps[st.step];
  var right = pickedId === step.answer.id;
  st.picked = pickedId;
  st.result = right ? "right" : "wrong";
  var saved = Store.recordGame("order", step.answer.key, right);
  if (!saved) toast({ type: "error", title: "成績儲存唔到", detail: "瀏覽器唔俾存進度，今次成績閂咗會唔見。" });
  renderOrderSection(st);
}
function orderClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "order") return;
  var st = orderState;
  if (!st) return;
  if (ev.target.closest("[data-order-reset-cancel]")) {
    st.confirmReset = false;
    toast({ type: "info", title: "已取消重置", detail: "點餐模擬進度冇郁。" });
    renderOrderSection(st);
    if (!ev.detail) { var rb = document.querySelector("[data-order-reset]"); if (rb) rb.focus(); }
    return;
  }
  if (ev.target.closest("[data-order-reset]")) {
    var g0 = (Store.data().gm || {}).order || { done: 0, seen: {} };
    if (!g0.done && !Object.keys(g0.seen || {}).length) {
      st.confirmReset = false;
      toast({ type: "info", title: "未有點餐模擬進度", detail: "唔使重置，照常練習就得。" });
      renderOrderSection(st);
      return;
    }
    if (!st.confirmReset) {
      st.confirmReset = true;
      toast({ type: "warning", title: "確認清零？", detail: "只會清點餐模擬進度（已做／揀啱／錯題記錄），錯題本、收藏同其他學習進度唔郁。撳「確認清零」先清，撳「取消」唔清。" });
      renderOrderSection(st);
      if (!ev.detail) { var cb = document.querySelector("[data-order-reset-cancel]"); if (cb) cb.focus(); }
      return;
    }
    st.confirmReset = false;
    var savedReset = Store.resetGame("order");
    toast(savedReset
      ? { type: "error", title: "點餐模擬進度已清零", detail: "收藏同其他學習進度冇郁。" }
      : { type: "error", title: "儲存唔到", detail: "瀏覽器唔俾存進度，今次清零閂咗會唔見。" });
    if (orderPool) orderStart(st);
    return;
  }
  if (ev.target.closest("[data-order-again]")) { orderStart(st); return; }
  if (ev.target.closest("[data-order-next]")) {
    if (!st.result) return;
    if (st.step + 1 >= st.goal.steps.length) {
      st.phase = "done";
      st.ordersDone += 1;
      renderOrderSection(st);
    } else {
      st.step += 1;
      st.picked = null;
      st.result = null;
      orderMakeOptions(st);
      renderOrderSection(st);
    }
    return;
  }
  var opt = ev.target.closest("[data-order-opt]");
  if (opt && !st.result) orderAnswer(st, opt.getAttribute("data-order-opt"));
}
viewEl().addEventListener("click", orderClick);

