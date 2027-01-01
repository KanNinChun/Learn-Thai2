/* ================================================================
   收藏去重登記表（registry.json）產生器 — 維護工具共用
   ----------------------------------------------------------------
   做咩：由五份資料計出一份細登記表 assets/data/registry.json
   （約 58KB），入面有：
     ・counts：句子／詞庫詞／分類詞數量（同 meta.json 對數，
       對唔上網站就知登記表過期，自動行返舊路載大份資料）
     ・bankKeys：詞庫詞全部收藏 key（主頁「已學詞語」計數用）
     ・dupGroups：內容相同嘅重複條目分組（fp 句子／fw 詞語／
       fx 其他），收藏／學咗狀態同步同去重計數靠佢
     ・weakCats：主頁弱項分析用嘅分類索引——labels 係
       [分類名, 撳入去嘅路由] 清單，byKey 用條目 id 數字做
       陣列位置指返 labels 邊一格（p 句子／w 詞語／a 情景答案／
       f 功能詞／t 基本句型／e 精選造句，gs 用章節 slug 做 key）。
       主頁唔載大份資料都知錯題屬邊個分類；數字價錢 pr: 同
       詞彙測驗 qz: 唔使入表，主頁 code 直接認。

   點解要有佢：以前開頁要喺背景載 data.json（2.5MB）＋
   vocab.json（1.9MB）＋ extras.json，先登記到邊啲條目係同一
   內容、主頁收藏數字先計得準。有咗登記表，已經係 v3 進度嘅
   用戶開頁淨係載 meta.json＋registry.json（合共約 78KB），
   大份資料入到嗰頁先按需載入。舊格式進度（v1 序號／v2 hash
   key）遷移仍然要大份資料，網站會自動行返舊路，唔受影響。

  邊個產生佢：tools/assign-ids.js 每次派完 id 順手重新產生；
   tools/validate-data.js 會重新計一次同檔案對照，唔一致就
   報錯（即係改咗內容未跑 assign-ids）。唔好手改 registry.json。

   ⚠️ favContentKey 嘅正規化規則必須同 assets/js/render.js 入面嗰個
   favContentKey 一模一樣，唔係登記表分組同網站即場登記會唔
   一致。改其中一邊，記得改埋另一邊。
   ================================================================ */
"use strict";

/* 內容身份正規化：同 assets/js/render.js favContentKey 保持一致。
   句子（fp）成句泰文一樣就係同一句；詞語／其他（fw／fx）
   要連正規化中文一齊比對，同泰文唔同意思唔會夾埋。 */
function favContentKey(kind, th, zh) {
  var nth = String(th || "").replace(/[\s，。！？、；：「」『』（）()·・…]+/g, "");
  if (kind === "fp") return nth;
  var nzh = String(zh || "").replace(/[\s，。！？、；：「」『』（）()·・…]+/g, "")
    .replace(/今天/g, "今日").replace(/噚日|琴日/g, "尋日");
  return nth + "\u0001" + nzh;
}

/* 一批條目入面，內容相同嘅分做一組（淨係留低 2 條以上嘅組）。
   分組次序跟資料出現次序，方便 validator 逐字對照。 */
function dupGroupsOf(kind, items) {
  var byContent = {}, order = [];
  items.forEach(function (it) {
    if (!it.key || !it.th) return;
    var ck = favContentKey(kind, it.th, it.zh);
    if (!byContent[ck]) { byContent[ck] = []; order.push(ck); }
    byContent[ck].push(it.key);
  });
  return order.map(function (ck) { return byContent[ck]; })
    .filter(function (keys) { return keys.length > 1; });
}

