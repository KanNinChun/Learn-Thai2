# Audit：效能實測優化（2026-12-28）

用戶要求：效能實測＋code-level optimization audit，唔好整爛
project、唔改原有功能、零行為改變；每項先量度，冇量度收益
唔改；改完全 probe regression。起點 main `52dccd1`（PR #32）。

方法：Node 假瀏覽器 harness 分別載入舊版（main 52dccd1 副本）
同新版，固定隨機種子，fetch 由磁碟讀真資料檔並記錄邊啲檔
被載入；每項量度重複 5 次取中位數（搜尋 repeat 取第 2–5 次
中位數）。Node 數字唔等於手機，但相對差距同載入檔案清單係
真嘅；真機 INP／CLS 未驗證（見最後）。

## Baseline 量度（改之前）

檔案大小（raw／gzip-9／brotli-11，逐檔加總）：

| 範圍 | raw | gzip | brotli |
|---|---|---|---|
| 主頁首載（index＋CSS＋20 JS＋meta＋registry） | 700,497 | 226,781 | 約 191K |
| 20 份 JS | 567,537 | 190,362 | 約 164K |
| style.css | 47,969 | 14,160 | 12,133 |
| data.json | 3,583,267 | 502,937 | 262,424 |
| vocab.json | 2,742,187 | 357,277 | 177,159 |
| scenarios.json | 2,206,032 | 283,089 | 122,606 |
| extras.json | 260,540 | 46,375 | 35,792 |
| grammar.json | 163,246 | 29,505 | 24,186 |
| registry.json | 57,477 | 12,587 | 7,249 |
| meta.json | 20,538 | 7,276 | 6,246 |

主機 learnthai2.ccwu.cc 實測：Cloudflare，全部回應
`Content-Encoding: br`（brotli 已開，唔使搞，唔 hack），
`Cache-Control: public, max-age=0, must-revalidate`。
JSON parse（Node 中位數）：data 9.4ms、vocab 6.4ms、
scenarios 5.9ms、extras 0.6ms、grammar 0.4ms、registry
0.3ms、meta 0.1ms。20 份 JS eval＋boot 約 8ms（Node）。

頁面 render（中位數，含背景工作完成）同 DOM 規模
（HTML 內標籤數約數）：

| 頁 | 舊 | HTML 字元 | 標籤約 | 舊版載入資料檔 |
|---|---|---|---|---|
| 主頁 #/ | 1.5ms | 2,076 | 55 | （boot 已載 meta＋registry） |
| 練習列表 #/practice | 0.3ms | 1,883 | 45 | 無 |
| 文法 #/grammar | 1.9ms | 2,276 | 41 | grammar |
| 文法句型 #/grammar/patterns | 237.9ms | 76,076 | 1,356 | grammar＋data＋vocab＋scenarios＋extras |
| 詞語 #/vocab | 220.1ms | 83,970 | 1,546 | vocab＋data＋scenarios＋grammar＋extras |
| 分類 #/category/food | 216.0ms | 197,291 | 3,574 | data＋vocab＋scenarios＋grammar＋extras |
| 情景 #/scenario/restaurant | 215.4ms | 138,689 | 2,582 | scenarios＋data＋vocab＋grammar＋extras |
| 句子 #/sentences | 0.4ms | 25,091 | 524 | 無（meta） |
| 情景列表 #/scenarios | 16.9ms | 13,817 | 282 | scenarios |

兩個真熱點：

1. **拆詞索引拖載全部資料**：任何拆詞卡 render
   （`wordsHtml`／`bdChipsHtml`）都觸發
   `ensureBreakdownIndex()` 背景載齊五份資料
   （raw 8,955,272、brotli 622,167）再掃全站起索引
   （`buildBreakdownIndex` Node 中位數 135ms，拆詞身份
   3,574 個、對得上條目 2,119 個、變體組 93 組）。
   分類／詞語／文法／情景頁本來按需載一份，全部俾佢
   抵銷，同用戶撳緊嘅頁搶網絡同主線程。
