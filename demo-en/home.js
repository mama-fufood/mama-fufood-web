// 由 demo/tools/build.py 從 js/home.js 產生,不要手改。
// 首頁:可以用 Google 登入。一般使用者登入沒有作用;管理員登入後才出現後台入口。
// 登入憑證會送到後端確認是不是管理員,用完即丟(隱私權政策第二條)。
(function () {
  const cfg = window.MFF_CONFIG;
  const api = window.mffApi;
  const $ = (id) => document.getElementById(id);

  if (cfg.playUrl) {
    $("play").innerHTML = "";
    const a = document.createElement("a");
    a.href = cfg.playUrl;
    a.className = "btn primary";
    a.textContent = "Get it on Google Play";
    $("play").appendChild(a);
  }

  if (cfg.apkVersion) {
    const v = cfg.apkVersion;
    const a = $("apk-link");
    a.href = `https://github.com/beethoreven/mama-fufood-app/releases/download/v${v}/mama-fufood-${v}.apk`;
    $("apk-version").textContent = `Version ${v}`;
    $("apk").hidden = false;
  }

  // 介紹與三份文件用頁籤切換,不換頁。網址帶 ?doc=privacy 這類參數時直接打開那一份,
  // 切換頁籤時也更新網址,方便複製連結。legal.html 仍保留給 Google 同意畫面的連結用。
  const DOCS = { terms: "Terms of Use", privacy: "Privacy Policy", judgement_guide: "How Results Are Determined" };
  const loaded = {};
  async function showTab(doc) {
    // hasOwnProperty:?doc=constructor 這類名稱是每個物件都有的屬性,不能當成有這份文件。
    if (!Object.prototype.hasOwnProperty.call(DOCS, doc)) doc = "";
    for (const b of $("tabs").querySelectorAll("button")) b.classList.toggle("active", b.dataset.doc === doc);
    $("intro").hidden = !!doc;
    $("doc").hidden = !doc;
    document.title = doc ? DOCS[doc] + " - mama-fufood" : "mama-fufood";
    history.replaceState(null, "", doc ? "?doc=" + doc : location.pathname);
    if (!doc) return;
    // 還停在這個頁籤才畫上去:載入得慢的那一份,不論成功或失敗,都不能蓋掉後來打開的頁籤。
    const show = (html) => {
      if (!$("doc").hidden && document.querySelector("#tabs button.active").dataset.doc === doc) $("doc").innerHTML = html;
    };
    if (!loaded[doc]) {
      $("doc").innerHTML = '<p class="muted">Loading…</p>';
      try {
        const r = await fetch("legal/" + doc + ".md", { cache: "no-cache" });
        if (!r.ok) throw new Error();
        loaded[doc] = window.renderMarkdown(await r.text());
      } catch (e) {
        return show("<p>Couldn't load this page. Please refresh.</p>");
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
    $("login-note").textContent = "Checking… (the server may be waking up; this can take up to a minute)";
    try {
      // Without the stored session, and without touching it when this fails: another tab may have signed in
      // since this one was opened.
      const data = await api.call("POST", "/api/admin/login", { credential: resp.credential }, { session: null });
      api.setToken(data.token);
      $("login-note").textContent = "";
      await showAdmin();
    } catch (e) {
      $("login-note").textContent = e.status === 403 ? "Signed in. This account isn't an administrator, so there's nothing more to do on this site." : e.error;
    }
  }

  function gsiReady() {
    if (!window.google) return;
    google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: onCredential, auto_select: false });
    // 深色模式用深色的按鈕;用預設的 outline 會在深色頁面上變成一個白色的圓框。
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    google.accounts.id.renderButton($("gsi"), { locale: "en", type: "icon", shape: "circle", theme: dark ? "filled_black" : "outline", size: "large" });
  }

  // Google 登入元件由這裡載入,不在 HTML 裡用 onload、onerror 屬性:
  // index.html 的內容安全政策不允許行內的 script(包括這類事件屬性)。
  function loadGsi() {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client?hl=en";
    s.async = true;
    s.onload = gsiReady;
    s.onerror = () => { $("login-note").textContent = "Could not load Google Sign-In (the rest of the site still works)."; };
    document.head.appendChild(s);
  }

  // 沒設用戶端 ID 就沒有東西可以登入:Google 的元件整個不載入。
  if (cfg.googleClientId) loadGsi();
  if (api.token()) showAdmin();
})();
