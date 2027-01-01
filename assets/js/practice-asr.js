/* ================================================================
   assets/js/practice-asr.js — 跟讀錄音嘅發音檢查（TinyASR），
   排 practice-shadow.js 之後載入。私隱同來源（唔好改走）：
   模型唔入 repo／sw.js 預載／release zip；撳掣先由第三方
   dkaraush.github.io 下載，畫面講明大小、Wi-Fi 提示同對方
   會見到 IP。檔案逐個對 bytes＋SHA-256 先入獨立 Cache
   「thai-asr-model-v1」（同離線快取分開，更新唔清、刪除淨刪佢）。
   錄音淨留記憶體送本機 Worker，唔上傳、唔存 localStorage、
   唔入備份；換句／離頁／切男女聲即清。結果只係聽得明程度
   參考，唔計分、唔入錯題本／SRS。TinyASR Apache 2.0、
   Silero VAD MIT、YODAS CC BY 3.0；Worker／Worklet 改編自
   TinyASR web demo（Apache 2.0）。
   ================================================================ */
"use strict";

/* ---------- 模型 manifest（pin 死版本，更新要連 hash 一齊改） ---------- */
var ASR_CACHE_NAME = "thai-asr-model-v1";
var ASR_BASE = "https://dkaraush.github.io/tinyasr/";
/* 開站 update check：online＋HTTPS 先向本站攞細 manifest，
   同已下載 stamp 比對；唔聯絡第三方、唔靜靜下載／清除。
   改模型版本要連 assets/asr-manifest.json 一齊改，audit 鎖死。 */
var ASR_MANIFEST_VERSION = "2027-01-01";
var ASR_MANIFEST_URL = "assets/asr-manifest.json";
var ASR_STAMP_KEY = ASR_BASE + "__manifest_stamp__";
var ASR_CHECK_TIMEOUT_MS = 5000;
var ASR_MANIFEST_MAX_BYTES = 8192;
var ASR_PROMPT_REMOVE_MS = 350;
/* bytes／sha256 係實際收到嘅檔案（.gz 未解壓）；wasm 兩版都 pin，
   relaxed 唔支援先用普通版，fallback 都要驗證。 */
var ASR_FILES = [
  { id: "wasmRelaxed", path: "web/tinyasr-relaxed.wasm", label: "識別引擎",
    bytes: 881201, sha256: "02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d" },
  { id: "wasm", path: "web/tinyasr.wasm", label: "識別引擎",
    bytes: 885977, sha256: "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7" },
  { id: "vad", path: "models/silero_vad.onnx.gz", label: "語音偵測",
    bytes: 1936861, sha256: "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13" },
  { id: "model", path: "models/th-lo.tzf.gz", label: "泰文模型",
    bytes: 36804890, sha256: "eb8454822468b5d6b84846cd51ad92b1714278d435cefb818f8b43de68916e5c" }
];
var ASR_BANDS = [
  { min: 80, label: "聽得好明", desc: "泰國人應該聽得明你讀咩。" },
  { min: 60, label: "大致聽得明", desc: "大意聽得到，有啲詞可以再練清楚啲。" },
  { min: 40, label: "有啲難明", desc: "聽到一部分，撳下面 △／✕ 嘅詞聽返原音再跟讀。" },
  { min: 0, label: "未聽得明", desc: "可能讀得太細聲、太快，或者有啲詞讀錯咗；聽多次原句，慢慢再讀。" }
];
var ASR_CHIP_OK = 0.8;    /* 逐詞對照：啱晒／差唔多晒先 ✓ */
var ASR_CHIP_PART = 0.4;  /* 有一半左右啱係 △，再少係 ✕ */
var ASR_MAX_REC_SEC = 30; /* 發音檢查錄音上限，夠讀最長嗰啲句，唔好無限錄 */
var ASR_LOAD_TIMEOUT_MS = 60000;
var ASR_STOP_TIMEOUT_MS = 20000;

var asrState = {
  phase: "unknown", /* unknown／unsupported／idle／cached／downloading／loading／ready／error */
  reason: "", error: "", confirmDelete: false, checked: false,
  cachedCount: 0, cacheFailed: false,
  updateAvailable: false, updateChecked: false, confirmUpdateClear: false,
  progress: { done: 0, total: 0, label: "" },
  worker: null, workerUrl: "", aborter: null, loadWait: null
};
var asrRec = null; /* 進行中嘅識別 session，冇錄音嗰陣係 null */

function asrFile(id) {
  for (var i = 0; i < ASR_FILES.length; i++) if (ASR_FILES[i].id === id) return ASR_FILES[i];
  return null;
}
/* 正常下載路徑（relaxed 版引擎）總大小，畫面披露用呢個數 */
function asrDownloadBytes() {
  return asrFile("wasmRelaxed").bytes + asrFile("vad").bytes + asrFile("model").bytes;
}
function asrFormatMB(bytes) { return (bytes / 1000000).toFixed(1) + " MB"; }
function asrManifestId(files) {
  return (files || []).map(function (f) {
    return f.id + ":" + f.bytes + ":" + f.sha256;
  }).join("|");
}
/* 本站 manifest 驗證：只准版本＋4 個已知檔，唔准帶 host／URL；
   同 JS pin 逐項相等先算數，唔一致當 check 失敗靜靜算。 */
function asrValidateManifest(m) {
  if (!m || typeof m !== "object" || m.version !== ASR_MANIFEST_VERSION) return false;
  if (!Array.isArray(m.files) || m.files.length !== ASR_FILES.length) return false;
  for (var i = 0; i < ASR_FILES.length; i++) {
    var f = m.files[i], pin = ASR_FILES[i];
    if (!f || f.id !== pin.id || f.path !== pin.path ||
        f.bytes !== pin.bytes || f.sha256 !== pin.sha256) return false;
  }
  return true;
}
/* 開站 check 決策（純函數）：離線／明文／未完整下載一律唔 check */
function asrUpdateDecision(env) {
  if (!env || env.protocol !== "https:") return "skip-insecure";
  if (!env.online) return "skip-offline";
  if (!env.hasFullCache) return "skip-no-model";
  if (!env.manifestValid) return "skip-manifest";
  if (!env.stampId) return "verify-legacy";
  return env.stampId === env.manifestId ? "current" : "update";
}

