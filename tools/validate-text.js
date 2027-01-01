/* ================================================================
   tools/validate-text.js — 文字守衛（拼音、翻譯防再犯、對比、registry／bd-alias、中文欄位）。
     由 validate-data.js 拆出，檢查邏輯原文搬移、次序不變；
     ctx 由 validate-lib.js createValidator 造。
   ================================================================ */
"use strict";

/* gloss 重複寫法守衛（純函數，tests 負向測試用）：
   1. 中文數字加阿拉伯數字重複（「一 1」、「千 1,000」）——
      數字詞中文寫純中文，打阿拉伯數字靠搜尋別名搵返
      （assets/js/search.js NUMBER_SEARCH_ALIASES），唔好
      喺 gloss 入面兩種寫法一齊寫，題目／卡面會重複顯示。
      時間寫法「夜晚八點（20:00）」唔受管（八後面係點，
      唔係直接黐住阿拉伯數字）。
   2. 同一個 gloss 寫兩次（「久、久」、「下班／下班」）——
      意思寫一次就夠。淨查短 gloss（核心 ≤12 字、冇句號
      問號），長句翻譯入面重複列舉唔受管。 */
function glossDupProblems(zh) {
  const out = [];
  const s = String(zh || "");
  if (/(^|[、／，;；\s（(])[零一二三四五六七八九十百千萬億兩]+\s*[0-9][0-9,]*(?=$|[、／，;；\s）)])/.test(s)) {
    out.push("中文數字加阿拉伯數字重複（數字詞寫純中文，阿拉伯數字靠搜尋別名）");
  }
  const core = s.replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").trim();
  if (core && core.length <= 12 && !/[。？！]/.test(core)) {
    const toks = core.split(/[／、，;；\/·・：:\s]+/).map((t) => t.trim()).filter(Boolean);
    const seen = new Set();
    for (const t of toks) {
      if (seen.has(t)) { out.push("同一個 gloss「" + t + "」寫咗兩次，寫一次就夠"); break; }
      seen.add(t);
    }
  }
  return out;
}

function checkText(ctx) {
  const { D, V, S, G, E, M, ids, slugIds, bad, isStr, flat, regId, regSlugId,
    checkCards, checkDuplicateGloss, checkGender, checkExample,
    checkWordExample, checkPhraseExample, fs, path, ROOT, DATA_DIR,
    buildRegistry, buildBdAlias, buildMeta, diffPaths } = ctx;
/* ---------- 拼音一致性（見檔頭第 10 點） ----------
   掃全部 data 入面 th/rom、th_m/rom_m、answer_th/answer_rom、
   answer_th_m/answer_rom_m、th_female/rom_female、th_male/rom_male、
   nat/natRom 配對；泰文冇空格／斜線／省略號、拼音冇空格嘅
   「一個詞」唔可以有兩個拼音。句子拼音入面嘅 token 唔喺呢條
   管（嗰度靠加內容嗰陣跟返詞條拼音），但詞條同卡一致，
   句子跟卡抄就唔會再出現 gòon/gòn 嗰種自相矛盾。 */
const ROM_EXCEPTIONS = {
  /* น้ำ：一般 náam；麵檔講湯嗰陣縮讀 nám（เส้นเล็กน้ำ＝細麵湯），
     卡嘅 zh 會寫明「湯（麵檔講法）」，係真異讀，唔係寫錯。 */
  "น้ำ": ["náam", "nám"],
};
{
  const seen = new Map(); // th -> Map(rom -> count)
  const PAIRS = [["th", "rom"], ["th_m", "rom_m"], ["answer_th", "answer_rom"],
    ["answer_th_m", "answer_rom_m"], ["th_female", "rom_female"], ["th_male", "rom_male"],
    ["nat", "natRom"]];
  const collect = (x) => {
    if (Array.isArray(x)) return x.forEach(collect);
    if (!x || typeof x !== "object") return;
    for (const [tk, rk] of PAIRS) {
      const th = x[tk], rom = x[rk];
      if (!isStr(th) || !isStr(rom)) continue;
      if (/[\s/…]/.test(th) || th.includes("...")) continue;
      if (/\s/.test(rom)) continue;
      if (!seen.has(th)) seen.set(th, new Map());
      const m = seen.get(th);
      m.set(rom, (m.get(rom) || 0) + 1);
    }
    for (const v of Object.values(x)) collect(v);
  };
  collect([D, V, S, G, E]);
  for (const [th, m] of seen) {
    if (m.size < 2) continue;
    const allowed = ROM_EXCEPTIONS[th];
    const roms = [...m.keys()];
    if (allowed && roms.every((r) => allowed.includes(r))) continue;
    bad("拼音不一致：「" + th + "」有 " + roms.map((r) => r + "×" + m.get(r)).join("、") +
      "，同一個詞全站要同一個拼音（真異讀先加去 ROM_EXCEPTIONS 並寫明原因）");
  }
}

/* ---------- 拼音重複音節（見檔頭第 12 點） ---------- */
{
  const scanRom = (x, where) => {
    if (Array.isArray(x)) return x.forEach((v, i) => scanRom(v, where + "[" + i + "]"));
    if (!x || typeof x !== "object") return;
    for (const k of ["rom", "rom_m", "answer_rom", "answer_rom_m"]) {
      if (isStr(x[k]) && /rǔue[\s-]rǔue-bplàao/.test(x[k])) {
        bad(where + "：" + k + "「" + x[k] + "」重複咗 rǔue，หรือเปล่า 拼音係 rǔue-bplàao");
      }
    }
    for (const [k, v] of Object.entries(x)) scanRom(v, where + "." + k);
  };
  scanRom([D, V, S, G, E], "data");
}

/* ---------- 說明拼音重複 ----------
   拼音出現一次，括號淨放中文意思，唔重複拼音：
   rom（rom，中文）同（rom rom 中文）都係錯（2026-12-29）。 */
{
  const TOK = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF][A-Za-z\u00C0-\u024F\u1E00-\u1EFF\-']*/g;
  const norm = (x) => x.toLowerCase().replace(/[\s\-]+/g, "");
  const scanDup = (x, where) => {
    if (typeof x === "string") {
      for (const m of x.matchAll(/[（(]([^）)]*)[）)]/g)) {
        const inside = m[1];
        const toks = [...inside.matchAll(TOK)].map((t) => t[0]);
        if (!toks.length || !inside.startsWith(toks[0])) continue;
        const before = [...x.slice(0, m.index).matchAll(TOK)].map((t) => t[0]);
        for (let n = 1; n <= Math.min(before.length, toks.length); n++) {
          const rest = inside.slice(toks.slice(0, n).join(" ").length).trim();
          if (rest && !/^[，、；;\u4e00-\u9fff]/.test(rest)) continue;
          if (norm(before.slice(-n).join(" ")) === norm(toks.slice(0, n).join(" "))) {
            bad(where + "：括號重複拼音，拼音出現一次、括號淨放中文：" + x.slice(Math.max(0, m.index - 30), m.index + 40));
            break;
          }
        }
        for (let n = 1; n * 2 <= toks.length; n++) {
          if (norm(toks.slice(0, n).join(" ")) === norm(toks.slice(n, 2 * n).join(" "))) {
            bad(where + "：括號入面拼音重複兩次：" + x.slice(Math.max(0, m.index - 30), m.index + 40));
            break;
          }
        }
      }
      return;
    }
    if (Array.isArray(x)) return x.forEach((v, i) => scanDup(v, where + "[" + i + "]"));
    if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) scanDup(v, where + "." + k);
  };
  scanDup([D, V, S, G, E], "data");
}

/* ---------- IPA 符號／錯拼音殘留 ----------
   拼音一律用網站慣例（bp/dt/g/oo/ue/oe），唔可以用 IPA
   （ʉ/ɛ/ɔ/ə）；附錄表格入面嘅拼音一樣要跟（2026-12-21
   最強 audit 搵到附錄有 khʉʉ、nɔ́ɔng、yə́、pai、pen）。 */
{
  const scanStr = (x, where) => {
    if (typeof x === "string") {
      if (/[ʉɛɔə]/.test(x)) bad(where + "：有 IPA 符號，拼音要用網站慣例：" + x.slice(0, 60));
      if (/ไป pai(\s|$|）|\))/.test(x) || /เป็น pen(\s|$|）|\))/.test(x)) {
        bad(where + "：拼音寫錯（ไป係 bpai、เป็น係 bpen）：" + x.slice(0, 60));
      }
      return;
    }
    if (Array.isArray(x)) return x.forEach((v, i) => scanStr(v, where + "[" + i + "]"));
    if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) scanStr(v, where + "." + k);
  };
  scanStr([D, V, S, G, E], "data");
}