function buildRegistry(data, vocab, scen, gram, extras) {
  var phraseItems = [], wordItems = [], bankKeys = [], bankSeen = {};
  data.categories.forEach(function (c) {
    c.phrases.forEach(function (p) { phraseItems.push({ key: "ph:" + p.id, th: p.th, zh: p.zh }); });
    (c.vocab || []).forEach(function (w) { wordItems.push({ key: "wd:" + w.id, th: w.th, zh: w.zh }); });
  });
  var catVocabCount = wordItems.length;
  vocab.groups.forEach(function (g) {
    g.words.forEach(function (w) {
      wordItems.push({ key: "wd:" + w.id, th: w.th, zh: w.zh });
      var k = "wd:" + w.id;
      if (!bankSeen[k]) { bankSeen[k] = 1; bankKeys.push(k); }
    });
  });

  /* fx 分四批登記，同 assets/js/data.js 載入每份資料嗰陣嘅分批一致：
     data 對話句、scenarios 全部、grammar 全部、extras 全部。 */
  var dialogueItems = [];
  data.categories.forEach(function (c) {
    (c.dialogue.lines || []).forEach(function (l) {
      dialogueItems.push({ key: "dl:" + l.id, th: l.th, zh: l.zh });
    });
  });
  var scenItems = [];
  scen.scenarios.forEach(function (sc) {
    sc.exchanges.forEach(function (e) {
      scenItems.push({ key: "sq:" + e.ask.id, th: e.ask.th, zh: e.ask.zh });
      e.answers.forEach(function (a) { scenItems.push({ key: "sa:" + a.id, th: a.th, zh: a.zh }); });
    });
    (sc.full_dialogue || []).forEach(function (l) {
      scenItems.push({ key: "dl:" + l.id, th: l.th, zh: l.zh });
    });
  });
  var gramItems = [];
  ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
    g.items.forEach(function (w) { gramItems.push({ key: "gf:" + w.id, th: w.th, zh: w.zh }); });
  });
  (gram.sentence_patterns || []).forEach(function (sp) {
    gramItems.push({ key: "gp:" + sp.id, th: sp.th, zh: sp.zh });
  });
  (gram.sections || []).forEach(function (sec) {
    gramItems.push({ key: "gs:" + sec.id, th: sec.title_zh, zh: sec.pattern_zh });
  });
  (gram.exercises || []).forEach(function (ex) {
    gramItems.push({ key: "ex:" + ex.id, th: ex.answer_th, zh: ex.answer_zh });
  });
  var extrasItems = [];
  (extras.slang.entries || []).forEach(function (e) {
    extrasItems.push({ key: "sg:" + e.id, th: e.th, zh: e.zh });
  });
  (extras.songs.songs || []).forEach(function (song) {
    (song.vocab || []).forEach(function (v) {
      extrasItems.push({ key: "sv:" + v.id, th: v.th, zh: v.zh });
    });
    (song.chorus_lines || []).concat(song.lines || []).forEach(function (l) {
      extrasItems.push({ key: "sn:" + l.id, th: l.th, zh: l.zh });
    });
  });
  ((extras.appendix && extras.appendix.sections) || []).forEach(function (sec) {
    extrasItems.push({ key: "ap:" + sec.id, th: sec.title_zh, zh: sec.pattern_zh });
  });
  (extras.quiz.questions || []).forEach(function (q) {
    extrasItems.push({ key: "qz:" + q.id, th: q.question_zh, zh: q.explain_zh });
  });

  /* 弱項分析分類索引：同一分類（例如餐廳點餐）嘅句子同分類
     詞彙指返同一格，錯題加埋一齊計先睇得出邊類最弱；詞庫詞
     按詞組、情景答案按情景、文法按功能詞／句型／講解章節。
     陣列位置＝id 數字減一，冇嗰個 id（刪走咗）嗰格留 null，
     主頁遇到就當對唔返分類、老實計入未分類數，唔亂估。 */
  var weakLabels = [], weakLabelAt = {};
  function weakLabel(label, href) {
    var k = label + "\u0001" + href;
    if (weakLabelAt[k] === undefined) {
      weakLabelAt[k] = weakLabels.length;
      weakLabels.push([label, href]);
    }
    return weakLabelAt[k];
  }
  var weakByKey = { p: [], w: [], a: [], f: [], t: [], e: [], gs: {} };
  function weakPut(kind, id, labelIdx) {
    var m = /-(\d+)$/.exec(String(id || ""));
    if (!m) return;
    var at = parseInt(m[1], 10) - 1;
    while (weakByKey[kind].length <= at) weakByKey[kind].push(null);
    weakByKey[kind][at] = labelIdx;
  }
  data.categories.forEach(function (c) {
    var li = weakLabel(c.title_zh, "#/category/" + c.id);
    c.phrases.forEach(function (p) { weakPut("p", p.id, li); });
    (c.vocab || []).forEach(function (w) { weakPut("w", w.id, li); });
  });
  vocab.groups.forEach(function (g) {
    var li = weakLabel("詞語・" + g.title_zh, "#/vocab/" + g.id);
    g.words.forEach(function (w) { weakPut("w", w.id, li); });
  });
  scen.scenarios.forEach(function (sc) {
    var li = weakLabel("情景・" + sc.title_zh, "#/scenario/" + sc.id);
    sc.exchanges.forEach(function (e) {
      e.answers.forEach(function (a) { weakPut("a", a.id, li); });
    });
  });
  var funcLi = weakLabel("實用功能詞", "#/grammar/function-words");
  ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
    g.items.forEach(function (w) { weakPut("f", w.id, funcLi); });
  });
  var patternLi = weakLabel("文法・基本句型", "#/grammar/patterns");
  (gram.sentence_patterns || []).forEach(function (sp) { weakPut("t", sp.id, patternLi); });
  (gram.sections || []).forEach(function (sec) {
    weakByKey.gs[sec.id] = weakLabel("文法・" + sec.title_zh, "#/grammar");
  });
  var exerciseLi = weakLabel("精選造句", "#/practice/exercises");
  (gram.exercises || []).forEach(function (ex) { weakPut("e", ex.id, exerciseLi); });

  return {
    v: 1,
    counts: {
      phrases: phraseItems.length,
      words: bankKeys.length,
      catVocab: catVocabCount
    },
    bankKeys: bankKeys,
    weakCats: { labels: weakLabels, byKey: weakByKey },
    dupGroups: {
      fp: dupGroupsOf("fp", phraseItems),
      fw: dupGroupsOf("fw", wordItems),
      fx: dupGroupsOf("fx", dialogueItems)
        .concat(dupGroupsOf("fx", scenItems))
        .concat(dupGroupsOf("fx", gramItems))
        .concat(dupGroupsOf("fx", extrasItems))
    }
  };
}