2. **搜尋每次重新 normalize**：句子／詞語／分類詞彙有
   欄位快取，其餘集合（對話／情景／文法／俚語／歌曲／
   附錄／測驗）每次搜尋重新 normalize 848 個物件、
   71,189 個欄位，連 fields 陣列都重新砌；計分掃
   4,283 個物件。Repeat 搜尋中位數：上面 109.7ms、
   好 119.1ms、ขอบคุณ 118.0ms、sa-wat 117.8ms、
   唔存在嘅詞xyz 115.0ms、本書喺枱上面 145.4ms、
   但係 112.0ms。搜尋係撳掣提交，冇 per-keystroke，
   debounce 唔適用。

其他量度：造句題池 build（資料已載）`exSegmentTiles`
4,378 句中位數 140.2ms，成池 3,830 題；填空題池 20ms；
遊戲題池 5.7ms、情景題池 0.7ms、點餐題池 2.5ms；
收藏點擊（進度 37KB 種子）每次 0.6ms；弱項面板
0.21ms；分類卡 render 2.3ms。開站登記收藏去重：種子
100 收藏＋100 已學，boot 寫 localStorage 58 次
（每次 `Store.set` 都 stringify 成份進度再寫）。

## 改咗嘅（每項有量度收益）

### 1. 拆詞對照表 bd-alias.json 懶載（render.js／pages.js／registry-lib.js／assign-ids／validate-data／sw.js）

預算好 `assets/data/bd-alias.json`（raw 84,757、gzip
29,542、brotli 25,720；alias 2,119 條、變體組 93 組、
counts 同 meta 對數），第一次 render 拆詞卡先載，
套用邏輯同完整索引共用 `applyBreakdownTail`（alias
登記、bw 收藏搬去條目連重複兄弟、變體分組、畫面星星
原地升級、batchSave）。收藏頁要出處資料照舊行完整
索引；bd-alias 載唔到／版本或數字對唔上，自動退返
舊路載齊資料起索引（probe 模擬 fetch 失敗驗證過）。
`tools/registry-lib.js` 新增 `buildBdAlias`（規則同
render.js 逐項對照，註明改一邊改埋另一邊），
`assign-ids` 順手重新產生，`validate-data` 重新計
一次對照（負測試：改壞 alias 一條，validator 即報錯
exit 1）。SW 預載清單加 bd-alias，`SW_VERSION`
2026-12-28-4 → -5。

效果（中位數）：文法句型 237.9 → 10.8ms、詞語
220.1 → 24.0ms、分類 216.0 → 34.6ms、情景
215.4 → 24.9ms；載入資料 brotli 分類頁
622,167 → 288,144（data＋bd-alias）、文法句型頁
622,167 → 49,906（grammar＋bd-alias）。HTML 逐字
一樣（見 probe）。

### 2. 搜尋全集合快取＋haystack 快速排除（search.js）

14 個搜尋 site 全部改 `scoreSearchCached(obj, buildFields,
query)`：buildFields 係函數，淨係第一次行；正規化欄位
快取喺條目物件（`__sf`），另外砌 haystack（全部欄位
low／loose 用 \u0001 隔開）做快速排除——變體喺
haystack 搵唔到、雙字組覆蓋唔夠六成先排除。haystack
包含全部欄位，排除只會誤放（逐欄計分照判），唔會
誤殺；結果同排序同舊版逐個查詢對照一樣。快取總量：
4,283 個物件、125,150 個欄位、haystack 2,669,338
字元（第一次搜尋先起，嗰陣五份資料本身已經載入
記憶體；主頁／練習等唔搜尋嘅頁零成本）。

效果（repeat 中位數）：上面 109.7 → 10.7ms、好
119.1 → 48.8ms（命中多，render 30 張卡為主）、
ขอบคุณ 118.0 → 27.3ms、sa-wat 117.8 → 13.1ms、
唔存在 115.0 → 2.3ms、本書喺枱上面 145.4 → 6.6ms、
但係 112.0 → 7.9ms。