/* ---------- 翻譯逐條核對後嘅防再犯規則（2026-12-21） ----------
   全站 10,293 個唔重複泰文＋中文配對逐條人手核對，修咗
   643 處。以下係嗰次搵到、可以機械捉返嘅錯誤類別：
   1. 亂碼字元 U+FFFD 入咗資料；
   2. 已知錯譯配對（泰文同中文對唔上，唔准再出現）；
   3. 禮貌尾音性別標籤寫錯（男仔／女仔／女性／男性禮貌語尾，
      或者將ครับ講成高調問句尾音）——全站統一男聲／女聲；
   4. 翻譯欄香港口語用字（唔／嘅／喺／咗／俾／邊度／
      點解／地拖／晾衫…）：翻譯一律普通正常清楚中文
      （是／不／什麼／哪裡／請給我…），唔准硬用港式
      口語（2026-12-23 用戶規則，2026-12-29 全站掃清）；
      UI 文字同教學說明唔查，搜尋同義詞保留港式入口；
   5. 拆解卡核心解釋抄足成句翻譯（卡要講返隻字自己嘅意思，
      唔可以將成句意思抄落一張卡；成句得一個詞加禮貌尾除外）；
   6. 硬用香港俚語／簡稱入翻譯欄（2026-12-23 用戶投訴：硬用
      香港講法令意思歪、唔易明，要普通正常清楚中文）。
      只查翻譯欄 zh／zh_m／example_zh／answer_zh／prompt_zh，
      教學說明 note_zh／desc_zh 唔查。推介菜式係正常書面講法，
      例外。成日只喺泰文係บ่อย／เสมอ（經常）嗰陣先禁，
      ทั้งวัน（全日）用成日／全日都得。 */
{
  const KNOWN_WRONG = [
    ["ไวไฟที่นี่เร็วมากค่ะ", "請給我Wi-Fi密碼。"],
    ["สถานทูต", "領事館"], ["สถานทูต", "大使館、領事館"],
    ["ตา", "公公（媽媽那邊）"], ["เขาว่า", "他知道"],
    ["น่ารัก", "好人"], ["รถไฟฟ้า", "電動列車"],
    ["ตลาดนัดข้างๆ อร่อยมากครับ ลองดูนะครับ", "隔壁的夜市很好吃，試一下吧。"],
    ["อันนี้ขายดีไหมคะ", "這個受不受歡迎？"],
    ["งอนอยู่หรือเปล่า", "你生氣了嗎？"],
    /* 2026-12-23 翻譯專項深查（用戶捉到น่ารัก譯錯後全站掃同類）：
       形容詞意譯、程度詞漏譯、意思加減、港台俚語殘留。
       ตา 有兩個意思：眼／媽媽嘅爸爸（公公），家庭組要用
       「媽媽嘅爸爸（公公）」寫明，唔好齋寫上面禁嗰個短 gloss
       令眼嗰邊對錯。จึ้ง 譯「好勁」係用戶自己嘅搜尋詞，保留，
       唔好推廣去其他詞（勁多／塞得好勁嗰啲已經禁）。 */
    ["แปลกใจจัง ทำไมเขาไม่มา", "很奇怪，為什麼他不來？"],
    ["แปลกใจ", "驚訝、覺得奇怪"],
    ["ประทับใจ", "感動／印象深刻"],
    ["คนไทยใจดีมากค่ะ ประทับใจมากค่ะ", "泰國人很好人，很感動。"],
    ["นักแสดงคนนี้ดัง", "這個演員很紅。"],
    ["ร้านนี้ปังมาก", "這間店很紅。"],
    ["หล่อมากค่ะ", "很帥。"],
    ["หิวไหมคะ ไปกินข้าวกันไหม", "肚子餓了嗎？去吃飯好不好？"],
    ["คุณไม่ได้อยู่คนเดียวค่ะ", "你不是一個人。"],
    ["ชอบอาหารไทยมากค่ะ อร่อยที่สุดเลยค่ะ", "很喜歡泰國食物，好吃到不得了。"],
    ["ขอแสดงความยินดีค่ะ ขอให้รักกันนานๆ ค่ะ", "恭喜你們，祝你們白頭到老。"],
    ["มาสายเสมอค่ะ", "經常遲到。"],
    ["กาแฟร้อนไปหน่อยค่ะ", "這杯咖啡太熱了一點。"],
    ["พรุ่งนี้ฉันไปตลาดเช้าค่ะ", "明天早上我去市場。"],
    ["ผัดกะเพรา", "打拋炒"],
    ["นมชมพู", "粉紅奶（士多啤梨味糖漿奶）"],
    ["รถไฟฟ้า", "電動列車（泛指）"],
    ["เมื่อยมาก", "痠痛"],
    ["งอนนิดหน่อยค่ะ", "有一點鬧彆扭。"],
    ["หึง", "吃醋"],
    ["คุณน่ารักจังเลยค่ะ", "你很討人喜歡。"],
    /* PR #7 四組翻譯覆核（2026-12-28）：拆解卡唔准用字典式
       通用 gloss 唔跟語境——เฉยๆ 喺味道／淨係睇／隨口問
       唔係「靜靜地」、ตอนเที่ยง 係中午唔係晏晝、แรง 唔准
       成批抄「大力（大力啲／唔好太大力）」去風／說話／冇力
       語境。語境細則喺下面 scan 入面按母句再查。 */
    ["เฉยๆ", "普通、沒有什麼特別；靜靜地"],
    ["เฉยๆ", "靜靜地、輕鬆一下"],
    ["ตอนเที่ยง", "下午（正午的時候）"],
    ["แรง", "大力（大力一點／不要太大力）"],
    ["แรง", "快／強（這裡是跳得很高）"],
  ];
  /* 2026-12-29 reconciled：舊 MANDARIN_GLOSS 禁令（อะไร＝什麼、
     กิน＝吃、ชอบ＝喜歡…唔准出現）同 2026-12-23「翻譯普通
     正常中文」規則打架，已經成表刪除；普通話 gloss 而家係
     標準譯法。防再犯改由下面 HK 口語用字檢查負責。 */
  const wrongSet = new Set(KNOWN_WRONG.map(([t, z]) => t + "\u0000" + z));
  const core = (s) => String(s || "").replace(/（[^）]*）/g, "").replace(/[。？！?!.、，\s]/g, "");
  const scan = (x, where) => {
    if (typeof x === "string") {
      if (x.includes("\uFFFD")) bad(where + "：有亂碼字元 U+FFFD：" + x.slice(0, 60));
      if (/(男仔|女仔|女性|男性)(禮貌|疑問)(尾音|語尾)/.test(x)) {
        bad(where + "：禮貌尾音性別標籤寫錯，要用男聲／女聲：" + x.slice(0, 60));
      }
      return;
    }
    if (Array.isArray(x)) return x.forEach((v, i) => scan(v, where + "[" + i + "]"));
    if (!x || typeof x !== "object") return;
    /* P3（2026-12-28）：แล้ว 拆解卡唔准用通用 gloss「然後／已經」
       （曾經 284 張，句首／動詞後／之後／咗未全部撈埋，新手
       對唔返成句）；要按語境寫。詞庫詞條本身（有 id）除外，
       嗰度係字典義，要寫明位置。 */
    if (x.th === "แล้ว" && x.zh === "然後／已經" && !x.id) {
      bad(where + "：แล้ว 拆解卡用通用 gloss「然後／已經」，要按語境寫（然後／了／啦／之後／了嗎…）");
    }
    /* PR #7 四組翻譯覆核（2026-12-28）：拆解卡 gloss 要跟返
       母句語境，唔准將字典義／按摩語境 gloss 成批複製去
       其他句子（เฉยๆ 味道普通唔係靜靜地、ใจเต้นแรง 係心跳
       快唔係齋「強」、คำพูดแรง／ลมพัดแรง／หมดแรง 唔係大力、
       อย่าเพิ่ง 係先唔好唔係啱啱）。 */
    if (isStr(x.th) && Array.isArray(x.words)) {
      for (const card of x.words) {
        if (!card || !isStr(card.th) || !isStr(card.zh)) continue;
        const pth = x.th, gloss = card.zh;
        if (card.th === "เฉยๆ" && /รสชาติ|ขอดู|เดินผ่าน|ถาม/.test(pth) && gloss.includes("靜靜地")) {
          bad(where + "：เฉยๆ 喺「" + pth + "」唔係靜靜地，要按語境寫（味道普通／只是／沒有什麼特別意思）");
        }
        if (card.th === "แรง" && pth.includes("ใจเต้นแรง") && !gloss.includes("快")) {
          bad(where + "：ใจเต้นแรง 嘅แรง係心跳快，gloss 要寫「快（心跳得好快）」，唔好齋寫強");
        }
        if (card.th === "แรง" && /(คำพูด|พูดแรง|ลมพัดแรง|หมดแรง)/.test(pth) && gloss.includes("大力")) {
          bad(where + "：แรง 喺「" + pth + "」唔係大力，要按語境寫（說話重／風大／力氣）");
        }
        if (card.th === "แรง" && card.example_zh === "很想抱緊你呀。") {
          bad(where + "：แรง 拆解卡 example_zh 抄咗กอด嘅備註「很想抱緊你呀」，同呢句無關，要刪走");
        }
        if (card.th === "เพิ่ง" && pth.includes("อย่าเพิ่ง") && gloss === "剛剛") {
          bad(where + "：อย่าเพิ่ง 係「先不要、不要那麼快」，เพิ่ง張卡唔可以只寫剛剛");
        }
      }
    }
    if (typeof x.note_zh === "string" && /(แรง是勁|曬到很勁)/.test(x.note_zh)) {
      bad(where + "：備註用「勁」解釋แรง／แดด，要寫返語境（風大／太陽猛／心跳快）：" + x.note_zh.slice(0, 60));
    }
    if (isStr(x.th) && isStr(x.zh) && wrongSet.has(x.th + "\u0000" + x.zh)) {
      bad(where + "：已知錯譯「" + x.th + " = " + x.zh + "」，唔准再出現（見翻譯核對記錄）");
    }
    /* 形容詞意譯專項（2026-12-23）：น่ารัก＝可愛（唔係討人喜歡／
       得意，用戶捉到嗰句；呢條規則曾經喺合併嗰陣唔見咗，補返）、
       ประทับใจ＝印象深刻（唔係感動，感動係ซึ้ง）、แปลกใจ＝驚訝
       （唔係奇怪）、ดัง／ปัง 唔譯好紅、อุ่น 唔譯叮。 */
    if (isStr(x.th) && isStr(x.zh)) {
      if (x.th.includes("น่ารัก") && /(討人喜歡|得意|犯規)/.test(x.zh)) {
        bad(where + "：น่ารัก 要譯「可愛」，唔好譯「討人喜歡／得意／可愛到犯規」：" + x.th + " = " + x.zh);
      }
      if (x.th.includes("ประทับใจ") && x.zh.includes("感動")) {
        bad(where + "：ประทับใจ係「印象深刻」，唔係「感動」（感動係ซึ้ง）：" + x.th + " = " + x.zh);
      }
      if (x.th.includes("แปลกใจ") && x.zh.includes("奇怪")) {
        bad(where + "：แปลกใจ係「驚訝」，唔係「奇怪」：" + x.th + " = " + x.zh);
      }
      if (/(ดัง|ปัง)/.test(x.th) && x.zh.includes("好紅")) {
        bad(where + "：ดัง／ปัง 唔好譯「好紅」，用出名／受歡迎：" + x.th + " = " + x.zh);
      }
      if (x.th.includes("อุ่น") && x.zh.includes("叮")) {
        bad(where + "：อุ่น 要譯「加熱」，唔好用「叮」：" + x.th + " = " + x.zh);
      }
      /* 逐對人手 check 第一批（2026-12-29，配對 1–1200）：
         ขอบคุณ 係「謝謝」，唔係請求講法「請」（ขอ…หน่อย
         先係請求）。曾經 example_zh「ขอบคุณนะ = 唔該你呀」
         複製咗 55 處、情景答案 8 對譯漏謝謝。句入面同時
         有請求（ขอ…หน่อย）嗰陣 zh 可以有謝謝＋請兩樣，
         只係唔准只有請、冇謝謝。 */
      if (x.th.includes("ขอบคุณ") && x.zh.includes("請") && !x.zh.includes("謝")) {
        bad(where + "：ขอบคุณ 要譯「謝謝」，唔好只譯「請」：" + x.th + " = " + x.zh);
      }
      if (x.th.includes("รักกันนานๆ") && x.zh.includes("白頭到老")) {
        bad(where + "：รักกันนานๆ係「一直相愛」，唔好加「白頭到老」：" + x.th + " = " + x.zh);
      }
    }
    const HK_SLANG = ["碌卡", "埋單", "唱錢", "唱港紙", "叮熱", "唔該晒", "搞掂",
      "好正", "乜都", "乜嘢", "吉枱", "吉房", "間舖", "傾計", "犀利", "頂唔順",
      "呷醋", "死撐", "唔係好", "唔係幾", "夾錢", "幫幫手", "早抖", "早唞",
      "銀包", "噚晚", "噚日", "琴晚", "琴日", "街市", "舊年", "出年", "恭喜晒",
      "跳錶", "check-in", "攬", "錫啖", "拖吓手", "吖", "㗎啦", "真㗎", "嚟㗎",
      "嘢食", "㗎，",
      /* 2026-12-23 翻譯深查漏網：叮（齋一個字，叮熱禁咗但
         即刻叮／唔使叮照過）、大鑊、多謝晒、食醋、扭計、拖手、
         穿得、一般般、台灣講法傻眼／療癒／屁孩／腦補等。
         「叮」唔入呢張表（叮囑係正常書面），下面專項查อุ่น。 */
      "大鑊", "多謝晒", "食醋", "扭計", "嚇親", "傻眼", "療癒",
      "屁孩", "腦補", "死黨", "走甜", "稀飯", "着裝", "躁底",
      "毛管戙", "入晒戲", "心花開", "搏命", "一般般", "勁多",
      "塞得好勁", "吹得好勁", "撳到錢", "㩒錢", "拖手",
      "親一啖", "吉／空", "香菜", "好廢", "作嘢", "侷促",
      /* 2026-12-29 用戶捉到 CHANGELOG 翻譯俾人改返港式
         （「我搵唔到地拖」「晾咗衫喺晾衫架上面喇」）後全站
         掃清：翻譯欄港式口語詞一律禁，改普通正常中文；
         搜尋同義詞保留港式入口（搜「地拖」搵到拖把）。
         「穿得」係普通中文（穿得很好看），同日由禁表移除。
         芫荽／冬陰功／這個湖／明天我想去看…係普通中文，
         唔禁；禁嘅係芫茜／冬蔭／炒河粉／天鐵／登機門／
         肩頸／圍裙布／紅糖漿／白開水（น้ำเปล่า 係清水）。 */
      "地拖", "晾衫", "曬衫", "朝早", "聽日", "尋日", "而家",
      "邊度", "點解", "幾多", "好食", "好飲", "屋企", "鍾意",
      "唔該", "靚", "瞓", "攰", "嬲", "傾偈", "沖涼", "行街",
      "落雨", "起身", "返工", "放工", "老細", "細路", "女仔",
      "男仔", "後生", "肚餓", "痕", "凍水", "污糟", "鼻水",
      "洗面", "抹枱", "著衫", "除鞋", "揸車", "坐低", "找錢",
      "入錢", "撳錢", "過數", "港紙", "寄倉", "侍應", "差人",
      "同埋", "一齊", "少少", "做緊", "話我知", "上晝",
      "下晝", "晏晝", "芫茜", "冬蔭", "炒河粉", "蝦炒河",
      "泰式炒粉", "天鐵", "登機門", "肩頸", "圍裙布",
      "紅糖漿", "白開水", "身分證", "影相", "雪糕", "冷氣",
      "游水", "單車", "波鞋", "功課", "課室", "梳化", "鎖匙",
      "頸鏈", "廁紙", "背囊", "糖水", "餸", "即刻", "細聲",
      "呢個", "呢度", "呢啲", "呢條", "呢張", "呢件", "呢間",
      "呢樣", "呢邊", "呢次", "餐牌", "包不包", "電自行車",
      "訊號不要", "可以聽不清楚", "聽明", "睡不穿", "你這？",
      "沙律", "番梘", "朱古力", "士多啤梨", "維他命", "視像",
      "開戶口", "櫃員機", "長期病", "空肚", "閂門", "閂窗", "嗰個", "嗰度", "嗰啲", "嗰條",
      "嗰張", "嗰件", "嗰間", "嗰樣", "嗰邊", "嗰次", "咩",
      "乜", "晒", "咁", "搵", "拎", "攞", "掟",
      /* 第五批逐對 check（8,377–10,776 對）掃清港式詞。 */
      "怕醜", "面珠", "試身室", "睡房", "風筒", "唞氣", "找續",
      "找贖", "車厘子", "今朝", "幾久", "幾遠", "雲吞", "電郵",
      "出糧", "厚面皮", "豬肉碎", "邊一個", "定未", "細力",
      "使錢", "傳相", "天光", "剩回", "舖主", "淨是",
      "查下", "暖水", "行不郁", "這頭", "膊頭", "肩膊",
      /* 第六批逐對 check（10,761–13,160 對）掃清港式詞。 */
      "沙冰", "梳打", "烚蛋", "恤衫", "熱情果", "青瓜",
      "蠔餅", "椰青", "打錶", "收工", "曱甴", "手提電腦",
      "醫生紙", "散銀", "近排點", "好飽", "好滿足", "上碟",
      "入袋", "入盒", "細杯", "細袋", "少甜", "幾辣", "頭先",
      /* 最後一批逐對 check（13,135–14,248 對）掃清港式詞。 */
      "儲分", "登機閘口", "火燭", "房匙", "受不住",
      "記低", "留低", "放低", "太大力", "邊班", "聊多陣",
      "沒我發燒", "不明白白", "快快們", "不和。", "晚一點先",
      /* 文法教室 sweep：港式詞同泰文語序直譯入翻譯欄。 */
      "閂", "揸", "樽", "舖", "影張相", "明白白", "這麼你這",
      "好吃過", "先使", "幫手", "計程錶", "視力不要", "早上市場"];
    /* 港式口語字（單字）：唔／嘅／喺／咗／喇／俾／冇／啲／
       嘢／嗰／嚟／佢／哋／係／㗎／喎／啫／咋／啩／嘞。
       「呢」唔入表（你呢？係普通中文），只禁上面呢個／
       呢度類詞組；「曬」唔禁（曬太陽），只禁「晒」。 */
    const HK_CHARS = /[唔嘅喺咗喇俾冇啲嘢嗰嚟佢哋係㗎喎啫咋啩嘞]/;
    for (const k of ["zh", "zh_m", "example_zh", "answer_zh", "prompt_zh", "cn"]) {
      const v = x[k];
      if (!isStr(v)) continue;
      for (const b of HK_SLANG) {
        if (v.includes(b)) bad(where + "." + k + "：翻譯用香港口語「" + b + "」，改普通正常中文（搜尋入口靠同義詞保留）：" + v.slice(0, 60));
      }
      const hkChar = v.replace(/喇叭/g, "").match(HK_CHARS);
      if (hkChar) {
        bad(where + "." + k + "：翻譯用香港口語字「" + hkChar[0] + "」，改普通正常中文：" + v.slice(0, 60));
      }
      if (/\bsend\b/.test(v) || /\bhea\b/.test(v)) {
        bad(where + "." + k + "：翻譯夾英文俚語 send／hea，改傳／輕鬆：" + v.slice(0, 60));
      }
      /* 英文 gloss 殘留（2026-12-23 深查：check／share／book／
         comment／internet／cream 曾經入咗翻譯欄；專有名詞
         Facebook／Instagram／Wi-Fi／QR code 唔受管） */
      if (/[吃睡喝做去來走看聽說買賣玩]正在/.test(v)) {
        bad(where + "." + k + "：中文語序錯，正在放動詞前面：" + v.slice(0, 60));
      }
      if (/\b(check|share|book|comment|internet|cream|where|chill|feel)\b/.test(v)) {
        bad(where + "." + k + "：翻譯夾英文 gloss，改中文講法（查／分享／預訂／留言／網絡／乳霜）：" + v.slice(0, 60));
      }
      if (v.includes("推介") && !v.includes("推介菜式")) {
        bad(where + "." + k + "：翻譯用「推介」，改「介紹」（推介菜式例外）：" + v.slice(0, 60));
      }
      /* 2026-12-29 reconciled：舊規則禁「請給我」語序同普通
         正常中文規則打架，已經刪除；請求句用「請給我…」，
         ขอ…หน่อย 拆解卡 gloss 寫「請／請給我」對返。 */
      if (k === "example_zh" && v.includes("ขอบคุณ") && v.includes("請") && !v.includes("謝")) {
        bad(where + ".example_zh：ขอบคุณ 要譯「謝謝」，唔好只譯「請」：" + v.slice(0, 60));
      }
      /* 第二批：男女共用 zh（有 th_m 冇 zh_m）唔准寫明
         「女聲／男聲禮貌尾」，切換性別嗰陣標籤會錯，用中性
         「禮貌尾」。 */
      if (k === "zh" && x.th_m && !x.zh_m && /(女聲|男聲)(禮貌尾|問句尾)/.test(v)) {
        bad(where + ".zh：男女共用中文唔好寫明女聲／男聲禮貌尾，改中性「禮貌尾」：" + v.slice(0, 60));
      }
      /* สบายดีไหม 係問身體／近況安好，譯「你還好嗎？」，
         唔好直譯做打招呼嘅「你好嗎？」（สวัสดี 先係你好）。 */
      if (isStr(x.th) && x.th.includes("สบายดีไหม") && /(你好嗎|今天好嗎|大家都好嗎)/.test(v)) {
        bad(where + "." + k + "：สบายดีไหม 譯「還好嗎」，唔好譯「好嗎」：" + x.th + " = " + v.slice(0, 60));
      }
      /* อย่า 係叫對方停手；點餐「不放糖」常用 ไม่ใส่น้ำตาล。
         題目淨寫「請不要放糖」判 อย่า 啱、ไม่ 錯係歧義，
         要寫明叫停語境先可以判 อย่า。 */
      if (k === "prompt_zh" && /^(請)?不要(放|加)(糖|辣椒)[。！]?$/.test(v) && JSON.stringify(x).includes("อย่าใส่")) {
        bad(where + ".prompt_zh：題目「" + v + "」有歧義，點餐講 ไม่ใส่＋食材 都啱；判 อย่า 要寫明叫對方停手語境");
      }
      if (k === "zh" && v.includes("整天") && isStr(x.th) && /(บ่อย|เสมอ)/.test(x.th) && !/ทั้งวัน/.test(x.th)) {
        bad(where + "：บ่อย／เสมอ係「經常」，唔好譯「整天」（整天係ทั้งวัน）：" + x.th + " = " + v.slice(0, 60));
      }
    }
    for (const k of ["note_zh", "explain_zh", "question_zh", "why_zh", "usage_zh", "rule_zh", "vs_chinese_zh", "pattern_zh"]) {
      if (isStr(x[k]) && /สบายดีไหม|sà-baai-dii mǎi/.test(JSON.stringify(x)) && /(你好嗎|今天好嗎|大家都好嗎)/.test(x[k])) {
        bad(where + "." + k + "：สบายดีไหม 講「還好嗎」，唔好講「好嗎」：" + x[k].slice(0, 60));
      }
      /* 講 อย่า 叫人唔好做，要同時分清點餐 ไม่ใส่＋食材
         係提出要求，唔好令學習者以為 ไม่ใส่ 係錯。 */
      if (isStr(x[k]) && /(叫人不要|叫人唔好做|叫對方停手|叫對方不要做|叫人停手|叫停)/.test(x[k]) && x[k].includes("อย่า") && /(ใส่|食材|放糖|放辣椒)/.test(x[k]) && !x[k].includes("ไม่ใส่")) {
        bad(where + "." + k + "：講 อย่า 叫停要補點餐 ไม่ใส่＋食材分清語境：" + x[k].slice(0, 60));
      }
    }
    if (isStr(x.th) && isStr(x.zh) && Array.isArray(x.words) && x.words.length >= 3) {
      for (const w of x.words) {
        if (w && isStr(w.th) && w.th !== x.th && core(w.zh) && core(w.zh) === core(x.zh) && core(x.zh).length > 2) {
          bad(where + "：拆解卡「" + w.th + "」核心解釋抄足成句翻譯「" + x.zh + "」，卡要講返隻字自己嘅意思");
        }
      }
    }
    for (const [k, v] of Object.entries(x)) scan(v, where + "." + k);
  };
  scan([D, V, S, G, E], "data");
}

