/* ================================================================
   assets/js/render.js — 通用 render 小工具、句子／詞語卡、學咗／收藏掣、收藏去重、
     逐詞拆解收藏索引、展開區自動收合同對話顯示。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";

/* ---------- 通用 render 小工具 ---------- */
var viewEl = function () { return $("#view"); };
function loading() { setHtml(viewEl(), '<div class="skel"></div><div class="skel"></div><p class="dim small" style="text-align:center">載入緊…</p>'); }
function loadError(e) {
  logError(e);
  setHtml(viewEl(), '<div class="errbox">內容載入失敗，可能係網絡問題。<br><span class="small">' + esc(e && e.message ? e.message : "") + '</span><br><br><button class="btn" onclick="location.reload()">重新載入</button></div>');
}
function thHtml(th) { return Prefs.showThai ? '<div class="thline th">' + esc(th) + "</div>" : ""; }
/* 例句（句子／詞庫／俚語共用）：有 th_m／rom_m 就跟男女聲切換
   泰文、拼音、朗讀文本同逐詞卡；冇男版嘅例句（中性句、俚語例句、
   詞庫入面教緊男女詞本身嗰幾條）兩種模式顯示同一版。
   mainTh 係上面主句／主詞泰文：例句真係包含主句／主詞先標
   「例句」；只係相關講法（答句、換詞示範）就標「相關講法」，
   唔好令用戶以為例句同上面嗰句對唔返、係配錯咗
   （2026-12-21 用戶投訴）。句型詞含「...」嘅，主詞分段全部
   喺例句出現就算對應。 */
function exampleHtml(ex, mainTh) {
  if (!ex) return "";
  var flatTh = function (s) { return String(s || "").replace(/[\s·,，。.?？!！…]+/g, ""); };
  var exFlat = flatTh(ex.th), exFlatM = flatTh(ex.th_m);
  var parts = String(mainTh || "").split("...").map(flatTh).filter(Boolean);
  var isExample = !parts.length || parts.every(function (part) {
    return exFlat.indexOf(part) >= 0 || (exFlatM && exFlatM.indexOf(part) >= 0);
  });
  return '<div class="exbox"><div class="xs dim" style="font-weight:700">' +
    (isExample ? "例句" : "相關講法") + "</div>" +
    gThHtml(ex) + gRomHtml(ex) +
    '<div class="small">' + esc(ex.zh) + "</div>" +
    '<div class="spkrow">' + spkBtn(phraseTh(ex), false, null, gPair(ex)) + spkBtn(phraseTh(ex), true, null, gPair(ex)) + "</div>" +
    (ex.words && ex.words.length ? '<div style="margin-top:8px">' + wordsHtml(ex.words, isExample ? "例句逐詞拆解" : "相關講法逐詞拆解", true) + "</div>" : "") +
    "</div>";
}
/* 逐詞小卡片：每隻字一張卡（羅馬拼音＋中文解釋＋泰文），撳卡即刻
   讀嗰隻字，右上角細星收藏／取消（bdFavBtn，見「逐詞拆解收藏」）。
   label 傳 null 就唔出標題（對話句入面用，費事太嘈）。
   genderSwitch=true 嗰陣，有 th_m／rom_m／zh_m 嘅卡（禮貌尾、代詞）
   跟男女聲原地換字換朗讀；對話／對方講嘅句子唔傳，卡跟返講者本身。
   收藏身份用返資料入面嘅基本版（女版 th／zh），男女模式共用
   同一個收藏，唔會男版女版各收藏一次。 */
function wordsHtml(words, label, genderSwitch) {
  if (!words || !words.length) return "";
  ensureBreakdownAlias();
  var chips = words.map(function (w) {
    var sw = genderSwitch && w.th_m;
    var id = regSpk(sw ? phraseTh(w) : w.th, false, sw ? gPair(w) : null);
    return '<span class="wcard"><button class="wc-speak" data-spk="' + id + '" aria-label="聽呢個詞：' + esc(w.zh) + '">' +
      '<span class="wc-main">' + gText("wc-rom rom", w.rom, sw ? w.rom_m : null) +
      gText("wc-zh", w.zh, sw ? w.zh_m : null) +
      (Prefs.showThai ? gText("wc-th th", w.th, sw ? w.th_m : null) : "") +
      '</span><span class="wc-ic">' + ICON_SPK + "</span></button>" + bdFavBtn(w) + "</span>";
  }).join("");
  return (label ? '<div class="xs dim" style="font-weight:700;margin-bottom:5px">' + esc(label) + "</div>" : "") +
    '<div class="wordcards">' + chips + "</div>";
}
/* ---------- 進度掣（學咗／收藏） ----------
   收藏掣全站同一款、同一位置（卡嘅朗讀掣行尾段）：未收藏係
   「☆ 收藏」空心星，已收藏係金色實心「★ 已收藏」，一眼分到；
   撳完即場切換，唔使 refresh、唔跳頂。窄位（章節標題行、
   歌曲詞表）用 starOnly 淨出星，觸控範圍照樣夠大。
   kind：fp 收藏句子、fw 收藏詞語、fx 其他收藏（情景／文法／
   俚語／歌曲／對話／附錄／測驗，key 帶類型前綴見各 *Key）。 */
function learnBtn(kind, key) {
  var on = Store.has(kind, key);
  return '<button class="spk act-learn' + (on ? " on" : "") + '" data-' + kind + '="' + esc(key) + '" aria-pressed="' + (on ? "true" : "false") + '">' + (on ? "✓ 學咗" : "標記學咗") + "</button>";
}
function favBtn(kind, key, starOnly) {
  if (!key) return "";
  var on = Store.has(kind, key);
  var label = starOnly ? (on ? "★" : "☆") : (on ? "★ 已收藏" : "☆ 收藏");
  return '<button class="spk act-fav' + (starOnly ? " star-only" : "") + (on ? " on" : "") +
    '" data-' + kind + '="' + esc(key) + '" aria-pressed="' + (on ? "true" : "false") +
    '" aria-label="' + (on ? "取消收藏" : "收藏") + '">' + label + "</button>";
}
function favBtnFx(key, starOnly) { return favBtn("fx", key, starOnly); }

