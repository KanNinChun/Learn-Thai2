/* ================================================================
   assets/js/routes.js — 路由表（純數據，唔掂 DOM、唔載資料）。
     toast.js 之後載入；app.js 嘅 DISPATCH 用字串名對返 render／
     loader 函數，ui.js setChrome 讀呢度嘅 title／nav／back。
     parseHash 留喺 ui.js，唔搬。
   每條 route 編碼：
     title    header 標題（setChrome 用）
     nav      底部導覽邊個 tab 著燈（冇就唔著）
     back     返回掣去邊（冇寫就返主頁；主頁本身冇返回掣；
              practice 已知子頁／scenarios 分類／scenario 詳情
              嘅返回邏輯喺 setChrome 讀表判斷）
     loading  入頁先出載入骨架
     load     要載嘅資料 pack 名（app.js LOADERS 對返函數；
              "progress" = ensureProgressReady）
     render   render 函數名（app.js DISPATCH 對返）
     args     傳俾 render 嘅參數編碼："META"／"tail"／"head"／
              "load0"、"load1"（load 結果）／"empty"（空字串）／
              "appendixFlag"（head 係 appendix）／
              "grammarFocus"（tail 係 patterns／function-words 先傳）
     resetSpk 非同步載完 render 前重設朗讀登記（同舊行為逐條對）
     extrasAt load 結果邊個係 extras，要寫入全域 EXTRAS
     progressCatch 練習列表：等進度登記，失敗都照 render
     redirect 舊連結跳去新 hash（優先過同 head 嘅正常 route：
              查表先查 "head/tail" 精確鍵，再查 head）
   未知 head 落 fallback（主頁），唔白屏。
   加新頁：呢度加一條、app.js DISPATCH 加 render 名、
   index.html／sw.js 唔使改（新檔案先要）。
   ================================================================ */
"use strict";

var PRACTICE_TITLES = {
  review: "今日溫習", mistakes: "錯題本", daily: "每日小挑戰",
  match: "認詞配對", listen: "聽音揀意思", tone: "聲調辨音",
  price: "數字價錢", quiz: "詞彙測驗", fill: "填空功能詞",
  exercises: "造句練習", scenario: "情景對話", order: "點餐模擬",
  shadow: "跟讀錄音", dict: "聽寫拼音"
};

var ROUTES = {
  "": { title: "泰文學習", nav: "home", render: "renderHome", args: ["META"] },
  search: { title: "搜尋詞語", render: "renderSearchPage", args: ["META", "tail"] },
  sentences: { title: "句子分類", nav: "sentences", render: "renderSentences", args: ["META"] },
  category: { title: "句子分類", nav: "sentences", back: "#/sentences",
    loading: true, load: ["data", "progress"], resetSpk: true,
    render: "renderCategory", args: ["META", "load0", "tail"] },
  dialogues: { title: "全部對話", nav: "sentences",
    loading: true, load: ["data"], resetSpk: true,
    render: "renderDialogues", args: ["load0"] },
  guide: { title: "發音同附錄", loading: true, load: ["data", "extras"],
    extrasAt: 1, resetSpk: true,
    render: "renderGuideAppendix", args: ["load0", "load1", "appendixFlag"] },
  appendix: { title: "發音同附錄", loading: true, load: ["data", "extras"],
    extrasAt: 1, resetSpk: true,
    render: "renderGuideAppendix", args: ["load0", "load1", "appendixFlag"] },
  roadmap: { title: "學習路線", loading: true, load: ["data"],
    render: "renderPath", args: ["load0", "META", "tail"] },
  path: { title: "學習路線", loading: true, load: ["data"],
    render: "renderPath", args: ["load0", "META", "tail"] },
  vocab: { title: "詞語", nav: "vocab",
    loading: true, load: ["vocab", "progress"], resetSpk: true,
    render: "renderVocab", args: ["load0", "tail"] },
  scenarios: { title: "情景問答", nav: "scenarios",
    loading: true, load: ["scenarios", "progress"],
    render: "renderScenarios", args: ["load0", "tail"] },
  scenario: { title: "情景問答", nav: "scenarios",
    loading: true, load: ["scenarios"], resetSpk: true,
    render: "renderScenario", args: ["load0", "tail"] },
  /* 舊連結 redirect：精確鍵優先過 grammar 本身 */
  "grammar/exercises": { title: "文法教室", nav: "grammar",
    redirect: "#/practice/exercises" },
  grammar: { title: "文法教室", nav: "grammar",
    loading: true, load: ["grammar"], resetSpk: true,
    render: "renderGrammar", args: ["load0", "grammarFocus"] },
  review: { title: "今日溫習", nav: "practice", redirect: "#/practice/review" },
  quiz: { title: "詞彙測驗", nav: "practice", redirect: "#/practice/quiz" },
  "practice/review": { title: "練習", nav: "practice",
    loading: true, render: "renderReview", args: [] },
  "practice/quiz": { title: "練習", nav: "practice",
    loading: true, load: ["extras"], extrasAt: 0, resetSpk: true,
    render: "renderQuiz", args: ["load0"] },
  "practice/": { title: "練習", nav: "practice",
    loading: true, load: ["progress"], progressCatch: true,
    render: "renderPractice", args: ["META", "empty"] },
  practice: { title: "練習", nav: "practice",
    render: "renderPractice", args: ["META", "tail"] },
  favorites: { title: "我嘅收藏", loading: true, render: "renderFavorites", args: [] },
  backup: { title: "進度備份／還原", render: "renderBackup", args: [] },
  slang: { title: "俚語聽得明", loading: true, load: ["extras"],
    extrasAt: 0, resetSpk: true, render: "renderSlang", args: ["load0"] },
  culture: { title: "泰國小知識", loading: true, load: ["extras"],
    extrasAt: 0, resetSpk: true, render: "renderCulture", args: ["load0", "tail"] },
  songs: { title: "歌曲學泰文", loading: true, load: ["extras"],
    extrasAt: 0, resetSpk: true, render: "renderSongs", args: ["load0"] },
  generator: { title: "產生器", nav: "grammar",
    loading: true, load: ["extras"], extrasAt: 0, resetSpk: true,
    render: "renderGenerator", args: ["load0"] }
};

/* 查表：精確 "head/tail"（redirect／練習子頁）優先，
   再 "head/"（練習列表 tail 空），再 head 本身；
   全部冇就返 null，呼叫方落 fallback 主頁。
   head／tail 嚟自網址，一定要查自有 key：直接 ROUTES[head]
   撞 "constructor"／"toString" 會攞到 prototype 嘅函數扮
   route，之後 DISPATCH[def.render] 就 crash（唔白屏原則）。
   呢份檔要可以獨立載入（unit test），唔靠 store.js 嘅 ownValue。 */
function routeFor(head, tail) {
  var own = function (key) {
    return Object.prototype.hasOwnProperty.call(ROUTES, key)
      ? ROUTES[key] : null;
  };
  if (tail) { var exact = own(head + "/" + tail); if (exact) return exact; }
  if (!tail) { var slash = own(head + "/"); if (slash) return slash; }
  return own(head);
}
