# Audit 2026-12-29 優化三項（audit 減負＋內容逐對 check 第一批＋每日弱項加重）

文件：[README](../README.md) · [AGENTS](../AGENTS.md) · [CHANGELOG](../CHANGELOG.md) · [Audit 索引](README.md)

## Verdict：部分完整（partial）
方法：`tools/audit.js` 自動檢查（assign-ids --check＋validate-data＋
配對/拼音/TTS 模擬/搜尋同義/靜態 UI-PWA/檔案大細掃描）＋
泰中配對逐對人手讀第一批 1,200 對＋每日弱項出題 probe
（stub 題池 17 項斷言＋真數據題池實測）＋validator 新規則
negative test。冇瀏覽器真撳、冇真機出聲；真機已回報
全部無問題（2026-12-29），今次新功能手感未實測，唔聲稱查咗。

## 1. 每日 audit 減負（tools/audit.js）
- 一條指令 `node tools/audit.js` 跑晒以前人手重複嘅檢查，
  輸出精簡報告：verdict（方法＋數量）、問題清單、修咗咩
  （人手填）、未實測。冇問題類別淨係一行數字。
- 今次實跑：句子 1,061、詞庫 1,599、分類詞 787、情景答案 673、
  id 5,499，validator 通過；唯一泰中配對 14,368 對
  （出現 51,335 處）；拼音掃描 8,178 個泰文唔一致 0；
  TTS 模擬 50,468 個可讀欄位改動 23（數字逐位/จึ้ง→จึง/斜線），
  預期外 0，synth.speak 呼叫點淨 speak.js 一處；
  搜尋同義 113 對死同義 0（連通鏈計法，靜態檢查唔等於排序實測）；
  JS 20 份預載齊、manifest icon 齊、冇 analytics/push、
  tap highlight 熄、scrollbar 單色、確認取消標記 30 處、
  分類 bar scrollLeft 保存邏輯存在；檔案大細照量度列出。
- 工具唔改檔唔自動修；掃描唔係翻譯檢查，報告寫明。

## 2. 內容逐對人手 check 第一批
- 全集 14,371 對（定義同進度表：`audits/CONTENT-CHECK-LEDGER.md`），
  今批讀第 1–1,200 對，餘下 13,168 對分批繼續，唔抽樣當全查。
- 修 5 類共 72 處：ขอบคุณ 譯唔該（example_zh 55 處＋情景答案
  8 對/6 物件）、請給我語序 4 處、ของ gloss「的」6 處、
  樽裝水加料 1 處。明細同查過冇改嘅語境位喺進度表。
- validator 加兩條防再犯規則（ขอบคุณ唔准淨譯唔該、
  翻譯欄唔准請給我），副本注入錯譯 negative test 確認捉到；
  修正後舊寫法全站清零，assign-ids 新派 0 id，validator 通過。

## 3. 每日小挑戰自動加重弱項分類
- 今日第一次開嗰陣由錯題本計弱項分類快照（未畢業錯題按分類
  加埋 wrong，頭 5 類，數字價錢/詞彙測驗唔入）並鎖定喺
  `gm.daily.today.weak`；非價錢 8 題入面弱項分類題封頂 4 題
  （分類按錯次數加權揀，隨機中弱類都計入配額），畫面講明
  偏重邊幾類。快照鎖定後今日答錯/reload 都唔變題；
  升級當日已答咗題就鎖空快照保持舊題組，聽日先偏重；
  重置後用返同一快照重新鎖定。冇弱項用戶題組同舊版逐題一致
  （probe 對照舊 builder keys＋選項次序全等）。
- 備份：today.weak 入備份驗證（舊備份冇就當未鎖定，
  唔合法成份唔收）；合併同一日現時快照優先，唔變題。
- Probe：stub 題池 17/17 通過（28 日弱項題恰好 4/8、
  快照鎖定/重置/備份/合併）；真數據題池（game 1,985、
  scen 673、fill 522、exercise 3,842）種錯題後快照同
  出題弱項 4/8、deterministic。

## 未實測
新功能真機手感（弱項偏重顯示、重置後題組）、真出聲、
收藏/搜尋/分類 bar 手感、PWA 安裝更新、INP/CLS、
screen reader、live manifest、站內搜尋排序。
內容逐對 check 餘下 13,168 對未讀，唔聲稱全查完成。