/* ---------- 收藏去重：內容相同嘅條目狀態同步 ----------
   全站有唔少「泰文＋中文完全一樣、但 id 唔同」嘅條目（同一個
   詞出現喺詞庫同幾個分類詞彙、同一句答案出現喺幾個情景…）。
   如果各收藏各，收藏頁就會見到同一內容出現幾次、唔同頁狀態
   又唔一致 — 用戶最怕就係呢樣。所以：
   - 資料載入嗰陣 registerFavDups 登記邊啲 key 係同一內容；
   - 登記嗰陣合併現有收藏：任何一處收藏咗，全部當收藏咗
     （舊收藏唔會唔見，淨係補齊其他處嘅狀態）；
   - 之後撳任何一處收藏／取消，全部一齊開／關；
   - 收藏頁同一內容只顯示一次，計數亦只計一次（favCountOf）。
   注意：淨係「泰文＋中文都一樣」先算同一內容；同泰文唔同意思
   嘅條目唔會俾人夾埋一齊，收藏邊個意思就邊個。 */
var FAV_DUP = {}; /* "kind:key" -> [同一內容嘅其他 key（同 kind）] */
/* 內容身份正規化（2026-12-21 最強 audit）：同一內容喺唔同
   分類出現嗰陣，中文有時淨係差標點（「食咗啦」vs「食咗啦。」）
   或者同義寫法（今日／今天、尋日／噚日），齋用原文比對就會
   當兩個收藏、狀態唔同步。句子（fp）成句泰文一樣就係同一句，
   中文寫法唔同都當同一內容；詞語／其他（fw／fx）同泰文可以
   有唔同意思，要連正規化中文一齊比對先算同一內容。 */
/* ⚠️ 呢個正規化規則要同 tools/registry-lib.js 入面嗰個
   favContentKey 一模一樣（登記表分組靠佢計），改一邊改埋另一邊。 */
function favContentKey(kind, th, zh) {
  var nth = String(th || "").replace(/[\s，。！？、；：「」『』（）()·・…]+/g, "");
  if (kind === "fp") return nth;
  var nzh = String(zh || "").replace(/[\s，。！？、；：「」『』（）()·・…]+/g, "")
    .replace(/今天/g, "今日").replace(/噚日|琴日/g, "尋日");
  return nth + "\u0001" + nzh;
}
function registerFavDups(kind, items) {
  var byContent = {};
  items.forEach(function (it) {
    if (!it.key || !it.th) return;
    var ck = favContentKey(kind, it.th, it.zh);
    (byContent[ck] = byContent[ck] || []).push(it.key);
  });
  registerDupGroups(kind, Object.keys(byContent).map(function (ck) { return byContent[ck]; }));
}
/* 登記一組組「同一內容」key：開頁由 registry.json 一次過登記
   晒，或者每份資料載入嗰陣逐批登記（registerFavDups），
   兩條路共用呢度。同一 key 出現喺多過一組嗰陣（例如對話句
   喺 data 同 scenarios 都有同一內容），兄弟清單取聯集，
   唔好俾後登記嗰批蓋走先登記嗰批。 */
function registerDupGroups(kind, groups) {
  var changed = false;
  /* 合併狀態嗰批 Store.set 包 batchSave：開站一次過登記
     幾百組嗰陣唔使逐次寫 localStorage（見 store.js）。
     最終寫入內容同逐次寫一樣。 */
  Store.batchSave(function () {
  (groups || []).forEach(function (keys) {
    if (!keys || keys.length < 2) return;
    keys.forEach(function (k) {
      var sibs = FAV_DUP[kind + ":" + k] || [];
      keys.forEach(function (x) {
        if (x !== k && sibs.indexOf(x) < 0) sibs.push(x);
      });
      FAV_DUP[kind + ":" + k] = sibs;
    });
    var anyOn = keys.some(function (k) { return Store.has(kind, k); });
    if (anyOn) keys.forEach(function (k) { if (Store.set(kind, k, true)) changed = true; });
    /* 學咗狀態跟收藏一樣同步：同一句／同一個詞喺一處標記
       學咗，其他處都當學咗，統計唔好重複計。 */
    var learnKind = kind === "fp" ? "lp" : kind === "fw" ? "lw" : null;
    if (learnKind && keys.some(function (k) { return Store.has(learnKind, k); })) {
      keys.forEach(function (k) { if (Store.set(learnKind, k, true)) changed = true; });
    }
  });
  });
  if (changed) {
    /* 畫面上已經 render 咗嘅掣即場跟返新狀態 */
    $all("[data-" + kind + "]").forEach(function (b) {
      var k = b.getAttribute("data-" + kind);
      if (Store.has(kind, k)) syncFavBtn(b, true);
    });
    var lk = kind === "fp" ? "lp" : kind === "fw" ? "lw" : null;
    if (lk) $all("[data-" + lk + "]").forEach(function (b) {
      if (Store.has(lk, b.getAttribute("data-" + lk))) {
        b.classList.add("on"); b.textContent = "✓ 學咗"; b.setAttribute("aria-pressed", "true");
      }
    });
    refreshProgressBits();
  }
}
function syncFavBtn(b, on) {
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", on ? "true" : "false");
  /* 拆詞卡星星（data-bw）標籤講明係收藏嗰個詞，唔好同成句收藏撈亂 */
  b.setAttribute("aria-label", b.hasAttribute("data-bw")
    ? (on ? "取消收藏呢個詞" : "收藏呢個詞")
    : (on ? "取消收藏" : "收藏"));
  b.textContent = b.classList.contains("star-only") ? (on ? "★" : "☆") : (on ? "★ 已收藏" : "☆ 收藏");
}
/* 收藏計數（去重後）：同一內容幾多個 key 都只計一次。
   對照未登記嘅 key（嗰份資料未載入）暫時逐個計，載入登記後
   refreshProgressBits 會修正返數字。 */
function favCountOf(map, kind) {
  var n = 0;
  Object.keys(map || {}).forEach(function (k) {
    var sibs = FAV_DUP[kind + ":" + k] || [];
    var countedAlready = sibs.some(function (x) { return x < k && map[x]; });
    if (!countedAlready) n++;
  });
  return n;
}
function favTotalCount() {
  var d = Store.data();
  return favCountOf(d.fp, "fp") + favCountOf(d.fw, "fw") + favCountOf(d.fx, "fx");
}
/* 收藏頁分組數量即場更新：取消收藏嗰陣唔成頁重繪（唔跳位、
   撳錯可以即刻撳返），淨係改返組標題同大類標題嘅數字。
   每組容器有 data-favgroup，入面第一個 data-favgroup-count
   就係嗰組自己嘅數字（大類容器嘅數字喺子組之前，順序保證）。 */
function updateFavGroupCounts() {
  /* 唔計拆詞卡星星（.wc-fav）：收藏卡入面嘅逐詞拆解都有星，
     計埋入去組數量就會多過實際卡數。淨計卡本身嘅收藏掣。 */
  $all("[data-favgroup]").forEach(function (g) {
    var c = g.querySelector("[data-favgroup-count]");
    if (c) c.textContent = g.querySelectorAll(".act-fav.on:not(.wc-fav)").length;
  });
  var t = document.querySelector("[data-fav-total]");
  if (t) t.textContent = viewEl().querySelectorAll(".act-fav.on:not(.wc-fav)").length;
}

