文件：[README](../README.md) · [AGENTS](../AGENTS.md) · [CHANGELOG](../CHANGELOG.md) · [Audit 索引](README.md)

# Code quality 全面檢查 2026-12-29

方法：全站 JS（20 份＋sw.js）／CSS／index.html 靜態掃描＋人手覆核；
tools/audit.js 新增 code quality 自動檢查（死函數、重複字面、散寫 toast 秒數）。

| 項目 | 查咗 | 修咗 | 唔改同原因 |
|---|---|---|---|
| Magic number | 342 處數字（84 種） | 備份上限 16 處、連撳間隔 2 處、toast 長度界線、每日弱項配額、完成一輪題數 4 處入常數 | 索引／parseInt 進制／日期格式／隨機種子常數等就地易明，唔抽 |
| 重複邏輯 | 重複行掃描 | toastSaveFail 16 處、toastRoundDone 8 處、logError 10 處、loadFailHtml 11 處抽 helper | 進度條 HTML 各遊戲狀態唔同，抽共用風險高過收益 |
| 死 code | 514 函數、153 全域變數 | 刪 searchSnippetInline 1 個 | $／$all 有用，唔係死 code |
| 命名／風格 | 全站 | 一致（var＋function、無 arrow/template，初學者易讀） | 唔轉 let/const/arrow，行為風險無收益 |
| 函數長／檔案大 | 22 個函數 ≥80 行；最大 store.js 1218 行 | 冇拆 | 拆檔要改載入次序同全域依賴，風險高；已按模組分 20 份 |
| 巢狀 | 最大縮排 19（store.js toast 模板） | 冇 | 屬字串模板，唔係邏輯巢狀 |
| 錯誤處理 | catch 掃描、空 catch 22 處 | 冇 | 空 catch 全部係清理類（停錄音、revoke URL、選字），失敗無後果 |
| Listener 洩漏 | addEventListener 97 處 | 冇 | 全部綁固定容器／一次性元素，grammarBound 旗防重綁，冇逐卡綁 |
| DOM 查詢 | querySelector 38、getElementById 41 | 冇 | 查詢喺 render 路徑，冇熱循環重複查 |
| 效能熱點 | innerHTML 82 處 | 冇 | 已有首屏上限同分區渲染；量度過先改 |
| CSS | 170 class、重複 selector 14 組 | 冇 | t-* 係動態拼；重複 selector 係 media query 分層，唔係冗餘；!important 1 處 |
| HTML 語意 | index.html 96 行 | 冇 | lang、header/main/nav、aria-label 齊 |
| 註解 | 全站 | helper 加註解 | 註解密度高、講點解唔講做乜，質素合格 |

驗證：node --check 全站 JS、validate-data、tools/audit.js 全過（死函數 0、散寫 toast 秒數 0）。
未實測：真機手感、真出聲。

## CodeQL High（15 個）處理

- Clear text storage（2）：localStorage 存學習進度（學咗／收藏／成績）同介面設定（男女聲／顯示泰文／速度），冇密碼、冇個人資料；加 codeql 抑制註解寫明。
- Client-side XSS（13）：資料係同源 JSON，備份匯入經 validate/sane 清洗，用戶輸入（搜尋字、產生器名字）顯示前 esc() 或 textContent；全站 79 處 innerHTML 寫入統一經 setHtml()，抑制理由寫一處；另修 1 處未 escape 嘅 p.zh。
