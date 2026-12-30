/* ================================================================
   tools/validate-lib.js — validator 共用 context 同檢查原語。
     createValidator(deps) 造一個 ctx：problems／bad／isStr／flat、
     id 登記（regId／regSlugId）、拆解卡／男女版／例句檢查。
     validate-content／validate-meta／validate-text 三支都食
     同一個 ctx，problems 累積喺一處，總結由 validate-data.js 出。
   ================================================================ */
"use strict";

function createValidator(deps) {
  const problems = [];
  const bad = (msg) => problems.push(msg);
  const isStr = (x) => typeof x === "string" && x.trim().length > 0;
  const flat = (s) => String(s || "").replace(/ /g, "");

/* ---------- id 登記 ---------- */
const ids = new Map();
function regId(id, ctx) {
  if (!id) { bad(ctx + "：冇 id（跑 node tools/assign-ids.js 派返）"); return; }
  if (!/^[a-z]-\d+$/.test(id)) bad(ctx + "：id 格式異常「" + id + "」");
  if (ids.has(id)) bad(ctx + "：id 重複「" + id + "」（首次出現喺 " + ids.get(id) + "）");
  else ids.set(id, ctx);
}

/* slug id（俚語 slang-數字、文法／附錄章節英文 slug、測驗題 id）：
   收藏 key 直接用佢哋，所以要齊全、格式啱、同類入面唯一。 */
const slugIds = new Map();
function regSlugId(id, ctx) {
  if (!id) { bad(ctx + "：冇 id（收藏認唔到呢條）"); return; }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) bad(ctx + "：id 格式異常「" + id + "」");
  const k = ctx.split(" ")[0] + ":" + id;
  if (slugIds.has(k)) bad(ctx + "：id 重複「" + id + "」");
  else slugIds.set(k, ctx);
}