/* ================================================================
   逐詞拆解收藏（拆詞卡右上角粒星）
   拆解詞喺資料入面冇 id（佢哋係句子嘅一部分，唔係獨立條目），
   所以收藏身份用「泰文＋核心意思」hash：bw:<hash>，存喺 fx。
   核心意思 = 中文解釋去掉括號入面嘅語境註解（例如「好（สบายดี
   ＝我幾好）」核心係「好」），令同一詞喺唔同句、註解唔同都
   認得返係同一個收藏；同泰文唔同意思（เป็น「係」vs「唔緊要」、
   ช้า「慢」vs「遲」）核心唔同，唔會夾埋。男女版共用基本版
   （女版 th／zh）做身份，唔會各收藏一次。
   去重（唔好同詞庫重複收藏）：全份資料載齊之後
   buildBreakdownIndex() 會將每個拆詞身份對返詞庫／分類詞彙／
   功能詞／歌曲重點詞入面「同一泰文＋同一意思」嘅條目
   （意思比對：中文解釋完全一樣，或者拆開嘅意思詞有重疊，
   粵語／書面語同義詞會先統一，例如係＝是、唔＝不、邊度＝哪裡）。
   對得上嘅拆詞星直接改用嗰條條目本身嘅收藏 key（fw 或者
   fx gf:／sv:），之前用 bw: 收藏咗嘅狀態會搬過去、bw: key
   刪走 — 所以喺拆詞卡收藏同喺詞庫收藏係同一件事，狀態全站
   同步，收藏頁只顯示一次、計數只計一次，顯示喺原本分類。
   對唔上嘅（拆解獨有詞，例如นะคะ、ได้「得唔得」）保留 bw:
   key，收藏頁「拆詞收藏」一節按出處分類分組顯示，卡上面有
   泰文＋拼音＋中文＋出處句子。呢啲身份入面，同一泰文、意思
   詞有重疊嘅寫法變體（บ้าง「一啲／吓」同「吓」）會登記做
   同一組（FAV_DUP），狀態同步、收藏頁只出一張。
   索引未建好之前（資料背景載入緊）星星先用 bw: key 照常運作，
   建好嗰陣畫面上嘅星會原地升級做對應條目 key 兼同步狀態，
   用戶唔使 refresh。備份／還原包埋 bw: key（FX_KEY_RE 已接受），
   舊備份冇 bw: 照還原；還原返嚟嘅 bw: 收藏會喺索引建好嗰陣
   自動搬去對應條目。
   ================================================================ */
function bdCore(zh) {
  var s = String(zh == null ? "" : zh);
  var c = s.replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (c) return c;
  /* 成個解釋都係括號入面（例如「（女性禮貌語尾）」、
     「（連接詞：ขอบคุณที่…＝多謝你幫忙）」）：攞括號入面
     第一段做核心，唔好成句語境註解當意思，唔係同一詞喺
     唔同句會變成幾個唔同收藏。 */
  var inner = s.replace(/[（）()]/g, "").trim();
  return inner.split(/[：:=＝]/)[0].trim() || inner;
}
/* 粵語／書面語同義詞統一：拆解解釋多數用粵語（係、唔、邊度），
   詞庫解釋有啲用書面語（是、不、哪裡），唔統一就對唔返同一意思。 */
var BD_SYN = {
  "係": "是", "唔": "不", "冇": "沒", "邊度": "哪裡", "邊": "哪", "邊個": "哪個",
  "呢個": "這個", "呢度": "這裡", "呢啲": "這些", "嗰個": "那個", "嗰度": "那裡",
  "嗰啲": "那些", "嚟": "來", "俾": "給", "嘅": "的", "喺": "在", "仲": "還",
  "點樣": "怎麼", "咩": "什麼", "乜嘢": "什麼", "幾多": "多少", "點解": "為什麼",
  "而家": "現在", "依家": "現在", "尋日": "昨天", "聽日": "明天", "今日": "今天", "咗": "了"
};
function bdNormToken(t) {
  t = t.replace(/[？?。！!…]+$/, "");
  if (t.length > 1) t = t.replace(/呀$/, ""); /* 未呀→未、得呀→得；淨係「呀」就保留 */
  if (BD_SYN[t]) return BD_SYN[t];
  t = t.replace(/女聲/g, "女仔").replace(/男聲/g, "男仔")
       .replace(/女性/g, "女仔").replace(/男性/g, "男仔")
       .replace(/語尾/g, "尾音");
  return BD_SYN[t] || t;
}
/* 中文解釋拆做意思詞清單：「係／處於」→ [是, 處於]、「耐、久」→ [耐, 久] */
function bdTokens(zh) {
  var seen = {}, out = [];
  bdCore(zh).split(/[／、，;；\/·・：:…\s]+/).forEach(function (t) {
    t = bdNormToken(t.trim());
    if (t && !seen[t]) { seen[t] = 1; out.push(t); }
  });
  return out;
}
function bdKeyOf(w) { return "bw:" + contentHash(String(w.th) + "" + bdCore(w.zh)); }
var BD_ALIAS = {};  /* bw key -> {kind, key}：對得上詞庫等條目嘅拆詞身份 */
var BD_IDENT = null; /* bw key -> 身份資料（收藏頁「拆詞收藏」用），索引建好先有 */
var _bdPromise = null;
/* 拆詞卡星星掣：索引建好兼對得上條目就直接用嗰條條目嘅 key，
   未建好／對唔上就用 bw: key。data-bw 永遠留低，索引建好嗰陣
   靠佢原地升級畫面上已經 render 咗嘅星。 */
