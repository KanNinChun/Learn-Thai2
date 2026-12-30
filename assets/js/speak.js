/* ================================================================
   assets/js/speak.js — 朗讀引擎 Speak（裝置 speechSynthesis）同朗讀掣登記表 SPK／SEQ。
     送去 TTS 嘅文字規則見 AGENTS.md「朗讀」段，唔好喺呢度加 padding。
   載入次序固定（見 index.html 底部 script 標籤次序），全站共用
   全域變數，唔用 module／build 工具；調次序之前諗清楚邊個靠邊個。
   ================================================================ */
"use strict";
/* 朗讀估時（onend 唔嚟嗰陣清 UI 狀態用，唔掂引擎）： */
var SPEAK_EST_BASE_MS = 1200;
var SPEAK_EST_PER_CHAR_MS = 160;
var SPEAK_EST_MAX_MS = 30000;
var SPEAK_EST_MIN_RATE = 0.3;

/* ================================================================
   朗讀引擎（照舊站 tts.js 寫法）：只用裝置本身嘅 speechSynthesis。
   撳掣 → 即場重新攞聲線清單 → 有泰文聲線就直接 speak()，即撳即讀、
   唔使網絡；冇引擎／冇泰文聲線／出聲卡住，就提示用戶加裝泰文語音，
   唔會將任何文字（包括產生器入面用戶打嘅名）傳去任何伺服器或串流。
   所有引擎呼叫都包住防護：語音起唔到最多冇聲，唔會拖死成頁。
   ================================================================ */