/* ---------- 拆解卡檢查 ---------- */
const DIGIT_WORDS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"];
function isDigitCard(th) {
  let rest = flat(th);
  for (const d of DIGIT_WORDS) rest = rest.split(d).join("");
  return rest === "";
}
function checkCards(words, ctxTh, ctxThM, ctx, opts) {
  if (!Array.isArray(words)) return;
  /* ฯ 係泰文縮略符號（กรุงเทพฯ = กรุงเทพ），比對嗰陣兩邊都剝走佢 */
  const targets = [flat(ctxTh), flat(ctxThM)].filter(Boolean).map((t) => t.replace(/ฯ/g, ""));
  if (!targets.length) return;
  const counts = {};
  for (const w of words) {
    if (!w || !isStr(w.th) || !isStr(w.rom) || !isStr(w.zh)) {
      bad(ctx + "：拆解卡缺 th/rom/zh：" + JSON.stringify(w).slice(0, 60));
      continue;
    }
    if ((w.th_m && !w.rom_m) || (!w.th_m && w.rom_m)) bad(ctx + "：拆解卡「" + w.th + "」th_m/rom_m 唔成對");
    /* ฉัน 卡解釋寫「我（男講）」又冇 zh_m：女聲模式顯示ฉัน但
       中文話男講，係錯（2026-12-21 最強 audit 搵到 28 處）。 */
    if (w.th === "ฉัน" && /男/.test(w.zh) && !w.zh_m) bad(ctx + "：拆解卡「ฉัน」中文解釋寫男講但冇 zh_m，女版解釋要寫女講、男版放 zh_m");
    if (w.th === "ผม" && /女/.test(w.zh) && !w.zh_m) bad(ctx + "：拆解卡「ผม」中文解釋寫女講但冇 zh_m");
    if (w.th.includes(" / ")) bad(ctx + "：拆解卡泰文「" + w.th + "」係斜線變體，朗讀會讀晒兩邊；男女版用 th/th_m 分開寫");
    /* 句型卡（含「...」嘅唔連續句型，例如 ไม่...เลย）唔係逐字卡，跳過 */
    if (w.th.includes("...") || w.th.includes("…")) continue;
    /* 電話號碼類：句入面係阿拉伯數字（โทร 191），張卡係泰文數字讀法，合法 */
    if (isDigitCard(w.th) && targets.some((t) => /[0-9]/.test(t))) continue;
    const variants = w.th.includes("/") ? w.th.split("/").map((s) => s.trim()) : [w.th];
    const inSentence = variants.some((v) => targets.some((t) => t.includes(flat(v).replace(/ฯ/g, ""))));
    if (!inSentence) bad(ctx + "：卡「" + w.th + "」（" + w.rom + "／" + w.zh + "）唔喺句中出現，可能係同音錯字卡");
    if (!w.th.includes("/")) {
      const k = w.th + "|" + w.rom;
      counts[k] = (counts[k] || 0) + 1;
      if (counts[k] > 1) {
        let occ = 0;
        for (const t of targets) {
          let n = 0, i = 0; const fv = flat(w.th);
          while ((i = t.indexOf(fv, i)) >= 0) { n++; i += fv.length; }
          occ = Math.max(occ, n);
        }
        if (counts[k] > Math.max(occ, 1)) bad(ctx + "：重複卡「" + k + "」出現 " + counts[k] + " 次，句子只出現 " + occ + " 次");
      }
    }
  }
  checkDuplicateGloss(words, ctx);
  /* 拆解覆蓋殘留（2026-12-21 最強 audit）：卡嘅泰文喺句入面
     出現唔代表拆啱——อย่างเดียว拆做ย่าง（燒烤）＋เดียว、
     หลงทาง拆做ลง＋ทาง、สักครู่拆做ครู（老師），子字串對得上
     但句入面有字冇卡解釋。順序掃一次：邊段字冇卡覆蓋就報。
     豁免：禮貌尾／語氣詞段、阿拉伯數字、ชื่อ... 佔位、
     複合詞＋組成部分重複卡（對唔上順序嗰張自動跳過）。
     造句練習詞片係打亂嘅，唔做順序檢查（opts.noResidue）。 */
  if (!(opts && opts.noResidue) && ctxTh) {
    const sent = flat(ctxTh).replace(/ฯ/g, "").replace(/[0-9]/g, "").replace(/[!！?？。]+$/, "");
    const PART = new Set(["ครับ", "ค่ะ", "คะ", "นะครับ", "นะคะ", "นะ", "...", "...ค่ะ", "...ครับ"]);
    let pos = 0;
    const gaps = [];
    for (const w of words) {
      if (!w || !isStr(w.th)) continue;
      const cand = flat(w.th).replace(/ฯ/g, "").replace(/[0-9]/g, "");
      if (!cand || cand.includes("...") || cand.includes("…")) continue;
      let i = pos;
      while (true) {
        i = sent.indexOf(cand, i);
        if (i < 0) break;
        if (cand === "รับ" && i > 0 && sent[i - 1] === "ค") { i += 1; continue; } /* ครับ入面嘅รับ唔算 */
        break;
      }
      if (i < 0) continue;
      const gap = sent.slice(pos, i);
      if (gap && !PART.has(gap) && gap.replace(/[!！?？。,，、]/g, "")) gaps.push(gap);
      pos = i + cand.length;
    }
    const tail = sent.slice(pos);
    if (tail && !PART.has(tail) && tail.replace(/[!！?？。,，、]/g, "")) gaps.push(tail);
    if (gaps.length) {
      bad(ctx + "：拆解卡冇覆蓋「" + gaps.join("、") + "」（句：「" + ctxTh +
        "」；可能係拆錯詞，例如อย่าง拆做ย่าง、หลง拆做ลง，要逐張對返句子原文）");
    }
  }
}
/* 同一句拆解卡重複解釋檢查（見檔頭第 9 點） */
function checkDuplicateGloss(words, ctx) {
  if (!Array.isArray(words)) return;
  const core = (zh) => String(zh || "").replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").trim();
  const groups = {};
  for (const w of words) {
    if (!w || !isStr(w.th) || !isStr(w.zh)) continue;
    const c = core(w.zh);
    if (!c) continue;
    (groups[c] = groups[c] || []).push(w);
  }
  for (const c of Object.keys(groups)) {
    const ws = groups[c];
    const ths = [...new Set(ws.map((w) => w.th))];
    if (ws.length < 2 || ths.length < 2) continue;
    if (ths.every((t) => t === "ฉัน" || t === "ผม" || t.includes("/"))) continue;
    if ((c === "啦" || c === "呀") && ths.every((t) => ["นะ", "นะคะ", "สิ", "เถอะ"].includes(t) || t.includes("/"))) continue;
    if (ths.some((a) => ths.some((b) => a !== b && a.includes(b)))) continue;
    bad(ctx + "：拆解卡重複解釋「" + c + "」（" + ths.join("／") +
      " 唔同詞同一解釋，疑似抄成句意思；每張卡要講返隻字自己嘅意思）");
  }
}