function bdFavBtn(w) {
  var bw = bdKeyOf(w);
  var a = BD_ALIAS[bw];
  var kind = a ? a.kind : "fx", key = a ? a.key : bw;
  var on = Store.has(kind, key) || Store.has("fx", bw);
  return '<button class="wc-fav act-fav star-only' + (on ? " on" : "") + '" data-' + kind + '="' + esc(key) +
    '" data-bw="' + esc(bw) + '" aria-pressed="' + (on ? "true" : "false") +
    '" aria-label="' + (on ? "取消收藏呢個詞" : "收藏呢個詞") + '">' + (on ? "★" : "☆") + "</button>";
}
/* 拆詞對照表（2026-12-28 效能實測）：拆詞卡粒星只需要知
   「bw 身份 → 對得上邊條條目」同寫法變體分組，唔使成個
   索引。以前第一次 render 拆詞卡就背景載齊五份資料
   （約 9MB 原始）再掃全站起索引（Node 實測 135ms），
   分類／詞語／文法／情景頁明明按需載一份資料，都俾佢
   拖到載晒全部，同用戶撳緊嘅頁搶網絡同主線程。而家
   第一次 render 拆詞卡淨係載預算好嘅 bd-alias.json
   （約 85KB，brotli 約 24KB，tools/registry-lib.js
   buildBdAlias 產生，validate-data 把關同資料一致），
   套用結果同即場起索引完全一樣：alias 登記、bw 收藏
   搬去條目、變體分組、畫面上粒星原地升級。
   bd-alias 載唔到／版本或數字對唔上（改咗內容未重新
   產生），自動退返舊路 ensureBreakdownIndex 載齊資料
   起完整索引，唔會因為對照表出事整爛收藏。
   收藏頁要拆詞出處資料（BD_IDENT），照舊行完整索引；
   兩條路邊條先到就邊條套用 tail，另一條唔重複套用
   （_bdTailApplied），最終狀態一樣。 */
var _bdAliasPromise = null;
var _bdTailApplied = false;
function applyBreakdownTail(aliasMap, dupGroupsList) {
  if (_bdTailApplied) return;
  _bdTailApplied = true;
  BD_ALIAS = aliasMap;
  var d = Store.data();
  Store.batchSave(function () {
    /* 對得上嘅：之前用 bw: 收藏咗嘅狀態搬去條目本身
       （連佢內容相同嘅重複條目一齊開），bw: key 刪走，
       之後收藏頁同計數都只會見到條目嗰一份，唔重複。 */
    Object.keys(aliasMap).forEach(function (k) {
      var a = aliasMap[k];
      if (d.fx[k]) {
        delete d.fx[k];
        Store.set(a.kind, a.key, true);
        (FAV_DUP[a.kind + ":" + a.key] || []).forEach(function (s) {
          Store.set(a.kind, s, true);
        });
      }
    });
    /* 對唔上嘅寫法變體組：狀態同步、收藏頁只出一張。 */
    (dupGroupsList || []).forEach(function (keys) {
      if (!keys || keys.length < 2) return;
      keys.forEach(function (k) {
        FAV_DUP["fx:" + k] = keys.filter(function (x) { return x !== k; });
      });
      if (keys.some(function (k) { return Store.has("fx", k); })) {
        keys.forEach(function (k) { Store.set("fx", k, true); });
      }
    });
  });
  /* 畫面上已經 render 咗嘅拆詞星原地升級：對得上條目嘅換做
     條目 key，全部按最新狀態同步星星，唔使 refresh。 */
  $all("[data-bw]").forEach(function (b) {
    var bw = b.getAttribute("data-bw");
    var a = BD_ALIAS[bw];
    if (a) {
      ["fp", "fw", "fx"].forEach(function (kind) { b.removeAttribute("data-" + kind); });
      b.setAttribute("data-" + a.kind, a.key);
    }
    syncFavBtn(b, Store.has(a ? a.kind : "fx", a ? a.key : bw) || Store.has("fx", bw));
  });
  refreshProgressBits();
}
function ensureBreakdownAlias() {
  if (_bdTailApplied) return Promise.resolve();
  if (_bdAliasPromise) return _bdAliasPromise;
  _bdAliasPromise = Promise.all([loadJSON("bd-alias.json"), ensureProgressReady()])
    .then(function (arr) {
      var reg = arr[0];
      if (!reg || reg.v !== 1 || !reg.alias || typeof reg.alias !== "object" ||
          !Array.isArray(reg.dupGroups) || !reg.counts) throw new Error("bd-alias 格式唔啱");
      if (typeof META !== "undefined" && META &&
          (reg.counts.phrases !== META.stats.phrases ||
           reg.counts.words !== META.vocabStats.words ||
           reg.counts.catVocab !== META.stats.vocab)) throw new Error("bd-alias 數字對唔上");
      var aliasMap = {};
      Object.keys(reg.alias).forEach(function (k) {
        var pair = reg.alias[k];
        if (Array.isArray(pair) && pair.length === 2) aliasMap[k] = { kind: pair[0], key: pair[1] };
      });
      applyBreakdownTail(aliasMap, reg.dupGroups);
    })
    .catch(function () {
      _bdAliasPromise = null;
      return ensureBreakdownIndex();
    });
  return _bdAliasPromise;
}
/* 完整索引（收藏頁用，要 BD_IDENT 出處資料）：背景載齊五份
   資料先建，唔阻塞首屏；之後全部用快取。載入失敗就下次
   再試，星星用 bw: key 照常運作，唔會死。 */
