#!/usr/bin/env node
/* ================================================================
   派 ID 腳本（維護工具，唔係網站本體，唔使 deploy 佢嚟行網站）
   ----------------------------------------------------------------
   做咩：掃晒 assets/data 入面全部會俾學習進度／收藏認住嘅內容 —
     ・句子：data.json 每個分類嘅 phrases[]          → id 格式 p-0001
     ・詞語：vocab.json 每組嘅 words[] ＋
             data.json 每個分類嘅 vocab[]            → id 格式 w-0001
             （兩邊共用同一條 w 編號，唔會撞）
     ・情景答案：scenarios.json exchanges[].answers[] → id 格式 a-0001
     ・情景問句：scenarios.json exchanges[].ask       → id 格式 q-0001
     ・對話句：data.json 分類 dialogue.lines[] ＋
               scenarios.json full_dialogue[]        → id 格式 d-0001
               （兩邊共用同一條 d 編號，唔會撞）
     ・實用功能詞：grammar.json function_words 項目   → id 格式 f-0001
     ・基本句型：grammar.json sentence_patterns[]     → id 格式 t-0001
     ・造句練習：grammar.json exercises[]             → id 格式 e-0001
     ・歌曲重點詞：extras.json songs[].vocab[]        → id 格式 m-0001
     ・歌曲句：extras.json songs[] 副歌／歌詞行      → id 格式 l-0001
   俚語（slang-數字）、文法講解章節同附錄章節（英文 slug）、測驗題
   本身已經有 id，唔使呢支腳本派，收藏 key 直接用嗰個 id。
   冇 id 嘅條目會自動派下一個未用過嘅號碼；已經有 id 嘅唔會郁，
   所以跑幾多次都安全（冪等）。id 一經派發就永久唔改，係用戶
   學習進度（localStorage）認人嘅唯一身份：改泰文／中文／拼音、
   刪其他條目、調位、搬分類，進度都唔受影響。

   點解唔會重用已刪條目嘅號碼：下一個號碼記喺同資料夾嘅
   id-counters.json（「下一個可用號碼」），唔係齋睇現存最大號碼。
   就算刪走咗最大號嗰條，下次派發都唔會重用佢個號碼。
   ⚠️ 唔好刪 id-counters.json，唔好手改入面啲數字調低。

   派完 id 會順手重新產生 assets/data/meta.json（首屏鏡像，唔好手改）
   同 assets/data/registry.json（收藏去重
   登記表，見 tools/registry-lib.js），唔好手改嗰份檔案。

   用法：
     node tools/assign-ids.js           派 ID（俾未有 id 嘅條目）＋驗證
     node tools/assign-ids.js --check   淨驗證，唔改任何檔案

   驗證（每次跑都會做）：每類 id 必須唯一、格式正確（前綴加數字）、
   冇漏派。發現重複或者格式錯會即刻報錯（exit code 1）
   兼列出出事嘅條目，唔會靜靜哋寫入壞資料。
   ================================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const { buildRegistry, buildBdAlias } = require("./registry-lib.js");
const { buildMeta, diffPaths } = require("./meta-lib.js");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "assets", "data");
const COUNTERS_PATH = path.join(__dirname, "id-counters.json");
const CHECK_ONLY = process.argv.includes("--check");

function readJSON(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
/* 寫返嗰陣跟返檔案原本嘅排版：data/vocab/extras 係 2 格縮排，
   scenarios/grammar/meta 係 1 格縮排，registry/bd-alias 係
   緊湊一行。縮排跟返第二行原本幾多格，唔好改排版搞到成份
   檔案 diff 都變晒，睇唔出真係改咗咩內容。 */
