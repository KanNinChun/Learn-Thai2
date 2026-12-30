#!/usr/bin/env node
/* ================================================================
   資料驗證腳本（維護工具，唔係網站本體，唔使 deploy 佢嚟行網站）
   ----------------------------------------------------------------
   做咩：改完 assets/data/*.json 之後（加詞、加句、改內容），
   deploy 之前跑一次，檢查有冇整爛資料：

     1. 六份 JSON 全部 parse 到（冇打漏逗號之類）
     2. 每條可收藏內容（句子／詞語／情景問答／對話句／功能詞／
        基本句型／造句練習／歌曲重點詞同歌詞句）齊 id、泰文 th、
        拼音 rom、中文 zh；詞庫詞要有詞性 pos_zh；
        測驗題 answer_index 唔越界、有講解
     3. id 格式正確（p-/w-/a-/q-/d-/f-/t-/e-/m-/l- 加數字）、
        全站唯一；俚語／文法章節／附錄章節／測驗題嘅 slug id
        亦要齊全同唯一（收藏 key 用佢哋）；
        tools/id-counters.json 嘅下一個號碼唔細過已用最大值
        （細過就會派到重複 id）
     4. 逐詞拆解卡：每張卡嘅泰文要喺返所屬句子（或者佢嘅男版句）
        入面出現 — 呢一步係捉「同音錯字卡」嘅（例如句入面係
        หน่อย 軟化詞，張卡寫咗 น้อย；句入面係 ถ่าย 影相，張卡
        寫咗 ไทย 泰國 — 拼音一樣但字唔同，撳卡朗讀會讀錯字）。
        男女版共用同一份拆解，所以卡喺 th 或者 th_m 任何一句
        出現都算合格；「/」分隔嘅變體卡，任何一個變體出現都得。
     5. 同一份拆解入面唔可以有重複卡（同 th+rom 出現次數
        多過句子入面嗰個詞出現嘅次數）
     6. 內容字串唔可以有 {xxx} 模板佔位符殘留（產生器模板除外，
        嗰啲係俾 assets/js/extras.js 嘅 fillTemplate 換嘅）
     7. meta.json 嘅數字（分類數、每分類句數／詞數、全站統計）
        要同 data/vocab/scenarios/grammar/extras 嘅實際數量對得返
     8. 男女聲男女版齊全：跟切換嘅句子／例句（主句子、句子例句、
        詞庫例句、基本句型、文法例句、造句練習答案、情景用戶答案）
        th/rom 一律係女版（ค่ะ／คะ、ฉัน），有禮貌尾或者ฉัน就必須
        有 th_m/rom_m 男版（ครับ、ผม），唔可以將ครับ版寫入 th
        扮女版（2026-12-17 文法例句漏男版、男聲模式仲顯示ค่ะ
        就係咁嚟）。唔跟切換嘅固定講者內容（對話、情景對方問句、
        對方答句、歌詞、測驗選項、詞庫教緊男女詞本身嗰幾條例句）
        唔受呢條管。
    10. 同一泰文詞全站拼音一致：詞條、拆解卡、例句卡入面同一個
        泰文詞（冇空格、拼音冇空格嗰啲）唔可以有兩個拼音
        （2026-12-18 ก่อน 詞條寫 gòon、例句卡寫 gòn 就係咁嚟；
        全站掃出 357 個詞有呢個問題）。真異讀例外要喺下面
        ROM_EXCEPTIONS 明確列明，唔好靠「差唔多」放行。
     9. 逐詞拆解卡唔可以抄成句／複合詞意思：同一句入面唔同泰文詞
        唔可以有相同嘅中文核心解釋（例如 เป็น／ยังไง／บ้าง 三張卡
        全部寫「點」）。每張卡要講返隻字自己嘅語境意思，複合詞成句
        意思放括號補充。例外：ฉัน／ผม 代詞對、語氣詞卡（นะ／นะคะ／
        สิ 等本身都係「啦／呀」，靠括號分角色）、複合詞卡＋組成部分卡
        並列（例如 ขอโทษ／ขอโทษค่ะ）。
    11. 例句要同主句／主詞對應（2026-12-21 用戶投訴例句同上面
        詞語完全唔同）：詞語例句要出現返主詞本身（句型詞含「...」
        嗰啲除外，佢哋嘅例句係示範句型點用）；句子例句要包含主句，
        或者最少同主句拆解共用一個實詞（淨係共用語氣詞唔算）。
        唔包含主句嗰啲例句，網站會標做「相關講法」，唔會扮例句。
    12. 拼音唔可以重複音節：หรือเปล่า 係一個詞，拼音係
        rǔue-bplàao，唔可以寫成 rǔue rǔue-bplàao（2026-12-21
        全站掃出 30 處，句子拼音 token 唔受第 10 點管，所以要
        另外捉）。拆解卡泰文唔可以寫「ฉัน / ผม」呢種斜線變體，
        朗讀會讀晒兩邊；男女版用 th/th_m 分開寫。
    13. 俚語／歌曲／附錄嘅 th/th_m 唔可以有隱藏字元（零寬、
        控制字元）或者夾雜中文／拼音：朗讀 pass 嘅就係呢串字
        本身，夾咗嘢裝置就會讀多個音（2026-12-23 用戶報จึ้ง
        尾多「羅」音，查證數據乾淨、係裝置聲線讀錯呢個字，
        朗讀嗰陣 ttsText 換จึง、數據照舊จึ้ง（用戶確認，唔好改返จื้ง），見 AGENTS.md；
        呢條係防日後真係入咗隱藏字元都冇人知）。
    14. registry.json（收藏去重登記表）要同五份資料重新計出嚟
        嘅結果一模一樣；唔一致即係改咗內容未跑 assign-ids，
        開頁去重計數會唔準（網站會自動行返載大份資料嘅舊路，
        但唔好靠佢，跑返 assign-ids 重新產生就得）。
    18. 逐對人手 check 防再犯（2026-12-29 起，進度喺
        audits/CONTENT-CHECK-LEDGER.md）：翻譯欄（zh／zh_m／
        example_zh／answer_zh／prompt_zh）一律普通正常清楚
        中文，唔准香港口語用字（唔／嘅／喺／咗／喇／俾／
        搵唔到／地拖／晾衫／呢個／邊度／點解…）；UI 介面
        文字同教學說明（note_zh 等）唔受呢條管，搜尋同義詞
        保留港式搜尋入口。ขอบคุณ 譯「謝謝」，唔准淨譯
        「請」；請求句用「請給我…」正常語序。文件入面引用
        泰文例句翻譯嗰啲行同樣要普通中文。之後每批人手
        check 搵到嘅可機械捉錯誤類，照加喺翻譯防再犯嗰節，
        唔好淨係修數據唔加規則。

   用法：
     node tools/validate-data.js

   冇問題會印一行總結兼 exit 0；有問題會逐條列出兼 exit 1。
   同 tools/assign-ids.js 分工：嗰支管 id 派發＋唯一性，
   呢支管內容完整性。加完新內容嘅固定流程：
     node tools/assign-ids.js && node tools/validate-data.js
   ================================================================ */