function ensureBreakdownIndex() {
  if (_bdPromise) return _bdPromise;
  _bdPromise = Promise.all([loadData(), loadVocab(), loadScenarios(), loadGrammar(), loadExtras(), ensureProgressReady()])
    .then(function (arr) { buildBreakdownIndex(arr[0], arr[1], arr[2], arr[3], arr[4]); })
    .catch(function () { _bdPromise = null; });
  return _bdPromise;
}
function buildBreakdownIndex(data, bank, scen, gram, extras) {
  if (BD_IDENT) return;
  /* 候選條目：詞庫／分類詞彙（fw）、功能詞／歌曲重點詞（fx）。
     prio 係意思分數打和嗰陣嘅優先次序：詞庫 > 功能詞 >
     分類詞彙 > 歌曲重點詞（顯示喺邊個原本分類跟呢個揀）。 */
  var candByTh = {};
  function addCand(kind, key, th, zh, prio) {
    if (!key || !th) return;
    var tokenSet = {};
    bdTokens(zh).forEach(function (t) { tokenSet[t] = 1; });
    (candByTh[th] = candByTh[th] || []).push(
      { kind: kind, key: key, zh: zh, core: bdCore(zh), tokenSet: tokenSet, prio: prio });
  }
  bank.groups.forEach(function (g) {
    g.words.forEach(function (w) { addCand("fw", wordKey(w), w.th, w.zh, 0); });
  });
  ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
    g.items.forEach(function (w) { addCand("fx", funcWordKey(w), w.th, w.zh, 1); });
  });
  data.categories.forEach(function (c) {
    (c.vocab || []).forEach(function (w) { addCand("fw", wordKey(w), w.th, w.zh, 2); });
  });
  (extras.songs.songs || []).forEach(function (song) {
    (song.vocab || []).forEach(function (v) { addCand("fx", songVocabKey(v), v.th, v.zh, 3); });
  });
  /* 掃晒全站拆解位，登記每個拆詞身份同佢第一次出現嘅出處
     （收藏頁「拆詞收藏」分組同出處句子用第一次出現嗰個）。 */
  var ident = {};
  function scan(words, srcGroup, src) {
    (words || []).forEach(function (w) {
      if (!w || !w.th) return;
      var k = bdKeyOf(w);
      if (!ident[k]) {
        ident[k] = {
          key: k, th: w.th, zh: w.zh, rom: w.rom,
          th_m: w.th_m || null, rom_m: w.rom_m || null, zh_m: w.zh_m || null,
          core: bdCore(w.zh), tokens: bdTokens(w.zh),
          srcGroup: srcGroup, src: src, target: null
        };
      }
    });
  }
  function srcOf(o) { return { th: o.th, rom: o.rom, zh: o.zh, th_m: o.th_m || null, rom_m: o.rom_m || null }; }
  data.categories.forEach(function (c) {
    c.phrases.forEach(function (p) {
      scan(p.words, c.title_zh, srcOf(p));
      if (p.example) scan(p.example.words, c.title_zh, srcOf(p.example));
    });
    (c.dialogue.lines || []).forEach(function (l) { scan(l.words, c.title_zh + "・對話", srcOf(l)); });
  });
  bank.groups.forEach(function (g) {
    g.words.forEach(function (w) { if (w.example) scan(w.example.words, "詞庫・" + g.title_zh, srcOf(w.example)); });
  });
  scen.scenarios.forEach(function (sc) {
    sc.exchanges.forEach(function (e) {
      scan(e.ask.words, sc.title_zh, srcOf(e.ask));
      e.answers.forEach(function (a) { scan(a.words, sc.title_zh, srcOf(a)); });
    });
    (sc.full_dialogue || []).forEach(function (l) { scan(l.words, sc.title_zh + "・對話", srcOf(l)); });
  });
  (gram.sentence_patterns || []).forEach(function (sp) { scan(sp.words, "文法・基本句型", srcOf(sp)); });
  ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
    g.items.forEach(function (fw) {
      fw.examples.forEach(function (e) { scan(e.words, "文法・功能詞", srcOf(e)); });
    });
  });
  (gram.sections || []).forEach(function (sec) {
    sec.examples.forEach(function (e) { scan(e.breakdown, "文法・" + sec.title_zh, srcOf(e)); });
    (sec.mistakes || []).forEach(function (m) {
      if (m.right) scan(m.right.breakdown, "文法・" + sec.title_zh, srcOf(m.right));
    });
  });
  (gram.drills || []).forEach(function (d) { scan(d.breakdown, "文法・換詞 drill", srcOf(d)); });
  /* 造句練習詞片同歌曲詞例句嘅拆詞卡都有收藏星，索引一定要
     掃埋，唔係收藏咗會變成認唔到出處嘅 bw: 記錄（2026-12-21
     最強 audit 搵到）。日後新增有拆詞卡嘅入口，呢度要跟住加。 */
  (gram.exercises || []).forEach(function (ex) {
    scan(ex.words, "造句練習・精選題",
      { th: ex.answer_th, rom: ex.answer_rom, zh: ex.answer_zh, th_m: ex.answer_th_m || null, rom_m: ex.answer_rom_m || null });
  });
  (extras.slang.entries || []).forEach(function (e) {
    scan(e.words, "俚語", srcOf(e));
    if (e.example) scan(e.example.words, "俚語", srcOf(e.example));
  });
  (extras.songs.songs || []).forEach(function (song) {
    (song.chorus_lines || []).concat(song.lines || []).forEach(function (l) {
      scan(l.words, song.title, srcOf(l));
    });
    (song.vocab || []).forEach(function (v) {
      if (v.example) scan(v.example.words, song.title + "・重點詞例句", srcOf(v.example));
    });
  });
  ((extras.appendix && extras.appendix.sections) || []).forEach(function (sec) {
    (sec.examples || []).forEach(function (e) { scan(e.breakdown, "附錄・" + sec.title_zh, srcOf(e)); });
  });
  /* 直接對返候選條目：中文解釋完全一樣最高分，其次核心一樣，
     再其次意思詞重疊數量。冇任何重疊就唔對（唔同意思唔夾埋）。 */
  Object.keys(ident).forEach(function (k) {
    var id = ident[k], best = null, bestScore = 0;
    (candByTh[id.th] || []).forEach(function (c) {
      var score = 0;
      if (c.zh === id.zh) score = 100;
      else {
        var shared = 0;
        id.tokens.forEach(function (t) { if (c.tokenSet[t]) shared++; });
        score = shared * 10 + (c.core === id.core ? 5 : 0);
      }
      if (score > 0 && (score > bestScore || (score === bestScore && best && c.prio < best.prio))) {
        best = c; bestScore = score;
      }
    });
    id.target = best;
  });
  /* 串連對返：未對上嘅身份如果同意義詞同一個已對上嘅同泰文
     身份有重疊（例如ได้「得呀」同「得／可以」），跟埋去
     同一條條目，令同一詞唔同寫法狀態一致。行幾輪直到穩定。 */
  for (var round = 0; round < 5; round++) {
    var byTh = {}, changed = false;
    Object.keys(ident).forEach(function (k) {
      (byTh[ident[k].th] = byTh[ident[k].th] || []).push(ident[k]);
    });
    Object.keys(byTh).forEach(function (th) {
      var list = byTh[th];
      list.forEach(function (id) {
        if (id.target) return;
        var best = null, bestShared = 0;
        list.forEach(function (other) {
          if (!other.target || other === id) return;
          var otherTokens = {};
          other.tokens.forEach(function (t) { otherTokens[t] = 1; });
          var shared = 0;
          id.tokens.forEach(function (t) { if (otherTokens[t]) shared++; });
          if (shared > bestShared) { bestShared = shared; best = other; }
        });
        if (best) { id.target = best.target; changed = true; }
      });
    });
    if (!changed) break;
  }
  BD_IDENT = ident;
  var aliasMap = {};
  Object.keys(ident).forEach(function (k) {
    var id = ident[k];
    if (id.target) aliasMap[k] = { kind: id.target.kind, key: id.target.key };
  });
  /* 對唔上嘅：同一泰文、意思詞有重疊嘅寫法變體登記做同一組，
     狀態同步、收藏頁只出一張（union-find 分組）。 */
  var parent = {};
  Object.keys(ident).forEach(function (k) { if (!ident[k].target) parent[k] = k; });
  function findRoot(x) {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  }
  var unByTh = {};
  Object.keys(parent).forEach(function (k) {
    (unByTh[ident[k].th] = unByTh[ident[k].th] || []).push(k);
  });
  Object.keys(unByTh).forEach(function (th) {
    var list = unByTh[th];
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        var a = ident[list[i]], bTokens = {};
        ident[list[j]].tokens.forEach(function (t) { bTokens[t] = 1; });
        var share = a.tokens.some(function (t) { return bTokens[t]; });
        if (share) parent[findRoot(list[i])] = findRoot(list[j]);
      }
    }
  });
  var groups = {};
  Object.keys(parent).forEach(function (k) {
    var r = findRoot(k);
    (groups[r] = groups[r] || []).push(k);
  });
  var dupGroupsList = Object.keys(groups).map(function (r) { return groups[r]; })
    .filter(function (keys) { return keys.length > 1; });
  /* alias 登記、bw 收藏搬移、變體分組、星星升級同 bd-alias
     嗰條路共用 applyBreakdownTail，邊條路先到就邊條套用。 */
  applyBreakdownTail(aliasMap, dupGroupsList);
}
function catLearned(catId) {
  var keys = PROGRESS_INDEX.catKeys && PROGRESS_INDEX.catKeys[catId];
  if (!keys) return 0;
  var n = 0;
  for (var i = 0; i < keys.length; i++) if (Store.has("lp", keys[i])) n++;
  return n;
}
function bankLearnedCount() {
  var keys = PROGRESS_INDEX.bankKeys;
  if (!keys) return Store.count("lw");
  var n = 0;
  for (var i = 0; i < keys.length; i++) if (Store.has("lw", keys[i])) n++;
  return n;
}
function homeProgressHtml() {
  if (!META) return "";
  return "已學句子 <b>" + Store.count("lp") + "</b> / " + META.stats.phrases +
    " ・ 已學詞語 <b>" + bankLearnedCount() + "</b> / " + META.vocabStats.words +
    " ・ 收藏 <b>" + favTotalCount() + "</b> 項" +
    ' ・ <a href="#/backup">備份／還原進度</a>';
}
function unlearnedPhraseCount() {
  var ck = PROGRESS_INDEX.catKeys;
  if (!ck) return null;
  var n = 0;
  Object.keys(ck).forEach(function (cid) {
    ck[cid].forEach(function (k) { if (!Store.has("lp", k)) n++; });
  });
  return n;
}
function refreshProgressBits() {
  $all("[data-prog-cat]").forEach(function (el) {
    el.textContent = "已學 " + catLearned(el.getAttribute("data-prog-cat")) + " / " + el.getAttribute("data-prog-total") + " 句";
  });
  $all("[data-prog-home]").forEach(function (el) { setHtml(el, homeProgressHtml()); });
  $all("[data-learned-badge]").forEach(function (el) {
    var parts = el.getAttribute("data-learned-badge").split(":");
    el.hidden = !Store.has(parts[0], parts.slice(1).join(":"));
  });
  $all("[data-drawer-fav]").forEach(function (el) { el.textContent = favTotalCount() + " 項"; });
  $all("[data-prog-unlearned]").forEach(function (el) {
    var n = unlearnedPhraseCount();
    if (n !== null) el.textContent = n;
  });
  /* 弱項分析面板：登記表（分類索引）載好或者進度有變嗰陣
     原地更新，唔好停喺「分類計緊…」或者舊數字。 */
  if (typeof META !== "undefined" && META && typeof weakPanelHtml === "function") {
    $all("[data-weak-panel]").forEach(function (el) { setHtml(el, weakPanelHtml(META)); });
  }
}
function continueHtml() {
  var last = Store.data().last;
  if (!last || !last.hash || last.hash === "#/" || last.hash === "#") return "";
  return '<a class="rowlink" href="' + esc(last.hash) + '"><span class="grow"><span class="t">繼續學習</span><br><span class="d">上次睇到：' + esc(last.label || "上次嗰頁") + '</span></span>' + ICON_CHEV + "</a>";
}
function catVocabCard(cat, v) {
  var key = wordKey(v);
  return '<article class="card"><div class="zh">' + esc(v.zh) + "</div>" + thHtml(v.th) +
    '<div class="romline rom">' + esc(v.rom) + "</div>" +
    (v.example_zh ? '<p class="note">' + esc(v.example_zh) + "</p>" : "") +
    (v.note_zh ? '<p class="note">' + esc(v.note_zh) + "</p>" : "") +
    '<div class="spkrow">' + spkBtn(v.th, false) + spkBtn(v.th, true) + learnBtn("lw", key) + favBtn("fw", key) + "</div></article>";
}

