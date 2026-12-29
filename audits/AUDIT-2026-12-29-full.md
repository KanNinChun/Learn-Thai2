# Full Audit 2026-12-29

文件：[README](../README.md) · [AGENTS](../AGENTS.md) · [CHANGELOG](../CHANGELOG.md) · [Audit 索引](README.md)

## Verdict：部分完整（partial）——自動檢查＋靜態 probe 全過，冇真機真撳、冇真出聲

方法：`tools/audit.js`（assign-ids --check＋validate-data＋配對／拼音／TTS 模擬／搜尋同義／靜態 UI-PWA）＋逐項靜態 probe（grep 入口同呼叫點）。翻譯逐對人手讀進度見 `CONTENT-CHECK-LEDGER.md`（13,160／14,248，未讀 1,114，唔聲稱全查）。

## 數量

- 句子 1,061、詞庫詞 1,599、分類詞 787、情景答案 673、id 5,499；validator 通過，拆解覆蓋 100%。
- 唯一泰中配對 14,248 對（51,334 處）；拼音掃描 8,177 個泰文，不一致 0；男女版物件 5,330 個。
- TTS 模擬 50,467 個可讀欄位，預期外改動 0（改動 23 個係數字逐位／จึ้ง→จึง／斜線防呆）；speak 呼叫點 1 處。
- 搜尋同義 209 對，死同義 0；索引只用詞條本身（`primarySearchFields` 兩處入口，例句索引函數已刪，grep 0 命中）。
- 標記學咗／取消學咗／收藏／取消收藏四個 toast 入口齊（render.js 同一 handler，全部入口共用）。
- 練習自動播聲：practice 檔案 speak 呼叫點只喺撳掣 handler 入面，入頁／下一題／重做冇自動播。
- 靜態 UI/PWA：JS 20 份預載齊、manifest icon 齊、冇 analytics/push、tap highlight 熄、scrollbar 單色、確認取消掣標記 30 處、分類 bar scrollLeft 保存邏輯存在。
- 檔案：data 3,532KB、vocab 2,699KB、scenarios 2,165KB、grammar 160KB、extras 255KB、meta 23KB、registry 57KB、bd-alias 81KB。
- 無用檔案／個人訊息／文件引述掃描：0 命中（方法見 AGENTS.md 文件寫法）。

## 修咗咩

- 內容第六批修正、標記學咗 toast、搜尋索引收窄、文件寫法整理（詳見 CHANGELOG 同 ledger）。

## 未實測

- 真機出聲、搜尋／toast／分類 bar／遊戲手感、PWA 安裝更新、INP／CLS、screen reader、手機版面真機、站內搜尋排序。