/* ---------- 能力檢查（純函數，env 係布林旗） ---------- */
function asrCapability(env) {
  if (!env.secure) return { ok: false, reason: "insecure" };
  if (!env.mic) return { ok: false, reason: "mic" };
  if (!env.worker || !env.wasm) return { ok: false, reason: "wasm" };
  if (!env.caches || !env.subtle) return { ok: false, reason: "cache" };
  if (!env.decompress) return { ok: false, reason: "decompress" };
  if (!env.worklet) return { ok: false, reason: "worklet" };
  return { ok: true, reason: "" };
}
function asrCapabilityNow() {
  var AC = typeof window !== "undefined" ? (window.AudioContext || window.webkitAudioContext) : null;
  return asrCapability({
    secure: typeof window !== "undefined" && window.isSecureContext !== false,
    mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    worker: typeof Worker === "function",
    wasm: typeof WebAssembly === "object" && typeof WebAssembly.validate === "function",
    caches: typeof caches !== "undefined" && !!caches.open,
    subtle: !!(window.crypto && window.crypto.subtle && window.crypto.subtle.digest),
    decompress: typeof DecompressionStream === "function",
    worklet: !!(AC && AC.prototype && "audioWorklet" in AC.prototype)
  });
}
function asrReasonText(reason) {
  if (reason === "insecure") return "而家唔係安全連線（要 https），用唔到發音檢查。";
  if (reason === "mic") return "呢個瀏覽器開唔到咪高峰，用唔到發音檢查。";
  if (reason === "wasm") return "呢個瀏覽器唔支援 WebAssembly／Worker，用唔到發音檢查，建議用最新版 Chrome。";
  if (reason === "cache") return "呢個瀏覽器唔俾網站存模型檔，用唔到發音檢查。";
  if (reason === "decompress") return "呢個瀏覽器唔支援解壓模型，用唔到發音檢查，建議用最新版 Chrome。";
  if (reason === "worklet") return "呢個瀏覽器唔支援即時錄音處理，用唔到發音檢查，建議用最新版 Chrome。";
  return "呢個瀏覽器用唔到發音檢查。";
}

/* ---------- 泰文正規化、相似度、逐詞對照（純函數） ---------- */
/* 統一寫法先對照：去空白標點、泰文數字轉阿拉伯數字、ำ 拆開
   再排組合符號（น้ำ／น้ํา 同一字）。stripPolite 連句尾禮貌詞
   一齊剝，讀唔讀 ครับ／ค่ะ 唔影響聽得明程度。 */