/* ================================================================
   拆詞收藏對照表（bd-alias.json）產生器（2026-12-28 效能實測）
   ----------------------------------------------------------------
   做咩：預先計好「拆詞身份 bw:<hash> → 對得上嘅詞庫／分類
   詞彙／功能詞／歌曲重點詞條目 key」對照，同埋對唔上嘅
   寫法變體分組，寫入 assets/data/bd-alias.json（約 80KB，
   brotli 約 24KB）。網站第一次 render 拆詞卡嗰陣淨係載
   呢份細檔就知每粒星應該用邊條 key，唔使為咗起索引
   背景載齊五份資料（合共約 9MB 原始、brotli 約 636KB）
   再掃全站拆解位（Node 實測 buildBreakdownIndex 135ms，
   手機更耐，仲會同用戶撳緊嘅頁搶主線程）。
   收藏頁要顯示拆詞出處，仍然會載齊資料即場起完整索引
   （BD_IDENT），嗰條路冇變；bd-alias 載唔到／數字對唔上
   嗰陣網站自動退返舊路起完整索引，星星照樣升級。

   ⚠️ 下面 bdCore／bdTokens／BD_SYN／contentHash 同掃描、
   配對、串連、union-find 規則，必須同 assets/js/render.js
   入面 buildBreakdownIndex 一模一樣，唔係預算對照同網站
   即場起嘅索引會唔一致（收藏狀態可能分叉）。改其中一邊，
   記得改埋另一邊；validate-data 會重新計一次對照檔案，
   probe 亦會將呢份對照同網站即場起嘅索引逐項對比。
   ================================================================ */