/* ---------- 收藏金色對比（WCAG AA，2026-12-23 新 audit） ----------
   淺色版 --gold 字放喺 --gold-soft 底（未收藏掣）對比要 >= 4.5:1；
   舊值 #8f6214 得 4.49，改 #8a5e13（4.77）。改色之前先計。 */
{
  const css = fs.readFileSync(path.join(ROOT, "assets", "style.css"), "utf8"); /* 2026-12-28 樣式由 index.html 拆去 assets/style.css */
  const light = css.split("@media (prefers-color-scheme: dark)")[0];
  const grab = (name) => { const m = light.match(new RegExp(name + ":\\s*(#[0-9a-fA-F]{6})")); return m && m[1]; };
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const gold = grab("--gold"), goldSoft = grab("--gold-soft");
  if (!gold || !goldSoft) bad("assets/style.css 搵唔到淺色版 --gold／--gold-soft，收藏掣對比驗證唔到");
  else {
    const [hi, lo] = [lum(gold), lum(goldSoft)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    if (ratio < 4.5) bad("收藏金色對比不足 WCAG AA：" + gold + " 喺 " + goldSoft + " 上得 " + ratio.toFixed(2) + ":1，要 >= 4.5:1");
    /* 已收藏掣：金底上面嘅字色（2026-12-24 audit：舊 #3a2703
       喺淺色金底得 2.51:1，唔過 AA；而家用 --on-accent） */
    const favOn = css.match(/\.spk\.act-fav\.on\s*\{[^}]*color:\s*(#[0-9a-fA-F]{6}|var\(--on-accent\))/);
    const onAccent = grab("--on-accent");
    const favColor = favOn && (favOn[1].startsWith("#") ? favOn[1] : onAccent);
    if (!favColor) bad("assets/style.css 搵唔到 .spk.act-fav.on 字色，已收藏掣對比驗證唔到");
    else {
      const [hi2, lo2] = [lum(favColor), lum(gold)].sort((a, b) => b - a);
      const ratio2 = (hi2 + 0.05) / (lo2 + 0.05);
      if (ratio2 < 4.5) bad("已收藏掣對比不足 WCAG AA：" + favColor + " 喺金底 " + gold + " 上得 " + ratio2.toFixed(2) + ":1，要 >= 4.5:1");
    }
  }
}

/* ---------- 拆解卡例句要含卡詞本身（第 15 點，2026-12-24 audit） ----------
   卡嘅 example 係由詞庫條目複製入嚟，之前靠拼音配對複製，
   近音詞撈亂咗 35 組／213 處（หน่อย 張卡例句係หวานน้อย少甜、
   เสื้อ 張卡例句係เสือ老虎……），張卡自相矛盾。呢度捉返：
   卡 example.th 必須含卡 th 本身。白名單係真例外：ฉัน 卡用
   ผม 例句（男女版）、นั้น／นั่น 寫法變體、อะ／อ่ะ、ตัวเอง
   口語縮短做เอง、นึง／หนึ่ง、ไอศกรีม 口語ไอติม、วะ／ว่ะ，
   同含「...」嘅句型卡。 */
{
  const CARD_EX_OK = new Set(["ฉัน", "นั้น", "อะ", "ตัวเอง", "นึง", "ไอศกรีม", "วะ"]);
  const walkCards = (o, where) => {
    if (Array.isArray(o)) { o.forEach((x, i) => walkCards(x, where + "[" + i + "]")); return; }
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o.words)) {
      for (const c of o.words) {
        if (c && isStr(c.th) && c.example && isStr(c.example.th)
            && !c.th.includes("...") && !CARD_EX_OK.has(c.th)
            && !c.example.th.includes(c.th)) {
          bad(where + "：拆解卡「" + c.th + "」嘅例句「" + c.example.th + "」冇呢個詞，卡同例句對唔上（近音詞撈亂？）");
        }
      }
    }
    for (const [k, x] of Object.entries(o)) walkCards(x, where + "." + k);
  };
  walkCards([D, V, S, G, E], "data");
}

/* ---------- 2026-12-24 全站逐條深查防再犯（第 16 點） ----------
   嗰次逐條人手讀晒主句／例句／詞庫／分類詞／情景／對話／
   文法／俚語／拆解卡，搵到成類拼音錯誤，呢度機械捉返：
   1. 男女版轉換食字：khráp 唔可以黐入其他音節
      （ข้าว khâao 寫成 khrápao、เข้า khâo 寫成 khrápo）；
   2. aw 拼音：ออ 長音全站寫 oo（ขอ khǒo、ข้างนอก
      khâang-nôok），唔可以寫 aw（khâang-nâawk、saawy）；
   3. 已知錯拼音清單（ห่วง hùuang 唔係 hùang、เกิน gooen
      唔係 goen、มื้อ mûue、สี sǐi、ยืม yuuem、ดื่ม dùuem、
      ตอน dtoon- 唔係 ton-、มิเตอร์ mí-dtôe、สะดวก sà-dùuak、
      เดือน duean、ซึ้ง sûeng、เรือ ruuea 等）；
   4. ป／ต 開頭詞拼音要用 bp／dt（唔送氣），唔可以寫 p／t
      （ไป bpai、ตอน dtoon、ปาก bpàak、เตียง dtiiang）；
   5. 例句唔可以同主句一模一樣（例句要俾語境，唔係抄一次）；
   6. 男女版實詞唔同（例如女版老公、男版老婆，或者名字唔同）
      嘅，中文必須寫明男聲版講咩，唔可以淨係譯女版；
   7. 造句練習唔可以有完全重複嘅題目＋答案；
   8. 任何字串唔可以有 U+FFFD 亂碼或者零寬／控制字元。 */
{
  const ROM_FIELDS = ["rom", "rom_m", "answer_rom", "answer_rom_m", "rom_female", "rom_male"];
  const WRONG_ROM = [
    [/hùang(?!-)/, "ห่วง係 hùuang（長母音），唔係 hùang"],
    [/(?<![a-zà-ÿ])goen/, "เกิน係 gooen，唔係 goen"],
    [/múue/, "มื้อ係 mûue（降調），唔係 múue"],
    [/sěe/, "สี係 sǐi，唔係 sěe"],
    [/yueem/, "ยืม係 yuuem（長母音），唔係 yueem"],
    [/dùem/, "ดื่ม係 dùuem（長母音），唔係 dùem"],
    [/khûen-chûuea/, "ขึ้นชื่อ係 khûen-chûue，唔係 khûen-chûuea"],
    [/baaeng/, "แบงก์係 baeng，唔係 baaeng"],
    [/gèrt/, "เกิด係 gòet，唔係 gèrt"],
    [/bua[ -]loi(?!i)/, "บัวลอย係 bua-looi（長母音）"],
    [/(?<!d)ton-/, "ตอน係 dtoon（dt 唔送氣），唔係 ton-"],
    [/mí-dtoe(?!e)/, "มิเตอร์係 mí-dtôe，唔係 mí-dtoe"],
    [/doi-sǎan/, "โดยสาร係 dooi-sǎan，唔係 doi-sǎan"],
    [/sà-dùak/, "สะดวก係 sà-dùuak（長母音），唔係 sà-dùak"],
    [/duuean/, "เดือน係 duean，唔係 duuean"],
    [/súeng/, "ซึ้ง係 sûeng（降調），唔係 súeng"],
    [/thâa-ruea|gǔai-dtǐiao ruea/, "เรือ係 ruuea（長母音＋中平調），唔係 ruea"],
    [/khâw-muun|khâw-khwaam/, "ข้อมูล／ข้อความ係 khôo-，唔係 khâw-"],
    [/bpáep[ -]nueng/, "แป๊บนึง係 bpáep-nùeng（นึง 低調）"],
    [/sai yài|sai-níi/, "ไซซ์係 sái（降調），唔係 sai"],
    /* 2026-12-28 merge 前全站 audit：句子拼音同拆解卡拼音唔一致
       成類（validator 以前淨查單詞 th/rom，前置母音詞同句子
       token 漏網）。以下係嗰次定準嘅錯法，唔准再出現。 */
    [/(?<![a-zà-ÿ])nói(?![a-zà-ÿ])/, "น้อย係 nóoi（長母音），唔係 nói"],
    [/(?<![a-zà-ÿ])tâai?(?![a-zà-ÿ])/, "ใต้係 dtâai（dt 唔送氣＋長母音），唔係 tâi／tâai"],
    [/(?<![a-zà-ÿ])tem(?![a-zà-ÿ])/, "เต็ม係 dtem（dt 唔送氣），唔係 tem"],
    [/(?<![a-zà-ÿ])tàe(?![a-zà-ÿ])/, "แตะ係 dtàe（dt 唔送氣），唔係 tàe（แต่係 dtàae）"],
    [/(?<![a-zà-ÿ])pee(?![a-zà-ÿ])/, "เปย์係 bpee（bp 唔送氣），唔係 pee"],
    [/(?<![a-zà-ÿ])prai(?![a-zà-ÿ])/, "ไปรษณีย์係 bprai-sà-nii，唔係 prai-"],
    [/(?<![a-zà-ÿ])doi(?![a-zà-ÿ])/, "โดย係 dooi（長母音），唔係 doi"],
    [/(?<![a-zà-ÿ])kuu(?![a-zà-ÿ])/, "กู係 guu（ก 寫 g），唔係 kuu"],
    [/(?<![a-zà-ÿ])lâaek(?![a-zà-ÿ])/, "แลก跟全站แ+尾音慣例寫 lâek（แยก yâek），唔係 lâaek"],
    [/(?<![a-zà-ÿ])thǎaeo(?![a-zà-ÿ])/, "แถว跟แล้ว láew 慣例寫 thǎew，唔係 thǎaeo"],
    [/(?<![a-zà-ÿ])tâem(?![a-zà-ÿ])/, "แต้ม係 dtâem（dt 唔送氣），唔係 tâem"],
    [/(?<![a-zà-ÿ])tòo(?![a-zà-ÿ])/, "ต่อ係 dtòo（dt 唔送氣），唔係 tòo"],
    [/(?<![a-zà-ÿ])nueng(?![a-zà-ÿ])/, "นึง係 nùeng（低調），唔係 nueng"],
    [/(?<![a-zà-ÿ])sôom(?![a-zà-ÿ])/, "ส้อม／ส้ม係 sôm（短母音），唔係 sôom"],
    [/(?<![a-zà-ÿ])yâang(?![a-zà-ÿ])/, "อย่าง係 yàang（低調），唔係 yâang"],
    [/long thaang/, "หลงทาง係 lǒng thaang（หลง 升調），唔係 long thaang（ลง 先係 long）"],
    [/(?<![a-zà-ÿ])ruea(?![a-zà-ÿ])/, "เรือ係 ruuea（長母音＋中平調），唔係 ruea"],
    [/(?<![a-zà-ÿ])kaan(?![a-zà-ÿ])/, "การ係 gaan（ก 寫 g），唔係 kaan"],
    [/(?<![a-zà-ÿ])traa(?![a-zà-ÿ])/, "อัตรา係 àt-dtraa（dt 唔送氣），唔係 àt-traa"],
    [/(?<![a-zà-ÿ])òe(?![a-zà-ÿ])/, "เอ่อ全站統一寫 èe，唔係 òe"],
    /* 逐對人手 check 第二批（2026-12-29，配對 1201–3600）：
       成類拼音錯，唔准再出現。 */
    [/méet/, "เมตร係 mêet（降調），唔係 méet"],
    [/khân-tâm/, "ขั้นต่ำ係 khân-dtàm（ต่ำ低調＋dt），唔係 khân-tâm"],
    [/sǐng-gà-bpoo/, "สิงคโปร์係 sǐng-khá-bpoo，唔係 sǐng-gà-bpoo"],
    [/sim-gaat/, "ซิมการ์ด係 sim-gàat（低調），唔係 sim-gaat"],
    [/dûai gan/, "ด้วยกัน拼音統一 dûai-gan，唔好寫 dûai gan"],
    [/(nai|an)-nân/, "นั้น係 nán（高調），唔係 nân（นั่น先係 nân）"],
    /* 逐對人手 check 第三批（2026-12-29，配對 3607–6006）：
       聲調／母音長短成類錯，唔准再出現。เรือ係中平調
       ruuea，唔係降調 rûuea（เรื่อง rûueang／เรื่อย
       rûueai 先係降調，規則要窄，唔好誤捉）。ผื่น係
       長母音 phùuen，規則唔好捉啱嗰個。น้ำ複合詞統一
       全讀 náam-（湯麵縮讀 nám 只限น้ำ湯麵語境）。 */
    [/bà-mii(?!i)/, "บะหมี่係 bà-mìi（หมี่ 低調），唔係 bà-mii"],
    [/phrûet/, "พฤ係 phrúet（高調），唔係 phrûet"],
    [/rûuea(?![a-zà-ÿ])/, "เรือ係 ruuea（中平調），唔係 rûuea（เรื่อง／เรื่อย先係降調）"],
    [/bpòo-bpía/, "ปอเปี๊ยะ係 bpoo-bpía（ปอ 中平調），唔係 bpòo-bpía"],
    [/phùen(?!u)/, "ผื่น係 phùuen（長母音），唔係 phùen"],
    [/dùuan/, "ด่วน係 dùan，唔係 dùuan"],
    [/bròk-khoo-lîi/, "บรอกโคลี係 brók-khoo-lîi（高調），唔係 bròk-khoo-lîi"],
    [/nám-(yaa|man|mûuk)/, "น้ำ複合詞（น้ำยา／น้ำมัน／น้ำมูก）統一全讀 náam-，唔好寫 nám-"],
    [/thàai rûup/, "ถ่ายรูป拼音統一 thàai-rûup（連字號），唔好寫 thàai rûup"],
    [/thoo hǎa/, "โทรหา拼音統一 thoo-hǎa（連字號），唔好寫 thoo hǎa"],
    [/rǔue-yang/, "หรือยัง拼音統一 rǔue yang（空格），唔好寫 rǔue-yang"],
    [/noon làp/, "นอนหลับ拼音統一 noon-làp（連字號），唔好寫 noon làp"],
    [/nít diao/, "นิดเดียว拼音統一 nít-diao（連字號），唔好寫 nít diao"],
    [/dtôm-yam gûng/, "ต้มยำกุ้ง拼音統一 dtôm-yam-gûng（連字號），唔好寫 dtôm-yam gûng"],
    [/phàt thai/, "ผัดไทย拼音統一 phàt-thai（連字號），唔好寫 phàt thai"],
    [/bàt-khree-dìt/, "บัตรเครดิต拼音統一 bàt khree-dìt（空格），唔好寫 bàt-khree-dìt"],
    [/dtrong níi/, "ตรงนี้拼音統一 dtrong-níi（連字號），唔好寫 dtrong níi"],
    [/phàt-gà-phrao/, "ผัดกะเพราปิน音統一 phàt gà-phrao（空格）".replace("ปิน音","拼音") + "，唔好寫 phàt-gà-phrao"],
    /* 最後一批逐對 check：借詞／聲調成類錯。 */
    [/fai-lát/, "ไฟลต์係 flái（ต์ 不發音），唔係 fai-lát"],
    [/sà-sǎm/, "สะสม係 sà-sǒm，唔係 sà-sǎm"],
    [/(?<![a-zà-ÿ])drai(?![a-zà-ÿ])/, "ไดร์統一寫 dai，唔好寫 drai"],
    [/(?<![a-zà-ÿ])bpá(?![a-zà-ÿ])/, "ปะ（或เปล่า縮略）係 bpà（低調），唔係 bpá"],
  ];
  const scan = (x, where) => {
    if (typeof x === "string") {
      if (/�|[​-‏‪-‮﻿]/.test(x)) bad(where + "：有亂碼／隱藏字元：" + x.slice(0, 60));
      return;
    }
    if (Array.isArray(x)) return x.forEach((v, i) => scan(v, where + "[" + i + "]"));
    if (!x || typeof x !== "object") return;
    for (const k of ROM_FIELDS) {
      if (!isStr(x[k])) continue;
      const rom = x[k];
      for (const tok of rom.split(/[\s,·]+/)) {
        if (tok.includes("khráp") && !tok.split("-").includes("khráp")) {
          bad(where + "：" + k + "「" + rom + "」khráp 黐入其他音節（男女版轉換食字？ข้าว係 khâao、เข้า係 khâo）");
        }
      }
      if (/[aàáâǎ]w/.test(rom)) bad(where + "：" + k + "「" + rom + "」有 aw 拼音，ออ 長音全站寫 oo");
      for (const [re, msg] of WRONG_ROM) if (re.test(rom)) bad(where + "：" + k + "「" + rom + "」" + msg);
    }
    if (isStr(x.th) && isStr(x.rom) && !/\s/.test(x.th) && !/\s/.test(x.rom)) {
      /* 前置母音（เ แ โ ใ ไ）寫喺聲母前面：เต็ม／ใต้／เปย์／ไป
         第一個字係母音，聲母係第二個字，照樣要 bp／dt。 */
      const initial = /^[เแโใไ]/.test(x.th) ? x.th[1] : x.th[0];
      if (initial === "ป" && !x.rom.startsWith("bp")) bad(where + "：「" + x.th + "」拼音「" + x.rom + "」ป 開頭要用 bp（唔送氣）");
      if (initial === "ต" && !x.rom.startsWith("dt")) bad(where + "：「" + x.th + "」拼音「" + x.rom + "」ต 開頭要用 dt（唔送氣）");
    }
    /* 拆解卡拼音要喺返成句拼音入面出現（2026-12-28 audit：
       以前淨查單詞一致，句子 token 同卡唔一致漏網 50 處）。
       例外：น้ำ湯麵縮讀 nám、男女禮貌尾、句型卡「...」。 */
    if (isStr(x.rom) && Array.isArray(x.words)) {
      const segOf = (str) => new Set(String(str || "").split(/[\s\-]+/).filter((t) => !t.includes("...")).map((t) => t.replace(/[,.!?…]/g, "")).filter(Boolean));
      const sentSegs = new Set([...segOf(x.rom), ...segOf(x.rom_m)]);
      for (const card of x.words) {
        if (!card || !isStr(card.rom)) continue;
        for (const seg of segOf(card.rom)) {
          if (seg.includes("...") || ["nám", "náam", "khráp", "khâ", "khá"].includes(seg)) continue;
          if (!sentSegs.has(seg)) bad(where + "：拆解卡「" + card.th + "」拼音「" + seg + "」喺成句拼音「" + x.rom + "」入面搵唔到，卡同句拼音唔一致");
        }
      }
    }
    for (const [k, v] of Object.entries(x)) scan(v, where + "." + k);
  };
  scan([D, V, S, G, E], "data");

  const stripGender = (s) => String(s || "").replace(/ดิฉัน|ฉัน|ผม|ค่ะ|ครับ|คะ|\s/g, "");
  const checkGenderContent = (o, ctx) => {
    if (!o || !isStr(o.th) || !isStr(o.th_m)) return;
    if (stripGender(o.th) !== stripGender(o.th_m) && !/男聲版/.test(o.zh || "") && !isStr(o.zh_m)) {
      bad(ctx + "：男女版實詞唔同（「" + o.th + "」／「" + o.th_m + "」），中文要寫明男聲版講咩，唔可以淨譯女版");
    }
  };
  for (const c of D.categories) for (const p of c.phrases) {
    if (p.example && p.example.th === p.th) bad("分類 " + c.id + "/" + p.id + "：例句同主句一模一樣，例句要俾日常語境，唔係抄一次");
    checkGenderContent(p, "分類 " + c.id + "/" + p.id);
    checkGenderContent(p.example, "分類 " + c.id + "/" + p.id + " 例句");
  }
  for (const sc of S.scenarios) for (const ex of sc.exchanges) for (const a of ex.answers) {
    checkGenderContent(a, "情景 " + sc.id + "/" + a.id);
  }
  const seenEx = new Map();
  for (const e of G.exercises) {
    const k = e.prompt_zh + "|" + e.answer_th;
    if (seenEx.has(k)) bad("造句練習 " + e.id + " 同 " + seenEx.get(k) + " 題目＋答案完全重複");
    seenEx.set(k, e.id);
  }
}

/* ---------- 例句邏輯次序（第 17 點，2026-12-24 用戶捉到） ----------
   例句前後要合邏輯：未飲唔可以讚個湯好飲先至問人攞湯勺
   （冇勺點飲、未飲點知好飲）；落咗單先問好唔好食、問價／
   問新唔新鮮未答就話要、落單嗰陣講「飲完好暖」都係次序
   倒轉。機械捉唔到全部邏輯，呢度捉已知錯法嗰幾類，寫新
   例句要自己諗一次：邊個講、咩場景、邊句先邊句後。 */
{
  const ILLOGICAL = [
    [/(好好飲|好好食|味道好好)[^。？]*唔該俾[隻對個支][^。？]*(湯勺|匙|叉|筷子|碗)/,
     "未食未飲就讚好食好飲，之後先要餐具，次序倒轉（要餐具先食到）"],
    [/我要呢個，呢個好唔好食/, "落咗單先問好唔好食，次序倒轉"],
    [/唔該[^。？]*，飲完/, "落單嗰陣未飲，唔可以講飲完點點"],
    [/(新唔新鮮|幾多錢)？要(兩|半|一)/, "問新唔新鮮／問價未答就話要，應該加條件（新鮮就…／唔貴就…）"],
    [/ซุปอร่อย[^.]*ขอช้อนซุป/, "未飲就讚個湯好飲先至要湯勺，次序倒轉"],
  ];
  const checkExampleLogic = (ex, ctx) => {
    if (!ex) return;
    for (const [re, msg] of ILLOGICAL) {
      if (isStr(ex.zh) && re.test(ex.zh)) bad(ctx + "：例句「" + ex.zh + "」" + msg);
      if (isStr(ex.th) && re.test(ex.th)) bad(ctx + "：例句「" + ex.th + "」" + msg);
    }
  };
  for (const c of D.categories) for (const p of c.phrases) {
    checkExampleLogic(p.example, "分類 " + c.id + "/" + p.id);
  }
  for (const g of V.groups) for (const w of g.words) {
    checkExampleLogic(w.example, "詞庫 " + w.id);
  }
}

/* ---------- gloss 重複寫法（數字兩種寫法／同一意思寫兩次） ----------
   數字詞以前寫「一 1」、少數 gloss 寫「久、久」，每日小挑戰
   題目同卡面會將同一意思顯示兩次。全部改返純中文／寫一次，
   阿拉伯數字搜尋靠 search.js 別名；呢度機械防再犯，
   規則同負向測試見 glossDupProblems。 */
{
  const scan = (o, where) => {
    if (Array.isArray(o)) return o.forEach((v, i) => scan(v, where + "[" + i + "]"));
    if (!o || typeof o !== "object") return;
    for (const k of ["zh", "zh_m"]) {
      if (!isStr(o[k])) continue;
      for (const p of glossDupProblems(o[k])) {
        bad(where + "." + k + "「" + o[k] + "」" + p);
      }
    }
    for (const [k, v] of Object.entries(o)) scan(v, where + "." + k);
  };
  scan([D, V, S, G, E], "data");
}

/* ---------- registry.json 登記表要同資料一致（第 14 點） ---------- */
{
  const expected = JSON.stringify(buildRegistry(D, V, S, G, E));
  let actual = null;
  try {
    actual = JSON.stringify(JSON.parse(fs.readFileSync(path.join(DATA_DIR, "registry.json"), "utf8")));
  } catch (e) {
    bad("registry.json 讀唔到（" + e.message + "）：跑 node tools/assign-ids.js 重新產生");
  }
  if (actual && actual !== expected) {
    bad("registry.json 同資料唔一致（改咗內容未重新產生登記表）：跑 node tools/assign-ids.js");
  }
}

/* ---------- bd-alias.json 拆詞對照表要同資料一致 ---------- */
{
  const expected = JSON.stringify(buildBdAlias(D, V, S, G, E));
  let actual = null;
  try {
    actual = JSON.stringify(JSON.parse(fs.readFileSync(path.join(DATA_DIR, "bd-alias.json"), "utf8")));
  } catch (e) {
    bad("bd-alias.json 讀唔到（" + e.message + "）：跑 node tools/assign-ids.js 重新產生");
  }
  if (actual && actual !== expected) {
    bad("bd-alias.json 同資料唔一致（改咗內容未重新產生對照表）：跑 node tools/assign-ids.js");
  }
}

/* ---------- 中文翻譯唔准泰中夾雜（2026-12-28 用戶截圖捉到
   example_zh「อันนี้เนี่ย係呢個呀」泰文黐入中文文法） ----------
   翻譯欄 zh／zh_m／example_zh 入面嘅泰文只可以係清楚引用：
   「泰文」引號、（泰文＝中文）括號、泰文 = 中文、中文：泰文。
   剝走引號同括號之後，剩低仲有泰文＋中文又冇 =／：分隔，
   就係夾雜（例如「ขอบคุณนะ係多謝呀」），要改做
   「ขอบคุณนะ = 多謝呀」。note_zh 係備註，引用泰文講解合法，
   唔受呢條管。 */
{
  const mixedZh = (v) => {
    const s = v.replace(/「[^」]*」/g, "").replace(/（[^）]*）/g, "");
    return /[\u0e00-\u0e7f]/.test(s) && /[\u4e00-\u9fff]/.test(s) && !/[=＝：:]/.test(s);
  };
  const scan = (o, ctx) => {
    if (Array.isArray(o)) { o.forEach((x, i) => scan(x, ctx + "[" + i + "]")); return; }
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if ((k === "example_zh" || k === "zh" || k === "zh_m") && isStr(v) && mixedZh(v)) {
        bad(ctx + "：" + k + " 泰中夾雜，泰文要清楚引用（「泰文」／泰文 = 中文）：" + v.slice(0, 50));
      }
      scan(v, ctx + "." + k);
    }
  };
  scan(D, "data"); scan(V, "vocab"); scan(S, "scenarios"); scan(G, "grammar"); scan(E, "extras");
}

