# Audit 2026-12-28 — 練習列表＋各自一頁、確認取消掣

用戶要求：練習頁咁樣 design UI 唔好，每個練習／遊戲一 click
開自己一頁新，唔影響其他嘢；重置進度確認冇「否」掣，要加
取消，其他同類兩步確認一齊檢查；逐個細節檢查（每個確認有
取消、每個遊戲頁有返回、進度數字一致、toast 定版、手機桌面
對齊、無孤兒入口）。

## 改咗咩

- `#/practice` 淨係列表：六張卡由易到難（今日溫習 → 認詞配對
  → 聽音揀意思 → 詞彙測驗 → 造句練習 → 聽寫拼音），每張顯示
  進度摘要（未開始／已學 x／1057 句／已做答啱／做過次數最佳
  成績）。列表唔預載任何題池，撳邊項先入邊頁載邊樣。
- 六項各自路由頁：`#/practice/review`、`match`、`listen`、
  `quiz`、`exercises`、`dict`。造句練習唔再嵌喺列表中間，
  自己一頁；離開再返保留而家嗰題同已砌詞牌。
- 每個子頁頁頂有可見「← 返練習列表」＋ header 返回掣
  （aria-label「返回練習列表」）返列表。
- 舊連結跳轉：`#/review` → `#/practice/review`、
  `#/quiz` → `#/practice/quiz`、
  `#/grammar/exercises` → `#/practice/exercises`。
  進度欄位（lp／gm／quiz／ex）、收藏 key、備份格式全部冇郁。
- 入口掃尾：主頁今日溫習卡、學習路線測驗、文法頁造句卡、
  測驗頁尾造句連結、搜尋（「練習／遊戲／配對／聽音／聽寫」
  出六項入口，測驗／造句搜尋入口改新路由）全部指新頁，
  冇孤兒入口指舊路由（舊路由淨係做跳轉）。
- 兩步確認加取消（四處＋一處本來已有）：
  造句重置、學習遊戲重置（共用 `resetButtonsHtml`：取消＋
  確認清零）、選單清除全部學習進度、收藏頁清除顯示唔到嘅
  舊記錄（原本一撳即刪，今次加埋兩步確認＋取消）；
  備份還原確認框本來已有取消。撳取消即還原，toast／訊息
  講明進度冇郁；鍵盤操作焦點落「取消」。

## 兩輪 audit

### 第一輪（build＋audit＋probe）

- Audit verdict pass；content critique P1：今日溫習同詞彙
  測驗頁面本身冇可見返回（得 header 箭咀）。已修：六頁
  統一加「← 返練習列表」文字連結。
- `node --check` 全部 JS 過；`node tools/validate-data.js`
  全部通過（句子 1057、詞庫詞 1591、id 5487）。

### 第二輪（修完再 build＋audit＋逐頁 probe）

- Audit verdict pass，content critique 無 findings，
  先前 P1 已 resolved；手機 overflow 0、console error 0。
- Probe（手機 390px）逐頁撳晒：列表六卡次序同進度摘要啱、
  冇嵌造句區；六項逐個入頁、逐個撳「← 返練習列表」返到
  列表。截圖逐張睇過，卡片兩欄對齊、冇遮擋。
- 進度數字一致：列表溫習卡「已學 0／1057 句」對溫習頁
  「仲有 1057 句未標記學咗」；造句砌啱一題後頁面
  「累計已做 1 題・答啱 1 題」對返列表卡「已做 1 題，
  答啱 1 題」，桌面 reload 後數字保留（localStorage 冇郁）。
- 取消掣實測：造句重置撳「取消」後進度保留 1 題、掣還原
  「重置進度」；認詞配對重置取消同樣還原；選單清除全部
  撳取消後掣還原、訊息「已取消，學習進度冇郁」。
- Toast 定版冇改：警告金「確認清零？」同提示藍「已取消
  重置」右下角堆疊、左彩條圓 icon、向右滑出，截圖確認。
- 桌面（1440px）列表六卡兩欄對齊（bbox 同行同高），
  進度摘要同手機一致。
- 搜尋「練習」出六項入口，次序同列表一致，全部新路由。

## 未驗／限制

- 舊連結跳轉冇喺 probe 直接開 hash 驗（probe 冇改 hash
  嘅操作、本機冇瀏覽器 binary）：靠 app.js 路由 code 對照
  （三條舊路由各自 `location.hash` 跳新頁，新頁本身已逐頁
  probe 過；`#/grammar/exercises` 跳轉係原有已上站行為，
  今次冇改嗰行邏輯，只改目標頁由列表捲動變獨立頁）。
- 真機泰文語音出聲未驗（audit 環境冇泰文語音，頁頂有提示；
  今次冇改朗讀邏輯）。
- 收藏頁清除舊記錄嘅取消掣冇實測（要先有對唔返內容嘅
  舊拆詞記錄先出嗰個掣，probe 環境冇）；code 同其他三處
  同一做法，source 對照過。

## Release workflow（同日加）

- `.github/workflows/release.yml`：只喺手動
  `workflow_dispatch`（輸入版本號、只限 main）或者推 `v*`
  tag 先觸發，平日 push 唔出 tag。權限淨 `contents: write`，
  唔寫入 secret，用內置 token；同版本 release 已存在唔覆寫。
- 本地照 workflow 步驟打包驗證：zip 27 個檔案
  （index.html、sw.js、assets/ 25 個運行檔），1.4MB，
  清單冇 .md／audits／tools／.github／.harness／.env／
  sync record，乾淨。YAML 解析過，觸發條件只有
  workflow_dispatch 同 push tags v*。
- 未驗：workflow 未喺 GitHub 真行過（要 merge 入 main
  之後手動 run 一次先知）；唔好為驗證亂出正式版本 tag。