/* ---------- 男女版檢查 ----------
   約定：th/rom = 女版，th_m/rom_m = 男版（逐詞卡可另有 zh_m）。
   required=true：有ค่ะ/คะ/ฉัน就必須有男版，th 唔可以係ครับ版。
   allowMaleBase：情景答案入面對方講嘅句子可以成句係ครับ版、冇男版，
   但女版答案就一定要有男版。 */
const FEM_PARTICLE = /(ค่ะ|คะ($|\s))/;
/* 女聲專用例外（2026-12-29 內容 check 第三批）：ตั้งครรภ์ค่ะ
   （a-0263，我懷孕了）內容本身只啱女聲講，男版ตั้งครรภ์ครับ
   係錯嘅，唔准為齊版而加返；zh／when_zh 要標明女聲專用。
   呢個係唯一例外，唔好照抄去其他句子。 */
const FEMALE_ONLY_IDS = new Set(["a-0263"]);
function checkGender(o, ctx, required, allowMaleBase) {
  if (!o || !isStr(o.th)) return;
  if (FEMALE_ONLY_IDS.has(o.id)) {
    if (o.th_m || o.rom_m || o.zh_m) bad(ctx + "：女聲專用句唔准有男版 th_m/rom_m/zh_m：「" + o.th + "」");
    return;
  }
  if ((o.th_m && !o.rom_m) || (!o.th_m && o.rom_m)) bad(ctx + "：th_m/rom_m 唔成對");
  if (o.zh_m && !o.th_m) bad(ctx + "：有 zh_m 但冇 th_m");
  if (o.th_m) {
    if (/ครับ/.test(o.th)) bad(ctx + "：th 係ครับ版，應該女版寫 th、男版寫 th_m：「" + o.th + "」");
    if (/(^|\s)khráp(,|\s|$)/.test(o.rom || "")) bad(ctx + "：rom 有 khráp，女版拼音唔應該有：「" + o.rom + "」");
    if (/ค่ะ/.test(o.th_m) || /คะ($|\s)/.test(o.th_m)) bad(ctx + "：th_m 仲有ค่ะ/คะ：「" + o.th_m + "」");
    if (/(ฉัน|ดิฉัน)/.test(o.th_m)) bad(ctx + "：th_m 仲有ฉัน/ดิฉัน，男版應該係ผม：「" + o.th_m + "」");
    if (/(^|\s)kh[áâ](,|\s|$)/.test(o.rom_m || "")) bad(ctx + "：rom_m 仲有 khâ/khá：「" + o.rom_m + "」");
    if (/(^|\s)(dì-)?chǎn(,|\s|$)/.test(o.rom_m || "")) bad(ctx + "：rom_m 仲有 chǎn：「" + o.rom_m + "」");
    /* 禮貌尾不對稱：男版有ครับ、女版冇ค่ะ/คะ（或者掉轉），
       女仔學咗唔禮貌嗰版、男女版意思唔一致（2026-12-21
       最強 audit 搵到 58 句）。นะคะ／นะครับ 各計一次。 */
    const femN = ((o.th.match(/ค่ะ/g) || []).length) + ((o.th.match(/คะ(?=$|\s)/g) || []).length);
    const maleN = (o.th_m.match(/ครับ/g) || []).length;
    if (femN !== maleN) {
      bad(ctx + "：男女版禮貌尾數量唔對稱（女版ค่ะ/คะ " + femN + " 個、男版ครับ " + maleN +
        " 個）：「" + o.th + "」／「" + o.th_m + "」");
    }
  } else if (required) {
    if (FEM_PARTICLE.test(o.th) || /(ฉัน|ดิฉัน)/.test(o.th)) {
      bad(ctx + "：有ค่ะ/คะ/ฉัน但冇 th_m 男版，男聲模式會顯示女版：「" + o.th + "」");
    } else if (/ครับ/.test(o.th) && !allowMaleBase) {
      bad(ctx + "：th 係ครับ版又冇 th_m，女聲模式會顯示男版；女版寫 th、男版寫 th_m：「" + o.th + "」");
    }
  }
}
function checkExample(ex, ctx, required) {
  if (!ex) return;
  if (!isStr(ex.th) || !isStr(ex.rom) || !isStr(ex.zh)) bad(ctx + "：例句缺 th/rom/zh");
  checkGender(ex, ctx + " 例句", required);
  checkCards(ex.words, ex.th, ex.th_m, ctx + " 例句");
}
/* 例句對應檢查（見檔頭第 11 點）：詞語例句要出現主詞；
   句子例句要包含主句，或者同主句拆解共用最少一個實詞。 */
