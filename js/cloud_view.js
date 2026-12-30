// What a page that shows somebody's backup is made of: signing in, the line that says what is there, and
// pictures and videos. What the backup holds and how it is laid out is cloud.js.
(function () {
  const $ = (id) => document.getElementById(id);

  // Builds an element. ★ Text goes in as text, never as HTML: what somebody wrote in the app must not become part
  // of the page.
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (name.startsWith("on")) el.addEventListener(name.slice(2), value);
      else if (name === "class") el.className = value;
      else if (name in el) el[name] = value;
      else el.setAttribute(name, value);
    }
    el.append(...children.flat(2).filter((c) => c !== undefined && c !== null && c !== false));
    return el;
  }

  const two = (n) => String(n).padStart(2, "0");
  // A moment as this computer's clock shows it, 2026/12/14 09:05. A time in a file can be any number.
  function momentText(ms) {
    const t = new Date(ms);
    if (typeof ms !== "number" || ms < 0 || Number.isNaN(t.getTime())) return "時間不明";
    return `${t.getFullYear()}/${two(t.getMonth() + 1)}/${two(t.getDate())} ${two(t.getHours())}:${two(t.getMinutes())}`;
  }
  const clockText = (ms) => `${Math.floor(Math.round(ms / 1000) / 60)}:${two(Math.round(ms / 1000) % 60)}`;
  const sizeText = (bytes) => (bytes < 1000 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

  // Runs the page. `site`:
  //   load()    reads what the account has: after signing in, or on opening the page while signed in
  //   resume()  goes on after the hour was renewed
  //   clear()   forgets everything read
  function startPage(drive, site) {
    let shown = null; // Whose backup is on the page.

    function draw() {
      const me = drive.account();
      $("welcome").hidden = !!me;
      $("again").hidden = !me || drive.live();
      $("who").textContent = me ? me.email : "";
      $("sign-out").hidden = !me;
      $("found").hidden = $("panes").hidden = !me || shown !== me.email;
    }

    // Shows whoever is signed in now, or nobody.
    function follow() {
      const me = drive.account();
      if (shown && (!me || me.email !== shown)) {
        site.clear();
        shown = null;
        history.replaceState(null, "", location.pathname); // The address names something of theirs.
      }
      if (me && drive.live()) {
        const same = shown === me.email;
        shown = me.email;
        draw();
        same ? site.resume() : site.load();
      } else draw();
    }

    async function enter(note) {
      const buttons = [$("sign-in"), $("continue")];
      for (const b of buttons) b.disabled = true;
      note.textContent = "";
      try {
        await drive.signIn();
        follow();
      } catch (e) {
        note.textContent = e.message;
      } finally {
        for (const b of buttons) b.disabled = false;
      }
    }
    $("sign-in").onclick = () => enter($("sign-in-note"));
    $("continue").onclick = () => enter($("continue-note"));
    $("sign-out").onclick = () => { drive.signOut(); follow(); };
    drive.watch(() => {
      // The hour ending needs no more than the banner; the rest is another tab's doing.
      const me = drive.account();
      me && me.email === shown && !drive.live() ? draw() : follow();
    });
    follow();
    drive.ready().catch((e) => { $("sign-in-note").textContent = e.message; });
  }

  // The line above everything: what the cloud has, how far reading has got, and what didn't work.
  function tell({ what, unit, total, last, q, unreadable, problem, retry }) {
    const box = $("found");
    if (problem) return box.replaceChildren(problem + " ", h("button", { type: "button", onclick: retry }, "重試"));
    if (total === undefined) return box.replaceChildren("正在讀取你的雲端硬碟…");
    const parts = [`雲端有 ${total} ${unit}${what}，最後一次修改 ${momentText(last)}。`];
    if (q.busy) parts.push(`正在讀取，已經讀到 ${q.done} ${unit}。`);
    if (unreadable) parts.push(`有 ${unreadable} ${unit}看不懂，可能是比較新的 App 寫的。`);
    if (q.failed) parts.push(`有 ${q.failed} ${unit}沒有讀到。 `, h("button", { type: "button", onclick: () => q.retry() }, "重試"));
    box.replaceChildren(...parts);
  }

  // Pictures and videos: found by name among the files the app keeps in the open, fetched when they come into
  // sight, and let go of when the page moves on.
  function openMedia(drive) {
    let listing = null, urls = [], leaving = new AbortController();
    let held = new Set(); // What waits for the hour to be renewed.

    async function fetchUrl(name, type, progress) {
      const signal = leaving.signal;
      listing ||= drive.visible().then((files) => new Map(files.map((f) => [f.name, f])));
      let file;
      try { file = (await listing).get(name); } catch (e) { listing = null; throw e; }
      if (!file) return null;
      const url = URL.createObjectURL(await drive.download(file, type, { progress, signal }));
      if (signal.aborted) { URL.revokeObjectURL(url); throw Object.assign(new Error(), { why: "stopped" }); }
      urls.push(url);
      return url;
    }

    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); e.target.load(); }
    }, { rootMargin: "400px" });

    // Sizes are a phone's pixels, about two and a half to a point.
    function sized(el, { width, height }) {
      el.style.width = `${Math.round(width / 2)}px`;
      el.style.aspectRatio = `${width} / ${height}`;
      return el;
    }

    // A button with the room its picture needs, so nothing jumps when the picture arrives.
    //   fill(progress)  gets what goes into it; null when the cloud doesn't have it
    //   open(box)       a click on it once it is there; with `always` also before, and when it can't be had
    //   mark            text in its corner;  thumb: cut to the box;  waits: not fetched until load() is called
    //   bare            what arrives takes the button's place (a video has controls of its own)
    function frame({ width, height, label, fill, open, always, mark, thumb, waits, bare }) {
      const note = h("span", { class: "media-note" }), corner = mark && h("span", { class: "media-mark" }, mark);
      const box = sized(h("button", { type: "button", class: thumb ? "media thumb" : "media", "aria-label": label }, note, corner), { width, height });
      let state = "waiting";
      box.load = async () => {
        if (state === "loading" || state === "there") return;
        state = "loading";
        note.textContent = "載入中…";
        try {
          const got = await fill((part) => { note.textContent = `下載中 ${Math.round(part * 100)}%`; });
          if (!got) { state = "missing"; note.textContent = "還沒有備份到雲端"; return; }
          state = "there";
          if (bare) box.replaceWith(sized(got, { width, height }));
          else box.replaceChildren(got, ...(corner ? [corner] : []));
        } catch (e) {
          if (e.why === "stopped") return;
          state = "failed";
          note.textContent = e.why === "expired" ? "按上面的「繼續」就會接著載入" : "沒有載入成功，點一下再試";
          if (e.why === "expired") held.add(box.load);
        }
      };
      box.onclick = () => (open && (always || state === "there") ? open(box) : box.load());
      if (!waits) seen.observe(box);
      return box;
    }

    // An image that is ready to be drawn; one that this browser can't draw is an error.
    async function image(url) {
      const img = h("img", { src: url, alt: "" });
      await img.decode();
      return img;
    }
    const jpeg = (name) => async (progress) => {
      const url = await fetchUrl(name, "image/jpeg", progress);
      return url && image(url);
    };

    // A picture; a click opens it over the whole page. `better`: {name, type}, the untouched original.
    const picture = ({ name, width, height, better, thumb, label = "圖片" }) => frame({
      width, height, thumb, label: `${label}，點開放大`, fill: jpeg(name), open: (box) => view(box.querySelector("img").src, better),
    });

    // A moving picture or a video: its cover first, the file itself on a click, whatever became of the cover.
    // `moving` says what takes the cover's place.
    const playable = ({ cover, name, type, width, height, label, mark, make, moving }) => frame({
      width, height, label, mark, fill: jpeg(cover), always: true,
      open: (box) => {
        const second = frame({
          width, height, label, waits: true, ...moving,
          fill: async (progress) => { const url = await fetchUrl(name, type, progress); return url && make(url); },
        });
        box.replaceWith(second);
        second.load();
      },
    });
    const gif = ({ bytes, ...rest }) => playable({
      ...rest, label: "會動的圖片，點一下播放", mark: `▶ GIF ${sizeText(bytes)}`,
      make: image, moving: { open: (box) => view(box.querySelector("img").src) },
    });
    const video = ({ ms, ...rest }) => playable({
      ...rest, type: "video/mp4", label: `影片，長度 ${clockText(ms)}，點一下播放`, mark: `▶ ${clockText(ms)}`,
      make: (url) => h("video", { class: "media", src: url, controls: true, autoplay: true, playsInline: true }), moving: { bare: true },
    });

    // One picture over the whole page. A click on it changes between fitting the window and its full size.
    function view(src, better) {
      const img = h("img", { src, alt: "圖片", onclick: () => dialog.classList.toggle("full") });
      const note = h("p", { class: "viewer-note", role: "status" });
      const close = h("button", { type: "button", class: "viewer-close", "aria-label": "關閉", onclick: () => dialog.close() }, "✕");
      const dialog = h("dialog", { class: "viewer", "aria-label": "圖片", onclose: () => dialog.remove() },
        h("div", { class: "stage", onclick: (ev) => { if (ev.target !== img) dialog.close(); } }, img), note, close);
      document.body.append(dialog);
      dialog.showModal();
      if (better) original();
      async function original() {
        note.textContent = "正在載入原圖…";
        try {
          const url = await fetchUrl(better.name, better.type, (part) => { note.textContent = `正在下載原圖 ${Math.round(part * 100)}%`; });
          if (!url) { note.textContent = "原圖還沒有備份到雲端，這是縮小的圖片。"; return; }
          try { await image(url); } catch (e) { note.textContent = "這個瀏覽器無法顯示這種格式的原圖，這是縮小的圖片。"; return; }
          img.src = url;
          note.textContent = "";
        } catch (e) {
          if (e.why !== "stopped") note.textContent = "原圖沒有載入成功，這是縮小的圖片。";
        }
      }
    }

    // The page shows something else now, or nothing.
    function release() {
      leaving.abort();
      leaving = new AbortController();
      for (const url of urls) URL.revokeObjectURL(url);
      urls = [];
      held = new Set();
      for (const d of document.querySelectorAll("dialog.viewer")) d.close();
    }
    return {
      picture, gif, video, release,
      resume() { const again = held; held = new Set(); for (const load of again) load(); },
      forget() { release(); listing = null; },
    };
  }

  window.cloudView = { $, h, momentText, startPage, tell, openMedia };
})();