function asrNormalizeThai(s, stripPolite) {
  var t = String(s || "").normalize("NFC").toLowerCase()
    .replace(/[๐-๙]/g, function (c) { return String("๐๑๒๓๔๕๖๗๘๙".indexOf(c)); })
    .replace(/[\s.,!?;:'"“”‘’()（）…·\-/\\|]+/g, "");
  if (stripPolite) t = t.replace(/(ครับผม|ครับ|ค่ะ|คะ)$/, "");
  t = t.replace(/ำ/g, "ํา");
  t = t.replace(/([^\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]+)/g,
    function (m, base, marks) { return base + Array.from(marks).sort().join(""); });
  return t;
}
/** @returns {number} 0–1，1 係完全一樣（禮貌尾音唔計） */
function asrSimilarity(transcript, target) {
  var x = Array.from(asrNormalizeThai(transcript, true));
  var y = Array.from(asrNormalizeThai(target, true));
  if (!x.length && !y.length) return 1;
  if (!x.length || !y.length) return 0;
  var prev = y.map(function (c, j) { return j + 1; });
  prev.unshift(0);
  for (var i = 1; i <= x.length; i++) {
    var cur = [i];
    for (var j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
        prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return Math.max(0, 1 - prev[y.length] / Math.max(x.length, y.length));
}
/* chips 有 ✕ 嗰陣封頂「大致聽得明」：漏讀一個否定詞，
   字元相似度可以好高，但意思已經反轉，唔可以話聽得好明。 */
function asrBandOf(sim, chips) {
  var pct = Math.round(sim * 100);
  var hasMiss = (chips || []).some(function (c) { return c.status === "miss"; });
  for (var i = 0; i < ASR_BANDS.length; i++) {
    if (pct >= ASR_BANDS[i].min) {
      if (i === 0 && hasMiss) {
        return { pct: pct, label: ASR_BANDS[1].label,
          desc: "大部分聽得明，但有詞未聽到，睇下面 ✕ 嗰啲再練。" };
      }
      return { pct: pct, label: ASR_BANDS[i].label, desc: ASR_BANDS[i].desc };
    }
  }
  return { pct: pct, label: ASR_BANDS[ASR_BANDS.length - 1].label,
    desc: ASR_BANDS[ASR_BANDS.length - 1].desc };
}
/* 編輯對齊：返原句每個字元有冇俾識別結果對中（bool 陣列，
   跟 asrNormalizeThai(target) 嘅字元次序）。逐詞 chip 靠佢計。 */
function asrAlignTarget(transcript, target) {
  var a = Array.from(asrNormalizeThai(transcript, false));
  var b = Array.from(asrNormalizeThai(target, false));
  var matched = b.map(function () { return false; });
  if (!a.length || !b.length) return matched;
  var dp = [];
  for (var i = 0; i <= a.length; i++) { dp.push(new Array(b.length + 1).fill(0)); dp[i][0] = i; }
  for (var j = 0; j <= b.length; j++) dp[0][j] = j;
  for (i = 1; i <= a.length; i++) {
    for (j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  i = a.length; j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      matched[j - 1] = true; i--; j--;
    } else if (dp[i][j] === dp[i - 1][j - 1] + 1) { i--; j--; }
    else if (dp[i][j] === dp[i][j - 1] + 1) { j--; }
    else { i--; }
  }
  return matched;
}
/* 逐詞對照：拆解卡有複合詞＋組成部分並列，唔係順序切分，
   每張卡喺原句搵返自己位置計對中比例；gender 跟男女聲版。 */
function asrWordChips(words, targetTh, transcript, gender) {
  var target = asrNormalizeThai(targetTh, false);
  var matched = asrAlignTarget(transcript, targetTh);
  var cursor = 0;
  return (words || []).map(function (w) {
    var male = gender === "m" && w.th_m;
    var th = male ? w.th_m : w.th;
    var needle = asrNormalizeThai(th, false);
    var at = needle ? target.indexOf(needle, cursor) : -1;
    if (at < 0 && needle) at = target.indexOf(needle);
    var ratio = 0;
    if (at >= 0 && needle.length) {
      var hit = 0;
      for (var k = 0; k < needle.length; k++) if (matched[at + k]) hit++;
      ratio = hit / needle.length;
      if (at >= cursor) cursor = at + 1;
    }
    return {
      th: th, thF: w.th, thM: w.th_m || w.th,
      rom: male && w.rom_m ? w.rom_m : w.rom,
      zh: male && w.zh_m ? w.zh_m : w.zh,
      ratio: ratio,
      status: ratio >= ASR_CHIP_OK ? "ok" : ratio >= ASR_CHIP_PART ? "part" : "miss"
    };
  });
}

/* ---------- hash 驗證 ---------- */
function asrSha256Hex(buf) {
  return window.crypto.subtle.digest("SHA-256", buf).then(function (hash) {
    return Array.from(new Uint8Array(hash)).map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  });
}
function asrVerifyBytes(file, buf) {
  if (!buf || buf.byteLength !== file.bytes) return Promise.resolve(false);
  return asrSha256Hex(buf).then(function (hex) { return hex === file.sha256; });
}
function asrGunzip(buf) {
  var b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (b[0] !== 0x1f || b[1] !== 0x8b) return Promise.resolve(buf);
  return new Response(new Blob([buf]).stream()
    .pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/* ---------- 下載／Cache ---------- */
function asrCacheOpen() { return caches.open(ASR_CACHE_NAME); }
/* Cache Storage 查快取（唔係 String.match regex） */
function asrCacheMatch(cache, key) { return cache.match(new Request(key)); }
function asrCachedIds() {
  return asrCacheOpen().then(function (cache) {
    return Promise.all(ASR_FILES.map(function (f) {
      return asrCacheMatch(cache, ASR_BASE + f.path).then(function (r) { return r ? f.id : null; });
    }));
  }).then(function (ids) { return ids.filter(Boolean); });
}
function asrReadStamp() {
  return asrCacheOpen().then(function (cache) {
    return asrCacheMatch(cache, ASR_STAMP_KEY);
  }).then(function (r) {
    if (!r) return null;
    return r.text().then(function (t) {
      try {
        var o = JSON.parse(t);
        return o && typeof o.manifestId === "string" ? o.manifestId : null;
      } catch (e) { return null; }
    });
  }).catch(function () { return null; });
}
function asrWriteStamp() {
  return asrCacheOpen().then(function (cache) {
    return cache.put(ASR_STAMP_KEY, new Response(JSON.stringify({
      version: ASR_MANIFEST_VERSION, manifestId: asrManifestId(ASR_FILES)
    }), { headers: { "Content-Type": "application/json" } }));
  }).catch(function () { /* stamp 寫唔到下次再驗，唔阻使用 */ });
}
function asrHasFullCache(ids) {
  return ids.indexOf("model") >= 0 && ids.indexOf("vad") >= 0 &&
    (ids.indexOf("wasmRelaxed") >= 0 || ids.indexOf("wasm") >= 0);
}
function asrProgress(done, total, label) {
  asrState.progress = { done: done, total: total, label: label };
  var fill = document.getElementById("asrProgFill");
  var text = document.getElementById("asrProgText");
  if (fill) fill.style.transform = "scaleX(" + (total ? Math.min(1, done / total) : 0) + ")";
  if (text) text.textContent = label + "…" + asrFormatMB(done) +
    (total ? " / " + asrFormatMB(total) : "");
}
/* 攞一個檔案：Cache 有就驗證完用；冇就下載、驗證、先入 Cache。
   驗證唔過即丟棄報錯。onBytes 報進度。 */
function asrFetchFile(file, signal, onBytes, allowDownload) {
  var url = ASR_BASE + file.path;
  return asrCacheOpen().then(function (cache) {
    return asrCacheMatch(cache, url).then(function (cached) {
      if (!cached) return null;
      return cached.arrayBuffer().then(function (buf) {
        return asrVerifyBytes(file, buf).then(function (ok) {
          if (ok) { onBytes(file.bytes); return buf; }
          if (!allowDownload) return null; /* 載入模式唔准靜靜刪舊檔 */
          return cache.delete(url).then(function () { return null; });
        });
      });
    }).then(function (buf) {
      if (buf) return buf;
      if (!allowDownload) {
        throw new Error("模型檔案唔完整或者已損壞，冇自動下載。" +
          "要重新下載約 " + asrFormatMB(asrDownloadBytes()) +
          "（建議 Wi-Fi），撳下面下載掣先會用數據。");
      }
      return fetch(url, { signal: signal, credentials: "omit",
        referrerPolicy: "no-referrer", cache: "no-store" })
        .then(function (r) {
          if (!r.ok) throw new Error(file.label + "下載失敗（" + r.status + "）");
          if (r.url && r.url.indexOf(ASR_BASE) !== 0) {
            throw new Error(file.label + "下載來源唔一致，已丟棄，冇載入。");
          }
          if (!r.body || !r.body.getReader) {
            return r.arrayBuffer().then(function (b) { onBytes(b.byteLength); return b; });
          }
          var reader = r.body.getReader(), parts = [], got = 0;
          var step = function () {
            return reader.read().then(function (res) {
              if (res.done) return new Blob(parts).arrayBuffer();
              parts.push(res.value); got += res.value.length;
              if (got > file.bytes) {
                try { reader.cancel(); } catch (e) {}
                throw new Error(file.label + "下載內容同預期唔一致，已丟棄，冇載入。");
              }
              onBytes(got);
              return step();
            });
          };
          return step();
        }).then(function (downloaded) {
          return asrVerifyBytes(file, downloaded).then(function (ok) {
            if (!ok) throw new Error(file.label + "下載內容同預期唔一致，已丟棄，冇載入。可能係來源更新咗，請稍後再試。");
            return cache.put(url, new Response(downloaded.slice(0), {
              headers: { "Content-Type": "application/octet-stream" }
            })).then(function () { return downloaded; }, function () {
              /* 儲存空間唔夠入唔到 Cache：今次照用，畫面講明閂頁要再下載 */
              asrState.cacheFailed = true;
              return downloaded;
            });
          });
        });
    });
  });
}

/* ---------- Worker（改編自 TinyASR web demo，Apache 2.0） ---------- */
var ASR_WORKER_SRC = [
  "let MEM, x = null, vad = null, S = 0, M = 0;",
  "const mem = () => new Uint8Array(MEM.buffer);",
  "function str(p) { if (!p) return null; const m = mem(); let e = p;",
  "  while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }",
  "function put(b) { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }",
  "function free(a) { x.tinyasr_dealloc(a[0], a[1]); }",
  "function withPcm(a, f) { const p = x.tinyasr_alloc(a.length * 4);",
  "  new Float32Array(MEM.buffer, p, a.length).set(a);",
  "  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); } }",
  "function loadModel(buf) {",
  "  const a = put(new Uint8Array(buf)), v = put(vad), err = x.tinyasr_alloc(256);",
  "  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);",
  "  free(a); free(v); const e = str(err); x.tinyasr_dealloc(err, 256);",
  "  if (!m) throw new Error(e || 'could not load model'); M = m; }",
  "function newSession(lang) {",
  "  const l = put(new TextEncoder().encode((lang || '') + '\\0'));",
  "  const err = x.tinyasr_alloc(512); mem()[err] = 0;",
  "  const p = x.tinyasr_session_new(M, l[0], x.tinyasr_clock(), 0, 0, err, 512);",
  "  const e = str(err); free(l); x.tinyasr_dealloc(err, 512);",
  "  if (!p) throw new Error(e || 'could not start recognition'); return p; }",
  "function dropSession() { if (S) { x.tinyasr_session_free(S); S = 0; } }",
  "onmessage = ev => { const m = ev.data; try {",
  "  if (m.type === 'init') {",
  "    vad = new Uint8Array(m.vad);",
  "    x = new WebAssembly.Instance(new WebAssembly.Module(m.wasm),",
  "      { env: { now: () => performance.now() / 1000 } }).exports;",
  "    MEM = x.memory; postMessage({ type: 'ready' });",
  "  } else if (m.type === 'model') { loadModel(m.buf); postMessage({ type: 'loaded' });",
  "  } else if (m.type === 'start') { dropSession(); S = newSession(m.lang);",
  "  } else if (m.type === 'audio') {",
  "    if (S) postMessage({ type: 'events',",
  "      ev: JSON.parse(str(withPcm(m.x, p => x.tinyasr_session_push(S, p, m.x.length)))) });",
  "  } else if (m.type === 'stop') {",
  "    if (S) { postMessage({ type: 'events',",
  "      ev: JSON.parse(str(x.tinyasr_session_finish(S))) }); dropSession(); }",
  "    postMessage({ type: 'stopped' });",
  "  } else if (m.type === 'abort') { dropSession(); }",
  "} catch (err) { postMessage({ type: 'error', text: String(err && err.message || err) }); } };"
].join("\n");

/* AudioWorklet：降到 16kHz，40ms 一嚿送 Worker（改編自 demo）。 */
var ASR_WORKLET_SRC = [
  "class AsrResample extends AudioWorkletProcessor {",
  "  constructor() { super(); this.r = sampleRate / 16000;",
  "    this.t = 0; this.p = 0; this.q = 0; this.o = []; }",
  "  process(inputs) { const c = inputs[0][0]; if (!c) return true;",
  "    const r = this.r, n = c.length, x = new Float32Array(n);",
  "    for (let j = 0; j < n; j++) { const a = j > 0 ? c[j - 1] : this.p, b = c[j],",
  "      d = j + 1 < n ? c[j + 1] : c[j]; x[j] = r >= 2 ? (a + b + d) / 3 : b; }",
  "    let t = this.t;",
  "    while (t < n - 1) { const k = Math.floor(t), f = t - k,",
  "      a = k < 0 ? this.q : x[k]; this.o.push(a + (x[k + 1] - a) * f); t += r; }",
  "    this.t = t - n; this.p = c[n - 1]; this.q = x[n - 1];",
  "    if (this.o.length >= 640) { const o = Float32Array.from(this.o); this.o = [];",
  "      this.port.postMessage(o, [o.buffer]); }",
  "    return true; } }",
  "registerProcessor('asr-resample', AsrResample);"
].join("\n");

function asrKillWorker() {
  if (asrState.worker) { try { asrState.worker.terminate(); } catch (e) {} }
  asrState.worker = null;
  if (asrState.workerUrl) { try { URL.revokeObjectURL(asrState.workerUrl); } catch (e) {} }
  asrState.workerUrl = "";
  asrState.loadWait = null;
}
function asrWorkerWait(wantType) {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () {
      asrState.loadWait = null;
      reject(new Error("模型載入太耐，已停止，請再試一次。"));
    }, ASR_LOAD_TIMEOUT_MS);
    asrState.loadWait = function (m) {
      if (m.type === "error") {
        clearTimeout(timer); asrState.loadWait = null;
        reject(new Error(m.text || "模型載入失敗"));
      } else if (m.type === wantType) {
        clearTimeout(timer); asrState.loadWait = null; resolve(m);
      }
    };
  });
}
function asrOnWorkerMessage(ev) {
  var m = ev.data;
  if (asrState.loadWait) { asrState.loadWait(m); return; }
  if (!asrRec) return;
  if (m.type === "events") {
    (m.ev || []).forEach(function (e) {
      if (e.type === "commit") { asrRec.words = asrRec.words.concat(e.words || []); asrRec.open = []; }
      else if (e.type === "replace") { asrRec.words = (e.words || []).slice(); asrRec.open = []; }
      else if (e.type === "partial") { asrRec.open = (e.open || []).concat(e.tail || []); }
    });
    var live = document.getElementById("asrLive");
    if (live) live.textContent = asrTranscriptText();
  } else if (m.type === "stopped") {
    if (asrRec.stopResolve) asrRec.stopResolve();
  } else if (m.type === "error") {
    asrRec.error = m.text || "識別出錯";
    if (asrRec.stopResolve) asrRec.stopResolve();
  }
}
function asrTranscriptText() {
  if (!asrRec) return "";
  return asrRec.words.concat(asrRec.open).map(function (w, i) {
    return (i && !w.join ? " " : "") + w.text;
  }).join("").trim();
}

/* 下載（或由 Cache 攞）＋驗證＋載入；撳掣先行，入頁唔自動下載。 */
function asrDownloadAndLoad(allowDownload) {
  if (asrState.phase === "downloading" || asrState.phase === "loading" ||
      asrState.phase === "ready") return;
  var cap = asrCapabilityNow();
  if (!cap.ok) {
    asrState.phase = "unsupported"; asrState.reason = cap.reason;
    asrRefreshPanel(); return;
  }
  asrState.phase = "downloading";
  asrState.error = ""; asrState.confirmDelete = false; asrState.cacheFailed = false;
  asrState.aborter = new AbortController();
  var signal = asrState.aborter.signal;
  var total = asrDownloadBytes(), doneBase = 0;
  asrRefreshPanel();
  var fetchStep = function (file) {
    var base = doneBase;
    return asrFetchFile(file, signal, function (got) {
      asrProgress(base + got, total, "下載" + file.label);
    }, allowDownload).then(function (buf) { doneBase = base + file.bytes; return buf; });
  };
  var wasmBuf = null;
  fetchStep(asrFile("wasmRelaxed")).then(function (buf) {
    if (WebAssembly.validate(buf)) { wasmBuf = buf; return null; }
    /* 瀏覽器唔支援 relaxed SIMD：換普通版引擎，總大小跟住調整 */
    total = total - asrFile("wasmRelaxed").bytes + asrFile("wasm").bytes;
    doneBase = 0;
    return fetchStep(asrFile("wasm")).then(function (plain) { wasmBuf = plain; });
  }, function (err) {
    if (err && err.name === "AbortError") throw err;
    if (err && (/唔一致/.test(err.message) || !allowDownload)) throw err;
    total = total - asrFile("wasmRelaxed").bytes + asrFile("wasm").bytes;
    doneBase = 0;
    return fetchStep(asrFile("wasm")).then(function (plain) { wasmBuf = plain; });
  }).then(function () {
    return fetchStep(asrFile("vad"));
  }).then(function (vadGz) {
    return fetchStep(asrFile("model")).then(function (modelGz) {
      return { vadGz: vadGz, modelGz: modelGz };
    });
  }).then(function (bufs) {
    asrState.phase = "loading";
    asrProgress(total, total, "載入模型");
    asrRefreshPanel();
    return Promise.all([asrGunzip(bufs.vadGz), asrGunzip(bufs.modelGz)])
      .then(function (raw) {
        asrKillWorker();
        asrState.workerUrl = URL.createObjectURL(
          new Blob([ASR_WORKER_SRC], { type: "text/javascript" }));
        asrState.worker = new Worker(asrState.workerUrl);
        asrState.worker.addEventListener("message", asrOnWorkerMessage);
        asrState.worker.addEventListener("error", function () {
          asrOnWorkerMessage({ data: { type: "error", text: "識別引擎啟動唔到" } });
        });
        var ready = asrWorkerWait("ready");
        asrState.worker.postMessage({ type: "init", wasm: wasmBuf, vad: raw[0] },
          [wasmBuf, raw[0]]);
        return ready.then(function () {
          var loaded = asrWorkerWait("loaded");
          asrState.worker.postMessage({ type: "model", buf: raw[1] }, [raw[1]]);
          return loaded;
        });
      });
  }).then(function () {
    if (!asrState.cacheFailed) asrWriteStamp();
    asrState.updateAvailable = false;
    asrState.phase = "ready";
    asrState.aborter = null;
    asrState.cachedCount = 3;
    toast({ type: "success", title: "發音檢查模型載入好",
      detail: asrState.cacheFailed
        ? "儲存空間唔夠存模型，今次用到，閂頁之後要再下載。"
        : "之後錄音會自動檢查，唔使再下載。" });
    asrRefreshPanel();
  }).catch(function (err) {
    asrKillWorker();
    asrState.aborter = null;
    if (err && err.name === "AbortError") {
      asrState.phase = "idle";
      toast({ type: "info", title: "已取消下載",
        detail: "已下載好嘅部分會保留，下次唔使由頭嚟。" });
      asrRefreshCacheState();
    } else {
      asrState.phase = "error";
      asrState.error = (err && err.message) || "下載唔到，請檢查網絡再試。";
      logError(err);
    }
    asrRefreshPanel();
  });
}
function asrCancelDownload() {
  if (asrState.aborter) asrState.aborter.abort();
}
function asrDeleteModel() {
  asrAbortSession();
  asrKillWorker();
  var finish = function (ok) {
    if (!ok) {
      toast({ type: "warning", title: "模型未清到",
        detail: "清除唔成功，模型仲喺部機，可以再試一次。" });
      asrRefreshPanel();
      return false;
    }
    asrState.phase = "idle";
    asrState.cachedCount = 0;
    asrState.confirmDelete = false;
    asrState.confirmUpdateClear = false;
    asrState.updateAvailable = false;
    asrState.error = "";
    toast({ type: "error", title: "發音檢查模型已刪除",
      detail: "學習進度、收藏同離線內容冇郁；要用再下載一次。" });
    if (typeof shadowClearAsr === "function") shadowClearAsr();
    asrRefreshPanel();
    return true;
  };
  if (typeof caches !== "undefined" && caches.delete) {
    return caches.delete(ASR_CACHE_NAME).then(function () { return finish(true); },
      function () { return finish(false); });
  }
  return Promise.resolve(finish(true));
}
/* 開站 update check：online＋HTTPS＋已完整下載先向本站攞
   manifest；離線／明文／未下載零請求、零提示。唔聯絡第三方。 */
function asrCheckForUpdate() {
  if (asrState.updateChecked) return Promise.resolve(false);
  asrState.updateChecked = true;
  var env = {
    protocol: typeof location !== "undefined" ? location.protocol : "",
    online: typeof navigator !== "undefined" && navigator.onLine !== false,
    hasFullCache: false, manifestValid: false,
    stampId: null, manifestId: asrManifestId(ASR_FILES)
  };
  if (asrUpdateDecision(env) === "skip-insecure" ||
      asrUpdateDecision(env) === "skip-offline") return Promise.resolve(false);
  if (typeof caches === "undefined" || !caches.open) return Promise.resolve(false);
  return asrCachedIds().then(function (ids) {
    env.hasFullCache = asrHasFullCache(ids);
    if (!env.hasFullCache) return false;
    var aborter = typeof AbortController === "function" ? new AbortController() : null;
    var timer = aborter ? setTimeout(function () { aborter.abort(); },
      ASR_CHECK_TIMEOUT_MS) : null;
    return fetch(ASR_MANIFEST_URL, { credentials: "omit",
      referrerPolicy: "no-referrer", cache: "no-store",
      signal: aborter ? aborter.signal : undefined }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) return false;
      if (r.url && location.origin && r.url.indexOf(location.origin + "/") !== 0) return false;
      return r.text().then(function (t) {
        if (t.length > ASR_MANIFEST_MAX_BYTES) return false;
        var manifest = null;
        try { manifest = JSON.parse(t); } catch (e) { return false; }
        env.manifestValid = asrValidateManifest(manifest);
        if (!env.manifestValid) return false;
        return asrReadStamp().then(function (stampId) {
          env.stampId = stampId;
          var decision = asrUpdateDecision(env);
          if (decision === "current") return false;
          if (decision === "update") { asrShowUpdatePrompt(); return true; }
          if (decision === "verify-legacy") {
            /* 舊用戶冇 stamp：本地 hash 驗一次，對得上補 stamp 唔彈 */
            return asrCacheOpen().then(function (cache) {
              return Promise.all(ASR_FILES.filter(function (f) {
                return ids.indexOf(f.id) >= 0;
              }).map(function (f) {
                return asrCacheMatch(cache, ASR_BASE + f.path).then(function (resp) {
                  return resp ? resp.arrayBuffer() : null;
                }).then(function (buf) { return asrVerifyBytes(f, buf); });
              }));
            }).then(function (oks) {
              if (oks.every(Boolean)) { asrWriteStamp(); return false; }
              asrShowUpdatePrompt(); return true;
            });
          }
          return false;
        });
      });
    }).catch(function () { if (timer) clearTimeout(timer); return false; });
  }).catch(function () { return false; });
}
function asrShowUpdatePrompt() {
  asrState.updateAvailable = true;
  asrRefreshPanel();
  var route = typeof parseHash === "function" ? parseHash() : null;
  if (route && route.head === "practice" && route.tail === "shadow") return;
  if (typeof document === "undefined" || document.getElementById("asrUpdate") ||
      document.getElementById("swUpdate")) return;
  if (typeof shadowState !== "undefined" && shadowState &&
      (shadowState.phase === "recording" || shadowState.asrChecking)) return;
  var bar = document.createElement("div");
  bar.id = "asrUpdate";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-labelledby", "asrUpdateTitle");
  var grow = document.createElement("span");
  grow.className = "grow";
  var title = document.createElement("b");
  title.id = "asrUpdateTitle";
  title.textContent = "發音檢查模型有更新";
  grow.appendChild(title);
  grow.appendChild(document.createElement("br"));
  grow.appendChild(document.createTextNode(
    "清除舊版後要重新下載約 " + asrFormatMB(asrDownloadBytes()) +
    "，唔更新 A/B 跟讀照得。"));
  bar.appendChild(grow);
  var later = document.createElement("button");
  later.type = "button"; later.className = "btn ghost";
  later.id = "asrUpdateLater"; later.textContent = "稍後";
  bar.appendChild(later);
  var view = document.createElement("button");
  view.type = "button"; view.className = "btn";
  view.id = "asrUpdateView"; view.textContent = "查看更新";
  bar.appendChild(view);
  document.body.appendChild(bar);
  requestAnimationFrame(function () { bar.classList.add("show"); });
  var close = function () {
    bar.classList.remove("show");
    setTimeout(function () { bar.remove(); }, ASR_PROMPT_REMOVE_MS);
  };
  var laterBtn = document.getElementById("asrUpdateLater");
  var viewBtn = document.getElementById("asrUpdateView");
  if (laterBtn) laterBtn.addEventListener("click", close);
  if (viewBtn) viewBtn.addEventListener("click", function () {
    close();
    location.hash = "#/practice/shadow";
  });
}
function asrRefreshCacheState() {
  var cap = asrCapabilityNow();
  if (!cap.ok) {
    asrState.phase = "unsupported"; asrState.reason = cap.reason;
    asrState.checked = true; asrRefreshPanel(); return;
  }
  asrCachedIds().then(function (ids) {
    asrState.cachedCount = ids.length;
    asrState.checked = true;
    if (asrState.phase === "unknown" || asrState.phase === "idle") {
      var hasModel = ids.indexOf("model") >= 0 && ids.indexOf("vad") >= 0 &&
        (ids.indexOf("wasmRelaxed") >= 0 || ids.indexOf("wasm") >= 0);
      asrState.phase = hasModel ? "cached" : "idle";
    }
    asrRefreshPanel();
  }).catch(function () {
    asrState.checked = true;
    if (asrState.phase === "unknown") asrState.phase = "idle";
    asrRefreshPanel();
  });
}
function asrReady() { return asrState.phase === "ready" && !!asrState.worker; }
function asrRefreshPanel() {
  if (typeof shadowState !== "undefined" && shadowState &&
      typeof renderShadowSection === "function" &&
      parseHash().head === "practice" && parseHash().tail === "shadow") {
    renderShadowSection(shadowState);
  }
}

/* ---------- 識別 session（shadow 錄音嗰陣開） ---------- */
/* 開 session：接 shadow 開好嘅咪去 worklet＋Worker；
   失敗返 false，shadow 照行 A/B 錄音。 */
function asrStartSession(stream) {
  if (!asrReady() || asrRec) return Promise.resolve(false);
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx;
  try { ctx = new AC(); } catch (e) { return Promise.resolve(false); }
  var rec = { ctx: ctx, node: null, src: null, words: [], open: [],
    peak: 0, error: "", stopResolve: null, meterEl: null };
  var url = URL.createObjectURL(new Blob([ASR_WORKLET_SRC], { type: "text/javascript" }));
  return ctx.audioWorklet.addModule(url).then(function () {
    URL.revokeObjectURL(url);
    rec.src = ctx.createMediaStreamSource(stream);
    rec.node = new AudioWorkletNode(ctx, "asr-resample");
    rec.node.port.onmessage = function (ev) {
      var x = ev.data;
      for (var i = 0; i < x.length; i++) {
        var v = Math.abs(x[i]); if (v > rec.peak) rec.peak = v;
      }
      if (!rec.meterEl) rec.meterEl = document.getElementById("asrMeterFill");
      if (rec.meterEl) {
        rec.meterEl.style.transform =
          "scaleX(" + Math.min(1, rec.peak * 1.4) + ")";
      }
      if (asrState.worker && asrRec === rec) {
        asrState.worker.postMessage({ type: "audio", x: x }, [x.buffer]);
      }
    };
    rec.src.connect(rec.node);
    asrRec = rec;
    asrState.worker.postMessage({ type: "start", lang: "th" });
    if (ctx.state === "suspended") return ctx.resume();
    return null;
  }).then(function () { return true; }).catch(function (err) {
    URL.revokeObjectURL(url);
    logError(err);
    if (asrRec === rec) asrRec = null;
    try { ctx.close(); } catch (e) {}
    return false;
  });
}
function asrCloseSessionAudio(rec) {
  if (rec.node) { try { rec.node.disconnect(); } catch (e) {} rec.node = null; }
  if (rec.src) { try { rec.src.disconnect(); } catch (e) {} rec.src = null; }
  if (rec.ctx) { try { rec.ctx.close(); } catch (e) {} rec.ctx = null; }
}
/* 停 session 攞識別文字；逾時殺 Worker（Cache 仲喺度可再載入）。 */
function asrStopSession() {
  var rec = asrRec;
  if (!rec) return Promise.resolve(null);
  asrCloseSessionAudio(rec);
  if (!asrState.worker) { asrRec = null; return Promise.resolve(null); }
  return new Promise(function (resolve) {
    var timer = setTimeout(function () {
      rec.stopResolve = null;
      asrKillWorker();
      asrState.phase = "cached";
      asrState.error = "識別等太耐，已停止；模型仲喺部機，重新載入就得。";
      resolve(null);
    }, ASR_STOP_TIMEOUT_MS);
    rec.stopResolve = function () {
      clearTimeout(timer);
      rec.stopResolve = null;
      var out = { transcript: asrTranscriptText(), peak: rec.peak, error: rec.error };
      if (asrRec === rec) asrRec = null;
      resolve(out);
    };
    asrState.worker.postMessage({ type: "stop" });
  });
}
/* 換句／離頁／切換男女聲：即刻棄 session，錄音同識別文字唔留低 */
function asrAbortSession() {
  var rec = asrRec;
  if (!rec) return;
  asrRec = null;
  asrCloseSessionAudio(rec);
  if (rec.stopResolve) { var r = rec.stopResolve; rec.stopResolve = null; r(); }
  if (asrState.worker) {
    try { asrState.worker.postMessage({ type: "abort" }); } catch (e) {}
  }
}

/* ---------- 模型面板 HTML ---------- */
function asrLicenseHtml() {
  return '<p class="dim small" style="margin:8px 0 0">引擎同模型：' +
    '<a href="https://github.com/dkaraush/tinyasr" target="_blank" rel="noopener noreferrer">TinyASR</a>（Apache License 2.0）；' +
    '語音偵測：<a href="https://github.com/snakers4/silero-vad" target="_blank" rel="noopener noreferrer">Silero VAD</a>（MIT）；' +
    '訓練資料：<a href="https://huggingface.co/datasets/espnet/yodas3" target="_blank" rel="noopener noreferrer">YODAS</a>（CC BY 3.0）。</p>';
}
function asrDeleteButtonsHtml() {
  if (asrState.confirmDelete) {
    return '<div class="spkrow"><span class="small" style="font-weight:700">真係刪除模型？之後要用要重新下載約 ' +
      asrFormatMB(asrDownloadBytes()) + '。</span>' +
      '<button class="spk plain ex-reset ex-reset-cancel" data-asr-delete-cancel aria-label="取消刪除模型">取消</button>' +
      '<button class="spk plain ex-reset armed" data-asr-delete-confirm aria-label="確認刪除模型">確認刪除</button></div>';
  }
  return '<div class="spkrow"><button class="spk plain" data-asr-delete>刪除已下載模型</button></div>';
}
function asrUpdateBannerHtml() {
  if (!asrState.updateAvailable) return "";
  if (asrState.phase === "downloading" || asrState.phase === "loading") return "";
  if (asrState.confirmUpdateClear) {
    return '<div class="backup-confirm show" role="alertdialog" ' +
      'aria-labelledby="asrUpdateConfirmTitle">' +
      '<h3 id="asrUpdateConfirmTitle">真係清除舊模型？</h3>' +
      '<p>清除之後唔會自動下載；要用發音檢查，要重新下載約 ' +
      asrFormatMB(asrDownloadBytes()) + '（建議 Wi-Fi，下載來源 ' +
      'dkaraush.github.io，對方會見到你嘅 IP；錄音唔會上傳）。' +
      '學習進度同收藏唔受影響。</p>' +
      '<div class="spkrow">' +
      '<button class="spk plain" data-asr-update-cancel>取消</button>' +
      '<button class="spk plain ex-reset armed" data-asr-update-confirm>確認清除</button>' +
      '</div></div>';
  }
  return '<div class="backup-confirm show" role="status">' +
    '<h3>發音檢查模型有更新</h3>' +
    '<p>你部機係舊版。清除舊版之後要重新下載約 ' +
    asrFormatMB(asrDownloadBytes()) + '；唔更新住，舊版照用得，' +
    'A/B 跟讀同學習進度唔受影響。</p>' +
    '<div class="spkrow"><button class="spk plain" data-asr-update-clear>清除舊模型</button></div></div>';
}
function asrPanelHtml() {
  if (!asrState.checked && asrState.phase === "unknown") {
    /* 入頁先查一次 Cache 有冇模型（唔下載、唔開咪） */
    setTimeout(asrRefreshCacheState, 0);
    return '<div class="card flat asr-panel"><p class="note" style="margin:0">檢查緊發音檢查模型…</p></div>';
  }
  var head = '<div class="xs dim" style="font-weight:700">發音檢查（可選）</div>';
  var body = "";
  if (asrState.phase === "unsupported") {
    body = '<p class="note" role="status">' + esc(asrReasonText(asrState.reason)) +
      "照可以聽原句、錄自己把聲 A/B 對比跟讀。</p>";
  } else if (asrState.phase === "downloading" || asrState.phase === "loading") {
    var p = asrState.progress;
    body = '<p class="note" id="asrProgText" role="status">' +
      esc(p.label || "下載") + "…" + asrFormatMB(p.done) +
      (p.total ? " / " + asrFormatMB(p.total) : "") + "</p>" +
      '<div class="asr-progress" role="progressbar" aria-label="模型下載進度">' +
      '<span id="asrProgFill" style="transform:scaleX(' +
      (p.total ? Math.min(1, p.done / p.total) : 0) + ')"></span></div>' +
      (asrState.phase === "downloading"
        ? '<div class="spkrow"><button class="spk plain" data-asr-cancel>取消下載</button></div>'
        : "");
  } else if (asrState.phase === "ready") {
    body = '<p class="note" role="status" style="color:var(--accent);font-weight:700">' +
      "✓ 發音檢查已載入，錄音嗰陣會自動檢查你讀得明唔明。</p>" +
      '<p class="note">結果只係參考，唔計分、唔入錯題本；錄音唔上傳，識別喺呢部機做。</p>' +
      asrDeleteButtonsHtml();
  } else if (asrState.phase === "cached") {
    body = '<p class="note">模型已經下載喺呢部機，載入唔使用數據。錄音唔上傳，識別喺呢部機做。</p>' +
      (asrState.updateAvailable ? "" :
        '<div class="spkrow"><button class="spk speak" data-asr-download>載入發音檢查模型</button></div>') +
      asrDeleteButtonsHtml();
  } else {
    if (asrState.phase === "error" && asrState.error) {
      body += '<p class="note" role="alert" style="color:var(--danger)">' +
        esc(asrState.error) + "</p>";
    }
    body += '<p class="note">下載泰文語音識別模型之後，錄音嗰陣會即場話你知讀得明唔明、邊啲詞未讀到。' +
      "撳掣先會由第三方網站 dkaraush.github.io 下載約 " + asrFormatMB(asrDownloadBytes()) +
      "（泰文模型＋識別引擎），建議用 Wi-Fi；嗰邊會見到你嘅 IP 同下載時間。" +
      "下載完存喺呢部機，下次唔使再下載，隨時可以刪除。" +
      "<b>你嘅錄音唔會上傳</b>，識別全部喺呢部機做；唔下載照可以 A/B 跟讀。</p>" +
      '<div class="spkrow"><button class="spk speak" data-asr-download>' +
      (asrState.cachedCount ? "繼續下載發音檢查模型" : "下載發音檢查模型（約 " +
        asrFormatMB(asrDownloadBytes()) + "）") + "</button></div>" +
      (asrState.cachedCount ? asrDeleteButtonsHtml() : "");
  }
  return '<div class="card flat asr-panel">' + head + asrUpdateBannerHtml() +
    body + asrLicenseHtml() + "</div>";
}
function asrBusyGuard() {
  if (typeof shadowState !== "undefined" && shadowState &&
      (shadowState.phase === "recording" || shadowState.asrChecking)) {
    toast({ type: "warning", title: "錄緊音",
      detail: "請先停止錄音，等識別完先處理模型。" });
    return true;
  }
  return false;
}
function asrClick(ev) {
  if (!ev.target.closest) return;
  var route = parseHash();
  if (route.head !== "practice" || route.tail !== "shadow") return;
  if (ev.target.closest("[data-asr-update-cancel]")) {
    asrState.confirmUpdateClear = false;
    toast({ type: "info", title: "已取消清除", detail: "發音檢查模型冇郁。" });
    asrRefreshPanel();
  } else if (ev.target.closest("[data-asr-update-clear]")) {
    if (asrBusyGuard()) return;
    asrState.confirmUpdateClear = true;
    asrRefreshPanel();
    if (!ev.detail) {
      var uc = document.querySelector("[data-asr-update-cancel]");
      if (uc) uc.focus();
    }
  } else if (ev.target.closest("[data-asr-update-confirm]")) {
    if (!asrBusyGuard()) asrDeleteModel();
  } else if (ev.target.closest("[data-asr-download]")) {
    /* cached 撳「載入」只准用 Cache，唔准靜靜用數據下載 */
    if (!asrBusyGuard()) asrDownloadAndLoad(asrState.phase !== "cached");
  } else if (ev.target.closest("[data-asr-cancel]")) {
    asrCancelDownload();
  } else if (ev.target.closest("[data-asr-delete-cancel]")) {
    asrState.confirmDelete = false;
    toast({ type: "info", title: "已取消刪除", detail: "發音檢查模型冇郁。" });
    asrRefreshPanel();
    if (!ev.detail) {
      var db = document.querySelector("[data-asr-delete]");
      if (db) db.focus();
    }
  } else if (ev.target.closest("[data-asr-delete]")) {
    if (asrBusyGuard()) return;
    asrState.confirmDelete = true;
    asrRefreshPanel();
    if (!ev.detail) {
      var cb = document.querySelector("[data-asr-delete-cancel]");
      if (cb) cb.focus();
    }
  } else if (ev.target.closest("[data-asr-delete-confirm]")) {
    if (!asrBusyGuard()) asrDeleteModel();
  }
}
viewEl().addEventListener("click", asrClick);

/* 維護／自動測試用細介面（純函數，唔好改名） */
window.ThaiASR = {
  files: ASR_FILES, cacheName: ASR_CACHE_NAME, bands: ASR_BANDS,
  downloadBytes: asrDownloadBytes, formatMB: asrFormatMB,
  capability: asrCapability, normalizeThai: asrNormalizeThai,
  similarity: asrSimilarity, bandOf: asrBandOf,
  alignTarget: asrAlignTarget, wordChips: asrWordChips,
  verifyBytes: asrVerifyBytes, ready: asrReady,
  manifestId: asrManifestId, validateManifest: asrValidateManifest,
  updateDecision: asrUpdateDecision, checkForUpdate: asrCheckForUpdate
};