const EXAMPLE_PARTICLES = new Set(["นะ", "ครับ", "ค่ะ", "คะ", "ไหม", "สิ", "เลย", "ก็",
  "ที่", "เป็น", "มี", "ได้", "ให้", "ไป", "มา", "อยู่", "แล้ว", "ยัง", "ไม่",
  "อะไร", "นี้", "นั้น", "ไหน", "เท่าไหร่"]);
function checkWordExample(headTh, ex, ctx) {
  if (!ex || !isStr(headTh) || headTh.includes("...") || headTh.includes("…")) return;
  if (!flat(ex.th).includes(flat(headTh)) && !(ex.th_m && flat(ex.th_m).includes(flat(headTh)))) {
    bad(ctx + "：例句「" + ex.th + "」冇出現主詞「" + headTh + "」，例句同上面詞語唔對應");
  }
}
function checkPhraseExample(p, ctx) {
  const ex = p.example;
  if (!ex) return;
  const exFlat = flat(ex.th), exFlatM = flat(ex.th_m);
  if (exFlat.includes(flat(p.th)) || (p.th_m && exFlat.includes(flat(p.th_m))) ||
      (exFlatM && exFlatM.includes(flat(p.th)))) return;
  const shared = (p.words || []).some((w) => w && isStr(w.th) &&
    flat(w.th).length >= 2 && !EXAMPLE_PARTICLES.has(w.th) &&
    (exFlat.includes(flat(w.th)) || (exFlatM && exFlatM.includes(flat(w.th)))));
  if (!shared) {
    bad(ctx + "：例句「" + ex.th + "」同主句「" + p.th + "」冇共用實詞，例句同上面內容唔對應");
  }
}

  return Object.assign({}, deps, {
    problems, bad, isStr, flat, ids, slugIds,
    regId, regSlugId, checkCards, checkDuplicateGloss,
    checkGender, checkExample, checkWordExample, checkPhraseExample
  });
}

module.exports = { createValidator };
