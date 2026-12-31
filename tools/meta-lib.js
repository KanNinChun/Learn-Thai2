"use strict";
/* tools/meta-lib.js — meta.json 產生器（純函數，唔掂 fs）。
   meta.json 係首屏鏡像，全部欄位由五份源資料推導，唔好手改：
   assign-ids 派完 id 順手重新產生（同 registry/bd-alias 同一模式）。
   注意定義唔好順手「修正」：stats.dialogue_lines 只計分類對話，
   唔包情景 full_dialogue；teachingSectionCount = 文法章節＋附錄章節。
   validator 保留獨立重算對數，唔靠呢度自證（見 validate-data.js）。 */
function buildMeta(data, vocab, scen, gram, extras) {
  const categories = data.categories.map((c) => ({
    id: c.id,
    title_zh: c.title_zh,
    desc_zh: c.desc_zh,
    phraseCount: c.phrases.length,
    vocabCount: (c.vocab || []).length,
  }));
  const stats = {
    categories: data.categories.length,
    phrases: data.categories.reduce((n, c) => n + c.phrases.length, 0),
    vocab: data.categories.reduce((n, c) => n + (c.vocab || []).length, 0),
    dialogues: data.categories.length,
    dialogue_lines: data.categories.reduce(
      (n, c) => n + ((c.dialogue && c.dialogue.lines) || []).length, 0),
  };
  const vocabStats = {
    groups: vocab.groups.length,
    words: vocab.groups.reduce((n, g) => n + g.words.length, 0),
    stage1: vocab.groups.filter((g) => g.stage === 1)
      .reduce((n, g) => n + g.words.length, 0),
    stage2: vocab.groups.filter((g) => g.stage === 2)
      .reduce((n, g) => n + g.words.length, 0),
    stage3_nouns: vocab.groups.filter((g) => g.stage === 3)
      .reduce((n, g) => n + g.words.length, 0),
  };
  return {
    title_zh: data.title_zh,
    subtitle_zh: data.subtitle_zh,
    stats: stats,
    categories: categories,
    vocabStats: vocabStats,
    scenarios: scen.scenarios.map((s) => ({
      id: s.id,
      category: s.category,
      title_zh: s.title_zh,
      setting_zh: s.setting_zh,
      exchangeCount: s.exchanges.length,
      answerCount: s.exchanges.reduce((n, e) => n + e.answers.length, 0),
    })),
    scenarioGroups: (scen.scenario_groups || []).map((g) => ({
      id: g.id, title: g.title, desc: g.desc,
    })),
    grammarSectionCount: gram.sections.length,
    grammarPatternCount: (gram.sentence_patterns || []).length,
    grammarFunctionWordCount: ((gram.function_words && gram.function_words.groups) || [])
      .reduce((n, g) => n + g.items.length, 0),
    grammarExerciseCount: (gram.exercises || []).length,
    cultureCount: ((extras.culture && extras.culture.entries) || []).length,
    slangCount: (extras.slang.entries || []).length,
    songCount: (extras.songs.songs || []).length,
    songVocabCount: (extras.songs.songs || [])
      .reduce((n, s) => n + (s.vocab || []).length, 0),
    quizCount: (extras.quiz.questions || []).length,
    appendixSectionCount: ((extras.appendix && extras.appendix.sections) || []).length,
    teachingSectionCount: gram.sections.length +
      ((extras.appendix && extras.appendix.sections) || []).length,
  };
}

/* 深比對：回傳唔一致嘅路徑清單（期望 vs 實際），俾 validator 報欄位級錯誤。
   未知 key（實際多咗）同缺 key 都捉，唔准靜靜留低人手欄位。 */
function diffPaths(expected, actual, at, out) {
  at = at || ""; out = out || [];
  const DIFF_LIMIT = 20;
  if (out.length >= DIFF_LIMIT) return out;
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) { out.push(at + "：期望陣列"); return out; }
    if (expected.length !== actual.length) {
      out.push(at + "：期望 " + expected.length + " 項，實際 " + actual.length + " 項");
    }
    expected.forEach((v, i) => diffPaths(v, actual[i], at + "[" + i + "]", out));
    return out;
  }
  if (expected && typeof expected === "object") {
    if (!actual || typeof actual !== "object") { out.push(at + "：期望物件"); return out; }
    Object.keys(expected).forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(actual, k)) out.push((at ? at + "." : "") + k + "：實際缺咗");
      else diffPaths(expected[k], actual[k], (at ? at + "." : "") + k, out);
    });
    Object.keys(actual).forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(expected, k)) out.push((at ? at + "." : "") + k + "：實際多咗未知欄位（meta 係自動產生，唔好手加欄）");
    });
    return out;
  }
  if (expected !== actual) {
    out.push(at + "：期望「" + expected + "」，實際「" + actual + "」");
  }
  return out;
}

module.exports = { buildMeta, diffPaths };