/* ---------- 「一起」統一教法（2026-12-28 用戶截圖要求） ----------
   ด้วยกัน dûai-gan 係「一起」完整講法，口語常淨講กัน gan；
   ด้วย dûai 本身係也／都／埋，唔准齋 gloss 做一起／一齊
   （動詞＋ด้วย＝我都…，唔係完整嘅「一起」）。
   กัน／กันไหม gloss 一齊要括號俾返完整講法，
   ด้วยกัน gloss 要括號俾返口語簡形，兩邊互相對照。
   例外：เหมือนกัน＝一樣、แยกกัน＝分開、รวมกัน＝放埋一齊、
   เจอกัน＝見面呢啲複合詞入面嘅กัน唔係「一起」意思，
   唔使加完整講法（加咗反而教錯）。 */
{
  const COMPOUND_GAN = /mǔuean-gan|yâek gan|ruam gan|joe gan/;
  let duaiGanEntry = false;
  const scan = (o, ctx) => {
    if (Array.isArray(o)) { o.forEach((x, i) => scan(x, ctx + "[" + i + "]")); return; }
    if (!o || typeof o !== "object") return;
    if (isStr(o.th) && isStr(o.zh)) {
      if (o.th === "ด้วย" && /(^|[、／])一(起|齊)/.test(o.zh)) {
        bad(ctx + "：ด้วย gloss「" + o.zh + "」齋寫一起／一齊；ด้วย係也／都／埋，「一起」完整講法係ด้วยกัน dûai-gan，口語淨講กัน gan");
      }
      if ((o.th === "กัน" || o.th === "กันไหม") && /一(起|齊)/.test(o.zh)
          && !COMPOUND_GAN.test(o.zh) && !o.zh.includes("dûai-gan")) {
        bad(ctx + "：" + o.th + " gloss「" + o.zh + "」冇括號俾完整講法ด้วยกัน dûai-gan");
      }
      if (o.th === "ด้วยกัน") {
        if (!o.zh.includes("gan")) {
          bad(ctx + "：ด้วยกัน gloss「" + o.zh + "」冇括號俾口語簡形กัน gan");
        }
        if (o.rom !== "dûai-gan") {
          bad(ctx + "：ด้วยกัน拼音要統一 dûai-gan，唔係「" + o.rom + "」");
        }
        if (o.id && o.zh.includes("一起")) duaiGanEntry = true;
      }
    }
    for (const [k, v] of Object.entries(o)) scan(v, ctx + "." + k);
  };
  scan(D, "data"); scan(V, "vocab"); scan(S, "scenarios"); scan(G, "grammar"); scan(E, "extras");
  if (!duaiGanEntry) bad("詞庫冇ด้วยกัน dûai-gan「一齊、一起」詞條，搜「一起／一齊」要搵到完整講法");
}


