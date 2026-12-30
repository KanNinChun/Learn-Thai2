# 泰文學習網站

文件：[README](README.md) · [AGENTS](AGENTS.md) · [CHANGELOG](CHANGELOG.md) · [Audit 索引](audits/README.md)

網站：https://learnthai2.ccwu.cc/

零基礎學日常泰文：唔使識讀泰文字，靠拼音＋中文＋朗讀。
純 HTML + CSS + JavaScript，冇後端、冇 build 工具，
成個資料夾可以直接放上網站空間。

> 呢份 README 俾人睇：網站係咩、點用、點加內容。
> 改網站嘅守則喺 `AGENTS.md`。

## 目錄

- [點用](#點用)
- [功能](#功能)
- [練習](#練習)
- [資料](#資料)
- [維護](#維護)
- [發布](#發布)

## 點用

- 手機同電腦都得，建議 Chrome，泰文語音最齊。
- 底部六分頁：主頁 → 詞語 → 句子 → 文法 → 情景 → 練習；
  其餘喺漢堡選單。
- 進度、收藏、成績自動記喺瀏覽器；唔同網址進度分開，
  搬遷用備份／還原。

### 全屏同安裝做 App

- **全屏**：撳 header 右上角全屏圖示，Esc 退出。
- **安裝**：手機 Chrome ⋮ →「加到主畫面／安裝應用程式」；
  電腦 Chrome 撳地址列安裝圖示。之後由主畫面圖示開，
  全屏冇網址列。
- **離線**：第一次開完之後冇網絡都用到；有新版會出更新提示，
  進度唔會俾更新清走。

## 功能

- **句子**：64 個分類、1061 句，每句泰文＋拼音＋中文，可展開逐詞拆解。
- **詞語**：三階段詞庫，59 組共 1599 詞，連例句。
- **情景**：40 個場景問答，先揀分類（飲食、社交、交通等八類）或者搜尋，撳入情景練對方點問、你可以點答；最近睇過同收藏咗嘅情景有快捷入口。
- **文法**：逐課路徑 7 課（換詞 drill、對比小卡）、基本句型、實用功能詞（24 個）、文法講解（33 節，含介詞、疑問詞、量詞、方向補語同錯例對照）、自我介紹／造句產生器。
- **探索**：俚語、歌曲、發音同附錄。
- **搜尋**：只搜詞語（中文／泰文／拼音），結果自成一頁。
- **收藏**：句子、詞語、拆解詞都可撳星收藏，按原本分類分組。
- **朗讀**：裝置泰文語音，正常＋慢速，可切換男聲（ครับ）／女聲（ค่ะ）。
- **弱項分析**：主頁面板顯示最弱分類、最弱練習、學習路線進度。

## 練習

| 練習 | 做咩 |
|---|---|
| 今日溫習 | 先溫到期錯題同詞彙，再抽新句，每日上限 20 題 |
| 錯題本 | 答錯／顯示答案嘅項目，按 1 → 3 → 7 → 14 日間隔重溫 |
| 每日小挑戰 | 每日 10 題混合練習，偏重弱項分類，記連續日數 |
| 認詞配對 | 中文同拼音配返一對 |
| 聽音揀意思 | 聽讀音揀中文 |
| 聲調辨音 | 分辨同音唔同聲調嘅詞 |
| 數字價錢 | 聽價錢揀金額、睇金額揀拼音 |
| 詞彙測驗 | 抽全站詞彙出題 |
| 填空功能詞 | 睇中文，將功能詞填返入句 |
| 造句練習 | 用拼音詞牌砌返成句 |
| 情景對話 | 對方問，揀啱嘅回覆 |
| 點餐模擬 | 一步步完成成個 order |
| 跟讀錄音 | 聽原句、錄自己讀、A/B 對比（錄音唔上傳唔儲存） |
| 聽寫拼音 | 聽讀音揀或者打返拼音 |

規矩：作答前唔顯示答案、解釋或者中文提示，答完先出正解；
入題同換題唔自動出聲，撳掣先播；冇計時、唔扣分，
答錯入錯題本；每輪 10 題有進度條，可重置（確認有取消掣）。

## 資料

### 進度備份／還原

1. 舊裝置：選單入「進度備份／還原」，下載備份檔或者複製備份碼。
2. 新裝置：同一頁揀備份檔或者貼上備份碼，確認還原。
3. 還原係合併，唔會刪走新裝置已有進度。

### 檔案結構

| 檔案 | 係咩 |
|---|---|
| `index.html` | 網站骨架（約 95 行，唔好喺呢度加功能） |
| `assets/style.css` | 全部樣式 |
| `assets/js/store.js` | 設定、進度儲存、工具函數 |
| `assets/js/toast.js` | 全站提示訊息（toast） |
| `assets/js/routes.js` | 路由表（純數據：標題、載邊份資料、舊連結跳轉） |
| `assets/js/speak.js` | 朗讀引擎 |
| `assets/js/data.js` | 載入資料、舊進度遷移、備份驗證 |
| `assets/js/ui.js` | 選單、全屏、男女聲切換、捲動手感 |
| `assets/js/render.js` | 通用卡片、收藏去重 |
| `assets/js/search.js` | 主頁（連弱項面板）同詞語搜尋 |
| `assets/js/pages.js` | 句子、詞語、文法頁 |
| `assets/js/scenarios.js` | 情景問答（分類、搜尋、最近睇過、詳情） |
| `assets/js/practice-*.js` | 練習十份檔案，按項分工（列表／遊戲／造句／錯題本等） |
| `assets/js/extras.js` | 測驗、俚語、歌曲、產生器、備份頁 |
| `assets/js/favourites.js` | 收藏頁同今日溫習 |
| `assets/js/app.js` | 主路由、啟動、service worker 登記（最後載入） |
| `sw.js` | 離線用，手寫 |
| `assets/data/meta.json` | 分類清單同統計（自動產生，唔好手改） |
| `tools/meta-lib.js` | meta.json 產生器純函數（有 unit test） |
| `assets/data/registry.json`、`bd-alias.json` | 自動產生，唔好手改 |
| `assets/data/data.json` | 句子、分類詞彙、對話、發音指南、學習路線 |
| `assets/data/vocab.json` | 詞庫 1599 詞 |
| `assets/data/scenarios.json` | 40 個情景問答 |
| `assets/data/grammar.json` | 功能詞、基本句型、文法講解 |
| `assets/data/extras.json` | 測驗、俚語、歌曲、附錄、產生器選項 |
| `assets/manifest.webmanifest`、`assets/icon-*` | 安裝做 App 用 |
| `tools/assign-ids.js` | 派編號＋重新產生登記表 |
| `tools/validate-data.js` | 檢查資料完整性 |
| `tools/audit.js` | 全站檢查一條指令（`node tools/audit.js`），含 index／sw 預載／磁碟三邊對數 |
| `tools/audit-lib.js` | audit 三邊對數純函數（有 unit test） |
| `tools/tests.test.js` | 自動測試（`node --test tools/tests.test.js`） |
| `workflows/ci.yml` | CI 檢查，搬去 `.github/workflows/` 先生效 |
| `tools/id-counters.json` | 編號記錄，唔好刪、唔好手改 |
| `audits/` | 檢查報告同進度表（唔好放根目錄） |
| `.github/workflows/release.yml` | 自動打包 zip |

內容得一個來源：`assets/data/*.json`。加詞加句淨係改呢度。

## 維護

### 點加內容

1. 喺對應 JSON 加條目：泰文 `th`、拼音 `rom`、中文 `zh`，
   句子同例句要埋逐詞拆解 `words`。唔使填 `id`。
2. 根目錄跑 `node tools/assign-ids.js` 再 `node tools/validate-data.js`，
   冇報錯先上站。全站檢查跑 `node tools/audit.js`，
   自動測試跑 `node --test tools/tests.test.js`。
3. `meta.json` 唔使人手同步：assign-ids 會自動重新產生，連同改好嘅 JSON 一齊保存。
4. 上站成個資料夾一齊上，包括 `assets/`。

改內容唔會整唔見學習進度同收藏，唔使清瀏覽器資料。

### 點維護程式碼

- 改外觀改 `assets/style.css`；改功能入返對應 `assets/js/*.js`，
  唔好塞入 `index.html`。
- JS 係普通 script，載入次序寫死喺 `index.html` 底部，
  唔好調次序；加新檔案要加 script 標籤同 `sw.js` 預載清單。
- 改完逐頁撳一次先上站；內容寫法同 UI 守則喺 `AGENTS.md`。

## 發布

- 每次 push `main` 自動打包 zip，覆寫固定「最新版（latest）」
  版本，唔累積舊檔。
- 大版本先開新版本：Actions → Release → Run workflow
  輸入版本號（例如 `v1.0.0`），或者推 `v*` tag。
- zip 淨係運行檔：`index.html`、`assets/`、`sw.js`，
  附 `.sha256` 核對；同版本號唔覆寫。
