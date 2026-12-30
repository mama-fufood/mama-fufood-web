// 首頁:右上角的 Google 登入給管理員用,登入後才出現後台入口。登入憑證會送到後端確認是不是管理員,
// 用完即丟(隱私權政策第二條)。每個人自己的紀錄在 cloud.html,那一頁自己登入,跟後端無關。
(function () {
  const cfg = window.MFF_CONFIG;
  const api = window.mffApi;
  const $ = (id) => document.getElementById(id);

  if (cfg.playUrl) {
    $("play").innerHTML = "";
    const a = document.createElement("a");
    a.href = cfg.playUrl;
    a.className = "btn primary";
    a.textContent = "到 Google Play 下載";
    $("play").appendChild(a);
  }

  if (cfg.apkVersion) {
    const v = cfg.apkVersion;
    const a = $("apk-link");
    a.href = `https://github.com/beethoreven/mama-fufood-app/releases/download/v${v}/mama-fufood-${v}.apk`;
    $("apk-version").textContent = `版本 ${v}`;
    $("apk").hidden = false;
  }

  // 介紹與三份文件用頁籤切換,不換頁。網址帶 ?doc=privacy 這類參數時直接打開那一份,
  // 切換頁籤時也更新網址,方便複製連結。legal.html 仍保留給 Google 同意畫面的連結用。
  const DOCS = { terms: "使用者條款", privacy: "隱私權政策", judgement_guide: "判斷邏輯說明" };
  const loaded = {};
  async function showTab(doc) {
    // hasOwnProperty:?doc=constructor 這類名稱是每個物件都有的屬性,不能當成有這份文件。
    if (!Object.prototype.hasOwnProperty.call(DOCS, doc)) doc = "";
    for (const b of $("tabs").querySelectorAll("button")) b.classList.toggle("active", b.dataset.doc === doc);
    $("intro").hidden = !!doc;
    $("doc").hidden = !doc;
    document.title = doc ? DOCS[doc] + " - 媽媽記副食品" : "媽媽記副食品";
    history.replaceState(null, "", doc ? "?doc=" + doc : location.pathname);
    if (!doc) return;
    // 還停在這個頁籤才畫上去:載入得慢的那一份,不論成功或失敗,都不能蓋掉後來打開的頁籤。
    const show = (html) => {
      if (!$("doc").hidden && document.querySelector("#tabs button.active").dataset.doc === doc) $("doc").innerHTML = html;
    };
    if (!loaded[doc]) {
      $("doc").innerHTML = '<p class="muted">載入中…</p>';
      try {
        const r = await fetch("legal/" + doc + ".md", { cache: "no-cache" });
        if (!r.ok) throw new Error();
        loaded[doc] = window.renderMarkdown(await r.text());
      } catch (e) {
        return show("<p>載入失敗，請重新整理。</p>");
      }
    }
    show(loaded[doc]);
  }
  $("tabs").onclick = (ev) => {
    const b = ev.target.closest("button");
    if (b) showTab(b.dataset.doc);
  };
  showTab(new URLSearchParams(location.search).get("doc") || "");

  // 存著登入狀態時,後台入口馬上出現:後端可能要一分鐘才醒,那一分鐘裡管理員還是登入的。
  // 只有後端明確拒絕(401、403)才換回登入按鈕;後台本身每個請求都會再確認一次。
  async function showAdmin() {
    $("admin-link").hidden = false;
    $("gsi").hidden = true;
    try {
      const me = await api.call("GET", "/api/admin/me");
      $("account").textContent = me.email;
    } catch (e) {
      if (e.status !== 401 && e.status !== 403) return;
      $("admin-link").hidden = true;
      $("gsi").hidden = false;
    }
  }

  async function onCredential(resp) {
    $("login-note").textContent = "確認中…（後端可能正在喚醒，最多約一分鐘）";
    try {
      // Without the stored session, and without touching it when this fails: another tab may have signed in
      // since this one was opened.
      const data = await api.call("POST", "/api/admin/login", { credential: resp.credential }, { session: null });
      api.setToken(data.token);
      $("login-note").textContent = "";
      await showAdmin();
    } catch (e) {
      $("login-note").textContent = e.status === 403 ? "已登入。這個帳號不是管理員。要看自己的紀錄，請按「看我的紀錄」。" : e.error;
    }
  }

  function gsiReady() {
    if (!window.google) return;
    google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: onCredential, auto_select: false });
    // 深色模式用深色的按鈕;用預設的 outline 會在深色頁面上變成一個白色的圓框。
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    google.accounts.id.renderButton($("gsi"), { type: "icon", shape: "circle", theme: dark ? "filled_black" : "outline", size: "large" });
  }

  // Google 登入元件由這裡載入,不在 HTML 裡用 onload、onerror 屬性:
  // index.html 的內容安全政策不允許行內的 script(包括這類事件屬性)。
  function loadGsi() {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = gsiReady;
    s.onerror = () => { $("login-note").textContent = "無法載入 Google 登入元件（不影響瀏覽網站）。"; };
    document.head.appendChild(s);
  }

  // 沒設用戶端 ID 就沒有東西可以登入:Google 的元件整個不載入。
  if (cfg.googleClientId) loadGsi();
  if (api.token()) showAdmin();
})();