var detailSeq = 0;
function phraseCard(p, catTitle, key) {
  detailSeq += 1;
  var did = "pd" + detailSeq;
  var th = phraseTh(p), rom = phraseRom(p);
  return '<article class="card">' +
    (catTitle ? '<div class="xs dim" style="margin-bottom:2px">' + esc(catTitle) + "</div>" : "") +
    '<div class="zh">' + esc(p.zh) + (key ? ' <span class="badge gold" data-learned-badge="lp:' + esc(key) + '"' + (Store.has("lp", key) ? "" : " hidden") + ">學咗</span>" : "") + "</div>" +
    gThHtml(p) +
    gRomHtml(p) +
    '<div class="spkrow">' + spkBtn(th, false, null, gPair(p)) + spkBtn(th, true, null, gPair(p)) +
      '<button class="toggle" data-toggle="' + did + '" aria-expanded="false">拆詞＋例句 ▾</button>' +
      (key ? learnBtn("lp", key) + favBtn("fp", key) : "") + "</div>" +
    '<div class="detail" id="' + did + '" style="display:none">' +
      wordsHtml(p.words, "逐詞拆解（撳卡朗讀，撳星收藏）", true) + exampleHtml(p.example, p.th) +
      (p.note_zh ? '<p class="note">' + esc(p.note_zh) + "</p>" : "") +
    "</div></article>";
}
/* 展開區（拆詞＋例句／例句＋備註／例句＋拆詞）自動收合，雙向都得：
   展開嗰陣用 IntersectionObserver 觀察住嗰區；用戶無論向下滑
   （成區過咗畫面頂，底邊 <= 0）定向上滑（成區跌出畫面底，
   頂邊 >= 畫面高度），只要成區完全離開畫面就自動收合，
   唔好一路佔住版面。仲有任何部分喺畫面入面就唔收。
   前提係嗰區展開之後入過畫面（detailSeen）：撳展開嗰陣個掣
   喺畫面最底、展開區成區喺畫面下方未入過嚟嘅，唔好一展開
   就即刻收返；等佢入過畫面、再完全離開，先至收。
   補償捲動位置要分方向：
   - 成區喺畫面上方收合：下面內容會向上移，所以即刻將捲動
     位置減返成區高度，眼前內容唔彈位；滾輪緩動進行中嘅話
     目標位置都要一齊平移（adjustPageScrollAnim）。
   - 成區喺畫面下方收合：收起只影響畫面下方嘅版面高度，
     眼前內容本身唔會移，千祈唔好補償，補咗反而會彈位。 */