var Speak = (function () {
  var voiceList = [];
  var voicesSettled = false;
  var speakingId = null;
  var speakingEls = [];
  var session = 0;
  var seqTimer = null;
  var seqId = null;
  var clearTimer = null;
  /* speakingUntil：估計而家嗰段聲播完嘅時間，淨係用嚟判斷
     「撳緊讀緊嗰張卡 = 停」；唔用嚟排隊、唔用嚟重讀。 */
  var speakingUntil = 0;
  var lastTapId = null, lastTapAt = 0;

  function refreshVoices() {
    if (!("speechSynthesis" in window)) return voiceList;
    try {
      var list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) voiceList = list;
    } catch (e) { /* 保留上次清單 */ }
    return voiceList;
  }
  /* 揀聲線次序：本機 th-TH ＞ th-TH ＞ 本機 th* ＞ th* ＞
     名有 thai。唔好齋攞清單第一把泰文聲——桌面 Chrome 清單
     第一把往往係網絡聲（localService=false），要將文字送去
     伺服器合成，同「裝置本身讀、唔串流、即撳即讀」嘅設計
     相反，仲會慢同多雜音；手機清單次序亦唔保證第一把就係
     本機聲。2026-12-23 用戶報俚語จึ้ง（jûeng）朗讀尾多咗
     個「羅」音：查證 pass 文字啱啱係「จึ้ง」原文（數據冇
     隱藏字元、掣冇夾拼音／中文／備註、一次撳一個
     utterance）；揀本機聲＋短詞加快之後用戶再試，單字同
     例句入面都仲有多「羅」音，即係裝置聲線讀錯จึ้ง呢個字
     本身，朗讀嗰陣要換寫法（見 ttsText 第 3 點）。 */
  function pickThaiVoice() {
    var voices = refreshVoices();
    var norm = function (v) { return (v.lang || "").toLowerCase().replace(/_/g, "-"); };
    var tiers = [
      function (v) { return norm(v) === "th-th" && v.localService; },
      function (v) { return norm(v) === "th-th"; },
      function (v) { return norm(v).indexOf("th") === 0 && v.localService; },
      function (v) { return norm(v).indexOf("th") === 0; },
      function (v) { return ((v.name || "").toLowerCase()).indexOf("thai") >= 0 && v.localService; },
      function (v) { return ((v.name || "").toLowerCase()).indexOf("thai") >= 0; }
    ];
    for (var t = 0; t < tiers.length; t++) {
      for (var i = 0; i < voices.length; i++) {
        if (tiers[t](voices[i])) return voices[i];
      }
    }
    return null;
  }
  function thaiVoiceAvailable() {
    if (!("speechSynthesis" in window)) return false;
    if (pickThaiVoice()) return true;
    return voicesSettled ? false : null;
  }
  function updateVoiceHint() {
    var hint = $("#voiceHint");
    if (!hint) return;
    if (thaiVoiceAvailable() === false) {
      setHtml(hint, "你部裝置未有泰文語音，朗讀暫時用唔到（逐句、逐詞、分類慢速跟讀同自然對話都係用裝置語音讀出）。去裝置設定加裝泰文語音包之後，就會即撳即讀。");
      hint.classList.add("show");
    } else {
      hint.classList.remove("show");
    }
  }
  try {
    refreshVoices();
    if ("speechSynthesis" in window) {
      var onVC = function () { refreshVoices(); voicesSettled = true; updateVoiceHint(); };
      if (typeof window.speechSynthesis.addEventListener === "function") {
        window.speechSynthesis.addEventListener("voiceschanged", onVC);
      } else {
        window.speechSynthesis.onvoiceschanged = onVC;
      }
      setTimeout(function () { voicesSettled = true; updateVoiceHint(); }, WAIT_TIMEOUT_MS);
    }
  } catch (e) { voicesSettled = true; }

  function setSpeaking(id, el) {
    speakingEls.forEach(function (b) { b.classList.remove("speaking"); });
    speakingEls = [];
    speakingId = id;
    if (el) { el.classList.add("speaking"); speakingEls.push(el); }
  }
  function clearSeq() { if (seqTimer) { clearTimeout(seqTimer); seqTimer = null; } seqId = null; }
  function clearLater() { if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; } }
  function giveUp(id, kind) {
    if (speakingId === id) setSpeaking(null);
    if (seqId === id) clearSeq();
    var detail = {
      "no-engine": "呢個瀏覽器冇內置語音引擎，逐句朗讀用唔到。試下用 Chrome 開呢版，或者喺裝置加裝泰文語音。",
      "no-voice": "裝置冇泰文語音。去裝置設定加裝泰文語音包，之後逐句朗讀就會即撳即讀。",
      "voice-failed": "泰文語音出唔到聲。檢查裝置音量，再撳多次；或者重新開過個瀏覽器再試。"
    }[kind] || "檢查裝置音量，再撳多次。";
    toast({ type: "error", title: "語音播唔到", detail: detail });
  }

  /* 送去 TTS 嘅文字 = 卡上面嗰個字／嗰句本身，唔加任何嘢
     （2026-12-21 用戶澄清：只撳一次都重讀／讀錯，pass 個字
     入去就應該搞掂）。之前為咗防部分裝置吞短字／句尾實詞，
     加過句尾「...」犧牲尾巴、禮貌詞前空格、短詞壓速，結果
     引擎讀到怪、似重讀，全部拎走。而家唯一改動得三個，
     都唔係 padding、唔會令引擎重讀：
     1. 電話／編號逐位讀（191＝หนึ่งเก้าหนึ่ง、555 笑聲、
        24 ชั่วโมง＝ยี่สิบสี่），唔改會教錯讀法；
     2. 防呆：拆解卡萬一寫咗「ฉัน / ผม」斜線變體，淨讀
        第一個（資料而家冇呢種寫法，男女版用 th/th_m）；
     3. จึ้ง（jûeng，好勁）專用讀法：用戶部機嘅泰文聲讀
        呢個字本身會喺尾多個「羅」音，單字同例句
        （ข่าวนี้จึ้งมาก）入面都有，揀本機聲、短詞加快都
        冇用（2026-12-23 用戶實測確認）。先試長母音寫法
        จื้ง（jûeeng），用戶再試都係多「羅」音，即係把聲
        連จื้ง都讀錯。改換จึง（jueeng，中調）：同จึ้ง只差
        冇降調符，而且係真字典詞（所以），把聲詞庫一定
        識讀、讀得乾淨，聲母、母音、ng 尾完全一樣，淨係
        聲調由降調變中調，係最接近原音、唔加字唔重複嘅
        寫法。顯示、拼音、數據照舊จึ้ง，淨係
        送去 TTS 嗰串字換；全站朗讀都經呢度，俚語詞、
        拆詞卡、例句、收藏、搜尋結果一次過套用。唔好將
        呢個例外推廣去其他字——其他字冇用戶實測證據，
        照原文 pass。
     短詞有聲靠語速唔好壓得太低（見 rateOf），唔靠加字、
     唔靠重複讀。 */
  function ttsText(text) {
    var clean = String(text || "").trim();
    if (clean.length <= 20 && clean.indexOf(" / ") >= 0) {
      clean = clean.split(" / ")[0].trim();
    }
    clean = clean.replace(/จึ้ง/g, "จึง");
    clean = clean.replace(/24(?=\s*ชั่วโมง)/g, "ยี่สิบสี่")
      .replace(/(โทร\s*)(\d+)|\b(191|1669|555)\b/g, function (m, pre, num, known) {
        var names = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
        var digits = num || known;
        return (pre || "") + digits.split("").map(function (d) { return names[+d]; }).join("");
      });
    return clean;
  }
  /* 維護／驗證用：喺 console 檢查朗讀文本，唔影響頁面功能。
     chunks 而家永遠係單元素陣列，入面就係要讀嗰段文字本身。 */
  function ttsChunks(text) {
    var clean = ttsText(text);
    return clean ? [clean] : [];
  }
  window.ThaiTTS = { chunks: ttsChunks, text: ttsText };

  /* 語速：基速乘用戶設定（Prefs.speed，預設 0.75），但唔好
     壓到 0.5 以下——之前正常掣實際得 0.55、慢速掣得 0.39，
     引擎拉長音節拉到似重讀／讀錯。句子正常基速 0.85（預設
     實際約 0.64）、慢速基速 0.6（預設實際 0.45→夾返 0.5）。
     單個短詞（冇空格、6 個字元內，例如จึ้ง、ดี、แต่、แพง）
     正常掣基速用 1.0（預設實際 0.75）：短詞得一個音節，
     再用句子基速會拉到尾音拖長、似多咗個音（2026-12-23
     用戶聽到จึ้ง尾多「羅」音）；基速照乘用戶設定，唔覆蓋
     用戶揀嘅速度，慢速掣亦唔受影響（撳慢速就係想慢）。 */
  function rateOf(base) {
    var r = base * Prefs.speed;
    return Math.max(SPEAK_RATE.min, Math.min(SPEAK_RATE.max, r));
  }
  function isShortWord(text) {
    return text.length <= 6 && !/\s/.test(text);
  }
  function estMs(text, rate) {
    return Math.min(SPEAK_EST_MAX_MS, SPEAK_EST_BASE_MS + text.length * SPEAK_EST_PER_CHAR_MS / Math.max(rate, SPEAK_EST_MIN_RATE));
  }
  /* 起一段聲：一個 utterance、叫一次 synth.speak()，完。
     冇重試、冇 onend 之後再讀、冇計時器 cancel 完再排一段。
     onend／onerror 淨係清 UI 狀態；onend 唔嚟（引擎 bug）就
     靠 clearTimer 到時清狀態，一樣唔掂引擎、唔重讀。 */
  function utterOnce(synth, voice, text, rate, mySession, id, onDone) {
    var utter;
    try { utter = new SpeechSynthesisUtterance(text); }
    catch (e) { giveUp(id, "voice-failed"); return; }
    utter.lang = "th-TH";
    utter.voice = voice;
    utter.rate = rate;
    utter.pitch = 1;
    utter.volume = 1;
    speakingUntil = Date.now() + estMs(text, rate);
    var done = false;
    function finish(err) {
      if (done) return;
      done = true;
      clearLater();
      if (mySession !== session) return;
      if (err && err !== "canceled" && err !== "interrupted") {
        giveUp(id, "voice-failed");
        return;
      }
      if (onDone) onDone();
      else if (speakingId === id) setSpeaking(null);
    }
    utter.onend = function () { finish(null); };
    utter.onerror = function (ev) { finish(ev && ev.error); };
    clearLater();
    clearTimer = setTimeout(function () {
      clearTimer = null;
      finish(null);
    }, estMs(text, rate) + 1500);
    try { synth.speak(utter); }
    catch (e) { finish("voice-failed"); }
  }
  /* 撳掣前準備：攞引擎同泰文聲線。語音清單未載入完（啱啱
     開頁就撳）等 700ms 再揀一次，唔好即刻判冇泰文語音；
     呢個等待淨係第一次開頁、清單未齊嗰陣先發生。 */
  function prepare(id, mySession, cb) {
    var synth = ("speechSynthesis" in window) ? window.speechSynthesis : null;
    if (!synth) { giveUp(id, "no-engine"); return; }
    var voice = null;
    try { voice = pickThaiVoice(); } catch (e) {}
    if (voice) { cb(synth, voice); return; }
    if (voicesSettled) { giveUp(id, "no-voice"); return; }
    setTimeout(function () {
      if (mySession !== session) return;
      try { voice = pickThaiVoice(); } catch (e) {}
      if (voice) cb(synth, voice);
      else giveUp(id, "no-voice");
    }, 700);
  }
  /* 打斷上一段：cancel 一次就即刻出新聲，唔等、唔輪詢、
     唔重複 cancel。冇嘢讀緊就連 cancel 都唔叫，撳完即讀，
     同舊站一樣冇延遲。 */
  function interrupt(synth, wasSpeaking) {
    try {
      if (wasSpeaking || synth.speaking || synth.pending) {
        synth.cancel();
      }
      if (synth.paused) synth.resume();
    } catch (e) {}
  }

  function speak(id, text, slow, el) {
    var clean = ttsText(text);
    if (!clean) return;
    var now = Date.now();
    /* 同一張卡 300ms 內連撳當同一下：瀏覽器萬一將一次點按
       報兩次 click，都唔會變成讀兩次。 */
    if (id === lastTapId && now - lastTapAt < TAP_DEBOUNCE_MS) return;
    lastTapId = id; lastTapAt = now;
    /* 撳緊讀緊嗰張卡 = 停；估計播完時間已過就當重讀。 */
    if (speakingId === id && now < speakingUntil) { stop(); return; }
    /* 先記低撳掣之前有冇嘢讀緊，先至 setSpeaking：調轉次序
       會令 interrupt 以為自己嗰段係上一段，每次撳都 cancel
       一次先出聲——cancel 完即刻 speak 係 Android 引擎出
       怪聲／重讀嘅常見原因，冇嘢讀緊就連 cancel 都唔好叫。 */
    var wasSpeaking = speakingId !== null || seqId !== null;
    session += 1;
    var mySession = session;
    clearSeq();
    clearLater();
    setSpeaking(id, el);
    prepare(id, mySession, function (synth, voice) {
      if (mySession !== session) return;
      interrupt(synth, wasSpeaking);
      utterOnce(synth, voice, clean, rateOf(slow ? SPEAK_RATE.slow : (isShortWord(clean) ? SPEAK_RATE.shortWord : SPEAK_RATE.sentence)), mySession, id, null);
    });
  }
  function stop() {
    session += 1;
    clearSeq();
    clearLater();
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch (e) {}
    setSpeaking(null);
  }

  /* 成段朗讀：逐行各起一個 utterance，讀完一行停一停先讀
     下一行（慢速跟讀停 900ms、自然對話停 450ms）。每行都係
     原文照 pass，唔加尾巴、唔拆段。再撳同一個掣就停。 */
  function playSeq(id, texts, mode, el) {
    var lines = [];
    (texts || []).forEach(function (t) {
      var s = ttsText(t);
      if (s) lines.push(s);
    });
    if (!lines.length) return;
    var now = Date.now();
    if (id === lastTapId && now - lastTapAt < TAP_DEBOUNCE_MS) return;
    lastTapId = id; lastTapAt = now;
    if (seqId === id && now < speakingUntil) { stop(); return; }
    var wasSpeaking = speakingId !== null || seqId !== null;
    session += 1;
    var mySession = session;
    clearSeq();
    clearLater();
    seqId = id;
    setSpeaking(id, el);
    var rate = rateOf(mode === "slow" ? SPEAK_RATE.slow : SPEAK_RATE.sequence);
    var pause = mode === "slow" ? SEQ_PAUSE_MS.slow : SEQ_PAUSE_MS.normal;
    var i = 0;
    prepare(id, mySession, function (synth, voice) {
      if (mySession !== session) return;
      interrupt(synth, wasSpeaking);
      (function next() {
        if (mySession !== session) return;
        if (i >= lines.length) {
          clearSeq();
          if (speakingId === id) setSpeaking(null);
          return;
        }
        var line = lines[i];
        i += 1;
        utterOnce(synth, voice, line, rate, mySession, id, function () {
          if (mySession !== session) return;
          seqTimer = setTimeout(next, pause);
        });
      })();
    });
  }
  return { speak: speak, stop: stop, playSeq: playSeq, updateVoiceHint: updateVoiceHint };
})();