/* 同義變體統一講法（2026-12-28 用戶：好似ด้วยกัน/กัน咁，
   同一意思完整／口語／正式兩種講法唔好呢度教一種嗰度教
   另一種）：詞條 gloss 要括號交叉注明另一講法，意思／
   禮貌程度有分別要寫明，唔准當完全同義。拆解卡跟句子
   上文下理，唔強制（มาก解「好」嗰陣唔使提เยอะ）。 */
{
  /* 中文說明入面泰文詞用拼音標示，交叉注明查拼音。 */
  const VARIANT_CROSS = {
    "ตัวเอง": "eeng", "เอง": "dtua-eeng", "อย่างไร": "yang-ngai", "ยังไง": "yàang-rai",
    "ที่ไหน": "nǎi", "ไหน": "thîi-nǎi", "อะไร": "rai", "ไร": "à-rai",
    "ตอนนี้": "dǐao-níi", "เดี๋ยวนี้": "dtoon-níi", "เดี๋ยว": "bpàep", "แป๊บ": "dǐao",
    "นิดหน่อย": "nít-diao", "นิดเดียว": "nít-nòi", "อยาก": "dtông-gaan", "ต้องการ": "yàak",
    "โทรศัพท์": "muue-thǔue", "มือถือ": "thoo-rá-sàp", "จริงๆ": "jing", "จริง": "jing-jing",
    "ที่นี่": "dtrong-níi", "ตรงนี้": "thîi-nîi", "พูด": "khui", "คุย": "phûut",
    "มาก": "yóe", "เยอะ": "mâak", "เย็น": "nǎao", "หนาว": "yen",
    "ชอบ": "rák", "รัก": "chôop", "เมื่อไหร่": "mûuea-rài", "เพื่อนๆ": "phûuean",
    "แซ่บ": "à-ròi", "อร่อย": "sâaep", "น้อย": "nít", "นิด": "nóoi", "เล็ก": "nóoi"
  };
  const checkEntry = (w, ctx) => {
    const other = VARIANT_CROSS[w.th];
    if (!other || !isStr(w.zh)) return;
    if (w.th === "เย็น" && !/凍|涼/.test(w.zh)) return;
    if (w.th === "จริง" && w.zh.trim() !== "真" && !w.zh.includes("jing-jing")) return;
    if (!w.zh.includes(other)) {
      bad(ctx + "：" + w.th + " gloss「" + w.zh + "」冇括號交叉注明另一講法 " + other + "（完整／口語／正式要統一主講法，另一種入括號）");
    }
  };
  V.groups.forEach(g => g.words.forEach(w => checkEntry(w, "vocab")));
  D.categories.forEach(c => c.vocab.forEach(w => checkEntry(w, "catvocab")));
  if (E.slang && E.slang.entries) E.slang.entries.forEach(w => checkEntry(w, "slang"));
}