### 3. 造句 DP bitmask（practice-sentence.js）

`exSegmentTiles` 嘅 DP：used 由物件複製＋
`Object.keys().sort()` 砌 key，改數字 bitmask
（idx ≤ 50 精確，超過退返舊物件版），候選按首字
分組，score 唔砌 seq 先計。候選次序、score、
嚴格細過先換 best 嘅 tie-break 照舊；成個造句題池
3,830 題 JSON 同舊版逐字一樣（probe）。
效果：`exSegmentTiles` 4,378 句中位數
140.2 → 67.1ms。

### 4. Store.batchSave（store.js／render.js）

開站登記收藏去重同拆詞 tail 嗰批同步 `Store.set`
包 `batchSave`，出返嚟先一次過寫 localStorage；
同步執行、中途冇 code 讀 localStorage，最終寫入
內容同逐次寫一樣，`saveFailed` 反映最後一次寫。
效果：種子 boot 寫入 58 → 2 次；最終進度同舊版
逐欄一樣（probe）。Toast 段 code 同舊版 diff 0 行，
冇掂過。

JS 總量因註解同新邏輯 raw 567,537 → 575,704
（gzip +約 2.8KB），主頁首載 gzip 226,781 →
229,566；換嚟上面四項收益，值得。

## 評估過但唔改（冇量度收益／風險大過收益）

- **script defer／調次序**：20 份 classic script 喺
  body 尾，唔阻塞首屏骨架；defer 只改執行時機，
  harness 量唔到收益，仲有時機行為改變風險。唔改。
- **preload meta.json／prefetch 資料**：preload as=fetch
  同 fetch() 嘅 credentials／mode 對唔啱會雙重下載，
  harness 驗證唔到真瀏覽器配對；prefetch 大份資料
  浪費流量，違反按需載入。唔改。
- **data JSON 懶載粒度再拆**：已經按頁載（主頁
  meta＋registry、分類 data、詞語 vocab、文法
  grammar、情景 scenarios）；再拆細要改資料格式同
  全部載入路徑，風險高。搜尋／收藏／造句本身要全站
  資料，合理。
- **registry.json 瘦身**：57,477 raw／brotli 7,249；
  bankKeys 19,093 raw 但 gzip 只 3,622，weakCats
  23,766 raw。刪 bankKeys 改推導會喺刪詞出現 id 空隙
  時出錯，慳嗰幾 KB 唔值得冒進度計數風險。唔改。
  （registry 由 33.7KB 增至 57.5KB 係 weakCats 索引，
  brotli 實際只約 7.2KB，主頁唔載大份資料就計到
  弱項分類，保留。）
- **JSON 冗餘欄位／壓縮格式**：th_m／rom_m／zh_m
  係男女版必需；改短 key 名要改全部讀寫同備份
  相容，gzip／brotli 已壓走大部分重複。唔改。
- **SW precache 策略**：預載全部資料係離線學習
  要求（用戶要飛航模式都學到），network-first
  保證有網攞最新；改 cache-first 會卡舊內容。唔改，
  淨係預載清單加 bd-alias。
- **主機壓縮**：learnthai2 已 brotli，報告完，唔 hack。
- **題池 partial Fisher-Yates**：全洗 1,591 個約
  0.9ms／次，partial 慳唔到 1ms，仲會改隨機消耗
  次序（同種子出唔同題），違反零行為改變。唔改。
- **fillWordOf Map**：改咗量完填空題池 20.2 → 20.0ms，
  冇分別，已 revert，檔案同舊版逐字一樣。