/* 朗讀掣登記表：每次 render 重建，掣上面只放編號，避免泰文引號整爛 HTML。
   pair（可選）= {f: 女版泰文, m: 男版泰文}：有登記嘅掣喺切換男女聲嗰陣
   會俾 applyGender() 原地換走朗讀文本，唔使成頁重繪。 */
var SPK = [];
/* 編號一路遞增、永遠唔重用（同 SEQ 一樣）：SPK 每次 render
   重置，但編號唔重置，舊頁面／舊卡嘅編號唔會撞到新卡，
   唔會撳新卡變咗停舊聲或者讀錯詞。 */
var spkN = 0;
/* 登記一個朗讀目標，返佢嘅編號。spkBtn／wordsHtml／bdChipsHtml 共用，
   唔好再各自 SPK.push（以前三處各寫一份，好易改漏）。 */
function regSpk(text, slow, pair) {
  var id = "s" + (spkN++);
  SPK.push({ id: id, text: text, slow: !!slow, textF: pair ? pair.f : null, textM: pair ? pair.m : null });
  return id;
}
/** @param {string} text 要讀嘅泰文原文 @param {boolean=} slow 慢速
 *  @param {string=} label 按鈕標籤 @param {*=} pair 男女版配對 @returns {string} 按鈕 HTML */