/* 文件引用翻譯檢查（2026-12-29 用戶捉到 CHANGELOG 引用
   翻譯俾人改返港式「我搵唔到地拖…」「晾咗衫喺晾衫架
   上面喇」）：CHANGELOG／README／AGENTS 入面
   「泰文例句」（中文翻譯）呢種引用，括號入面嘅翻譯要
   普通正常中文，唔准港式口語字詞。規則要窄：只查呢個
   引用格式，文件其他廣東話講解、搜尋詞引用、歷史記錄
   入面講舊錯法嗰啲唔查，唔好逼人改歷史。 */
{
  const DOC_HK = /[唔嘅喺咗喇俾冇啲嘢嗰嚟佢哋係㗎喎啫咋啩嘞]|地拖|晾衫|朝早|聽日|尋日|而家|邊度|點解|幾多|好食|好飲|屋企|鍾意|呢個|呢度|芫茜|冬蔭|炒河粉|天鐵|登機門|肩頸|白開水|身分證/;
  for (const doc of ["CHANGELOG.md", "README.md", "AGENTS.md"]) {
    const text = fs.readFileSync(path.join(ROOT, doc), "utf8");
    const re = /「[^」]*[ก-๙][^」]*」\s*（([^）]+)）/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const hit = m[1].match(DOC_HK);
      if (hit) {
        bad(doc + " 引用翻譯用香港口語「" + hit[0] + "」，改普通正常中文：" +
          m[1].replace(/\s+/g, " ").slice(0, 60));
      }
    }
  }
}

