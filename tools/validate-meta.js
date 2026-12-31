/* ================================================================
   tools/validate-meta.js — id counters 同 meta.json 對數。
     由 validate-data.js 拆出，檢查邏輯原文搬移、次序不變；
     ctx 由 validate-lib.js createValidator 造。
   ================================================================ */
"use strict";

function checkMeta(ctx, counts) {
  const { D, V, S, G, E, M, ids, slugIds, bad, isStr, flat, regId, regSlugId,
    checkCards, checkDuplicateGloss, checkGender, checkExample,
    checkWordExample, checkPhraseExample, fs, path, ROOT, DATA_DIR,
    buildRegistry, buildBdAlias, buildMeta, diffPaths } = ctx;
  const { phraseCount, catVocabCount, dialogueLines, vocabCount, answerCount, functionWordCount } = counts;
/* ---------- id counters ---------- */
try {
  const counters = JSON.parse(fs.readFileSync(path.join(__dirname, "id-counters.json"), "utf8"));
  const max = {};
  for (const id of ids.keys()) {
    const m = /^([a-z])-(\d+)$/.exec(id);
    if (m) max[m[1]] = Math.max(max[m[1]] || 0, +m[2]);
  }
  for (const k of Object.keys(max)) {
    if (!(counters[k] > max[k])) bad("id-counters.json：" + k + " 嘅下一個號碼 " + counters[k] + " 細過已用最大值 " + max[k] + "，會派到重複 id");
  }
} catch (e) {
  bad("id-counters.json 讀唔到：" + e.message);
}

/* ---------- meta.json 對數 ---------- */
if (M.categories.length !== D.categories.length) bad("meta：分類數 " + M.categories.length + " != data.json " + D.categories.length);
M.categories.forEach((mc, i) => {
  const dc = D.categories[i];
  if (!dc) return;
  if (mc.id !== dc.id) bad("meta：分類[" + i + "] id " + mc.id + " != data.json " + dc.id);
  if (mc.phraseCount !== dc.phrases.length) bad("meta：" + mc.id + " phraseCount " + mc.phraseCount + " != 實際 " + dc.phrases.length);
  if (mc.vocabCount !== (dc.vocab || []).length) bad("meta：" + mc.id + " vocabCount " + mc.vocabCount + " != 實際 " + (dc.vocab || []).length);
});
const expect = [
  ["stats.phrases", M.stats.phrases, phraseCount],
  ["stats.categories", M.stats.categories, D.categories.length],
  ["stats.dialogue_lines", M.stats.dialogue_lines, dialogueLines],
  ["vocabStats.words", M.vocabStats.words, vocabCount],
  ["quizCount", M.quizCount, (E.quiz.questions || []).length],
  ["cultureCount", M.cultureCount, ((E.culture && E.culture.entries) || []).length],
  ["slangCount", M.slangCount, (E.slang.entries || []).length],
  ["songVocabCount", M.songVocabCount, (E.songs.songs || []).reduce((n, s) => n + (s.vocab || []).length, 0)],
  ["grammarSectionCount", M.grammarSectionCount, G.sections.length],
  ["grammarPatternCount", M.grammarPatternCount, (G.sentence_patterns || []).length],
  ["grammarFunctionWordCount", M.grammarFunctionWordCount, functionWordCount],
  ["grammarExerciseCount", M.grammarExerciseCount, G.exercises.length],
  ["stats.vocab", M.stats.vocab, catVocabCount],
  ["stats.dialogues", M.stats.dialogues, D.categories.length],
  ["vocabStats.groups", M.vocabStats.groups, V.groups.length],
  ["vocabStats.stage1", M.vocabStats.stage1, V.groups.filter((g) => g.stage === 1).reduce((n, g) => n + g.words.length, 0)],
  ["vocabStats.stage2", M.vocabStats.stage2, V.groups.filter((g) => g.stage === 2).reduce((n, g) => n + g.words.length, 0)],
  ["vocabStats.stage3_nouns", M.vocabStats.stage3_nouns, V.groups.filter((g) => g.stage === 3).reduce((n, g) => n + g.words.length, 0)],
  ["songCount", M.songCount, (E.songs.songs || []).length],
  ["appendixSectionCount", M.appendixSectionCount, ((E.appendix && E.appendix.sections) || []).length],
  ["teachingSectionCount", M.teachingSectionCount, G.sections.length + ((E.appendix && E.appendix.sections) || []).length],
  ["scenarios.length", M.scenarios.length, S.scenarios.length],
];
M.scenarios.forEach((ms, i) => {
  const ss = S.scenarios[i];
  if (!ss) return;
  if (ms.id !== ss.id) bad("meta：情景[" + i + "] id " + ms.id + " != scenarios.json " + ss.id);
  if (ms.exchangeCount !== ss.exchanges.length) bad("meta：情景 " + ms.id + " exchangeCount " + ms.exchangeCount + " != 實際 " + ss.exchanges.length);
  const ansN = ss.exchanges.reduce((n, e) => n + e.answers.length, 0);
  if (ms.answerCount !== ansN) bad("meta：情景 " + ms.id + " answerCount " + ms.answerCount + " != 實際 " + ansN);
});
for (const [label, got, want] of expect) {
  if (got !== want) bad("meta：" + label + " 寫 " + got + "，實際 " + want);
}
/* meta 全形狀深比對：上面 expect 係獨立重算（第二套計法，唔好刪，
   產生器公式寫錯靠佢捉）；呢度捉多／少欄位、標題漂移、次序錯。
   data/vocab 內嵌 stats 同 meta 同一份，唔准漂移。 */
diffPaths(buildMeta(D, V, S, G, E), M).forEach((d) =>
  bad("meta 同自動產生唔一致（跑 node tools/assign-ids.js）：" + d));
if (JSON.stringify(D.stats) !== JSON.stringify(M.stats))
  bad("data.json 內嵌 stats 同 meta.stats 唔一致（跑 node tools/assign-ids.js）");
if (JSON.stringify(V.stats) !== JSON.stringify(M.vocabStats))
  bad("vocab.json 內嵌 stats 同 meta.vocabStats 唔一致（跑 node tools/assign-ids.js）");
/* cross-foot：分類加總要對返總數，公式錯會自己打自己 */
if (M.categories.reduce((n, c) => n + c.phraseCount, 0) !== M.stats.phrases)
  bad("meta：分類 phraseCount 加總 != stats.phrases");
if (M.vocabStats.stage1 + M.vocabStats.stage2 + M.vocabStats.stage3_nouns !== M.vocabStats.words)
  bad("meta：stage1+2+3 != vocabStats.words");

}

module.exports = { checkMeta };
