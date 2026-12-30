// Reads the signed-in person's own Google Drive, straight from this browser. Nothing goes through our backend.
//
//   const drive = openDrive({ clientId, storageKey });
//
// ★ It only reads. Google has no read-only form of the two permissions the app's files need, so the token could
//   write as well: get() is the one function here that talks to Drive, and it sends nothing but GET.
// ★ Never revoke the permission at Google (google.accounts.oauth2.revoke). That takes it away from every client of
//   the same Google Cloud project, the phone app included, and its sync would stop. Signing out here forgets the
//   token, no more.
//
// The sign-in is kept in localStorage, so closing the tab or the browser doesn't end it. Google gives a page
// without a server one hour at a time and nothing to renew it with: after the hour it is still known who was
// signed in, and one click carries on. What is read is never stored.
(function () {
  const API = "https://www.googleapis.com/drive/v3/";
  const GOOGLE = "https://accounts.google.com/gsi/client";
  const SCOPES = ["https://www.googleapis.com/auth/drive.appdata", "https://www.googleapis.com/auth/drive.file"];

  // Small files read at the same time: each takes about a second, most of it waiting.
  const AT_ONCE = 16;
  // How often one request is tried, and how long it may stand still.
  const TRIES = 4;
  const PATIENCE = 60000;

  // Why something didn't work: "expired" (the hour is over), "gone" (not in Drive any more), "stopped" (no longer
  // wanted) or "failed". The message is for the person.
  class DriveProblem extends Error {
    constructor(why, text) {
      super(text || "連不上 Google 雲端硬碟，請檢查網路後再試一次。");
      this.why = why;
    }
  }
  const SIGN_IN_PROBLEMS = {
    popup_closed: "Google 的視窗關掉了，還沒有登入。",
    popup_failed_to_open: "瀏覽器擋下了 Google 的視窗。請允許這個網站開啟彈出式視窗，再按一次。",
    access_denied: "沒有同意權限，所以讀不到備份。",
  };

  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const asJson = (r) => r.json();

  function openDrive({ clientId, storageKey }) {
    let changed = () => {};

    // {email, name, token, until}. Without a token, or after `until`, only who it was still counts.
    let here = null; // Where the browser keeps nothing for a page: only as long as this one is open.
    function session() {
      let s = here;
      try { s = JSON.parse(localStorage.getItem(storageKey)) || here; } catch (e) { /* not kept, or not ours */ }
      return s && typeof s.email === "string" ? s : null;
    }
    function keep(s) {
      here = null;
      try { s ? localStorage.setItem(storageKey, JSON.stringify(s)) : localStorage.removeItem(storageKey); } catch (e) { here = s; }
    }
    function token() {
      const s = session();
      return s && typeof s.token === "string" && Date.now() < s.until ? s.token : null;
    }

    // Google refused this token. Another tab may have a newer one by now: that one stays.
    function drop(refused) {
      const s = session();
      if (s && s.token === refused) keep({ email: s.email, name: s.name });
    }
    function expired() {
      changed();
      return new DriveProblem("expired");
    }

    // One request, again when Google is busy or the network fails. `take` makes what the caller wants of the
    // answer; it calls still() for every piece that arrives, so a large file may take as long as it needs.
    async function get(path, take, { using, signal } = {}) {
      for (let n = 1; ; n++) {
        const used = using || token();
        if (!used) throw expired();
        const request = new AbortController(), stop = () => request.abort();
        let clock = setTimeout(stop, PATIENCE), r;
        const still = () => { clearTimeout(clock); clock = setTimeout(stop, PATIENCE); };
        if (signal) signal.addEventListener("abort", stop);
        try {
          if (signal && signal.aborted) throw new DriveProblem("stopped");
          r = await fetch(API + path, { method: "GET", headers: { Authorization: "Bearer " + used }, signal: request.signal });
          if (r.ok) return await take(r, still);
        } catch (e) {
          if (signal && signal.aborted) throw new DriveProblem("stopped");
          r = null; // No network, or nothing came for too long.
        } finally {
          clearTimeout(clock);
          if (signal) signal.removeEventListener("abort", stop);
        }
        if (r && r.status === 401) { drop(used); throw expired(); }
        if (r && r.status === 404) throw new DriveProblem("gone");
        const busy = !r || r.status === 429 || r.status >= 500 || (r.status === 403 && (await tooFast(r)));
        if (!busy || n === TRIES) throw new DriveProblem("failed", r && `Google 雲端硬碟回應錯誤（${r.status}），請稍後再試。`);
        await pause(250 * 2 ** n + Math.random() * 250);
      }
    }
    const tooFast = (r) => r.json().then((o) => /rateLimitExceeded/i.test(o.error.errors[0].reason)).catch(() => false);

    async function list(q, space) {
      const files = [];
      for (let page = ""; page !== undefined;) {
        const p = new URLSearchParams({ q, pageSize: "1000", fields: "nextPageToken,files(id,name,size,createdTime,appProperties)" });
        if (space) p.set("spaces", space);
        if (page) p.set("pageToken", page);
        const r = await get("files?" + p, asJson);
        for (const f of r.files || []) {
          files.push({ id: f.id, name: f.name || "", size: Number(f.size) || 0, created: f.createdTime || "", props: f.appProperties || {} });
        }
        page = r.nextPageToken;
      }
      return files;
    }

    // What a small JSON file holds; null when it isn't JSON.
    const read = (id) => get(`files/${encodeURIComponent(id)}?alt=media`, (r) => r.text())
      .then((text) => { try { return JSON.parse(text); } catch (e) { return null; } });

    // A picture or video, as an object of the given type. progress(0–1) is told how much has arrived.
    const download = (file, type, { progress, signal } = {}) => get(`files/${encodeURIComponent(file.id)}?alt=media`, async (r, still) => {
      const parts = [], from = r.body.getReader();
      let got = 0;
      for (;;) {
        const { done, value } = await from.read();
        if (done) return new Blob(parts, { type });
        parts.push(value);
        got += value.length;
        still();
        if (progress && file.size) progress(Math.min(got / file.size, 1));
      }
    }, { signal });

    // Reads many small files, in the order given, and hands each to take(file, content). Files that can't be read
    // now are kept for retry(); when the hour is over it waits for go().
    function readAll(files, take, tell) {
      let waiting = [...files], failed = [], running = 0, stopped = false, held = false;
      async function one(f) {
        try {
          const content = await read(f.id);
          if (stopped) return;
          q.done++;
          take(f, content);
        } catch (e) {
          if (stopped) return;
          if (e.why === "expired") { waiting.unshift(f); held = true; }
          else if (e.why === "gone") q.done++; // Deleted since the listing.
          else failed.push(f);
        } finally {
          running--;
          if (!stopped) { next(); tell(); }
        }
      }
      function next() {
        while (!held && !stopped && running < AT_ONCE && waiting.length) { running++; one(waiting.shift()); }
      }
      const q = {
        total: files.length,
        done: 0,
        get failed() { return failed.length; },
        get busy() { return running > 0 || waiting.length > 0; },
        // These before the others: somebody is looking at them.
        first(wanted) {
          waiting = [...waiting.filter((f) => wanted.has(f.id)), ...waiting.filter((f) => !wanted.has(f.id))];
        },
        go() { held = false; next(); },
        retry() { waiting.push(...failed); failed = []; next(); tell(); },
        stop() { stopped = true; },
      };
      next();
      return q;
    }

    // Google's script, loaded once; again after it failed.
    let script = null;
    function ready() {
      return (script ||= new Promise((done, fail) => {
        const s = document.createElement("script");
        s.src = GOOGLE;
        s.async = true;
        s.addEventListener("load", () => done());
        s.addEventListener("error", () => {
          script = null;
          fail(new DriveProblem("failed", "無法載入 Google 的登入元件，請檢查網路後再按一次。"));
        });
        document.head.append(s);
      }));
    }

    // Opens Google's window; call it from a click, or the browser blocks the window. With somebody known already
    // it is about them, and closes by itself as long as the permission is still there.
    async function signIn() {
      await ready();
      const oauth2 = window.google.accounts.oauth2, known = session();
      const answer = await new Promise((done, fail) => {
        oauth2.initTokenClient({
          client_id: clientId,
          scope: SCOPES.join(" "),
          callback: done,
          error_callback: (e) => fail(new DriveProblem("failed", SIGN_IN_PROBLEMS[e.type])),
        }).requestAccessToken(known ? { prompt: "", login_hint: known.email } : {});
      });
      if (answer.error) throw new DriveProblem("failed", SIGN_IN_PROBLEMS[answer.error]);
      if (!oauth2.hasGrantedAllScopes(answer, ...SCOPES)) {
        throw new DriveProblem("failed", "兩個權限都要勾選，這一頁才讀得到備份。請再按一次。");
      }
      const { user } = await get("about?fields=user(emailAddress,displayName)", asJson, { using: answer.access_token });
      keep({
        email: user.emailAddress,
        name: user.displayName || "",
        token: answer.access_token,
        until: Date.now() + (Number(answer.expires_in) - 60) * 1000,
      });
    }

    // Another tab signed in, carried on or signed out.
    addEventListener("storage", (ev) => { if (ev.key === storageKey || ev.key === null) changed(); });

    return {
      account: session,
      live: () => token() !== null,
      watch(fn) { changed = fn; },
      ready, signIn,
      signOut: () => keep(null),
      // The app's hidden files whose names start with `prefix`, and the ones it keeps in the open (its pictures).
      hidden: (prefix) => list(`name contains '${prefix}' and trashed = false`, "appDataFolder")
        .then((files) => files.filter((f) => f.name.startsWith(prefix))),
      visible: () => list("mimeType != 'application/vnd.google-apps.folder' and trashed = false"),
      read, download, readAll,
    };
  }

  // Two phones can each create a file of the same name: the one changed later counts, as in the app.
  // `tie` decides between two of the same time.
  function newest(files, tie = (a, b) => (a.id > b.id ? 1 : -1)) {
    const at = (f) => Number(f.props.u) || 0;
    const byName = new Map();
    for (const f of files) {
      const other = byName.get(f.name);
      if (!other || (at(f) - at(other) || tie(f, other)) > 0) byName.set(f.name, f);
    }
    return byName;
  }

  window.openDrive = openDrive;
  window.newestFiles = newest;
})();