/* ---------- meta 標題／描述同步（2026-12-29 全站中文欄位 audit） ----------
   meta.json 係首屏鏡像，分類 title_zh／desc_zh 同情景
   title_zh／setting_zh 要同 data.json／scenarios.json 原文一致，
   唔可以一邊改咗普通中文、另一邊仲係舊講法（曾經漂移 14 處：
   甜品檔／甜點檔、搭的士／搭出租車、一日遊／一天遊等）。 */
{
  M.categories.forEach((mc, i) => {
    const dc = D.categories[i];
    if (!dc) return;
    for (const k of ["title_zh", "desc_zh"]) {
      if (mc[k] !== dc[k]) bad("meta：分類 " + mc.id + " " + k + "「" + mc[k] + "」同 data.json「" + dc[k] + "」唔一致，要同步");
    }
  });
  M.scenarios.forEach((ms, i) => {
    const ss = S.scenarios[i];
    if (!ss) return;
    for (const k of ["title_zh", "setting_zh", "category"]) {
      if (ms[k] !== ss[k]) bad("meta：情景 " + ms.id + " " + k + "「" + ms[k] + "」同 scenarios.json「" + ss[k] + "」唔一致，要同步");
    }
  });
}

/* ---------- 中文說明欄位守衛（2026-12-29 全站中文欄位 audit） ----------
   說明欄位（note_zh／explain_zh／usage_zh／rule_zh／when_zh 等）
   逐個手讀捉到嘅成類問題，機械守衛防再犯：
   1. 拼音相鄰重複（mǎa mǎa、mâi-bpen-rai mâi bpen rai 嗰類，
      括號重複已有上面嗰節把關，呢度捉括號外相鄰重複；
      連字號疊詞 bao-bao／yen-yen 係合法，唔捉）
   2. 泰文黐住拼音（มีความsùk 嗰類半泰半拼音）
   3. 實作說明外露（usage_zh 寫俾維護者嘅實作指示，唔係俾用戶睇）
   4. 「唔有空」錯法（冇空先啱，曾經全站 18 處）
   5. 聲調對比拼音前後重複（bpàa 低調 bpàa（森林）嗰類，
      拼音出現一次，聲調名入括號）
   6. 修訂史／編排說明外露（舊講法、詞庫入面都有嗰類）
   7. 問句尾只講女聲（問句尾要用khá，男聲照跟會錯）
   8. 同音詞誤稱聲調唔同（mâi 燶／唔、sôm 叉／橙嗰類其實同音，
      要寫同音睇語境，唔好教錯聲調對比）
   9. 「拼音 讀 拼音」重複（gan-yaa-yon 讀 gan-yaa-yon 嗰類廢話句，
      拼音出現一次就得） */
{
  const EXPLAIN_FIELDS = new Set(["note_zh", "explain_zh", "usage_zh", "rule_zh",
    "vs_chinese_zh", "when_zh", "desc_zh", "setting_zh", "body_zh", "pattern_zh",
    "intro_zh", "literal_zh", "warning_zh", "example_zh"]);
  const DUP_ROM = /\b([a-z][a-z\-]*[àáâèéêìíòóôùúûýǎǐǒǔ][a-z\-]*)\s+\1\b/;
  const THAI_ROM_MIX = /[ก-๙][a-z]+[àáâèéêìíòóôùúûýǎǐǒǔ]/;
  const IMPL_LEAK = /網站實作|templates|th_male|th_female|rom_male|rom_female|fillTemplate|詞庫入面都有|舊講法|舊檔|健康分類已經有/;
  const TONE_DUP = /([a-z][a-z\-àáâèéêìíòóôùúûýǎǐǒǔ]*) (?:低調|跌調|高調|升調|中平|送氣|唔送氣|長音|短音) \1（/;
  const SAME_TONE_WRONG = /(?:mâi（唔）|mûan（卷）|nîi（呢個）|sân（短）|sôm（橙）|rót（車）|yâa（奶奶）|phûuea（為咗）)聲調唔同/;
  const READ_DUP = /([a-z][a-z\-àáâèéêìíòóôùúûýǎǐǒǔ]+) 讀 \1(?![a-z\-])/;
  const scanExplain = (x, where) => {
    if (Array.isArray(x)) return x.forEach((v, i) => scanExplain(v, where + "[" + i + "]"));
    if (!x || typeof x !== "object") return;
    for (const [k, v] of Object.entries(x)) {
      if (typeof v === "string" && EXPLAIN_FIELDS.has(k)) {
        const dup = v.match(DUP_ROM);
        if (dup) bad(where + "." + k + "：說明拼音相鄰重複「" + dup[0] + "」，拼音出現一次就得：" + v.slice(0, 60));
        if (THAI_ROM_MIX.test(v)) bad(where + "." + k + "：泰文黐住拼音，要寫完整泰文或者完整拼音：" + v.slice(0, 60));
        if (IMPL_LEAK.test(v)) bad(where + "." + k + "：實作說明外露，說明欄位係俾用戶睇，唔好寫維護指示：" + v.slice(0, 60));
        const toneDup = v.match(TONE_DUP);
        if (toneDup) bad(where + "." + k + "：聲調對比拼音重複「" + toneDup[0] + "」，拼音出現一次、聲調名入括號：" + v.slice(0, 60));
        if (v.includes("問句尾要用khá")) bad(where + "." + k + "：問句尾只講女聲，要分清男聲 khráp、女聲 khá：" + v.slice(0, 60));
        if (v.includes("唔有空")) bad(where + "." + k + "：「唔有空」係錯法，冇空先啱：" + v.slice(0, 60));
        if (SAME_TONE_WRONG.test(v)) bad(where + "." + k + "：同音詞誤稱聲調唔同，要寫同音、睇語境分：" + v.slice(0, 60));
        const readDup = v.match(READ_DUP);
        if (readDup) bad(where + "." + k + "：「拼音 讀 拼音」重複「" + readDup[0] + "」，拼音出現一次就得：" + v.slice(0, 60));
      } else scanExplain(v, where + "." + k);
    }
  };
  scanExplain([D, V, S, G, E], "data");
  /* 已知中文亂句全欄位掃（翻譯欄都受管；exact replacement
     曾經漏咗長版變體「生氣正在我？聊一下先，我正在聽」） */
  const GARBLED_ZH = /生氣正在|聊一下先|使不用|上正在|下正在|熱熱們|請客客|到了了|用不用可以|的時候時|泰國人人|真是什麼|包起來來|的飛請|店的以|聊到偈|對不合身|在在哪條|嗎呀？|少微辣|點剛才|腸胃唔妥屙|洗潔精（洗潔精）|抹布（抹布）|運動鞋／運動鞋|肥皂、肥皂|找零、找零/;
  const scanGarbled = (x, where) => {
    if (typeof x === "string") {
      const hit = x.match(GARBLED_ZH);
      if (hit) bad(where + "：已知中文亂句「" + hit[0] + "」，語序要改返正常中文：" + x.slice(0, 60));
      return;
    }
    if (Array.isArray(x)) return x.forEach((v, i) => scanGarbled(v, where + "[" + i + "]"));
    if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) scanGarbled(v, where + "." + k);
  };
  scanGarbled([D, V, S, G, E], "data");
  /* UI 文字英文殘留（refresh／check／order 嗰類，UI 用中文講；
     搜尋同義詞同專有名詞唔受呢條管） */
  const UI_ENGLISH = /refresh 一次|check 下|個 order/;
  for (const f of fs.readdirSync(path.join(ROOT, "assets", "js")).filter((f) => f.endsWith(".js"))) {
    const text = fs.readFileSync(path.join(ROOT, "assets", "js", f), "utf8");
    const hit = text.match(UI_ENGLISH);
    if (hit) bad("assets/js/" + f + "：UI 文字英文殘留「" + hit[0] + "」，改返中文講法");
  }
}

  /* 代詞指人／指物一致（มัน 主要指物「它」，指人粗俗係次要警告；
     gloss 次序、例句譯法、拆解卡上下文義要對得返，唔好例句譯「它」
     但 gloss 主義寫「他」；油膩／炸魚餅嘅 man 唔係代詞） */
  const PRONOUN_WRONG = /他（粗俗，慎用）；那個東西|他（這個東西）|算啦、不理他/;
  const scanPronoun = (x, where) => {
    if (typeof x === "string") {
      const hit = x.match(PRONOUN_WRONG);
      if (hit) bad(where + "：代詞指人／指物寫法唔一致「" + hit[0] + "」，มัน 主要指物「它」，指人粗俗放後面警告");
      return;
    }
    if (Array.isArray(x)) return x.forEach((v, i) => scanPronoun(v, where + "[" + i + "]"));
    if (x && typeof x === "object") {
      if (x.th === "มัน" && x.zh === "他")
        bad(where + "：มัน 拆解卡 gloss 淨寫「他」，要俾上下文義（指物「它」／油膩／炸魚餅名稱）");
      for (const [k, v] of Object.entries(x)) scanPronoun(v, where + "." + k);
    }
  };
  scanPronoun([D, V, S, G, E], "data");

}

module.exports = { checkText, glossDupProblems };