function spkBtn(text, slow, label, pair) {
  var id = regSpk(text, slow, pair);
  return '<button class="spk' + (slow ? " slow" : " speak") + '" data-spk="' + id + '">' + (slow ? ICON_SLOW : ICON_SPK) + esc(label || (slow ? "慢速" : "朗讀")) + "</button>";
}
document.addEventListener("click", function (ev) {
  var b = ev.target.closest ? ev.target.closest("[data-spk]") : null;
  if (!b) return;
  var item = null;
  for (var i = 0; i < SPK.length; i++) if (SPK[i].id === b.getAttribute("data-spk")) item = SPK[i];
  if (item) Speak.speak(item.id, item.text, item.slow, b);
});

/* 成段朗讀掣登記表：同 SPK 一樣，掣上面只放編號，泰文存喺呢度。
   SEQ 唔會重置，編號一路遞增，舊頁面嘅掣唔會撞到新頁面嘅編號。 */
var SEQ = {};
var seqN = 0;
function seqBtn(texts, mode, label, pair) {
  var id = "q" + (seqN++);
  SEQ[id] = { id: id, texts: texts || [], mode: mode || "natural", textsF: pair ? pair.f : null, textsM: pair ? pair.m : null };
  return '<button class="spk' + (mode === "slow" ? " slow" : " speak") + '" data-seq="' + id + '">' +
    (mode === "slow" ? ICON_SLOW : ICON_SPK) + esc(label || "播放") + "</button>";
}
document.addEventListener("click", function (ev) {
  var b = ev.target.closest ? ev.target.closest("[data-seq]") : null;
  if (!b) return;
  var item = SEQ[b.getAttribute("data-seq")];
  if (item) Speak.playSeq(item.id, item.texts, item.mode, b);
});
