/* ================================================================
   tools/validate-content.js — 內容結構檢查（data／vocab／scenarios／grammar／extras）。
     由 validate-data.js 拆出，檢查邏輯原文搬移、次序不變；
     ctx 由 validate-lib.js createValidator 造。
   ================================================================ */
"use strict";

function checkContent(ctx) {
  const { D, V, S, G, E, M, ids, slugIds, bad, isStr, flat, regId, regSlugId,
    checkCards, checkDuplicateGloss, checkGender, checkExample,
    checkWordExample, checkPhraseExample, fs, path, ROOT, DATA_DIR,
    buildRegistry, buildBdAlias, buildMeta, diffPaths } = ctx;
/* ---------- data.json：分類句子／分類詞／對話 ---------- */
let phraseCount = 0, catVocabCount = 0, dialogueLines = 0;
for (const c of D.categories) {
  if (!isStr(c.id) || !isStr(c.title_zh)) bad("data.json：有分類缺 id/title_zh");
  if (!Array.isArray(c.phrases) || !c.phrases.length) bad("分類 " + c.id + "：冇句子");
  for (const p of c.phrases || []) {
    phraseCount++;
    const ctx = "分類 " + c.id + "/" + (p.id || "?");
    regId(p.id, ctx);
    if (p.id && !/^p-\d+$/.test(p.id)) bad(ctx + "：句子 id 應該係 p- 開頭");
    if (!isStr(p.th) || !isStr(p.rom) || !isStr(p.zh)) bad(ctx + "：句子缺 th/rom/zh");
    checkGender(p, ctx, true);
    checkCards(p.words, p.th, p.th_m, ctx);
    checkExample(p.example, ctx, true);
    checkPhraseExample(p, ctx);
  }
  for (const w of c.vocab || []) {
    catVocabCount++;
    const ctx = "分類 " + c.id + " 詞彙/" + (w.id || "?");
    regId(w.id, ctx);
    if (!isStr(w.th) || !isStr(w.rom) || !isStr(w.zh)) bad(ctx + "：分類詞缺 th/rom/zh");
    /* P3（2026-12-28）：example_zh 係泰文例句＋中文，冇泰文
       嗰啲係用法備註，要入 note_zh，唔好扮例句（曾經 318/787
       條 example_zh 淨係中文備註）。 */
    if (isStr(w.example_zh) && !/[\u0e00-\u0e7f]/.test(w.example_zh)) {
      bad(ctx + "：example_zh 冇泰文例句，中文備註要入 note_zh：" + w.example_zh.slice(0, 40));
    }
    checkExample(w.example, ctx, false);
    checkWordExample(w.th, w.example, ctx);
  }
  const lines = (c.dialogue && c.dialogue.lines) || [];
  if (!lines.length) bad("分類 " + c.id + "：冇對話 dialogue.lines");
  dialogueLines += lines.length;
  lines.forEach((l, i) => {
    regId(l.id, "分類 " + c.id + " 對話[" + i + "]");
    if (l.id && !/^d-\d+$/.test(l.id)) bad("分類 " + c.id + " 對話[" + i + "]：對話句 id 應該係 d- 開頭");
    if (!isStr(l.th) || !isStr(l.rom) || !isStr(l.zh)) bad("分類 " + c.id + " 對話[" + i + "]：缺 th/rom/zh");
    checkCards(l.words, l.th, null, "分類 " + c.id + " 對話[" + i + "]");
  });
}

/* ---------- vocab.json ---------- */
let vocabCount = 0;
for (const g of V.groups) {
  for (const w of g.words || []) {
    vocabCount++;
    const ctx = "詞庫 " + g.id + "/" + (w.id || "?");
    regId(w.id, ctx);
    if (w.id && !/^w-\d+$/.test(w.id)) bad(ctx + "：詞語 id 應該係 w- 開頭");
    if (!isStr(w.th) || !isStr(w.rom) || !isStr(w.zh)) bad(ctx + "：詞語缺 th/rom/zh");
    if (!isStr(w.pos_zh)) bad(ctx + "：詞語缺 pos_zh（詞性）");
    /* 教緊男女詞本身嗰幾條例句（ผม/ฉัน/ดิฉัน/หนู/ครับ/ค่ะ）固定唔跟切換，
       轉咗就教唔到嗰隻字；其餘例句必須男女版齊全。 */
    const genderedHeadword = ["ผม", "ฉัน", "ดิฉัน", "หนู", "ครับ", "ค่ะ"].includes(w.th) && !/頭髮/.test(w.zh || "");
    checkExample(w.example, ctx, !genderedHeadword);
    checkWordExample(w.th, w.example, ctx);
  }
}

/* ---------- scenarios.json ---------- */
let answerCount = 0;
/* 情景組定義唯一來源：scenarios.json scenario_groups，唔好再抄清單 */
const SCEN_GROUPS_SRC = Array.isArray(S.scenario_groups) ? S.scenario_groups : [];
const SCEN_CATEGORIES = new Set(SCEN_GROUPS_SRC.map((g) => g.id));
if (!SCEN_GROUPS_SRC.length) bad("scenarios.json 缺 scenario_groups 分類定義");
{
  const seenG = new Set();
  for (const g of SCEN_GROUPS_SRC) {
    if (!g || !g.id || !/^[a-z][a-z-]*$/.test(g.id)) { bad("情景組 id 格式異常：「" + (g && g.id) + "」"); continue; }
    if (g.id === "all" || g.id === "other") bad("情景組 id「" + g.id + "」係保留字（route／fallback 桶用緊）");
    if (seenG.has(g.id)) bad("情景組 id 重複：" + g.id);
    seenG.add(g.id);
    if (!isStr(g.title) || !isStr(g.desc)) bad("情景組 " + g.id + "：缺 title/desc");
    if (!S.scenarios.some((sc) => sc.category === g.id))
      bad("情景組 " + g.id + "：冇情景（空組會令 route 變死路）");
  }
}
for (const sc of S.scenarios) {
  if (!SCEN_CATEGORIES.has(sc.category)) bad("情景 " + sc.id + "：category「" + sc.category + "」唔係已知分類");
  if (!Array.isArray(sc.exchanges) || !sc.exchanges.length) bad("情景 " + sc.id + "：冇 exchanges");
  if (!Array.isArray(sc.full_dialogue) || !sc.full_dialogue.length) bad("情景 " + sc.id + "：冇 full_dialogue");
  (sc.full_dialogue || []).forEach((l, i) => {
    regId(l.id, "情景 " + sc.id + " 完整對話[" + i + "]");
    if (l.id && !/^d-\d+$/.test(l.id)) bad("情景 " + sc.id + " 完整對話[" + i + "]：對話句 id 應該係 d- 開頭");
    if (!isStr(l.th) || !isStr(l.rom) || !isStr(l.zh)) bad("情景 " + sc.id + " 完整對話[" + i + "]：缺 th/rom/zh");
    checkCards(l.words, l.th, null, "情景 " + sc.id + " 完整對話[" + i + "]");
  });
  for (const ex of sc.exchanges || []) {
    if (!ex.ask || !isStr(ex.ask.th) || !isStr(ex.ask.rom) || !isStr(ex.ask.zh)) bad("情景 " + sc.id + "：ask 缺 th/rom/zh");
    else {
      regId(ex.ask.id, "情景 " + sc.id + " ask");
      if (ex.ask.id && !/^q-\d+$/.test(ex.ask.id)) bad("情景 " + sc.id + " ask：問句 id 應該係 q- 開頭");
      checkCards(ex.ask.words, ex.ask.th, null, "情景 " + sc.id + " ask");
    }
    if (!Array.isArray(ex.answers) || !ex.answers.length) bad("情景 " + sc.id + "：exchange 冇 answers");
    for (const a of ex.answers || []) {
      answerCount++;
      const ctx = "情景 " + sc.id + "/" + (a.id || "?");
      regId(a.id, ctx);
      if (a.id && !/^a-\d+$/.test(a.id)) bad(ctx + "：答案 id 應該係 a- 開頭");
      if (!isStr(a.th) || !isStr(a.rom) || !isStr(a.zh)) bad(ctx + "：答案缺 th/rom/zh");
      checkGender(a, ctx, true, true);
      checkCards(a.words, a.th, a.th_m, ctx);
    }
  }
}

/* ---------- grammar.json ---------- */
/* 基本句型（文法頁頂嗰節）：公式＋例句＋逐詞拆解，男女版要成對 */
if (!Array.isArray(G.sentence_patterns) || !G.sentence_patterns.length) bad("grammar.json：冇 sentence_patterns（基本句型）");
for (const sp of G.sentence_patterns || []) {
  const ctx = "基本句型「" + (sp.pattern_zh || "?") + "」";
  regId(sp.id, ctx);
  if (sp.id && !/^t-\d+$/.test(sp.id)) bad(ctx + "：句型 id 應該係 t- 開頭");
  for (const k of ["pattern_zh", "th", "rom", "zh", "note_zh"]) {
    if (!isStr(sp[k])) bad(ctx + "：缺 " + k);
  }
  checkGender(sp, ctx, true);
  if (!Array.isArray(sp.words) || !sp.words.length) bad(ctx + "：冇逐詞拆解 words");
  checkCards(sp.words, sp.th, sp.th_m, ctx);
}
/* 實用功能詞（文法頁頂嗰節）：每詞齊 th/rom/zh/用法位置/用法講解，
   例句要有逐詞拆解卡 */
let functionWordCount = 0;
if (!G.function_words || !Array.isArray(G.function_words.groups) || !G.function_words.groups.length) {
  bad("grammar.json：冇 function_words（實用功能詞）");
}
for (const gr of (G.function_words && G.function_words.groups) || []) {
  if (!isStr(gr.title_zh)) bad("實用功能詞：有組缺 title_zh");
  for (const fw of gr.items || []) {
    functionWordCount++;
    const ctx = "實用功能詞「" + (fw.th || "?") + "」";
    regId(fw.id, ctx);
    if (fw.id && !/^f-\d+$/.test(fw.id)) bad(ctx + "：功能詞 id 應該係 f- 開頭");
    for (const k of ["th", "rom", "zh", "pos_zh", "usage_zh"]) {
      if (!isStr(fw[k])) bad(ctx + "：缺 " + k);
    }
    if (!Array.isArray(fw.examples) || !fw.examples.length) bad(ctx + "：冇例句 examples");
    for (const ex of fw.examples || []) {
      if (!isStr(ex.th) || !isStr(ex.rom) || !isStr(ex.zh)) bad(ctx + " 例句缺 th/rom/zh");
      if (!Array.isArray(ex.words) || !ex.words.length) bad(ctx + " 例句冇逐詞拆解 words");
      checkGender(ex, ctx + " 例句", true);
      checkCards(ex.words, ex.th, ex.th_m, ctx + " 例句");
      checkWordExample(fw.th, ex, ctx);
    }
  }
}
/* 女聲疑問句尾音係คะ（khá）唔係ค่ะ（khâ）：中文以？結尾而泰文以ค่ะ結尾即報錯 */
(function () {
  const walkQ = (o) => {
    if (Array.isArray(o)) { o.forEach(walkQ); return; }
    if (!o || typeof o !== "object") return;
    const zh = o.zh || o.answer_zh || "";
    for (const k of ["th", "answer_th"]) {
      if (typeof o[k] === "string" && zh.endsWith("？") && o[k].endsWith("ค่ะ")) {
        bad("文法疑問句女聲尾音應該係คะ唔係ค่ะ：「" + o[k] + "」");
      }
    }
    Object.values(o).forEach(walkQ);
  };
  walkQ(G);
})();
/* 逐課路徑／drill／對比卡：參照必須存在，drill 答案唔可以出界 */
(function () {
  const secIds = new Set((G.sections || []).map((x) => x.id));
  const patIds = new Set((G.sentence_patterns || []).map((x) => x.id));
  if (!Array.isArray(G.lessons) || G.lessons.length !== 7) bad("文法 lessons 應該係 7 課");
  (G.lessons || []).forEach((ls) => {
    if (!ls.id || !ls.title_zh || !Array.isArray(ls.sections) || !ls.sections.length) bad("文法 lesson 欄位唔齊：" + (ls.id || "?"));
    (ls.sections || []).forEach((id) => { if (!secIds.has(id)) bad("文法 lesson 參照唔存在嘅節：" + id); });
  });
  (G.drills || []).forEach((d, i) => {
    if (!(d.lesson >= 1 && d.lesson <= 7)) bad("drill lesson 出界：" + i);
    if (!patIds.has(d.pattern_id)) bad("drill pattern_id 唔存在：" + d.pattern_id);
    if (!Array.isArray(d.options) || d.options.length < 2 || !(d.answer_index >= 0 && d.answer_index < d.options.length)) bad("drill 選項／答案出界：" + i);
    if (!d.prompt_zh || !d.stem_rom || !d.stem_rom_m || !d.explain_zh || !d.th || !d.rom || !d.zh || !d.th_m || !d.rom_m) bad("drill 欄位唔齊：" + i);
    if (d.options && d.options[d.answer_index] && d.th.indexOf(d.options[d.answer_index].th) < 0) bad("drill 答案選項唔喺答案句入面：" + i);
    if (d.stem_rom && d.stem_rom.indexOf("___") < 0) bad("drill stem 冇空格：" + i);
    /* explain 要講意思對比，唔可以淨講位置（例如「ทุก 放時間名詞前面。」）：
       要提答案詞，仲要講到意思（講／問／是／意思）或者干擾項點解唔啱。 */
    if (d.explain_zh && d.options && d.options[d.answer_index]) {
      const ans = d.options[d.answer_index].th;
      const positionOnly = /^[^，。；]*放[^，。；]*(前面|後面|句首|句尾)。?$/.test(d.explain_zh);
      if (positionOnly || d.explain_zh.indexOf(ans) < 0 || !/(講|問|是|意思|唔同|唔可以)/.test(d.explain_zh)) {
        bad("drill explain 淨講位置、冇意思對比：" + i + "「" + d.explain_zh + "」");
      }
    }
    /* 答後逐詞拆解：每題必須有 breakdown，覆蓋完整句
       （禮貌尾除外），角色標籤齊，男女版一齊切換。 */
    if (!Array.isArray(d.breakdown) || !d.breakdown.length) bad("drill 冇逐詞拆解 breakdown：" + i);
    else {
      for (const b of d.breakdown) if (!b.role_zh) bad("drill 拆解卡缺 role_zh：" + i + " " + (b.th || "?"));
      checkCards(d.breakdown, d.th, d.th_m, "drill[" + i + "]");
    }
  });
  (G.contrasts || []).forEach((c, i) => {
    if (!c.title_zh || !c.a_th || !c.b_th || !c.note_zh) bad("contrast 欄位唔齊：" + i);
  });
})();
const GRAMMAR_TAGS = new Set(Array.isArray(G.grammar_tags) ? G.grammar_tags : []);
if (!GRAMMAR_TAGS.size) bad("grammar.json：冇 grammar_tags 受控標籤表");
const SCEN_IDS = new Set((S.scenarios || []).map((sc) => sc.id));
const SCEN_CATS = new Set((S.scenario_groups || []).map((g) => g.id));
const secTitles = new Set();
for (const sec of G.sections) {
  regSlugId(sec.id, "文法章節 " + sec.title_zh);
  for (const k of ["title_zh", "pattern_zh", "rule_zh", "vs_chinese_zh", "note_zh"]) {
    if (!isStr(sec[k])) bad("文法章節 " + (sec.id || "?") + "：缺 " + k);
  }
  if (secTitles.has(sec.title_zh)) bad("文法章節標題重複：" + sec.title_zh);
  secTitles.add(sec.title_zh);
  if (!Array.isArray(sec.examples) || sec.examples.length < 4) bad("文法 " + sec.title_zh + "：例句少過 4 條");
  for (const sid of sec.scenarios || []) {
    if (!SCEN_IDS.has(sid)) bad("文法 " + sec.title_zh + "：情景參照不存在「" + sid + "」");
  }
  for (const m of sec.mistakes || []) {
    if (!isStr(m.wrong_th) || !isStr(m.wrong_rom) || !isStr(m.why_zh) || !m.right) bad("文法 " + sec.title_zh + "：錯例缺欄位");
    else {
      if (m.wrong_th === m.right.th) bad("文法 " + sec.title_zh + "：錯例同正句一樣");
      checkGender(m.right, "文法 " + sec.title_zh + " 錯例正句", true);
      checkCards(m.right.breakdown, m.right.th, m.right.th_m, "文法 " + sec.title_zh + " 錯例正句");
    }
  }
  const seenEx = new Set();
  for (const ex of sec.examples || []) {
    if (seenEx.has(ex.th)) bad("文法 " + sec.title_zh + "：例句重複「" + ex.th + "」，同一節唔好出兩次同一句");
    seenEx.add(ex.th);
    if (!isStr(ex.th) || !isStr(ex.rom) || !isStr(ex.zh)) bad("文法 " + sec.title_zh + "：例句缺 th/rom/zh");
    checkGender(ex, "文法 " + sec.title_zh + " 例句", true);
    checkCards(ex.breakdown, ex.th, ex.th_m, "文法 " + sec.title_zh + " 例句");
  }
}
for (const ex of G.exercises || []) {
  regId(ex.id, "造句練習 " + (ex.prompt_zh || "?"));
  if (ex.id && !/^e-\d+$/.test(ex.id)) bad("造句練習 " + ex.id + "：練習 id 應該係 e- 開頭（舊 ex1/d1 編號要跑 assign-ids 換走）");
  for (const k of ["prompt_zh", "answer_th", "answer_rom", "answer_zh", "explain_zh"]) {
    if (!isStr(ex[k])) bad("造句練習 " + ex.id + "：缺 " + k);
  }
  checkGender({ th: ex.answer_th, rom: ex.answer_rom, th_m: ex.answer_th_m, rom_m: ex.answer_rom_m },
    "造句練習 " + ex.id + " 答案", true);
  checkCards(ex.words, ex.answer_th, ex.answer_th_m, "造句練習 " + ex.id, { noResidue: true });
  if (!Array.isArray(ex.tags) || !ex.tags.length) bad("造句練習 " + ex.id + "：冇 tags 標籤");
  for (const t of ex.tags || []) if (!GRAMMAR_TAGS.has(t)) bad("造句練習 " + ex.id + "：tag「" + t + "」唔喺受控表");
  if (!(ex.lesson >= 1 && ex.lesson <= 7)) bad("造句練習 " + ex.id + "：lesson 要 1-7");
  if (!SCEN_CATS.has(ex.scenario_cat)) bad("造句練習 " + ex.id + "：scenario_cat 唔係已知情景組");
}

/* ---------- extras.json ---------- */
(E.quiz.questions || []).forEach((q, i) => {
  const ctx = "測驗題[" + i + "]";
  regSlugId(q.id, ctx);
  if (!isStr(q.question_zh)) bad(ctx + "：缺 question_zh");
  if (!Array.isArray(q.options) || q.options.length < 2) bad(ctx + "：選項少於 2 個");
  if (typeof q.answer_index !== "number" || q.answer_index < 0 || q.answer_index >= (q.options || []).length) {
    bad(ctx + "：answer_index 越界（" + q.answer_index + "）");
  }
  if (!isStr(q.explain_zh)) bad(ctx + "：缺 explain_zh");
});
/* 俚語分類（slang.categories＋每則 cat）：俚語頁靠佢分組篩選，
   漏填或者填錯 cat 嗰則會跌入「其他」組，呢度直接捉。 */
const slangCatIds = new Set();
for (const c of (E.slang && E.slang.categories) || []) {
  if (!isStr(c.id) || !isStr(c.title_zh)) bad("俚語分類：缺 id/title_zh");
  else if (slangCatIds.has(c.id)) bad("俚語分類 id 重複：" + c.id);
  else slangCatIds.add(c.id);
}
if (!slangCatIds.size) bad("俚語：缺 categories 分類表");
for (const e of E.slang.entries || []) {
  regSlugId(e.id, "俚語 " + (e.zh || "?"));
  if (!isStr(e.th) || !isStr(e.rom) || !isStr(e.zh)) bad("俚語 " + e.id + "：缺 th/rom/zh");
  if (!slangCatIds.has(e.cat)) bad("俚語 " + e.id + "：cat「" + e.cat + "」唔喺分類表入面（加新俚語記得填 cat）");
  checkCards(e.words, e.th, null, "俚語 " + e.id);
  checkExample(e.example, "俚語 " + e.id, true);
  checkWordExample(e.th, e.example, "俚語 " + e.id);
}
for (const song of E.songs.songs || []) {
  for (const l of (song.chorus_lines || []).concat(song.lines || [])) {
    regId(l.id, "歌曲 " + song.id + " 歌詞句");
    if (l.id && !/^l-\d+$/.test(l.id)) bad("歌曲 " + song.id + "：歌詞句 id 應該係 l- 開頭");
    if (!isStr(l.th) || !isStr(l.rom) || !isStr(l.zh)) bad("歌曲 " + song.id + "：歌詞行缺 th/rom/zh");
    checkCards(l.words, l.th, null, "歌曲 " + song.id);
  }
  for (const v of song.vocab || []) {
    regId(v.id, "歌曲 " + song.id + " 重點詞「" + (v.th || "?") + "」");
    if (v.id && !/^m-\d+$/.test(v.id)) bad("歌曲 " + song.id + " 重點詞：id 應該係 m- 開頭");
    if (!isStr(v.th) || !isStr(v.rom) || !isStr(v.zh)) bad("歌曲 " + song.id + "：重點詞缺 th/rom/zh");
    /* 歌曲詞例句同其他例句一樣：要有逐詞拆解＋男女版（收藏頁
       會顯示例句同拆詞卡，2026-12-21 最強 audit 搵到 105 條
       全部冇拆解）。教緊หนู呢類性別詞本身嘅例句固定女版。 */
    const genderedHead = ["ผม", "ฉัน", "ดิฉัน", "หนู", "ครับ", "ค่ะ"].includes(v.th);
    checkExample(v.example, "歌曲 " + song.id + " 重點詞「" + (v.th || "?") + "」", !genderedHead);
    if (!v.example || !Array.isArray(v.example.words) || !v.example.words.length) {
      bad("歌曲 " + song.id + " 重點詞「" + (v.th || "?") + "」：例句冇逐詞拆解 words");
    }
    checkWordExample(v.th, v.example, "歌曲 " + song.id + " 重點詞「" + (v.th || "?") + "」");
  }
}
/* 泰國小知識：每則要 id 唯一、泰文拼音中文、要點同出處齊，
   冇出處唔准入（唔好 make up）。 */
if (!E.culture || !isStr(E.culture.title_zh) || !isStr(E.culture.desc_zh) ||
    !Array.isArray(E.culture.entries) || !E.culture.entries.length)
  bad("小知識：culture 區塊缺失或缺 title_zh/desc_zh/entries");
for (const e of (E.culture && E.culture.entries) || []) {
  regSlugId(e.id, "小知識 " + (e.title_zh || "?"));
  if (!isStr(e.cat_zh) || !isStr(e.title_zh) || !isStr(e.th) || !isStr(e.rom) ||
      !isStr(e.zh) || !isStr(e.lead_zh) || !isStr(e.do_zh) || !isStr(e.source_zh))
    bad("小知識 " + e.id + "：缺必填欄");
  if (!Array.isArray(e.points_zh) || e.points_zh.length < 2 ||
      e.points_zh.some((p) => !isStr(p)))
    bad("小知識 " + e.id + "：points_zh 少於 2 點");
}
for (const sec of (E.appendix && E.appendix.sections) || []) {
  regSlugId(sec.id, "附錄章節 " + sec.title_zh);
}

/* ---------- 俚語／歌曲／附錄泰文字串隱藏字元（見檔頭第 13 點） ----------
   呢三區每個朗讀掣 pass 嘅都係 th/th_m 原文（主詞、拆詞卡、
   例句、歌詞句、重點詞、附錄例句＋拆解），所以 th/th_m 只可以
   有泰文字元、空格、數字同基本標點；零寬／控制字元、中文、
   拉丁字母夾入去，裝置語音就會讀多／讀錯，卡面又睇唔出。 */
function scanThaiFields(obj, where) {
  if (Array.isArray(obj)) { obj.forEach((v, i) => scanThaiFields(v, where + "[" + i + "]")); return; }
  if (!obj || typeof obj !== "object") return;
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if ((k === "th" || k === "th_m") && typeof v === "string") {
      if (v !== v.trim()) bad(where + "." + k + "：泰文字串頭尾有空格「" + v + "」");
      for (const ch of v) {
        if (!/[฀-๿ 0-9.,!?…·-]/.test(ch)) {
          bad(where + "." + k + "：泰文字串有非泰文字元 U+" +
            ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0") +
            "「" + v + "」（朗讀會讀多／讀錯）");
          break;
        }
      }
    } else {
      scanThaiFields(v, where + "." + k);
    }
  }
}
scanThaiFields(E.slang, "extras.slang");
scanThaiFields(E.culture, "extras.culture");
scanThaiFields(E.songs, "extras.songs");
scanThaiFields(E.appendix, "extras.appendix");

/* ---------- 佔位符殘留（產生器模板除外） ---------- */
function scanPlaceholders(obj, where) {
  if (typeof obj === "string") {
    if (/\{[a-zA-Z]+\}/.test(obj)) bad(where + "：殘留佔位符：" + obj.slice(0, 60));
    return;
  }
  if (Array.isArray(obj)) obj.forEach((v, i) => scanPlaceholders(v, where + "[" + i + "]"));
  else if (obj && typeof obj === "object") for (const k of Object.keys(obj)) scanPlaceholders(obj[k], where + "." + k);
}
scanPlaceholders(D.categories, "data.categories");
scanPlaceholders(V.groups, "vocab.groups");
scanPlaceholders(S.scenarios, "scenarios");
scanPlaceholders(G.sentence_patterns, "grammar.sentence_patterns");
scanPlaceholders(G.function_words, "grammar.function_words");
scanPlaceholders(E.quiz, "extras.quiz");
scanPlaceholders(E.slang, "extras.slang");
scanPlaceholders(E.culture, "extras.culture");

  return { phraseCount, catVocabCount, dialogueLines, vocabCount, answerCount, functionWordCount };
}

module.exports = { checkContent };