function setToggleBtn(el, open) {
  var t = document.querySelector('[data-toggle="' + el.id + '"]');
  if (!t) return;
  t.textContent = t.textContent.replace(open ? "▾" : "▴", open ? "▴" : "▾");
  t.setAttribute("aria-expanded", open ? "true" : "false");
}
var detailSeen = typeof WeakSet === "function" ? new WeakSet() : null;
function markDetailSeen(el) { if (detailSeen) detailSeen.add(el); else el.__detailSeen = true; }
function detailWasSeen(el) { return detailSeen ? detailSeen.has(el) : !!el.__detailSeen; }
function clearDetailSeen(el) { if (detailSeen) detailSeen.delete(el); else el.__detailSeen = false; }
var detailObserver = ("IntersectionObserver" in window) ? new IntersectionObserver(function (entries) {
  entries.forEach(function (entry) {
    var el = entry.target;
    if (!el.isConnected) { detailObserver.unobserve(el); clearDetailSeen(el); return; }
    if (entry.isIntersecting) { markDetailSeen(el); return; }
    if (!detailWasSeen(el)) return; /* 未入過畫面，唔好收 */
    var rect = entry.boundingClientRect;
    if (rect.bottom <= 0) collapseDetail(el, true);                    /* 向下滑走咗 */
    else if (rect.top >= window.innerHeight) collapseDetail(el, false); /* 向上滑走咗 */
  });
}, { threshold: 0 }) : null;
function watchAutoCollapse(el) {
  /* 即刻量一次：展開區有任何部分喺畫面入面就當入過畫面，
     唔好等 observer 回調——用戶展開完即刻快速滑走嗰陣，
     回調嚟到嗰區已經離開畫面，冇呢步就會漏收。 */
  var rect = el.getBoundingClientRect();
  if (rect.bottom > 0 && rect.top < window.innerHeight) markDetailSeen(el);
  else clearDetailSeen(el);
  if (detailObserver) detailObserver.observe(el);
}
function unwatchAutoCollapse(el) {
  if (detailObserver) detailObserver.unobserve(el);
  clearDetailSeen(el);
}
/* 靜靜收埋容器入面所有自動收合區（.detail 同 details.gsec）：
   大區塊收合或者跳轉之前叫，唔好等 observer 見到佢哋突然
   消失誤判捲離畫面而補償捲動搞到彈位。 */
function closeAutoCollapseInside(root) {
  root.querySelectorAll(".detail").forEach(function (el) {
    if (el.style.display === "none") return;
    el.style.display = "none";
    setToggleBtn(el, false);
    unwatchAutoCollapse(el);
  });
  root.querySelectorAll("details.gsec[open]").forEach(function (det) {
    var body = det.querySelector(".gsec-body");
    if (body) unwatchAutoCollapse(body);
    det.open = false;
  });
}
function collapseDetail(el, aboveViewport) {
  /* 淨係 .gsec-body 本身捲離先收成節；節入面巢狀 .detail
     捲離只收自己，唔好成節陪葬。 */
  var det = (el.classList && el.classList.contains("gsec-body") && el.closest)
    ? el.closest("details.gsec") : null;
  var h;
  /* focus 喺收合區入面（例如 drill 答完 focus 喺 feedback）：
     收合前搬去 summary／展開掣，唔好跌返 body 由頁頂 Tab。 */
  if (det && !det.open) { unwatchAutoCollapse(el); return; }
  if (!det && el.style.display === "none") return;
  var active = document.activeElement;
  if (active && el.contains && el.contains(active)) {
    var anchor = det ? det.querySelector("summary")
      : document.querySelector('[data-toggle="' + el.id + '"]');
    if (anchor && anchor.focus) anchor.focus({ preventScroll: true });
  }
  if (det) {
    var before = det.getBoundingClientRect().height;
    unwatchAutoCollapse(el);
    closeAutoCollapseInside(det);
    det.open = false;
    h = before - det.getBoundingClientRect().height;
  } else {
    h = el.getBoundingClientRect().height + 8; /* +8 係 .detail 嘅 margin-top */
    el.style.display = "none";
    setToggleBtn(el, false);
    unwatchAutoCollapse(el);
  }
  if (aboveViewport && h > 0 && window.scrollY > 0) {
    var dy = -Math.min(h, window.scrollY);
    adjustPageScrollAnim(dy);
    window.scrollBy(0, dy);
  }
}
/* details.gsec（逐課／文法講解／附錄節）同 .detail 一樣捲離
   畫面自動收合：觀察 body 唔係成個 details，summary 喺畫面
   底邊、body 未入過畫面嗰陣唔會即刻收返。toggle 事件程式
   改 .open 都會觸發，chip 跳轉開節都覆蓋到。容器層
   （.gblock 大區塊、收藏分組、全部對話分段）唔 auto 收。 */
document.addEventListener("toggle", function (ev) {
  var det = ev.target;
  if (!det.classList) return;
  if (!det.classList.contains("gsec")) {
    /* 容器層（收藏分組、全部對話）手動收合：靜靜收埋入面
       自動收合區，唔好俾 observer 誤判捲離而補償彈位。 */
    if (!det.open) closeAutoCollapseInside(det);
    return;
  }
  var body = det.querySelector(".gsec-body");
  if (!body) return;
  if (det.open) watchAutoCollapse(body);
  else { unwatchAutoCollapse(body); closeAutoCollapseInside(det); }
}, true);
document.addEventListener("click", function (ev) {
  var t = ev.target.closest ? ev.target.closest("[data-toggle]") : null;
  if (!t) return;
  var el = document.getElementById(t.getAttribute("data-toggle"));
  if (!el) return;
  var open = el.style.display !== "none";
  if (open) {
    el.style.display = "none";
    setToggleBtn(el, false);
    unwatchAutoCollapse(el);
  } else {
    el.style.display = "";
    setToggleBtn(el, true);
    watchAutoCollapse(el);
  }
});
/* 學咗／收藏掣：即場切換 Store 同掣嘅樣，唔成頁重繪（唔會跳返去頂）。
   同一條內容喺畫面出現幾次（搜尋結果＋分類頁嗰種同頁重複，
   或者內容相同嘅重複條目）全部一齊同步，唔會一處已收藏、
   另一處冇。章節標題行入面嘅星星掣要 preventDefault，
   唔好撳收藏嗰陣順手收合／展開嗰節。 */
