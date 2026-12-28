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

module.exports = { buildRegistry: buildRegistry, favContentKey: favContentKey };
