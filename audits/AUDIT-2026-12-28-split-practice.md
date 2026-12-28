# Audit：practice.js 分拆（2026-12-28）

用戶批准將 4326 行嘅 `assets/js/practice.js` 拆做初學者維護者
搵得到嘅細模組，行為零改變，branch＋PR＋merge 前完整 audit，
通過就 merge 兼驗證線上版。起點 main `2ce05d2`（PR #29）。

## 拆法（按原 code 次序連續切，唔調序）

唔將唔連續嘅段落重新分組：九份檔順序載入，串連（去每份檔頭
註解同 `"use strict";`）同原檔 strict 之後 4313 行逐行完全一致，
event listener 綁定次序、top-level 執行次序全部冇郁。呢個係
零改變最強證明，唔使靠「應該一樣」。

| 新檔 | 內容（十三項對照） | 原檔行 | 新檔行數 |
|---|---|---|---|
| `practice-list.js` | 練習列表十三張卡、進度摘要、重置兩步確認、造句頁入口 | 14–141 | 142 |
| `practice-games-basic.js` | 認詞配對／聽音揀意思／聽寫拼音＋共用題池引擎 | 142–823 | 695 |
| `practice-scenario.js` | 情景對話 | 824–1197 | 386 |
| `practice-order.js` | 點餐模擬 | 1198–1526 | 341 |
| `practice-shadow.js` | 跟讀錄音 | 1527–1968 | 454 |
| `practice-sentence.js` | 造句練習動態出題 | 1969–2630 | 675 |
| `practice-fill-price.js` | 填空功能詞＋數字價錢（共用 qg 引擎） | 2631–3235 | 617 |
| `practice-daily.js` | 每日小挑戰 | 3236–3819 | 596 |
| `practice-mistakes.js` | 錯題本＋間隔重複（今日溫習到期錯題） | 3820–4326 | 519 |

今日溫習畫面照舊喺 `favourites.js`、詞彙測驗照舊喺 `extras.js`
（今次唔郁嗰兩份嘅邏輯，淨係 favourites.js 一句註解指向新檔名）。
每份新檔檔頭中文寫明邊項練習、載入次序同「唔好調序」原因。
全站共用全域變數、classic script、冇 module／import／build 工具，
同現有模組同一 pattern。

同步改動：`index.html` script 標籤 11 → 19 份（次序同上表）；
`sw.js` 預載清單換九份新檔、`SW_VERSION` 2026-12-28-2 → -3；
`pages.js`／`data.js`／`favourites.js` 共 5 處註解指向新檔名
（淨註解，零邏輯）；AGENTS.md／README.md 模組地圖、CHANGELOG
同步。`assets/data/*.json` 七份 md5 拆前拆後完全一樣（零 diff）；
`store.js`（toast 喺呢度）／`speak.js`／`style.css` md5 冇變，
toast 規格冇掂過。

## Audit 結果（merge 前）

方法：同一套 Node 假瀏覽器 harness 分別載入舊 `practice.js`
同新九份（其餘 10 份 JS 兩邊一樣），固定隨機種子＋凍結日期
2026-12-28，逐 route 對比 render 出嚟嘅 HTML、進度儲存同
speak 呼叫；再加靜態檢查同 SW 模擬。31/31 probe assert 通過。

- **逐行等價**：九份串連 4313 行 = 原檔 strict 之後 4313 行，
  逐行一致（第一刀曾切入檔頭註解中間令 practice-list.js
  syntax error，`node --check` 即刻捉到，修正切點後重新證明；
  十九份 JS 逐份 `node --check` 全過）。
- **全部 route 對比**：26 條 route（主頁／詞語／句子／文法／
  情景／練習列表／十三項練習各自一頁／收藏／備份／俚語／歌曲／
  產生器／發音附錄／學習路線）新舊 HTML 逐字一樣；有進度種子
  （錯題到期＋未到期＋已畢業、daily 連續 3 日＋今日做咗 2 題、
  收藏、男聲）再跑一次 26 條，一樣逐字一樣。
- **零自動播音**：26 條 route × 2 種進度入頁，speak 呼叫全部 0；
  互動全程（顯示答案／答題／錄音判斷等）speak 總數都係 0。
- **選項冇中文**：掃描入題選項 24 個，拼音選項（填空／情景／
  點餐／聽寫）作答前零中文解釋；聽音揀意思／聽價錢揀金額
  中文本身係答案，照舊。
- **互動對比（經真 listener 次序派 click，舊新 log 逐行一樣）**：
  錯題本移除→取消（記錄保留）、清空→取消（3 條保留）；
  聽音顯示答案入錯題、遊戲重置→取消（成績保留）；
  填空顯示答案、qg 重置→取消；情景揀選項答題；點餐揀選項；
  每日顯示答案（今日進度接住、streak 3 保留）、重置→取消；
  造句重置→取消（ex 成績保留）；跟讀 mock 錄音開始→停止→
  「未識」判斷入錯題；配對撳中文＋拼音配成一對記分。
  全部確認掣都有取消、撳取消唔郁數據。
- **錯題本／daily streak／備份 round-trip**：種子錯題到期日、
  階段、畢業狀態 render 同舊版一樣；答錯新入錯題 due 聽日；
  daily streak 3、今日 answered 接住唔重複計；備份 create →
  validate → import 合併唔刪（錯題 8 → 8）；舊備份刪走
  `mb` 同 `gm.daily` 照 validate 通過。
- **搜尋回歸**：搜「上面」詞語排頭、「跟讀／錯題」出練習入口、
  「每日」有練習入口、「唔存在嘅詞xyz」出清楚冇結果訊息，
  舊新結果長度同首卡一樣。
- **男女聲**：種子男聲 route 出 ครับ、新鮮女聲出 ค่ะ，
  舊新一樣；收藏種子 render 非空、收藏頁分組照舊。
- **靜態**：19 份 script 次序 = index 標籤 = sw 預載次序；
  預載 35 項全部喺磁碟存在、包齊 19 份 JS、冇舊 practice.js；
  全站 top-level 宣告 472 個零重複；data 七份零 diff；
  `node tools/validate-data.js` 全綠（句子 1057、詞庫詞 1591、
  分類詞 787、情景答案 673、id 5487）；`assign-ids --check` 全綠。
- **PWA 更新路徑模擬**：舊快取（2026-12-28-2，舊 index＋
  practice.js）存在之下新 SW install 預載齊九份新檔（35 項）、
  唔 skipWaiting（等用戶撳更新提示，照舊流程）；activate 刪走
  舊快取；有網 fetch practice-daily.js network-first 攞新版；
  離線 fetch practice-mistakes.js 用預載、離線 navigate 用快取
  index（入面係新 script 清單）。舊已安裝 app：未撳更新前舊 SW
  繼續 serve 舊 index＋舊 practice.js（一套一致，唔會新骨架
  配舊程式）；撳更新後成套換新，localStorage 進度唔受快取影響。

## 未驗證（要真機）

- 真機朗讀出聲、跟讀真咪錄音、PWA 真安裝／舊版更新提示實撳、
  飛航模式開站、手機捲動／撳掣手感、screen reader。
  Code 逐行冇改、模擬全過，風險低，但要用戶部機確認先算數。
- Muse 公開連結照用戶之前決定唔更新，仍然係舊版快照。
