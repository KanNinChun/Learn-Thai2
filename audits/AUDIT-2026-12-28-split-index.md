# Audit：index.html 分拆（2026-12-28）

用戶批准將 5092 行／304KB 嘅 `index.html` 分拆，開 branch
`refactor/2026-12-28-split-index`（由 main `3441504`）做，
唔 push main、唔 merge，等用戶批准先 merge。要求：行為零改變、
文件同步、至少兩輪獨立 audit，冇問題先交貨。

## 拆法

- `index.html`：剩骨架 78 行（head、header、底部六分頁、
  載入樣式同十份 JS）。
- `assets/style.css`：原 `<style>` 558 行原樣搬出。
- `assets/js/` 十份 classic script，按原 code 次序切，唔調序、
  唔改邏輯，每份加檔頭說明同 `"use strict";`（原本兩段 script
  都係 strict）：store（327 行）→ speak（371）→ data（463）→
  ui（535）→ render（691）→ search（612）→ pages（487）→
  extras（590）→ favourites（325）→ app（132）。
- `sw.js`：預載清單加 `assets/style.css` 同十份 JS；
  樣式／JS 改 network-first（同 index 一齊攞最新，唔會新骨架
  配舊程式）；`SW_VERSION` 加到 `2026-12-28-1`，更新提示流程
  不變，進度唔會俾清走。
- `tools/validate-data.js`：收藏金色對比改讀 `assets/style.css`
  （之前讀 index.html）；`tools/registry-lib.js` 註解指向新檔案。
- 文件同步：README 檔案結構表逐份列明＋「點維護程式碼」一節；
  AGENTS 新增「程式碼分拆同模組邊界」一節，舊引用（phraseKey、
  migrateProgress、SW 策略）更新；CHANGELOG 2026-12-28
  Changed 加分拆 entry。冇留低「index.html 單檔」講法。

## 第一輪 audit（逐行對照＋實機 probe）

- 逐行等價證明：拆出嘅 JS 串連（去檔頭同新增 strict）同原兩段
  script 非空行 4397 行完全一致；CSS 548 行完全一致。
  十份 JS 逐份 `node --check` 通過。
- `node tools/validate-data.js` 全綠：句子 1057、詞庫詞 1591、
  分類詞 787、情景答案 673、id 共 5487。拆前拆後同一結果。
- Validator 改路徑負測試：將 `--gold` 改到低對比色，validator
  照捉到 2 個對比問題（1.38:1／1.64:1）；還原後全綠。
- 瀏覽器 probe（手機版）：主頁（64 分類／1057 句／1591 詞）、
  搜尋「上面」บน 排第一、收藏第一張卡變 ★ 已收藏、男女聲切換
  女聲ค่ะ→男聲ครับ、清除搜尋、六個 tab 逐個入到、練習頁、
  詞彙測驗答啱第 1 題出「啱！」、選單顯示收藏 1 項、收藏頁
  分組顯示บน、備份／還原頁、發音同附錄合併頁。全程零
  console error、零手機橫向溢出。

## 第二輪 audit（唔同方法：靜態分析＋Node 模擬＋再 probe）

- 靜態分析：script 標籤次序同計劃一致；十份檔 top-level 宣告
  共 249 個、零重複（冇全域變數撞名／洩漏新問題）；SW 預載
  26 項全部喺磁碟存在，涵蓋 style.css＋十份 JS，network-first
  判斷包 JS／CSS；localStorage key `thai-progress-v1`／
  `thai-prefs-v1` 出現次數同原檔一致；舊路由 guide／appendix／
  roadmap／path／dialogues／favorites／backup／quiz／slang／
  songs／review 處理次數同原檔一致（practice 差 1 係原檔
  markup 嘅 `data-nav`，新骨架照有）。
- Node 模擬（假瀏覽器載入 store／speak／data）15/15 通過：
  Store toggle＋持久化＋重載讀返；舊 v3 進度＋男聲 prefs＋
  測驗成績原樣保留；備份 create→validate→import 合併唔刪、
  外來備份拒絕；朗讀撳一次＝一次 speak、文本原樣、短詞「ดี」
  原樣、จึ้ง→จึง 例外不變。
- 再 probe：reload 後男聲同收藏 1 項保留；句子分類入頁展開
  「拆詞＋例句」出逐詞卡，男版例句 khráp 一致；情景「餐廳
  食飯」詳情出完整對話；切桌面版版面正常，零 console error。
- 兩輪都冇搵到要修嘅問題，冇新問題先開 PR。

## 未驗證

- 真機朗讀出聲（probe 環境冇泰文語音，只模擬到 speak 文本；
  code 逐行冇改，風險低，但要用戶部機撳一次先算數）。
- PWA 離線更新路徑實機版：舊版已安裝嘅 app 更新去新版、
  飛航模式開站（SW 清單同策略已靜態核對，實機未試）。
- learnthai2.ccwu.cc 部署版：branch 未 merge，域名仍然係
  main 舊版，merge 後先會自動部署新結構。