document.addEventListener("click", function (ev) {
  var b = ev.target.closest ? ev.target.closest("[data-lp],[data-lw],[data-fp],[data-fw],[data-fx]") : null;
  if (!b) return;
  /* 收藏／學咗掣淨係切換狀態，唔可以順手觸發任何導航或者
     收合：preventDefault 擋 summary 開合同連結預設行為，
     唔好撳收藏跳咗去第二頁（2026-12-21 用戶投訴）。 */
  ev.preventDefault();
  var kind = ["lp", "lw", "fp", "fw", "fx"].filter(function (k) { return b.hasAttribute("data-" + k); })[0];
  var key = b.getAttribute("data-" + kind);
  var on = Store.toggle(kind, key);
  /* 拆詞星：對得上詞庫嗰陣用條目 key，但舊 bw: key 可能仲
     留喺 fx（備份還原、索引未建好嗰陣收藏）。開／關嗰陣一併
     清走 bw:，唔好取消咗收藏、refresh 之後粒星又著返。 */
  var bwKey = b.getAttribute("data-bw");
  if (bwKey && !(kind === "fx" && key === bwKey)) Store.set("fx", bwKey, false);
  var dupKind = kind === "lp" ? "fp" : kind === "lw" ? "fw" : kind;
  var keys = [key].concat(FAV_DUP[dupKind + ":" + key] || []);
  /* 內容相同嘅重複條目一齊開／關，唔好重複收藏 */
  keys.slice(1).forEach(function (k) { Store.set(kind, k, on); });
  /* 詞彙全量 SRS：標記學咗即入詞彙溫習池（聽日到期，
     重複條目淨係一個代表 key 入池）；取消學咗移出池。
     已經喺錯題本嘅詞唔重複入池（單一排程，見 store.js）。 */
  if (kind === "lw") {
    if (on) { if (Store.enrollSrs(key, 1)) Store.save(); }
    else Store.dropSrs(key);
  }
  /* 星彈淨俾撳嗰粒、淨加入收藏嗰下；syncFavBtn 同步去重
     嗰啲唔彈，取消收藏唔彈。reduced-motion 直接唔加 pop：
     CSS 熄咗 animation，animationend 永遠唔嚟，listener 會
     一直留喺粒掣度累積。正常模式用具名 handler，重新觸發
     前先移除舊嗰個，end／cancel 都清理，唔累積。 */
  if (on && (kind === "fp" || kind === "fw" || kind === "fx") &&
      !(typeof reduceMotion === "function" && reduceMotion())) {
    var clearPop = function () {
      b.classList.remove("pop");
      b.removeEventListener("animationend", clearPop);
      b.removeEventListener("animationcancel", clearPop);
    };
    if (b._clearPop) b._clearPop();
    b._clearPop = clearPop;
    b.classList.remove("pop");
    void b.offsetWidth; /* 重新觸發 animation */
    b.classList.add("pop");
    b.addEventListener("animationend", clearPop);
    b.addEventListener("animationcancel", clearPop);
  }
  keys.forEach(function (k) {
    $all('[data-' + kind + '="' + k + '"]').forEach(function (x) {
      if (kind === "lp" || kind === "lw") {
        x.classList.toggle("on", on);
        x.textContent = on ? "✓ 學咗" : "標記學咗";
        x.setAttribute("aria-pressed", on ? "true" : "false");
      } else {
        syncFavBtn(x, on);
      }
    });
  });
  updateFavGroupCounts();
  refreshProgressBits();
  /* 即時反饋：收藏成功講明去邊度睇返，唔好令用戶撳完唔知
     收藏咗嘅嘢去咗邊；取消收藏／取消學咗係移除動作，用紅色
     警示 toast（2026-12-28 用戶要求，相似動作同理）；存唔到
     （私密模式／封鎖網站資料）要即刻警告，唔好等佢閂咗再開
     先發現唔見晒。標記學咗出青綠成功 toast（2026-12-29
     用戶報 bug：取消有、標記冇，唔對稱；之前刻意唔彈嘅
     決定作廢）。 */
  if (Store.saveFailed()) {
    toast({ type: "error", title: "儲存唔到", detail: "瀏覽器唔俾呢個網站存進度（可能係私密模式，或者封鎖咗網站資料）。今次開住先有效，閂咗會唔見。唔好用私密模式開，或者去瀏覽器設定容許呢個網站儲存資料。" });
  } else if (kind === "fp" || kind === "fw" || kind === "fx") {
    if (on) toast({ type: "success", title: "已收藏 ★", detail: "喺選單「我嘅收藏」睇返", ms: TOAST_MS.short });
    else toast({ type: "error", title: "已取消收藏", detail: "呢項已經喺「我嘅收藏」移除", ms: TOAST_MS.short });
  } else if (kind === "lp" || kind === "lw") {
    if (on) toast({ type: "success", title: "已標記學咗 ✓", detail: kind === "lw" ? "呢個詞入咗詞彙溫習池，聽日到期溫" : "呢句計入學咗進度", ms: TOAST_MS.short });
    else toast({ type: "error", title: "已取消學咗", detail: "呢項唔再計入學咗進度", ms: TOAST_MS.short });
  }
});
function dialogueHtml(dlg, withSpeak) {
  var lines = dlg.lines.map(function (l) {
    return '<div class="dline"><div class="who">' + esc(l.speaker) + '</div><div style="flex:1;min-width:0">' +
      thHtml(l.th) +
      '<div class="romline rom">' + esc(l.rom) + "</div>" +
      '<div class="small">' + esc(l.zh) + "</div>" +
      (withSpeak ? '<div class="spkrow">' + spkBtn(l.th, false) + spkBtn(l.th, true) + favBtnFx(dialogueKey(l)) + "</div>" : "") +
      (l.words && l.words.length ? '<div style="margin-top:6px">' + wordsHtml(l.words, null) + "</div>" : "") +
      "</div></div>";
  }).join("");
  return '<h3 class="sec">' + esc(dlg.title_zh) + "</h3>" + lines;
}
/* 成段朗讀區塊（取代舊時嘅 MP3 播放器）：標籤 + 一個掣，撳落去用裝置
   泰文語音逐句讀出 texts；mode="slow" 慢速跟讀，"natural" 自然對話。 */
function seqBlock(label, texts, mode, pair) {
  return '<div class="audiolabel">' + esc(label) + '</div><div class="spkrow" style="margin-top:6px">' +
    seqBtn(texts, mode, mode === "slow" ? "逐句慢讀" : "成段讀出", pair) + "</div>";
}