"use strict";
"use strict";
const fs = require("fs");
const path = require("path");
const { buildRegistry, buildBdAlias } = require("./registry-lib.js");
const { buildMeta, diffPaths } = require("./meta-lib.js");
const { createValidator } = require("./validate-lib.js");
const { checkContent } = require("./validate-content.js");
const { checkMeta } = require("./validate-meta.js");
const { checkText } = require("./validate-text.js");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "assets", "data");

/* 入口：讀六份 JSON，造共用 ctx，照舊次序跑
   內容 → meta 對數 → 文字守衛，最後總結。
   檢查邏輯分工：
     validate-lib.js     共用原語（id 登記、拆解卡、男女版、例句）
     validate-content.js 內容結構
     validate-meta.js    id counters + meta 對數
     validate-text.js    文字守衛 */
function main() {
  const ctx = createValidator({
    fs, path, ROOT, DATA_DIR, buildRegistry, buildBdAlias, buildMeta, diffPaths
  });
  const { problems, bad } = ctx;
  function readJSON(name) {
    try {
      return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
    } catch (e) {
      bad(name + " parse 失敗：" + e.message);
      return null;
    }
  }
  ctx.D = readJSON("data.json"); ctx.V = readJSON("vocab.json");
  ctx.S = readJSON("scenarios.json"); ctx.G = readJSON("grammar.json");
  ctx.E = readJSON("extras.json"); ctx.M = readJSON("meta.json");
  if (!ctx.D || !ctx.V || !ctx.S || !ctx.G || !ctx.E || !ctx.M) {
    console.error("有 JSON 讀唔到，先修好再驗證：\n" + problems.join("\n"));
    process.exit(1);
  }
  const counts = checkContent(ctx);
  checkMeta(ctx, counts);
  checkText(ctx);
  console.log("驗證範圍：句子 " + counts.phraseCount + "、詞庫詞 " + counts.vocabCount +
    "、分類詞 " + counts.catVocabCount + "、情景答案 " + counts.answerCount +
    "、id 共 " + ctx.ids.size + " 個");
  if (problems.length) {
    console.error("\n發現 " + problems.length + " 個問題：");
    for (const p of problems) console.error("  ✗ " + p);
    process.exit(1);
  }
  console.log("✓ 全部通過：欄位齊全、id 唯一、拆解卡對得返句子、meta 數字一致。");
}

if (require.main === module) main();
module.exports = { main };
