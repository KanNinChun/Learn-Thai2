# Audit 2026-12-28 分類 bar snap 返開頭

用戶（手機）：橫向 scroll 分類 bar 去到後面分類，click 完條 bar snap 返最開頭，要重新橫 scroll；頁面亦跳返開頭。

## 原因
- 主因（bar 橫向）：分類 chip 係 hash route，撳分類觸發 render() 全頁 re-render，新 chiprow DOM 嘅 scrollLeft 天然係 0，冇人還原；renderCategory 仲用 scrollIntoView({inline:"center"}) 將 active chip 拉去中間，位置同用戶原本掃到嘅地方唔同。
- 次因（垂直）：app.js render() 無條件 window.scrollTo(0,0)。
- 詞語頁 stage/group chip 係 in-page re-render，同樣重置兩條 bar，stage handler 仲明文 scrollTo(0,0)。
- 俚語頁本身淨換清單（bar 唔重 render），但入頁用 scrollIntoView center。

## 修法
- ui.js 新增 captureChipState/restoreChipState/ensureActiveChipsVisible/restoreChipStateSoon：切換前記低每條 bar scrollLeft＋垂直位置，re-render 後還原；active chip 已可見完全唔郁，唔可見先最少移動。
- app.js render() 分辨：同頁分類切換（sentences↔category）保留 bar 位置、垂直停喺內容開頭（sticky bar 下面，唔停新內容中間）；返回上一頁（popstate）還原離開位置連 bar；真換頁（tab／新頁）先 scrollTo(0,0)。history.scrollRestoration 改 manual。
- 詞語 stage 切換：stage bar 保留、group bar 新組由開頭、唔跳頂；group 切換兩條 bar 都保留。
- 俚語入頁改 ensureActiveChipsVisible，唔再 center。

## 全站 sweep（in-page 切換逐處）
- 句子分類 chip bar：修（hash route 同頁切換）。
- 詞語 stage／group chip bar：修。
- 俚語分類 chip bar：本身保留，入頁 center 改最少移動。
- 練習難度 chip、造句分類下拉、generator 下拉：re-render 唔嗌 scrollTo，瀏覽器保留位置，冇 snap，唔使改。
- 詞彙測驗下一題 scrollTo(0,0)：新題目去頂係刻意，保留。
- 搜尋面板 scrollIntoView：開搜尋捲去面板係刻意，保留。

## Probe
Node DOM stub 載入 ui.js 真 helper：bar scrollLeft=420 撳分類 re-render 後保持 420；垂直由深處停內容開頭 144；active 已可見 bar 唔郁；active 喺畫面外最少移動到啱啱可見（628）。validate-data 全過（1057/1591/787/673/id 5487）。未驗：真機觸控橫掃手感、sticky bar 實際停位。
