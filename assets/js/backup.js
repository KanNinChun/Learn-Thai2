/* ================================================================
   assets/js/backup.js — 進度備份核心（格式、驗證、建立備份）。
     data.js 之後載入；格式 version 1 同搬檔前一模一樣，
     window.ThaiProgressBackup 介面名唔改。畫面喺 backup-page.js。
   ================================================================ */
"use strict";

/* ================================================================
   進度備份／還原（搬網址、換手機用）
   備份檔格式（version 1）：
     { app:"thai-learning", type:"progress-backup", version:1,
       exportedAt:"ISO 時間", progress:{ thai-progress-v1 內容 },
       prefs:{ thai-prefs-v1 內容 } }
   匯出讀 Store.snapshot()（即現時進度同設定）；匯入先完整驗證，
   驗證唔過就報錯，唔會寫入任何嘢。驗證過都要用戶喺確認框撳確認，
   先經 Store.importBackup() 合併還原（唔刪現有記錄），再 reload。
   舊版進度（progress.v 1／2）照收：v1 序號 key、v2 hash key
   合併入嚟之後，reload 嗰陣 migrateProgress 會轉返做 v3 穩定 ID。
   ================================================================ */
var BACKUP_APP = "thai-learning";
var BACKUP_TYPE = "progress-backup";
var BACKUP_VERSION = 1;
var BACKUP_MAX_CHARS = 2 * 1024 * 1024;
var BACKUP_MAX_ENTRIES = 20000;
var BACKUP_MAX_KEY_LEN = 80;   /* 備份 key 長度上限 */
var BACKUP_MAX_COUNT = 100000; /* 備份計數欄位上限 */
var BACKUP_MAX_TOTAL = 1000000; /* 備份累計欄位上限 */
function isPlainObject(x) {
  return !!x && typeof x === "object" && Object.prototype.toString.call(x) === "[object Object]";
}
function backupFail(message) {
  var e = new Error(message);
  e.isBackupError = true;
  throw e;
}
function createProgressBackup(now) {
  var snap = Store.snapshot();
  return {
    app: BACKUP_APP,
    type: BACKUP_TYPE,
    version: BACKUP_VERSION,
    exportedAt: (now || new Date()).toISOString(),
    progress: snap.progress,
    prefs: snap.prefs
  };
}
function progressBackupFileName(now) {
  var d = now || new Date();
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  return "thai-progress-backup-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ".json";
}
function validateBackupMap(value, kind, label, counter) {
  if (value === undefined) return {};
  if (!isPlainObject(value)) backupFail("備份格式唔啱：「" + label + "」應該係一個記錄清單。冇寫入任何進度。");
  var keyRe = kind === "fx"
    ? FX_KEY_RE
    : (kind === "lp" || kind === "fp")
      ? /^(ph:(p-\d+|[a-z0-9]+)|p:[A-Za-z0-9_-]+:\d+)$/
      : /^(wd:(w-\d+|[a-z0-9]+)|(w|v):[A-Za-z0-9_-]+:\d+)$/;
  var out = {};
  Object.keys(value).forEach(function (k) {
    counter.total += 1;
    if (counter.total > BACKUP_MAX_ENTRIES) backupFail("備份內容太多，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
    if (k.length > BACKUP_MAX_KEY_LEN || !keyRe.test(k) || (value[k] !== 1 && value[k] !== true)) {
      backupFail("備份格式唔啱：「" + label + "」入面有唔識認嘅記錄。冇寫入任何進度。");
    }
    out[k] = 1;
  });
  return out;
}
function validateBackupQuiz(value) {
  var out = { best: 0, total: 0, lastScore: null, lastDate: "", runs: 0 };
  if (value === undefined) return out;
  if (!isPlainObject(value)) backupFail("備份格式唔啱：測驗成績應該係一個記錄。冇寫入任何進度。");
  ["best", "total", "runs"].forEach(function (field) {
    if (value[field] === undefined) return;
    if (typeof value[field] !== "number" || !isFinite(value[field]) ||
        Math.floor(value[field]) !== value[field] || value[field] < 0 || value[field] > BACKUP_MAX_COUNT) {
      backupFail("備份格式唔啱：測驗成績有唔合法數字。冇寫入任何進度。");
    }
    out[field] = value[field];
  });
  if (value.lastScore !== undefined && value.lastScore !== null) {
    if (typeof value.lastScore !== "number" || !isFinite(value.lastScore) ||
        Math.floor(value.lastScore) !== value.lastScore || value.lastScore < 0 || value.lastScore > BACKUP_MAX_COUNT) {
      backupFail("備份格式唔啱：測驗成績有唔合法數字。冇寫入任何進度。");
    }
    out.lastScore = value.lastScore;
  }
  if (value.lastDate !== undefined) {
    if (typeof value.lastDate !== "string" || value.lastDate.length > 20 ||
        (value.lastDate !== "" && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(value.lastDate))) {
      backupFail("備份格式唔啱：測驗日期唔合法。冇寫入任何進度。");
    }
    out.lastDate = value.lastDate;
  }
  return out;
}
/* 造句練習成績（後加欄位）：舊備份冇就當零，照還原。
   seen key 係出處穩定 id（例句加 :example，文法講解例句
   加 :example<序號>），格式唔啱就成份備份唔收，唔寫入。 */
var EXERCISE_SEEN_RE = /^((ph:p-\d+|wd:w-\d+|sa:a-\d+|ex:e-\d+|gp:t-\d+|gf:f-\d+)(:example)?|gs:[a-z0-9]+(-[a-z0-9]+)*:example\d+|gd:\d+-\d+)$/; /* gd 係文法 drill 完成記錄 */
function validateBackupExercise(value, counter) {
  var out = { done: 0, correct: 0, seen: {} };
  if (value === undefined) return out;
  if (!isPlainObject(value)) backupFail("備份格式唔啱：造句練習成績應該係一個記錄。冇寫入任何進度。");
  ["done", "correct"].forEach(function (field) {
    if (value[field] === undefined) return;
    if (typeof value[field] !== "number" || !isFinite(value[field]) ||
        Math.floor(value[field]) !== value[field] || value[field] < 0 || value[field] > BACKUP_MAX_TOTAL) {
      backupFail("備份格式唔啱：造句練習成績有唔合法數字。冇寫入任何進度。");
    }
    out[field] = value[field];
  });
  if (out.correct > out.done) out.done = out.correct;
  if (value.seen !== undefined) {
    if (!isPlainObject(value.seen)) backupFail("備份格式唔啱：造句練習記錄應該係一個清單。冇寫入任何進度。");
    Object.keys(value.seen).forEach(function (k) {
      counter.total += 1;
      if (counter.total > BACKUP_MAX_ENTRIES) backupFail("備份內容太多，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
      if (k.length > BACKUP_MAX_KEY_LEN || !EXERCISE_SEEN_RE.test(k) || (value.seen[k] !== 1 && value.seen[k] !== true)) {
        backupFail("備份格式唔啱：造句練習記錄入面有唔識認嘅題目。冇寫入任何進度。");
      }
      out.seen[k] = 1;
    });
  }
  return out;
}
/* 學習遊戲成績（後加欄位 gm）：舊備份冇就當零，照還原。
   seen／wrong key 係詞語穩定 id（wd:w-####）或者功能詞
   id（gf:f-####），格式唔啱就成份備份唔收，唔寫入。 */
var GAME_KEY_RE = /^(wd:w-\d+|gf:f-\d+)$/;
var SCENARIO_KEY_RE = /^sa:a-\d+$/;
/* 填空功能詞 key 係出處句子穩定 id（同造句 seen 同一套）；
   數字價錢係生成題，key 係 pr:<金額>（金額本身就係身份，
   唔靠位置／文字，內容點改都對得返，見 practice-fill-price.js）。 */
var PRICE_KEY_RE = /^pr:\d{1,7}$/;
/* 點餐模擬 key 係菜式／飲品詞 id（wd:）或者辣度甜度冰度句 id（ph:）；
   跟讀錄音 key 係句子 id（ph:），同一條 regex 收晒。錄音本身唔入備份。 */
var ORDER_KEY_RE = /^(wd:w-\d+|ph:p-\d+)$/;
/* 每日小挑戰混合題型，key 跟返出處嗰套：詞 wd:／功能詞
   gf:／價錢 pr:／填空同造句出處句（EXERCISE_SEEN_RE）／
   情景答案 sa:。 */
var DAILY_KEY_RE = /^(wd:w-\d+|gf:f-\d+|sa:a-\d+|pr:\d{1,7}|(ph:p-\d+|wd:w-\d+|sa:a-\d+|ex:e-\d+|gp:t-\d+|gf:f-\d+)(:example)?|gs:[a-z0-9]+(-[a-z0-9]+)*:example\d+)$/;
function validateBackupGames(value, counter) {
  var out = {};
  GAME_IDS.forEach(function (id) { out[id] = { done: 0, correct: 0, seen: {}, wrong: {} }; });
  out.daily.days = {}; out.daily.streak = 0; out.daily.best = 0; out.daily.last = "";
  out.daily.today = { date: "", answered: {}, correct: 0, weak: null };
  if (value === undefined) return out;
  if (!isPlainObject(value)) backupFail("備份格式唔啱：學習遊戲成績應該係一個記錄。冇寫入任何進度。");
  Object.keys(value).forEach(function (id) {
    /* 查自有 key：__proto__/constructor/toString 呢啲 prototype
       key 唔可以扮已知遊戲，唔係寫入嗰陣會污染 Object.prototype。 */
    if (!Object.prototype.hasOwnProperty.call(out, id)) backupFail("備份格式唔啱：學習遊戲成績入面有唔識認嘅遊戲。冇寫入任何進度。");
    var g = value[id];
    if (!isPlainObject(g)) backupFail("備份格式唔啱：學習遊戲成績應該係一個記錄。冇寫入任何進度。");
    ["done", "correct"].forEach(function (field) {
      if (g[field] === undefined) return;
      if (typeof g[field] !== "number" || !isFinite(g[field]) ||
          Math.floor(g[field]) !== g[field] || g[field] < 0 || g[field] > BACKUP_MAX_TOTAL) {
        backupFail("備份格式唔啱：學習遊戲成績有唔合法數字。冇寫入任何進度。");
      }
      out[id][field] = g[field];
    });
    if (out[id].correct > out[id].done) out[id].done = out[id].correct;
    ["seen", "wrong"].forEach(function (field) {
      if (g[field] === undefined) return;
      if (!isPlainObject(g[field])) backupFail("備份格式唔啱：學習遊戲記錄應該係一個清單。冇寫入任何進度。");
      Object.keys(g[field]).forEach(function (k) {
        counter.total += 1;
        if (counter.total > BACKUP_MAX_ENTRIES) backupFail("備份內容太多，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
        if (k.length > BACKUP_MAX_KEY_LEN || !(id === "scenario" ? SCENARIO_KEY_RE : id === "fill" ? EXERCISE_SEEN_RE : id === "price" ? PRICE_KEY_RE : id === "order" || id === "shadow" ? ORDER_KEY_RE : id === "daily" ? DAILY_KEY_RE : GAME_KEY_RE).test(k) || (g[field][k] !== 1 && g[field][k] !== true)) {
          backupFail("備份格式唔啱：學習遊戲記錄入面有唔識認嘅詞。冇寫入任何進度。");
        }
        out[id][field][k] = 1;
      });
    });
    if (id === "daily") {
      /* 每日小挑戰後加欄：舊備份冇就當零；有就要合法，
         唔合法成份備份唔收（同其他遊戲同一標準）。 */
      if (g.days !== undefined) {
        if (!isPlainObject(g.days)) backupFail("備份格式唔啱：每日小挑戰完成日子應該係一個清單。冇寫入任何進度。");
        Object.keys(g.days).forEach(function (d) {
          counter.total += 1;
          if (counter.total > BACKUP_MAX_ENTRIES) backupFail("備份內容太多，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || (g.days[d] !== 1 && g.days[d] !== true)) {
            backupFail("備份格式唔啱：每日小挑戰完成日子有唔合法日期。冇寫入任何進度。");
          }
          out.daily.days[d] = 1;
        });
      }
      ["streak", "best"].forEach(function (field) {
        if (g[field] === undefined) return;
        if (typeof g[field] !== "number" || Math.floor(g[field]) !== g[field] || g[field] < 0 || g[field] > BACKUP_MAX_COUNT) {
          backupFail("備份格式唔啱：每日小挑戰連續日數唔合法。冇寫入任何進度。");
        }
        out.daily[field] = g[field];
      });
      if (out.daily.best < out.daily.streak) out.daily.best = out.daily.streak;
      if (g.last !== undefined) {
        if (typeof g.last !== "string" || (g.last !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(g.last))) {
          backupFail("備份格式唔啱：每日小挑戰最近完成日唔合法。冇寫入任何進度。");
        }
        out.daily.last = g.last;
      }
      if (g.today !== undefined) {
        if (!isPlainObject(g.today) || typeof g.today.date !== "string" ||
            (g.today.date !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(g.today.date)) ||
            (g.today.answered !== undefined && !isPlainObject(g.today.answered))) {
          backupFail("備份格式唔啱：每日小挑戰今日進度唔合法。冇寫入任何進度。");
        }
        out.daily.today.date = g.today.date;
        Object.keys(g.today.answered || {}).forEach(function (k) {
          var idx = Math.floor(+k);
          if (idx < 0 || idx >= GAME_ROUND_SIZE || String(idx) !== k ||
              (g.today.answered[k] !== 0 && g.today.answered[k] !== 1 &&
               g.today.answered[k] !== true && g.today.answered[k] !== false)) {
            backupFail("備份格式唔啱：每日小挑戰今日進度有唔合法題號。冇寫入任何進度。");
          }
          out.daily.today.answered[k] = g.today.answered[k] ? 1 : 0;
        });
        out.daily.today.correct = Object.keys(out.daily.today.answered).filter(function (k) {
          return out.daily.today.answered[k];
        }).length;
        /* 弱項快照（2026-12-29 後加）：舊備份冇就當未鎖定；
           有就要合法（分類名＋站內路由＋錯次數），唔合法
           成份備份唔收，同其他欄同一標準。 */
        if (g.today.weak !== undefined && g.today.weak !== null) {
          if (!isPlainObject(g.today.weak) || !Array.isArray(g.today.weak.cats) ||
              g.today.weak.cats.length > 5) {
            backupFail("備份格式唔啱：每日小挑戰弱項快照唔合法。冇寫入任何進度。");
          }
          out.daily.today.weak = { cats: g.today.weak.cats.map(function (c) {
            if (!Array.isArray(c) || c.length !== 4 ||
                typeof c[0] !== "string" || !c[0] || c[0].length > 60 ||
                typeof c[1] !== "string" || c[1].indexOf("#/") !== 0 ||
                c[1].length > BACKUP_MAX_KEY_LEN ||
                typeof c[2] !== "number" || Math.floor(c[2]) !== c[2] ||
                c[2] < 1 || c[2] > BACKUP_MAX_COUNT ||
                typeof c[3] !== "number" || Math.floor(c[3]) !== c[3] ||
                c[3] < 1 || c[3] > BACKUP_MAX_COUNT) {
              backupFail("備份格式唔啱：每日小挑戰弱項快照唔合法。冇寫入任何進度。");
            }
            return [c[0], c[1], c[2], c[3]];
          }) };
        }
      }
    }
  });
  return out;
}
/* 錯題本（後加欄位 mb）：舊備份冇就當冇（還原嗰陣用 gm
   wrong 種子，見 store.js），照還原。key 係內容穩定 id
   （詞 wd:／功能詞 gf:／句子 ph:／情景答案 sa:／精選題
   ex:／句型 gp:／測驗 qz:，例句加 :example，文法講解例句
   gs:<slug>:example<序號>），格式唔啱成份備份唔收。 */
var MISTAKE_KEY_RE = /^((wd:w-\d+|gf:f-\d+|ph:p-\d+|sa:a-\d+|ex:e-\d+|gp:t-\d+)(:example)?|qz:[a-z0-9]+(-[a-z0-9]+)*|gs:[a-z0-9]+(-[a-z0-9]+)*:example\d+|pr:\d{1,7})$/;
function validateBackupMistakes(value, counter) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) backupFail("備份格式唔啱：錯題本應該係一個清單。冇寫入任何進度。");
  var out = {};
  Object.keys(value).forEach(function (k) {
    counter.total += 1;
    if (counter.total > BACKUP_MAX_ENTRIES) backupFail("備份內容太多，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
    if (k.length > BACKUP_MAX_KEY_LEN || !MISTAKE_KEY_RE.test(k)) {
      backupFail("備份格式唔啱：錯題本入面有唔識認嘅題目。冇寫入任何進度。");
    }
    var e = value[k];
    if (!isPlainObject(e)) backupFail("備份格式唔啱：錯題記錄應該係一個記錄。冇寫入任何進度。");
    var entry = { stage: 0, due: "", grad: 0, wrong: 0, right: 0, src: {}, last: "" };
    if (e.stage !== undefined) {
      if (typeof e.stage !== "number" || Math.floor(e.stage) !== e.stage || e.stage < 0 || e.stage > 3) {
        backupFail("備份格式唔啱：錯題排程唔合法。冇寫入任何進度。");
      }
      entry.stage = e.stage;
    }
    ["due", "last"].forEach(function (field) {
      if (e[field] === undefined) return;
      if (typeof e[field] !== "string" || (e[field] !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(e[field]))) {
        backupFail("備份格式唔啱：錯題日期唔合法。冇寫入任何進度。");
      }
      entry[field] = e[field];
    });
    if (e.grad !== undefined) {
      if (e.grad !== 0 && e.grad !== 1 && e.grad !== true && e.grad !== false) {
        backupFail("備份格式唔啱：錯題畢業標記唔合法。冇寫入任何進度。");
      }
      entry.grad = e.grad ? 1 : 0;
    }
    ["wrong", "right"].forEach(function (field) {
      if (e[field] === undefined) return;
      if (typeof e[field] !== "number" || Math.floor(e[field]) !== e[field] || e[field] < 0 || e[field] > BACKUP_MAX_TOTAL) {
        backupFail("備份格式唔啱：錯題次數唔合法。冇寫入任何進度。");
      }
      entry[field] = e[field];
    });
    if (e.src !== undefined) {
      if (!isPlainObject(e.src)) backupFail("備份格式唔啱：錯題出處應該係一個清單。冇寫入任何進度。");
      Object.keys(e.src).forEach(function (s) {
        if (MB_SOURCES.indexOf(s) < 0 || (e.src[s] !== 1 && e.src[s] !== true)) {
          backupFail("備份格式唔啱：錯題出處有唔識認嘅練習。冇寫入任何進度。");
        }
        entry.src[s] = 1;
      });
    }
    out[k] = entry;
  });
  return out;
}
/* 詞彙溫習（後加欄位 srs）：舊備份冇就係 undefined，還原
   嗰陣保留現時嗰份，唔刪。key 淨係詞 wd:／功能詞 gf:，
   排程欄位同錯題本同一標準嚴查，格式唔啱成份備份唔收。 */
var SRS_KEY_RE = /^(wd:w-\d+|gf:f-\d+|gp:t-\d+)$/;
function validateBackupSrs(value, counter) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) backupFail("備份格式唔啱：詞彙溫習應該係一個清單。冇寫入任何進度。");
  var out = {};
  Object.keys(value).forEach(function (k) {
    counter.total += 1;
    if (counter.total > BACKUP_MAX_ENTRIES) backupFail("備份內容太多，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
    if (k.length > BACKUP_MAX_KEY_LEN || !SRS_KEY_RE.test(k)) {
      backupFail("備份格式唔啱：詞彙溫習入面有唔識認嘅詞。冇寫入任何進度。");
    }
    var e = value[k];
    if (!isPlainObject(e)) backupFail("備份格式唔啱：詞彙溫習記錄應該係一個記錄。冇寫入任何進度。");
    var entry = { stage: 0, due: "", grad: 0, wrong: 0, right: 0, last: "", isNew: 0 };
    if (e.stage !== undefined) {
      if (typeof e.stage !== "number" || Math.floor(e.stage) !== e.stage || e.stage < 0 || e.stage > 3) {
        backupFail("備份格式唔啱：詞彙溫習排程唔合法。冇寫入任何進度。");
      }
      entry.stage = e.stage;
    }
    ["due", "last"].forEach(function (field) {
      if (e[field] === undefined) return;
      if (typeof e[field] !== "string" || (e[field] !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(e[field]))) {
        backupFail("備份格式唔啱：詞彙溫習日期唔合法。冇寫入任何進度。");
      }
      entry[field] = e[field];
    });
    ["grad", "isNew"].forEach(function (field) {
      if (e[field] === undefined) return;
      if (e[field] !== 0 && e[field] !== 1 && e[field] !== true && e[field] !== false) {
        backupFail("備份格式唔啱：詞彙溫習標記唔合法。冇寫入任何進度。");
      }
      entry[field] = e[field] ? 1 : 0;
    });
    ["wrong", "right"].forEach(function (field) {
      if (e[field] === undefined) return;
      if (typeof e[field] !== "number" || Math.floor(e[field]) !== e[field] || e[field] < 0 || e[field] > BACKUP_MAX_TOTAL) {
        backupFail("備份格式唔啱：詞彙溫習次數唔合法。冇寫入任何進度。");
      }
      entry[field] = e[field];
    });
    out[k] = entry;
  });
  return out;
}
function validateBackupSrsDay(value) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value) ||
      (value.date !== undefined && value.date !== "" &&
       (typeof value.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.date))) ||
      (value.done !== undefined &&
       (typeof value.done !== "number" || Math.floor(value.done) !== value.done ||
        value.done < 0 || value.done > BACKUP_MAX_COUNT))) {
    backupFail("備份格式唔啱：今日溫習進度唔合法。冇寫入任何進度。");
  }
  return { date: value.date || "", done: value.done || 0 };
}
function validateBackupLast(value) {
  if (value === undefined || value === null) return null;
  if (!isPlainObject(value) || typeof value.hash !== "string" || value.hash.length > 200 ||
      value.hash.indexOf("#/") !== 0 ||
      (value.label !== undefined && (typeof value.label !== "string" || value.label.length > 200))) {
    backupFail("備份格式唔啱：「繼續學習」記錄唔合法。冇寫入任何進度。");
  }
  return { hash: value.hash, label: value.label || "" };
}
function validateProgressBackupObject(raw) {
  if (!isPlainObject(raw)) backupFail("呢份唔係進度備份：內容應該係一個 JSON 物件。冇寫入任何進度。");
  if (raw.app !== BACKUP_APP || raw.type !== BACKUP_TYPE) {
    backupFail("呢份唔係泰文學習網站嘅進度備份，請揀返用「下載備份檔」或者「複製備份碼」整出嚟嗰份。冇寫入任何進度。");
  }
  if (typeof raw.version !== "number" || Math.floor(raw.version) !== raw.version || raw.version < 1) {
    backupFail("備份版本唔合法。冇寫入任何進度。");
  }
  if (raw.version > BACKUP_VERSION) {
    backupFail("呢份備份係較新版本（v" + raw.version + "），呢個網站未識讀。請先更新網站再還原。冇寫入任何進度。");
  }
  var exportedAt = null;
  if (raw.exportedAt !== undefined && raw.exportedAt !== null) {
    if (typeof raw.exportedAt !== "string" || !isFinite(Date.parse(raw.exportedAt))) {
      backupFail("備份格式唔啱：備份時間唔合法。冇寫入任何進度。");
    }
    exportedAt = raw.exportedAt;
  }
  if (!isPlainObject(raw.progress)) backupFail("備份格式唔啱：缺少學習進度內容。冇寫入任何進度。");
  if (!isPlainObject(raw.prefs)) backupFail("備份格式唔啱：缺少設定內容。冇寫入任何進度。");
  var progressVersion = raw.progress.v === undefined ? 1 : raw.progress.v;
  if (typeof progressVersion !== "number" || Math.floor(progressVersion) !== progressVersion || progressVersion < 1) {
    backupFail("備份入面嘅進度版本唔合法。冇寫入任何進度。");
  }
  if (progressVersion > Store.VERSION) {
    backupFail("備份入面嘅進度格式太新（v" + progressVersion + "），呢個網站未識讀。請先更新網站再還原。冇寫入任何進度。");
  }
  var counter = { total: 0 };
  var progress = {
    v: progressVersion,
    lp: validateBackupMap(raw.progress.lp, "lp", "學咗嘅句子", counter),
    lw: validateBackupMap(raw.progress.lw, "lw", "學咗嘅詞語", counter),
    fp: validateBackupMap(raw.progress.fp, "fp", "收藏句子", counter),
    fw: validateBackupMap(raw.progress.fw, "fw", "收藏詞語", counter),
    /* fx 係後加嘅其他收藏：舊備份冇呢個欄位就當空，照還原 */
    fx: validateBackupMap(raw.progress.fx, "fx", "其他收藏", counter),
    last: validateBackupLast(raw.progress.last),
    quiz: validateBackupQuiz(raw.progress.quiz),
    ex: validateBackupExercise(raw.progress.ex, counter),
    gm: validateBackupGames(raw.progress.gm, counter),
    /* mb 後加：舊備份冇就係 undefined，還原嗰陣種子／保留現時 */
    mb: validateBackupMistakes(raw.progress.mb, counter),
    /* srs 後加：舊備份冇就係 undefined，還原保留現時詞彙溫習 */
    srs: validateBackupSrs(raw.progress.srs, counter),
    srsSeeded: raw.progress.srsSeeded ? 1 : 0,
    srsDay: validateBackupSrsDay(raw.progress.srsDay)
  };
  var prefs = {};
  if (raw.prefs.gender !== undefined) {
    if (raw.prefs.gender !== "m" && raw.prefs.gender !== "f") backupFail("備份格式唔啱：男女聲設定唔合法。冇寫入任何進度。");
    prefs.gender = raw.prefs.gender;
  }
  if (raw.prefs.showThai !== undefined) {
    if (typeof raw.prefs.showThai !== "boolean") backupFail("備份格式唔啱：顯示泰文字設定唔合法。冇寫入任何進度。");
    prefs.showThai = raw.prefs.showThai;
  }
  if (raw.prefs.speed !== undefined) {
    if (typeof raw.prefs.speed !== "number" || !isFinite(raw.prefs.speed) || raw.prefs.speed < 0.5 || raw.prefs.speed > 1) {
      backupFail("備份格式唔啱：朗讀語速設定唔合法。冇寫入任何進度。");
    }
    prefs.speed = raw.prefs.speed;
  }
  return {
    app: BACKUP_APP,
    type: BACKUP_TYPE,
    version: BACKUP_VERSION,
    exportedAt: exportedAt,
    progress: progress,
    prefs: prefs,
    summary: {
      learnedPhrases: Object.keys(progress.lp).length,
      learnedWords: Object.keys(progress.lw).length,
      favoritePhrases: Object.keys(progress.fp).length,
      favoriteWords: Object.keys(progress.fw).length,
      favoriteExtra: Object.keys(progress.fx).length,
      quizRuns: progress.quiz.runs,
      quizBest: progress.quiz.best,
      exerciseDone: progress.ex.done,
      exerciseCorrect: progress.ex.correct,
      gameDone: progress.gm.match.done + progress.gm.listen.done + progress.gm.tone.done + progress.gm.dict.done + progress.gm.scenario.done + progress.gm.fill.done + progress.gm.price.done + progress.gm.order.done + progress.gm.daily.done + progress.gm.shadow.done,
      gameCorrect: progress.gm.match.correct + progress.gm.listen.correct + progress.gm.tone.correct + progress.gm.dict.correct + progress.gm.scenario.correct + progress.gm.fill.correct + progress.gm.price.correct + progress.gm.order.correct + progress.gm.daily.correct + progress.gm.shadow.correct,
      mistakeTotal: progress.mb ? Object.keys(progress.mb).length : 0,
      srsTotal: progress.srs ? Object.keys(progress.srs).length : 0
    }
  };
}
function validateProgressBackupText(text) {
  var clean = String(text == null ? "" : text).trim();
  if (!clean) backupFail("未有備份內容：請揀備份檔，或者貼上完整備份碼。冇寫入任何進度。");
  if (clean.length > BACKUP_MAX_CHARS) backupFail("備份內容太大，唔似係呢個網站嘅正常備份。冇寫入任何進度。");
  var raw;
  try { raw = JSON.parse(clean); }
  catch (e) { backupFail("讀唔到呢份備份：內容唔係完整 JSON，可能貼少咗或者檔案損壞。冇寫入任何進度。"); }
  return validateProgressBackupObject(raw);
}
/* 留俾維護／自動測試用嘅細介面；正常使用經「進度備份／還原」頁就得 */
window.ThaiProgressBackup = {
  create: createProgressBackup,
  fileName: progressBackupFileName,
  validateText: validateProgressBackupText,
  validateObject: validateProgressBackupObject
};