function writeJSON(p, obj) {
  const raw = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
  const m = raw.match(/^\{\n( +)"/);
  const indent = m ? m[1].length : 0;
  fs.writeFileSync(p, indent ? JSON.stringify(obj, null, indent) + "\n" : JSON.stringify(obj), "utf8");
}
function fmt(prefix, n) {
  return prefix + "-" + String(n).padStart(4, "0");
}
const ID_RE = /^([a-z])-(\d+)$/;

/* 要派 ID 嘅集合：label 用嚟報錯時講清楚邊度出事 */
function collect(data, vocab, scen, gram, extras) {
  const scopes = [
    {
      prefix: "p", label: "句子 phrases",
      items: data.categories.flatMap((c) => c.phrases.map((it) => ({ it, where: `data.json 分類 ${c.id} 句子` }))),
    },
    {
      prefix: "w", label: "詞語 words",
      items: [
        ...vocab.groups.flatMap((g) => g.words.map((it) => ({ it, where: `vocab.json 組 ${g.id} 詞語` }))),
        ...data.categories.flatMap((c) => (c.vocab || []).map((it) => ({ it, where: `data.json 分類 ${c.id} 詞彙` }))),
      ],
    },
    {
      prefix: "a", label: "情景答案 answers",
      items: scen.scenarios.flatMap((s) => s.exchanges.flatMap((e) => e.answers.map((it) => ({ it, where: `scenarios.json 情景 ${s.id} 答案` })))),
    },
    {
      prefix: "q", label: "情景問句 asks",
      items: scen.scenarios.flatMap((s) => s.exchanges.map((e) => ({ it: e.ask, where: `scenarios.json 情景 ${s.id} 問句` }))),
    },
    {
      prefix: "d", label: "對話句 dialogue lines",
      items: [
        ...data.categories.flatMap((c) => (c.dialogue.lines || []).map((it) => ({ it, where: `data.json 分類 ${c.id} 對話` }))),
        ...scen.scenarios.flatMap((s) => (s.full_dialogue || []).map((it) => ({ it, where: `scenarios.json 情景 ${s.id} 完整對話` }))),
      ],
    },
    {
      prefix: "f", label: "實用功能詞 function words",
      items: ((gram.function_words && gram.function_words.groups) || [])
        .flatMap((g) => g.items.map((it) => ({ it, where: `grammar.json 功能詞組 ${g.title_zh}` }))),
    },
    {
      prefix: "t", label: "基本句型 sentence patterns",
      items: (gram.sentence_patterns || []).map((it) => ({ it, where: "grammar.json 基本句型" })),
    },
    {
      prefix: "e", label: "造句練習 exercises",
      items: (gram.exercises || []).map((it) => ({ it, where: "grammar.json 造句練習" })),
    },
    {
      prefix: "m", label: "歌曲重點詞 song vocab",
      items: (extras.songs.songs || []).flatMap((s) => (s.vocab || []).map((it) => ({ it, where: `extras.json 歌曲 ${s.id} 重點詞` }))),
    },
    {
      prefix: "l", label: "歌曲句 song lines",
      items: (extras.songs.songs || []).flatMap((s) =>
        (s.chorus_lines || []).concat(s.lines || []).map((it) => ({ it, where: `extras.json 歌曲 ${s.id} 歌詞句` }))),
    },
  ];
  return scopes;
}

function main() {
  const files = {
    data: path.join(DATA_DIR, "data.json"),
    vocab: path.join(DATA_DIR, "vocab.json"),
    scen: path.join(DATA_DIR, "scenarios.json"),
    gram: path.join(DATA_DIR, "grammar.json"),
    extras: path.join(DATA_DIR, "extras.json"),
  };
  const data = readJSON(files.data);
  const vocab = readJSON(files.vocab);
  const scen = readJSON(files.scen);
  const gram = readJSON(files.gram);
  const extras = readJSON(files.extras);
  const scopes = collect(data, vocab, scen, gram, extras);

  let counters = { p: 1, w: 1, a: 1, q: 1, d: 1, f: 1, t: 1, e: 1, m: 1, l: 1 };
  if (fs.existsSync(COUNTERS_PATH)) counters = { ...counters, ...readJSON(COUNTERS_PATH) };

  const errors = [];
  let assigned = 0;

  for (const scope of scopes) {
    const seen = new Map(); /* id -> 第一次出現嘅位置 */
    let maxExisting = 0;
    /* 第一遍：驗證已有 id（唯一、格式啱、前綴啱）。
       造句練習舊資料本身有 id（ex1、d1 呢類重複編號），唔係呢套
       穩定 ID：見到唔啱格式嘅舊 id，唔好報錯，改做派新 e- 號碼
       蓋過佢（舊 id 冇俾任何進度用緊，蓋過唔會整爛用戶記錄）。 */
    for (const { it, where } of scope.items) {
      if (it.id == null) continue;
      const m = ID_RE.exec(String(it.id));
      if (!m || m[1] !== scope.prefix) {
        if (scope.prefix === "e") { delete it.id; continue; }
        errors.push(`${where}「${it.th || "?"}」：id「${it.id}」格式錯（應該係 ${scope.prefix}-數字）`);
        continue;
      }
      if (seen.has(it.id)) {
        errors.push(`${where}「${it.th || "?"}」：id「${it.id}」同 ${seen.get(it.id)} 重複`);
      } else {
        seen.set(it.id, where);
      }
      maxExisting = Math.max(maxExisting, parseInt(m[2], 10));
    }
    if (errors.length) continue;
    /* 下一個號碼：counters 記低嘅同現存最大號，取較大嗰個，保證唔重用 */
    let next = Math.max(counters[scope.prefix] || 1, maxExisting + 1);
    /* 第二遍：冇 id 嘅派新號碼（id 放喺物件第一個欄位，方便人眼睇） */
    for (const entry of scope.items) {
      if (entry.it.id != null) continue;
      const id = fmt(scope.prefix, next++);
      const rebuilt = { id, ...entry.it };
      for (const k of Object.keys(entry.it)) delete entry.it[k];
      Object.assign(entry.it, rebuilt);
      assigned++;
    }
    counters[scope.prefix] = next;
    /* 收尾驗證：派完之後唔應該再有漏派或者重複 */
    const after = new Set();
    for (const { it, where } of scope.items) {
      if (it.id == null) errors.push(`${where}：漏派 id`);
      else if (after.has(it.id)) errors.push(`${where}：id「${it.id}」重複`);
      else after.add(it.id);
    }
    console.log(`${scope.label}：共 ${scope.items.length} 條，id 齊全，下一個號碼 ${fmt(scope.prefix, next)}`);
  }

  if (errors.length) {
    console.error("\n❌ 驗證失敗，冇寫入任何檔案：");
    for (const e of errors) console.error("  - " + e);
    process.exit(1);
  }
  /* meta.json 係自動產生嘅首屏鏡像（見 meta-lib.js），唔好手改。
     --check 同時驗 meta 新鮮度：改咗內容未跑 assign-ids 就報錯。 */
  const meta = buildMeta(data, vocab, scen, gram, extras);
  if (CHECK_ONLY) {
    const metaPath = path.join(DATA_DIR, "meta.json");
    const curMeta = fs.existsSync(metaPath) ? readJSON(metaPath) : null;
    const stale = curMeta ? diffPaths(meta, curMeta) : ["meta.json 唔存在"];
    if (JSON.stringify(data.stats) !== JSON.stringify(meta.stats))
      stale.push("data.json 內嵌 stats 過期");
    if (JSON.stringify(vocab.stats) !== JSON.stringify(meta.vocabStats))
      stale.push("vocab.json 內嵌 stats 過期");
    if (stale.length) {
      console.error("\n❌ meta.json 過期（改咗內容未重新產生），跑 node tools/assign-ids.js 修復：");
      stale.forEach((d) => console.error("  - " + d));
      process.exit(1);
    }
    console.log("\n✅ --check：全部 id 唯一、格式正確、冇漏派，meta.json 新鮮。");
    return;
  }
  /* data/vocab 內嵌 stats 同 meta 同一份計數，一齊刷新唔留冇人驗嘅副本 */
  data.stats = meta.stats;
  vocab.stats = meta.vocabStats;
  writeJSON(files.data, data);
  writeJSON(files.vocab, vocab);
  writeJSON(files.scen, scen);
  writeJSON(files.gram, gram);
  writeJSON(files.extras, extras);
  writeJSON(COUNTERS_PATH, counters);
  /* 順手重新產生收藏去重登記表 registry.json（約 58KB）：開頁
     靠佢登記邊啲條目係同一內容，唔使背景載幾 MB 大份資料。
     改咗內容未跑呢支腳本，登記表就會過期，validate-data 會
     報錯；網站嗰邊對唔上 meta 數字亦會自動行返舊路，唔會死。 */
  const registry = buildRegistry(data, vocab, scen, gram, extras);
  fs.writeFileSync(path.join(DATA_DIR, "registry.json"), JSON.stringify(registry), "utf8");
  /* 順手重新產生拆詞收藏對照表 bd-alias.json（約 85KB）：
     網站 render 拆詞卡嗰陣淨係載呢份就知粒星用邊條 key，
     唔使背景載齊五份資料起索引（見 registry-lib.js）。
     改咗內容未跑呢支腳本，對照表就會過期，validate-data
     會報錯；網站嗰邊對唔上 meta 數字亦會退返舊路。 */
  const bdAlias = buildBdAlias(data, vocab, scen, gram, extras);
  fs.writeFileSync(path.join(DATA_DIR, "bd-alias.json"), JSON.stringify(bdAlias), "utf8");
  fs.writeFileSync(path.join(DATA_DIR, "meta.json"),
    JSON.stringify(meta, null, 1) + "\n", "utf8");
  console.log(`\n✅ 完成：新派 ${assigned} 個 id；資料檔、id-counters.json、registry.json、bd-alias.json 同 meta.json 已更新。`);
}

main();
