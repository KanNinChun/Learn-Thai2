#!/usr/bin/env node
/* ================================================================
   派 ID 腳本（維護工具，唔係網站本體，唔使 deploy 佢嚟行網站）
   ----------------------------------------------------------------
   做咩：掃晒 assets/data 入面三類會俾學習進度認住嘅內容 —
     ・句子：data.json 每個分類嘅 phrases[]          → id 格式 p-0001
     ・詞語：vocab.json 每組嘅 words[] ＋
             data.json 每個分類嘅 vocab[]            → id 格式 w-0001
             （兩邊共用同一條 w 編號，唔會撞）
     ・情景答案：scenarios.json 每個情景 exchanges[].answers[]
                                                      → id 格式 a-0001
   冇 id 嘅條目會自動派下一個未用過嘅號碼；已經有 id 嘅唔會郁，
   所以跑幾多次都安全（冪等）。id 一經派發就永久唔改，係用戶
   學習進度（localStorage）認人嘅唯一身份：改泰文／中文／拼音、
   刪其他條目、調位、搬分類，進度都唔受影響。

   點解唔會重用已刪條目嘅號碼：下一個號碼記喺同資料夾嘅
   id-counters.json（「下一個可用號碼」），唔係齋睇現存最大號碼。
   就算刪走咗最大號嗰條，下次派發都唔會重用佢個號碼。
   ⚠️ 唔好刪 id-counters.json，唔好手改入面啲數字調低。

   用法：
     node tools/assign-ids.js           派 ID（俾未有 id 嘅條目）＋驗證
     node tools/assign-ids.js --check   淨驗證，唔改任何檔案

   驗證（每次跑都會做）：每類 id 必須唯一、格式正確（p-/w-/a- 加
   數字）、冇漏派。發現重複或者格式錯會即刻報錯（exit code 1）
   兼列出出事嘅條目，唔會靜靜哋寫入壞資料。
   ================================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "assets", "data");
const COUNTERS_PATH = path.join(__dirname, "id-counters.json");
const CHECK_ONLY = process.argv.includes("--check");

function readJSON(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
function writeJSON(p, obj) {
  /* 同網站資料檔一樣用緊湊格式（冇縮排），保持檔案風格一致 */
  fs.writeFileSync(p, JSON.stringify(obj), "utf8");
}
function fmt(prefix, n) {
  return prefix + "-" + String(n).padStart(4, "0");
}
const ID_RE = /^([pwa])-(\d+)$/;

/* 要派 ID 嘅集合：label 用嚟報錯時講清楚邊度出事 */
function collect(data, vocab, scen) {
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
  ];
  return scopes;
}

function main() {
  const dataPath = path.join(DATA_DIR, "data.json");
  const vocabPath = path.join(DATA_DIR, "vocab.json");
  const scenPath = path.join(DATA_DIR, "scenarios.json");
  const data = readJSON(dataPath);
  const vocab = readJSON(vocabPath);
  const scen = readJSON(scenPath);
  const scopes = collect(data, vocab, scen);

  let counters = { p: 1, w: 1, a: 1 };
  if (fs.existsSync(COUNTERS_PATH)) counters = { ...counters, ...readJSON(COUNTERS_PATH) };

  const errors = [];
  let assigned = 0;

  for (const scope of scopes) {
    const seen = new Map(); /* id -> 第一次出現嘅位置 */
    let maxExisting = 0;
    /* 第一遍：驗證已有 id（唯一、格式啱、前綴啱） */
    for (const { it, where } of scope.items) {
      if (it.id == null) continue;
      const m = ID_RE.exec(String(it.id));
      if (!m || m[1] !== scope.prefix) {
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
  if (CHECK_ONLY) {
    console.log("\n✅ --check：全部 id 唯一、格式正確、冇漏派。");
    return;
  }
  writeJSON(dataPath, data);
  writeJSON(vocabPath, vocab);
  writeJSON(scenPath, scen);
  writeJSON(COUNTERS_PATH, counters);
  console.log(`\n✅ 完成：新派 ${assigned} 個 id；資料檔同 id-counters.json 已更新。`);
}

main();
