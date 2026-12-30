# 中文

## 媽媽記副食品 — 網站與管理後台

寶寶副食品紀錄 App「媽媽記副食品」的網站（首頁、使用者條款、隱私權政策、判斷邏輯說明）與管理後台。純靜態網頁，部署在 GitHub Pages。這份文件分成兩個獨立的部分，請依需求閱讀：

- **[專案報告](#專案報告)**：網站有哪些頁面、後台怎麼登入、為什麼這樣設計。
- **[架設 SOP](#架設-sop)**：在自己電腦上預覽、部署時要填的設定。

這兩部分刻意分開，不要交叉閱讀；報告是背景知識，SOP 是操作手冊。

---

## 專案報告

### 這是什麼

三種頁面：

| 頁面 | 內容 |
|---|---|
| `index.html` | 首頁：App 的介紹、「你的資料只在你手上」的說明、下載最新版（GitHub Release 上的 APK）。上方的頁籤可以在同一頁切換到使用者條款、隱私權政策、判斷邏輯說明（網址會帶 `?doc=`，可以直接分享）。「看我的紀錄」連到 `cloud.html`。右上角的 Google 登入給管理員用，登入後才出現「管理後台」的入口。 |
| `legal.html?doc=terms` / `privacy` / `judgement_guide` | 使用者條款、隱私權政策、判斷邏輯說明的單獨頁面，內容和首頁頁籤是同一份。Google 同意畫面連的是這個網址；隱私權政策的公開網址，將來上架時要填進 Google Play。 |
| `cloud.html` | 看雲端的紀錄：使用者用 Google 登入，瀏覽器直接讀他自己的雲端硬碟，顯示 App 備份在那裡的紀錄。只能看，不能改；不經過後端（只向後端要食材與單位的名稱）。 |
| `admin.html` | 管理後台，六個分頁：公用資料（食材清單與單位的編輯、發布）、App 版本（強制更新門檻與提示文字）、意見回饋、管理員、操作紀錄（只能看）、系統（快取與資料庫的版本、重新載入快取、登出所有裝置）。 |

另外有示範版（`demo/` 中文、`demo-en/` 英文）：畫面和正式版一樣，但不送任何請求到後端，細節見 `demo/README.md`。

### 系統架構

整個專案是一個 git meta-repo（`mama-fufood`）透過 submodule 掛載三個獨立 repo：

```
mama-fufood/                     ← meta-repo，本身不部署
├── mama-fufood-app/             ← Flutter Android App，打包成 APK
├── mama-fufood-web/             ← 本 repo，部署到 GitHub Pages（純靜態 HTML/CSS/JS）
└── router-backend/              ← 好幾個專案共用的後端，部署到 Render（Flask + gunicorn）；
                                    本專案的程式在 apps/mama_fufood/，網址掛在 /mama-fufood
```

沒有任何前端框架或建置流程，`.html`、`.css`、`.js` 直接交給 GitHub Pages。唯一的外部 script 是 Google Identity Services（Google 登入的按鈕）；管理後台的資料都向 router-backend 的 `/mama-fufood/api/admin/*` 讀寫。

### 前端的鎖只是方便，權限在後端

首頁只有管理員登入後才顯示「管理後台」的入口，但這只是方便，不是安全措施：任何人都能直接打開 `admin.html`（沒有登入狀態時，這一頁會直接跳回首頁；登入只在首頁做，按「登出」也會回到首頁）。真正的檢查在後端：`/api/admin/*` 的每一個請求都要帶管理員的 session，而且後端每次都會確認「這個 Email 現在還是不是管理員」；不是管理員的人打後台 API 一律被拒。後端的 CORS 也只允許設定裡的網站來源呼叫後台 API。

### 內容安全政策：只執行自己的 script

每個頁面的 `<head>` 都有一行內容安全政策（`Content-Security-Policy`）：萬一頁面被塞進一段 script（例如顯示的資料漏了跳脫），瀏覽器也不會執行它。

- script 只執行這個網站自己的檔案，首頁與 `cloud.html` 另外允許 Google 登入元件（`https://accounts.google.com/gsi/client`）；HTML 裡的行內 script 與 `onclick` 這類事件屬性一律不執行。所以 `legal.html` 的程式放在 `js/legal.js`，Google 登入元件由 `js/home.js` 載入。
- 連線只允許這個網站自己、後端，以及首頁與 `cloud.html` 的 Google 登入；`cloud.html` 還可以連 Google 雲端硬碟。**改了後端的主機（`js/config.js` 的 `apiBase`）時，`index.html`、`admin.html` 與 `cloud.html` 的 `connect-src` 要一起改**，不然瀏覽器會擋下對新主機的請求。`python3 demo/tools/build.py` 會檢查兩邊一致，不一致就報錯。
- 樣式允許行內寫法（`'unsafe-inline'`）：這是刻意的取捨，後台畫面用了不少 `style="…"`，而行內樣式不能執行程式。
- GitHub Pages 不能自訂回應標頭，所以政策寫在 `<meta>` 裡；`frame-ancestors`（不讓別的網站用 iframe 嵌入）只能用標頭設定，目前沒有。
- 示範版沿用同一份政策；示範版自己加的 script 也放成檔案（由 `demo/tools/build.py` 產生）。

### 看自己的備份：瀏覽器直接讀雲端硬碟

`cloud.html` 不需要後端：用 Google Identity Services 拿到一小時有效的授權之後，直接呼叫 Google Drive API，讀 App 的隱藏區（`mff_*`）與看得到的資料夾。讀法跟 App 一樣（同名的檔案用較新的、刪除的不顯示），所以 App 改了雲端的檔案格式時，`js/cloud.js` 要一起改。

- **只有讀取。** Google 沒有唯讀版的 `drive.appdata` 與 `drive.file`，拿到的授權其實也能寫入。所以整個網站只有 `js/drive.js` 的 `get()` 會連雲端硬碟，而且只送 GET。
- **登入撐得過關掉再打開，最多一小時。** Google 給沒有伺服器的網頁的授權就這麼長，也沒有辦法自己續期。授權與帳號存在 `localStorage`；過了一小時還記得是誰，使用者按一下「繼續」就好。由後端代為續期可以省掉這一下，但伺服器就會經手能讀寫使用者雲端硬碟的授權，所以不做。
- **登出不向 Google 撤銷授權。** 撤銷的是整個 Google Cloud 專案的授權，手機 App 的同步會跟著停掉。
- **讀到的內容只在記憶體**，不存進瀏覽器。內容一律當文字放進畫面，不組 HTML；頁面的安全政策只准連自己、Google 登入與雲端硬碟，以及後端的食材與單位名稱，就算混進奇怪的內容，也送不出去。
- 每一筆是一個小檔案，讀一個大約要一秒，所以同時讀 16 個，正在看的與最近的排前面，邊讀邊顯示。

### 登入：Google 的憑證只用一次

Google 的 ID Token 大約一小時就過期，不能當長期憑證，否則後台開著超過一小時就會在操作中途失效。所以：

- 管理員登入時，網頁把 Google 的憑證送到後端，後端驗證後發一張我們自己的 session token；之後的請求都帶這張（`js/api.js`）。
- session token 存在這個瀏覽器的 `localStorage`，關掉分頁、重新整理都還是登入狀態；滑動式有效期，連續 90 天沒用就過期，而且不論多常用，登入 180 天後都要重新登入。後端回 401 時就清掉，讓使用者重新登入。
- 首頁的 Google 登入，憑證只送到後端確認是不是管理員，用完即丟（隱私權政策寫明）。
- 「系統」分頁有「登出所有裝置」：這個帳號在所有瀏覽器上的後台 session 一次失效（包含這一台），懷疑登入狀態外流時用。
- 「操作紀錄」分頁只能看：後台的每一次修改（不論成功與否）與被拒絕的請求，記下時間、帳號、動作、對象與結果（後端保留 180 天，不記內容與 IP）。
- 登入沒有成功時，不動已經存著的 session token：可能是另一個分頁剛登入的。
- 按「登出」時先清掉這個瀏覽器的 session token，再告訴後端，最多等 10 秒：後端沒有回應時，這個瀏覽器也不會還留著登入狀態。

### 條款與政策是 Markdown，和 App 內建的是同一份

使用者條款、隱私權政策、判斷邏輯說明、資料運用原則的內容在 `legal/*.md`，和 App 內建的文字是同一份，從同一份草案產生，所以網站與 App 不會說兩套話。不要直接改這裡的檔案。

顯示時用自己寫的一支很小的 Markdown 轉換器（`js/md.js`），只處理這些文件用到的語法（標題、段落、清單、粗體、連結、表格、引言、分隔線），不用第三方函式庫，少一個要追版本的外部依賴。內容雖然是我們自己的檔案，仍然**先跳脫 HTML 再轉換**，連結只接受 `http(s)://`。

### 慢回應不能蓋掉新畫面

後台的資料都是非同步讀的。如果在一個請求還沒回來時就切到別的分頁、或按了重新整理，晚到的舊回應可能把新畫面整個重畫掉（例如剛勾好的選項被清空）。`js/admin.js` 對會重畫的區塊各有一個世代計數（`gen`）：每次發出請求就加一，回應回來時如果世代已經不是最新的，就直接丟掉。

### 兩個人同時改，或同一個人連續改

- 「App 版本」與意見回饋的狀態、備註，只送出這次改過的欄位，並附上打開時的內容（`was`）。那個欄位已經被別人改成別的內容時，後端回 409、不儲存，畫面上打的字留著。沒動過的欄位不送，所以開著很久的頁面不會把舊的內容寫回去。
- 分組、食材、單位的每個欄位離開時各自儲存，照順序一個一個送；按「發布」會先等剛才的修改、新增與刪除都做完，有一個沒成功就不發布。同時送出的請求，到達的順序不一定，不排隊的話，舊的內容可能蓋掉新的，發布出去的公用資料也可能少了剛才的修改。
- 每存好一個，「公用資料」就用後端的資料整頁重畫。正在打字的欄位等離開了才重畫；還在存的修改、被拒絕的文字、「新增」還沒送出的內容，重畫之後放回原處。沒有存成功的文字用紅框標出來，改對了才不標；連不上後端的話，再離開一次那個欄位就會重試。勾選與選單沒有存成功時，回到實際存著的樣子，不然看起來會像存好了。

### 強制更新要寫原因

手機的強制更新畫面會顯示「App 版本」裡寫的原因。把最低可用版本調高，或把原本的原因清掉，而存好之後原因會是空白時，儲存前再問一次。這只是提醒，後端不擋。

### 窄螢幕上的清單

視窗寬度 880px 以下時，後台清單的每一列改排成一塊，不用左右捲動：標題列收起來，每一格照自己的 class 決定位置（`css/style.css` 的 `.console`），從內容看不出是什麼的欄位（排序、分組）在旁邊寫出名稱。

### 後端在休眠時

Render 免費方案閒置 15 分鐘會休眠，喚醒約 1 分鐘。所以每個請求最多等 75 秒；連不上時顯示「連不上後端（可能正在喚醒，請等一下再試）」，登入時也先說明「後端可能正在喚醒，最多約一分鐘」，不會讓人以為壞掉了。

Google 登入的 script 如果載入失敗（例如被擋廣告的外掛擋掉），頁面會直接說明原因，而不是只留一塊空白。

### 檔案結構

```
index.html              首頁
legal.html              條款、政策、判斷邏輯說明（?doc= 指定哪一份）
admin.html              管理後台
cloud.html              看雲端的紀錄
css/style.css           樣式（跟著系統的深淺色）
css/cloud.css           看備份那一頁的樣式
data/                   食材與單位的名稱，App 內建的那一份原樣複製；App 換了新的就再複製一次
js/
  ├── config.js          網站設定：後端網址、Google 用戶端 ID、Google Play 網址、APK 版本
  ├── api.js             呼叫後端、保存管理員 session
  ├── md.js              很小的 Markdown 轉換器（先跳脫 HTML）
  ├── legal.js           legal.html 依 ?doc= 顯示哪一份文件
  ├── home.js            首頁的頁籤、Google 登入與後台入口
  ├── admin.js           管理後台的六個分頁
  ├── drive.js          登入與讀取雲端硬碟（只送 GET）
  ├── cloud_view.js     看備份那一頁的框架，以及照片
  ├── month.js          月曆
  └── cloud.js          看雲端的紀錄
legal/                  條款、政策、判斷邏輯說明、資料運用原則、政策版本（和 App 內建的是同一份）
demo/、demo-en/         示範版（中文、英文）與它的產生工具 demo/tools/build.py
tools/serve_local.py    本機預覽，接上本機後端與測試用的 Google 用戶端（不改磁碟上的檔案）
favicon.png、apple-touch-icon.png、icon_256.png   圖示
.nojekyll               讓 GitHub Pages 原樣提供檔案，不經過 Jekyll 處理
```

### 已知限制

- 還沒有上架 Google Play：`js/config.js` 的 `playUrl` 是空的，首頁顯示「目前尚未在 Google Play 上架」。
- 這個 repo 裡沒有測試。網頁、管理後台與示範版的端對端測試在 [mama-fufood-playwright](https://github.com/beethoreven/mama-fufood-playwright)，改了之後到那裡跑一次（`demo/tools/build.py` 只檢查示範版與設定的一致性）。
- 管理後台要後端醒著才能用；後端剛喚醒時，第一個動作可能要等將近一分鐘。
- 本機預覽管理後台要用 `tools/serve_local.py`（見 SOP Part A）：它在送出時換掉後端網址、Google 用戶端與 `connect-src`，不改磁碟上的檔案。直接用 `python3 -m http.server` 預覽時，登入與後台連的是正式的設定。

---

# 架設 SOP / Setup Guide

## Part A. 在自己的電腦上預覽

### 1. 啟動本機網頁伺服器

需要 Python 3（只用它內建的網頁伺服器）。

```bash
cd mama-fufood-web
python3 -m http.server 8003
```

瀏覽器打開 `http://localhost:8003`。首頁、條款與政策不需要後端，打開就看得到；示範版在 `http://localhost:8003/demo/` 與 `http://localhost:8003/demo-en/`。

本機預覽的預設埠號是 `8003`。Google 登入會連埠號一起比對「已授權的 JavaScript 來源」，換埠號的話，下面第 2 步測試用用戶端的來源與本機後端的 `MAMA_FUFOOD__ALLOWED_ORIGINS` 都要跟著改。

按 `Control + C` 停止網頁伺服器。

### 2.（要試管理後台時）接上本機的後端

1. 要試登入，在 Google Cloud 另外建一個**測試用**的 OAuth 用戶端（Google Auth Platform → 用戶端 → 建立用戶端 → 網頁應用程式，名稱例如 `mama-fufood-web-local`），把 `http://localhost:8003` 加進它的「已授權的 JavaScript 來源」。**不要把 localhost 加進正式的用戶端**：正式用戶端授權本機來源，等於讓任何人在自己電腦上的頁面都能用它要求登入。
2. 照 router-backend 的 README（「本機」一節）把後端跑起來，媽媽記副食品在 `/mama-fufood` 底下。`router-backend/.env` 填好下表的五個變數：`MAMA_FUFOOD__GOOGLE_CLIENT_ID` 用第 1 步測試用用戶端的 ID，`MAMA_FUFOOD__ALLOWED_ORIGINS` 填 `http://localhost:8003`。
3. 先停掉第 1 節的網頁伺服器，改用這支工具預覽（一樣是 `http://localhost:8003`）：

   ```bash
   python3 tools/serve_local.py
   ```

   它和 `python3 -m http.server` 一樣提供這個資料夾的檔案，只在送出時換掉三個地方：`js/config.js` 的 `googleClientId` 換成 `router-backend/.env` 的 `MAMA_FUFOOD__GOOGLE_CLIENT_ID`、`apiBase` 換成本機後端（預設 `http://localhost:5010/mama-fufood`），`index.html`、`admin.html` 與 `cloud.html` 內容安全政策的 `connect-src` 加上本機後端。磁碟上的檔案不會被改，所以不用改回來，也不會不小心提交本機的設定。後端不在 5010 時加 `--backend <網址>`；`.env` 不在預設位置（和這個資料夾同一層的 `router-backend/.env`）時加 `--env <路徑>`。
4. 重新整理首頁 → 右上角用 `MAMA_FUFOOD__FIRST_ADMIN_EMAIL` 的帳號登入 → 出現「管理後台」。

本機後端要的環境變數（寫在 `router-backend/.env`，不進 git）：

| 變數 | 必填 | 說明 |
|---|---|---|
| `MAMA_FUFOOD__DATABASE_URL` | 必填 | 本機 Postgres 資料庫的連線字串 |
| `MAMA_FUFOOD__GOOGLE_CLIENT_ID` | 必填 | 測試用 OAuth 用戶端的 ID（和本機 `js/config.js` 的 `googleClientId` 同一個） |
| `MAMA_FUFOOD__SESSION_SECRET` | 必填 | 一串亂數（`python3 -c "import secrets; print(secrets.token_hex(32))"`） |
| `MAMA_FUFOOD__ALLOWED_ORIGINS` | 必填 | `http://localhost:8003` |
| `MAMA_FUFOOD__FIRST_ADMIN_EMAIL` | 必填 | 第一位管理員的 Google 帳號 Email |

---

## Part B. 部署到 GitHub Pages

上線要和後端、App、Google Cloud 互相填網址與用戶端 ID，所以完整步驟集中寫在 meta repo [`mama-fufood`](https://github.com/beethoreven/mama-fufood) README 的「上線 SOP」，照那份的順序做（網站是 Part B3 與 Part F）。GitHub Pages 本身的設定：

1. repo 的 **Settings → Pages**。
2. **Build and deployment → Source** 選 **Deploy from a branch**。
3. **Branch** 選 `main`、資料夾選 `/ (root)` → **Save**。
4. 一兩分鐘後打開 `https://mama-fufood.github.io/mama-fufood-web/` 看得到首頁。之後每次推上 `main`，Pages 會自動更新。

GitHub 免費方案的 Pages 只能用在**公開**的 repo。

改了 `index.html`、`admin.html`、`js/home.js`、`js/admin.js`、`js/config.js`、`legal/` 之後，提交前跑一次示範版的產生工具（它也會檢查 `apiBase` 和 `connect-src` 一致）：

```bash
python3 demo/tools/build.py
```

---

## Part C. 設定值總覽（`js/config.js`）

這些值都不是秘密（用戶端 ID 本來就會出現在網頁裡），但每個部署的設定不同，部署前要填好再推上去。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `apiBase` | 必填 | 後端網址，例如 `https://router-backend-3hl2.onrender.com/mama-fufood`，**結尾不要斜線**。主機改了，`index.html`、`admin.html`、`cloud.html` 的 `connect-src` 要一起改。 |
| `googleClientId` | 要用 Google 登入時必填 | Google Cloud「網頁應用程式」用戶端 ID（和後端的 `MAMA_FUFOOD__GOOGLE_CLIENT_ID` 是同一個）。空白時不顯示登入按鈕。 |
| `playUrl` | 選填 | 上架後填 Google Play 的網址；空白時首頁顯示「目前尚未在 Google Play 上架」。 |
| `apkVersion` | 選填 | 首頁「下載最新版媽媽記副食品」連到 `mama-fufood-app` 的 GitHub Release `v<版本號>` 上的 `mama-fufood-<版本號>.apk`，旁邊顯示版本號。先建立 Release 再改這裡；空白時不顯示。 |

---

# English

## Mama's Baby Food Log — Website and Admin Console

The website (home page, terms of use, privacy policy, judgement logic) and admin console for *媽媽記副食品* ("Mama's Baby Food Log"), an app for logging a baby's complementary food. Plain static pages, deployed on GitHub Pages. This document has two independent parts; read whichever you need:

- **[Project Report](#project-report)**: what pages the site has, how the admin console signs in, and why it's designed this way.
- **[Setup Guide](#setup-guide)**: previewing on your own computer and the settings to fill in when deploying.

The two parts are deliberately separate; don't read them interleaved. The report is background; the guide is the manual.

---

## Project Report

### What This Is

Three kinds of pages:

| Page | Content |
|---|---|
| `index.html` | Home: an introduction to the app, an explanation that "your data stays with you", and a download link for the latest version (the APK on GitHub Releases). Tabs at the top switch, on the same page, to the terms of use, privacy policy and judgement logic (the URL carries `?doc=`, so it can be shared directly). 「看我的紀錄」 leads to `cloud.html`. Google sign-in at the top right is for admins, who get the "管理後台" (admin console) link. |
| `legal.html?doc=terms` / `privacy` / `judgement_guide` | Standalone pages for the terms of use, privacy policy and judgement logic, with the same content as the home page tabs. The Google consent screen links to these URLs; the privacy policy's public URL will go into Google Play when the app is listed. |
| `cloud.html` | Reading one's own records: the user signs in with Google and the browser reads the backup the app keeps in their own Drive. Read-only, and not through the backend (which only supplies the names of foods and units). |
| `admin.html` | The admin console, with six tabs: Public data (editing and publishing the food list and units), App version (forced-update threshold and message), Feedback, Admins, Audit log (read-only), System (cache and database versions, reloading the cache, signing out all devices). |

There is also a demo (`demo/` in Chinese, `demo-en/` in English): it looks the same as the real site but sends no requests to the backend; see `demo/README.md` for details.

### System Architecture

The project is a git meta-repo (`mama-fufood`) that mounts three independent repos as submodules:

```
mama-fufood/                     ← meta-repo, not deployed itself
├── mama-fufood-app/             ← the Flutter Android app, built as an APK
├── mama-fufood-web/             ← this repo, deployed to GitHub Pages (plain static HTML/CSS/JS)
└── router-backend/              ← backend shared by several projects, deployed to Render (Flask + gunicorn);
                                    this project's code is in apps/mama_fufood/, mounted at /mama-fufood
```

There is no front-end framework or build step; the `.html`, `.css` and `.js` files go straight to GitHub Pages. The only external script is Google Identity Services (the Google sign-in button); the admin console reads and writes all its data through router-backend's `/mama-fufood/api/admin/*`.

### The Front-End Lock Is a Convenience; Permissions Live in the Backend

The home page only shows the "Admin console" entry after an admin signs in, but that is a convenience, not a security measure: anyone can open `admin.html` directly (without a signed-in session the page sends you back to the home page; signing in only happens on the home page, and "Sign out" also returns there). The real check is in the backend: every `/api/admin/*` request must carry an admin session, and the backend checks every time that "this email is still an admin right now"; anyone else calling the admin API is refused. The backend's CORS also only lets the configured website origin call the admin API.

### Content Security Policy: Only Run Our Own Scripts

Every page has a content security policy (`Content-Security-Policy`) in `<head>`: even if a script got injected into a page (for example, displayed data missed escaping), the browser wouldn't run it.

- Scripts only run from this site's own files, plus the Google sign-in widget (`https://accounts.google.com/gsi/client`) on the home page and `cloud.html`; inline scripts and event attributes like `onclick` never run. That's why `legal.html`'s code is in `js/legal.js` and the Google sign-in widget is loaded by `js/home.js`.
- Connections are only allowed to this site, the backend, and Google sign-in on the home page and `cloud.html`; `cloud.html` may also reach Google Drive. **When the backend host changes (`apiBase` in `js/config.js`), `connect-src` in `index.html`, `admin.html` and `cloud.html` must change with it**, or the browser blocks requests to the new host. `python3 demo/tools/build.py` checks that the two agree and fails if they don't.
- Inline styles are allowed (`'unsafe-inline'`): this is a deliberate trade-off, because the admin screens use many `style="…"` attributes, and inline styles can't run code.
- GitHub Pages can't set custom response headers, so the policy is in a `<meta>` tag; `frame-ancestors` (stopping other sites from embedding the page in an iframe) only works as a header and isn't set.
- The demo uses the same policy; scripts the demo adds are files too (generated by `demo/tools/build.py`).

### Reading One's Own Backup: The Browser Goes Straight to Drive

`cloud.html` needs no backend: Google Identity Services gives it a permission that lasts an hour, and it calls the Google Drive API itself, reading the app's hidden area (`mff_*`) and the folder one can see. It follows the app's own rules (of two files of the same name the later one counts, deleted ones are left out), so when the app changes the format of its files in the cloud, `js/cloud.js` changes with it.

- **It only reads.** Google has no read-only form of `drive.appdata` and `drive.file`: the permission would allow writing as well. So `get()` in `js/drive.js` is the only code on the site that talks to Drive, and it sends nothing but GET.
- **Signing in survives closing the page, for up to an hour.** That is how long Google's permission lasts for a page without a server, and nothing can renew it. The permission and the account are kept in `localStorage`; after the hour the page still knows who it was, and one click on 「繼續」 (carry on) is enough. The backend could renew it instead, but then the server would handle permissions that can read and write its users' Drives, so it doesn't.
- **Signing out doesn't revoke the permission at Google.** Revoking takes it away from the whole Google Cloud project, and the phone app's sync would stop.
- **What is read stays in memory** and is never stored in the browser. It goes into the page as text, never as HTML, and the page's security policy only allows connections to the site itself, Google sign-in and Drive, plus the names of foods and units from the backend, so even odd content can't send anything out.
- Every record is a small file that takes about a second, so 16 are read at a time, the ones on screen and the latest first, and shown as they arrive.

### Sign-in: Google's Credential Is Used Once

A Google ID Token expires in about an hour and can't serve as a long-lived credential, or the admin console would fail mid-task after being open for over an hour. So:

- When an admin signs in, the page sends Google's credential to the backend, which verifies it and issues our own session token; every later request carries that token (`js/api.js`).
- The session token is kept in this browser's `localStorage`, so closing the tab or reloading keeps you signed in; it has a sliding expiry of 90 days without use, and ends 180 days after signing in however often it is used. When the backend answers 401, it's cleared and the user signs in again.
- For the home page's Google sign-in, the credential is only sent to the backend to check whether the user is an admin and is then discarded (stated in the privacy policy).
- The "System" tab has "Sign out all devices": every admin session of this account in every browser (including this one) becomes invalid at once, for when a sign-in may have leaked.
- The "Audit log" tab is read-only: every change in the console (successful or not) and every refused request is recorded with the time, account, action, target and result (kept by the backend for 180 days, without content or IP).
- A sign-in that fails leaves the stored session token alone: another tab may have just signed in.
- "Sign out" clears this browser's session token first and tells the backend after, waiting at most 10 seconds, so the browser doesn't stay signed in when the backend doesn't answer.

### Terms and Policies Are Markdown, the Same Files the App Ships

The terms of use, privacy policy, judgement logic and data-use principles live in `legal/*.md`, the same text the app has built in, generated from the same drafts, so the website and the app never say different things. Don't edit the files here directly.

They're rendered with a very small home-made Markdown converter (`js/md.js`) that only handles the syntax these documents use (headings, paragraphs, lists, bold, links, tables, blockquotes, horizontal rules), with no third-party library, which is one less external dependency to keep up to date. Even though the content is our own, it is **HTML-escaped before conversion**, and links only accept `http(s)://`.

### A Slow Response Must Not Overwrite a Newer Screen

The console reads all its data asynchronously. If you switch tabs or press reload while a request is still pending, a late old response could redraw the whole new screen (for example clearing options you just ticked). `js/admin.js` keeps a generation counter (`gen`) for each area that redraws: it goes up with every request, and a response whose generation is no longer the latest is simply dropped.

### Two People Editing at Once, or One Person Editing Quickly

- App version, and the status and note of a feedback report, send only the fields that were changed, along with what each held when the page was drawn (`was`). If someone else has changed that field to something else meanwhile, the backend answers 409 and saves nothing; what was typed stays on the page. Untouched fields aren't sent, so a page left open for a long time can't put old values back.
- Every field of a group, food or unit saves itself when it is left, one request at a time and in order; "Publish" waits for the changes, additions and deletions just made and doesn't go ahead if one of them failed. Requests sent together can arrive in any order: without the queue an older text could replace a newer one, or the published data could miss the last edit.
- After each save, "Public data" is drawn again from the backend's data. A field being typed in is left alone until the cursor leaves it; changes still being saved, text that was refused and additions not sent yet are put back after the redraw. Text that couldn't be saved gets a red outline until it is corrected; when the backend couldn't be reached, leaving that field once more tries again. A checkbox or menu that couldn't be saved goes back to what is stored, because left as it was it would look saved.

### A Required Update Needs a Reason

The required-update screen on phones shows the reason written under "App version". When the minimum version is raised, or the reason that was there is cleared, and the reason would end up blank, the console asks once more before saving. It's a reminder only; the backend doesn't refuse it.

### Lists on a Narrow Screen

In a window 880px wide or less, each row of the console's lists becomes a block, so nothing has to be scrolled sideways: the header row is hidden, each cell is placed by its class (`.console` in `css/style.css`), and fields that their content doesn't explain (order, group) have their name next to them.

### When the Backend Is Asleep

Render's free plan sleeps after 15 idle minutes and takes about a minute to wake. So every request waits up to 75 seconds; when it can't connect it shows "Can't reach the backend (it may be waking up; please wait and try again)", and sign-in first explains "the backend may be waking up, up to about a minute", so nobody thinks it's broken.

If the Google sign-in script fails to load (for example, blocked by an ad blocker), the page says why instead of leaving a blank space.

### File Layout

```
index.html              home page
legal.html              terms, policy, judgement logic (?doc= picks which)
admin.html              admin console
cloud.html              reading one's own records
css/style.css           styles (follow the system's light/dark mode)
css/cloud.css           styles of the backup page
data/                   names of foods and units, copied as they are from the app; copy them again when the app's change
js/
  ├── config.js          site settings: backend URL, Google client ID, Google Play URL, APK version
  ├── api.js             backend calls, keeping the admin session
  ├── md.js              very small Markdown converter (escapes HTML first)
  ├── legal.js           which document legal.html shows for ?doc=
  ├── home.js            the home page's tabs, Google sign-in and console entry
  ├── admin.js           the admin console's six tabs
  ├── drive.js          signing in to and reading Drive (GET only)
  ├── cloud_view.js     the frame of the backup page, and its photos
  ├── month.js          the calendar
  └── cloud.js          reading one's own records
legal/                  terms, policy, judgement logic, data-use principles, policy version (the same files the app ships)
demo/, demo-en/         the demo (Chinese, English) and its generator demo/tools/build.py
tools/serve_local.py    local preview wired to a local backend and the test Google client (files on disk unchanged)
favicon.png, apple-touch-icon.png, icon_256.png   icons
.nojekyll               makes GitHub Pages serve files as they are, without Jekyll
```

### Known Limitations

- Not yet on Google Play: `playUrl` in `js/config.js` is empty and the home page says "not yet available on Google Play".
- This repo has no tests of its own. The end-to-end tests for the pages, the admin console and the demo are in [mama-fufood-playwright](https://github.com/beethoreven/mama-fufood-playwright); run them there after a change (`demo/tools/build.py` only checks the demo and the settings for consistency).
- The admin console needs the backend awake; right after it wakes, the first action may take close to a minute.
- Previewing the admin console locally uses `tools/serve_local.py` (see Setup Guide Part A): it swaps the backend URL, the Google client and `connect-src` as it serves them, without changing the files on disk. When previewing with plain `python3 -m http.server`, sign-in and the console use the production settings.

---

# Setup Guide

## Part A. Preview on Your Own Computer

### 1. Start a Local Web Server

You need Python 3 (only its built-in web server is used).

```bash
cd mama-fufood-web
python3 -m http.server 8003
```

Open `http://localhost:8003` in a browser. The home page, terms and policies need no backend and show right away; the demo is at `http://localhost:8003/demo/` and `http://localhost:8003/demo-en/`.

The default port for local previews is `8003`. Google sign-in compares the port too when checking "Authorized JavaScript origins", so if you use another port, change both the test client's origin in step 2 below and the local backend's `MAMA_FUFOOD__ALLOWED_ORIGINS` to match.

Press `Control + C` to stop the web server.

### 2. (To Try the Admin Console) Connect to a Local Backend

1. To try sign-in, create a separate **test** OAuth client in Google Cloud (Google Auth Platform → Clients → Create client → Web application, named e.g. `mama-fufood-web-local`) and add `http://localhost:8003` to its "Authorized JavaScript origins". **Don't add localhost to the production client**: authorizing a local origin on the production client would let a page on anyone's own computer request sign-in with it.
2. Run the backend per router-backend's README (the local section); 媽媽記副食品 is under `/mama-fufood`. Fill in the five variables in the table below in `router-backend/.env`: `MAMA_FUFOOD__GOOGLE_CLIENT_ID` is the test client's ID from step 1, and `MAMA_FUFOOD__ALLOWED_ORIGINS` is `http://localhost:8003`.
3. Stop the web server from section 1 and preview with this tool instead (still `http://localhost:8003`):

   ```bash
   python3 tools/serve_local.py
   ```

   It serves this folder just like `python3 -m http.server`, but swaps three things as it serves them: `googleClientId` in `js/config.js` becomes `MAMA_FUFOOD__GOOGLE_CLIENT_ID` from `router-backend/.env`, `apiBase` becomes the local backend (default `http://localhost:5010/mama-fufood`), and the local backend is added to `connect-src` in the content security policy of `index.html`, `admin.html` and `cloud.html`. The files on disk aren't changed, so there's nothing to change back and no way to commit local settings by accident. Add `--backend <URL>` if the backend isn't on 5010, and `--env <path>` if the `.env` isn't in its default place (`router-backend/.env` next to this folder).
4. Reload the home page → sign in at the top right with the `MAMA_FUFOOD__FIRST_ADMIN_EMAIL` account → "Admin console" appears.

Environment variables the local backend needs (in `router-backend/.env`, not committed):

| Variable | Required | Description |
|---|---|---|
| `MAMA_FUFOOD__DATABASE_URL` | Required | Connection string of a local Postgres database |
| `MAMA_FUFOOD__GOOGLE_CLIENT_ID` | Required | The test OAuth client's ID (the same as `googleClientId` in the local `js/config.js`) |
| `MAMA_FUFOOD__SESSION_SECRET` | Required | A random string (`python3 -c "import secrets; print(secrets.token_hex(32))"`) |
| `MAMA_FUFOOD__ALLOWED_ORIGINS` | Required | `http://localhost:8003` |
| `MAMA_FUFOOD__FIRST_ADMIN_EMAIL` | Required | The Google account email of the first admin |

---

## Part B. Deploy to GitHub Pages

Going live means filling in each other's URLs and client IDs across the backend, the app and Google Cloud, so the full steps are collected in the "Setup Guide" of the meta repo [`mama-fufood`](https://github.com/beethoreven/mama-fufood)'s README; follow them in that order (the website is Part B3 and Part F). GitHub Pages itself:

1. The repo's **Settings → Pages**.
2. **Build and deployment → Source**: **Deploy from a branch**.
3. **Branch**: `main`, folder `/ (root)` → **Save**.
4. A minute or two later, `https://mama-fufood.github.io/mama-fufood-web/` shows the home page. From then on, every push to `main` updates Pages automatically.

GitHub Pages on the free plan only works for **public** repos.

After changing `index.html`, `admin.html`, `js/home.js`, `js/admin.js`, `js/config.js` or `legal/`, run the demo generator before committing (it also checks that `apiBase` and `connect-src` agree):

```bash
python3 demo/tools/build.py
```

---

## Part C. Settings Overview (`js/config.js`)

None of these values are secret (the client ID appears in the web page anyway), but every deployment differs, so fill them in before pushing.

| Field | Required | Description |
|---|---|---|
| `apiBase` | Required | The backend URL, e.g. `https://router-backend-3hl2.onrender.com/mama-fufood`, **no trailing slash**. If the host changes, `connect-src` in `index.html`, `admin.html` and `cloud.html` must change with it. |
| `googleClientId` | Required for Google sign-in | The Google Cloud "Web application" client ID (the same as the backend's `MAMA_FUFOOD__GOOGLE_CLIENT_ID`). When empty, no sign-in button is shown. |
| `playUrl` | Optional | The Google Play URL once listed; when empty, the home page says "not yet available on Google Play". |
| `apkVersion` | Optional | The home page's "Download the latest 媽媽記副食品" links to `mama-fufood-<version>.apk` on the `v<version>` GitHub Release of `mama-fufood-app` and shows the version next to it. Create the Release first, then change this; when empty, nothing is shown. |