- **DOM innerHTML 批次／event delegation／長列表
  lazy**：已經係 innerHTML 一次過砌、document／
  view 委派（每卡冇獨立 listener）、文法三區塊
  展開先 render、搜尋首屏封頂 30 張＋顯示更多、
  詞語一次一組、分類一次一類。分類頁 3,574 個
  標籤主要係收埋嘅拆詞卡；改展開先 render 會改
  DOM／find-in-page／星星狀態／SPK 登記，風險高，
  render 本身只 2.3ms。唔改。
- **content-visibility**：會改捲動條／find-in-page／
  自動收合 observer 行為，真機量唔到 CLS／INP
  之前唔改。
- **localStorage parse／收藏點擊 save**：parse 開站
  一次；收藏點擊 0.6ms 一次寫，batch 只用喺開站
  幾十次嗰批，點擊路徑唔改（saveFailed 語意照舊）。
- **breakdown 卡 memoization**：wordsHtml 重砌
  分類頁 2.3ms，bdKeyOf hash 平；memo 會留住舊
  收藏狀態要失效處理，唔值得。
- **JS／CSS minify、刪註解**：冇 build 工具係用戶
  維護要求，註解係俾初學者維護者睇；brotli 已壓。
  唔改。
- **analytics／telemetry**：用戶明文禁止，冇加。

## 零行為改變證據（probe）

同一 harness、固定隨機種子，舊版 vs 新版：

- **全部路線 HTML 逐字一樣**：35 條 route（主頁／
  詞語／句子／分類／文法三入口／情景／練習列表＋
  十四項各自一頁／收藏／備份／俚語／歌曲／產生器／
  附錄／發音／路線／對話）× 新鮮＋種子進度（收藏
  含 bw 拆詞、已學、錯題到期＋未到期、daily streak、
  男聲）兩輪，HTML 逐字相同；入頁 speak 呼叫全部 0。
- **搜尋**：23 個查詢（中文／泰文／拼音／同義字／
  長片語雙字組／冇結果／空）× 首次＋repeat，結果
  HTML 逐字一樣；顯示更多插入內容同掣狀態一樣。
- **題池**：造句題池 3,830 題 JSON、填空題池
  key／功能詞／挖空位、遊戲題池 JSON 全部一樣。
- **拆詞索引**：新版 BD_ALIAS 2,119 條同舊版即場起
  索引逐項一樣，變體組 FAV_DUP 一樣；分類頁新版
  唔載 vocab／scenarios／grammar／extras，
  BD_IDENT 唔起；去收藏頁先起（3,574 身份），
  收藏頁 HTML 一樣。bd-alias fetch 失敗模擬：
  退返完整索引，分類頁 HTML 一樣。
- **互動 log 一樣**：收藏開／關、標記學咗、拆詞星
  切換、朗讀掣 speak 文字、備份 create→validate、
  舊備份（刪 mb／gm.daily）validate、十四項練習
  逐頁撳頭幾個控制掣後 HTML＋進度＋speak、男女聲
  分類頁 HTML＋speak，全部舊新一樣。種子進度行完
  全部路線後最終 localStorage 逐欄一樣（bw 遷移
  結果一樣）。
- **靜態**：index script 次序＝SW 預載 JS 次序
  （20 份）；SW 預載 37 項全部喺磁碟存在；
  五份內容 JSON md5 同舊版一樣（零內容改動），
  淨係新增 bd-alias.json；toast 段 diff 0 行；
  `node --check` 改過嘅 JS／tools／sw 全過；
  `assign-ids --check`、`validate-data` 全綠
  （句子 1057、詞庫詞 1591、分類詞 787、情景答案
  673、id 5487）；bd-alias 負測試 validator 捉到。
- Probe 總計：135＋21 項 assert 全過。

## 未驗證（要真機）

- 真機 INP／CLS、捲動同撳掣手感、朗讀出聲、PWA
  真安裝／舊版更新提示實撳、飛航模式開站、
  screen reader。Node 量度證明載入檔案少咗、主線程
  工作少咗，但手機實際幀率要用戶部機確認。
- Muse 公開連結照用戶之前決定唔更新，仍然係舊版快照。