function bdContentHash(str) {
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
function bdCore(zh) {
  var s = String(zh == null ? "" : zh);
  var c = s.replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (c) return c;
  var inner = s.replace(/[（）()]/g, "").trim();
  return inner.split(/[：:=＝]/)[0].trim() || inner;
}
var BD_SYN = {
  "係": "是", "唔": "不", "冇": "沒", "邊度": "哪裡", "邊": "哪", "邊個": "哪個",
  "呢個": "這個", "呢度": "這裡", "呢啲": "這些", "嗰個": "那個", "嗰度": "那裡",
  "嗰啲": "那些", "嚟": "來", "俾": "給", "嘅": "的", "喺": "在", "仲": "還",
  "點樣": "怎麼", "咩": "什麼", "乜嘢": "什麼", "幾多": "多少", "點解": "為什麼",
  "而家": "現在", "依家": "現在", "尋日": "昨天", "聽日": "明天", "今日": "今天", "咗": "了"
};
function bdNormToken(t) {
  t = t.replace(/[？?。！!…]+$/, "");
  if (t.length > 1) t = t.replace(/呀$/, "");
  if (BD_SYN[t]) return BD_SYN[t];
  t = t.replace(/女聲/g, "女仔").replace(/男聲/g, "男仔")
       .replace(/女性/g, "女仔").replace(/男性/g, "男仔")
       .replace(/語尾/g, "尾音");
  return BD_SYN[t] || t;
}
function bdTokens(zh) {
  var seen = {}, out = [];
  bdCore(zh).split(/[／、，;；\/·・：:…\s]+/).forEach(function (t) {
    t = bdNormToken(t.trim());
    if (t && !seen[t]) { seen[t] = 1; out.push(t); }
  });
  return out;
}
function bdKeyOf(w) { return "bw:" + bdContentHash(String(w.th) + "\u0001" + bdCore(w.zh)); }
/* 舊 gloss 寫法 → 新寫法（數字「一 1」改純中文、重複 gloss
   「久、久」改寫一次）：⚠️ 必須同 assets/js/store.js
   LEGACY_GLOSS_ALIASES 一模一樣，改一邊改埋另一邊，tests
   有交叉對照。舊 bw: 身份靠呢張表入 bd-alias，網站套用
   對照嗰陣將舊收藏搬去新身份對應嘅條目，唔會唔見。 */
var LEGACY_GLOSS_ALIASES = [
  ["ศูนย์", "零 0", "零"], ["หนึ่ง", "一 1", "一"], ["สอง", "二 2", "二"],
  ["สาม", "三 3", "三"], ["สี่", "四 4", "四"], ["ห้า", "五 5", "五"],
  ["หก", "六 6", "六"], ["เจ็ด", "七 7", "七"], ["แปด", "八 8", "八"],
  ["เก้า", "九 9", "九"], ["สิบ", "十 10", "十"], ["สิบเอ็ด", "十一 11", "十一"],
  ["ยี่สิบ", "二十 20", "二十"], ["ยี่สิบเอ็ด", "二十一 21", "二十一"],
  ["สามสิบ", "三十 30", "三十"], ["ร้อย", "百 100", "百"],
  ["พัน", "千 1,000", "千"], ["หมื่น", "萬 10,000", "萬"],
  ["แสน", "十萬 100,000", "十萬"], ["ล้าน", "百萬 1,000,000", "百萬"],
  ["นาน", "久、久", "久"], ["เลิกงาน", "下班／下班", "下班"],
  ["กับ", "和、和", "和"], ["นิดเดียว", "一點點／一點點", "一點點"],
  ["หมด", "完／完（gin mâi mòt＝吃不完）", "完（gin mâi mòt＝吃不完）"],
  ["เก็บ", "收起／收起（gèp wái＝忍在心裡）", "收起（gèp wái＝忍在心裡）"]
];
function bdWordKey(w) {
  if (!w || !w.th) return null;
  return w.id ? "wd:" + w.id : "wd:" + bdContentHash(String(w.th) + "\u0001" + String(w.zh || ""));
}
function bdFxKey(type, item) {
  if (!item) return null;
  if (item.id) return type + ":" + item.id;
  return type + ":" + bdContentHash(String(item.th || "") + "\u0001" + String(item.zh || ""));
}

function buildBdAlias(data, bank, scen, gram, extras) {
  var candByTh = {};
  function addCand(kind, key, th, zh, prio) {
    if (!key || !th) return;
    var tokenSet = {};
    bdTokens(zh).forEach(function (t) { tokenSet[t] = 1; });
    (candByTh[th] = candByTh[th] || []).push(
      { kind: kind, key: key, zh: zh, core: bdCore(zh), tokenSet: tokenSet, prio: prio });
  }
  bank.groups.forEach(function (g) {
    g.words.forEach(function (w) { addCand("fw", bdWordKey(w), w.th, w.zh, 0); });
  });
  ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
    g.items.forEach(function (w) { addCand("fx", bdFxKey("gf", w), w.th, w.zh, 1); });
  });
  data.categories.forEach(function (c) {
    (c.vocab || []).forEach(function (w) { addCand("fw", bdWordKey(w), w.th, w.zh, 2); });
  });
  (extras.songs.songs || []).forEach(function (song) {
    (song.vocab || []).forEach(function (v) { addCand("fx", bdFxKey("sv", v), v.th, v.zh, 3); });
  });
  var ident = {};
  function scan(words) {
    (words || []).forEach(function (w) {
      if (!w || !w.th) return;
      var k = bdKeyOf(w);
      if (!ident[k]) {
        ident[k] = { key: k, th: w.th, zh: w.zh, core: bdCore(w.zh), tokens: bdTokens(w.zh), target: null };
      }
    });
  }
  data.categories.forEach(function (c) {
    c.phrases.forEach(function (p) {
      scan(p.words);
      if (p.example) scan(p.example.words);
    });
    (c.dialogue.lines || []).forEach(function (l) { scan(l.words); });
  });
  bank.groups.forEach(function (g) {
    g.words.forEach(function (w) { if (w.example) scan(w.example.words); });
  });
  scen.scenarios.forEach(function (sc) {
    sc.exchanges.forEach(function (e) {
      scan(e.ask.words);
      e.answers.forEach(function (a) { scan(a.words); });
    });
    (sc.full_dialogue || []).forEach(function (l) { scan(l.words); });
  });
  (gram.sentence_patterns || []).forEach(function (sp) { scan(sp.words); });
  ((gram.function_words && gram.function_words.groups) || []).forEach(function (g) {
    g.items.forEach(function (fw) {
      fw.examples.forEach(function (e) { scan(e.words); });
    });
  });
  (gram.sections || []).forEach(function (sec) {
    sec.examples.forEach(function (e) { scan(e.breakdown); });
  });
  (gram.exercises || []).forEach(function (ex) { scan(ex.words); });
  (gram.drills || []).forEach(function (d) { scan(d.breakdown); });
  (gram.sections || []).forEach(function (sec) {
    (sec.mistakes || []).forEach(function (m) { if (m.right) scan(m.right.breakdown); });
  });
  (extras.slang.entries || []).forEach(function (e) {
    scan(e.words);
    if (e.example) scan(e.example.words);
  });
  (extras.songs.songs || []).forEach(function (song) {
    (song.chorus_lines || []).concat(song.lines || []).forEach(function (l) { scan(l.words); });
    (song.vocab || []).forEach(function (v) {
      if (v.example) scan(v.example.words);
    });
  });
  ((extras.appendix && extras.appendix.sections) || []).forEach(function (sec) {
    (sec.examples || []).forEach(function (e) { scan(e.breakdown); });
  });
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
  var alias = {};
  Object.keys(ident).forEach(function (k) {
    var id = ident[k];
    if (id.target) alias[k] = [id.target.kind, id.target.key];
  });
  /* 舊 gloss 寫法嘅 bw: 身份入埋 alias（同 render.js
     buildBreakdownIndex 一致）：舊身份跟新身份去同一目的地，
     對唔上條目就去新 bw: 身份，舊收藏搬移唔唔見。 */
  LEGACY_GLOSS_ALIASES.forEach(function (row) {
    var oldBw = bdKeyOf({ th: row[0], zh: row[1] });
    var newBw = bdKeyOf({ th: row[0], zh: row[2] });
    if (oldBw === newBw || alias[oldBw] || !ident[newBw]) return;
    alias[oldBw] = alias[newBw] || ["fx", newBw];
  });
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
  var dupGroups = Object.keys(groups).map(function (r) { return groups[r]; })
    .filter(function (keys) { return keys.length > 1; });
  var phraseCount = 0, catVocabCount = 0, bankSeen = {}, bankCount = 0;
  data.categories.forEach(function (c) {
    phraseCount += c.phrases.length;
    catVocabCount += (c.vocab || []).length;
  });
  bank.groups.forEach(function (g) {
    g.words.forEach(function (w) {
      var k = bdWordKey(w);
      if (k && !bankSeen[k]) { bankSeen[k] = 1; bankCount++; }
    });
  });
  return {
    v: 1,
    counts: { phrases: phraseCount, words: bankCount, catVocab: catVocabCount },
    alias: alias,
    dupGroups: dupGroups
  };
}

module.exports = { buildRegistry: buildRegistry, buildBdAlias: buildBdAlias, favContentKey: favContentKey, LEGACY_GLOSS_ALIASES: LEGACY_GLOSS_ALIASES, bdKeyOf: bdKeyOf };

