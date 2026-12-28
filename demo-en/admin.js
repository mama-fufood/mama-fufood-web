// 由 demo/tools/build.py 從 js/admin.js 產生,不要手改。
// 管理後台。
// ★ 前端的鎖是化妝品:每一支後台 API 在後端都要求管理員的 session。
(function () {
  const api = window.mffApi;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // 後台顯示的時間一律換成台北時間:2026-10-24 16:22 GMT+8。解析不了的原樣顯示。
  const TIME_PARTS = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const fmtTime = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    const p = Object.fromEntries(TIME_PARTS.formatToParts(d).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} GMT+8`;
  };
  // 手機送來的東西(快照、記錄檔的每一行)用這個轉文字:巢狀幾千層時 JSON.stringify 會丟例外,
  // 不能因為其中一個值就整則意見回饋打不開。
  const toJson = (value, indent) => {
    try { return JSON.stringify(value, null, indent); } catch { return "(nested too deeply to show)"; }
  };
  // 手機送來的值轉成文字。物件自己的 toString 不是函式時,直接用 String() 會丟錯誤。
  const asText = (value) => (typeof value === "string" ? value : String(toJson(value)));
  // 排序序號:0~100000 的整數(和後端的規則一樣),不合的回 null。不用 parseInt:它會把「12abc」當成 12。
  const SORT_RULE = "Order must be a whole number from 0 to 100000";
  const sortNumber = (text) => (/^\d+$/.test(text) && Number(text) <= 100000 ? Number(text) : null);
  // Whether version a (x.y.z) is newer than b. Text in another form is neither: the backend refuses it.
  const newerVersion = (a, b) => {
    const [x, y] = [a, b].map((text) => (/^\d+\.\d+\.\d+$/.test(text) ? text.split(".").map(Number) : null));
    const at = x && y ? x.findIndex((n, i) => n !== y[i]) : -1;
    return at >= 0 && x[at] > y[at];
  };
  let overview = null;
  let foodGroup = null;
  // 每次載入都拿一個序號;慢的舊回應回來時,序號已經不是最新的就丟掉,不蓋掉新的畫面
  // (快速連按篩選或連續編輯時,舊的回應可能比新的晚到)。
  const gen = { data: 0, version: 0, feedback: 0, detail: 0, admins: 0, audit: 0, system: 0 };
  // 已經寫進資料庫,但 App 每日檢查讀的快取還是舊的(要按「重新載入快取」或重啟才會換)。
  const CACHE_STALE = " (the cache has not updated yet; reload it on the System tab)";
  let feedbackFilters = { kind: "", status: "", app_version: "", device_model: "", page: 1 };

  // 訊息用 toast 顯示(css 的 .toast,固定在畫面下方),捲到表格最下面按新增時也看得到。
  // 成功 4 秒收起;錯誤留 10 秒、可以按 ✕ 關掉,免得還沒讀完就不見。
  let msgSeq = 0;
  function message(text, kind) {
    const box = $("msg");
    const seq = ++msgSeq;
    if (!text) { box.innerHTML = ""; return; }
    const warn = kind === "warn";
    box.innerHTML = `<div class="toast${warn ? " warn" : ""}" role="${warn ? "alert" : "status"}"><span>${esc(text)}</span>`
      + `<button class="toast-close" aria-label="Dismiss message">✕</button></div>`;
    const close = () => { if (seq === msgSeq) box.innerHTML = ""; };
    box.querySelector(".toast-close").onclick = close;
    setTimeout(close, warn ? 10000 : 4000);
  }

  async function run(fn, okText) {
    try {
      await fn();
      if (okText) message(okText);
    } catch (e) {
      message(e.error || String(e), "warn");
      if (e.status === 401) showLogin();
    }
  }

  // ── 登入 ────────────────────────────────────────────────
  // 登入只在首頁做(首頁登入後才出現後台入口)。這一頁沒有登入狀態時直接回首頁。
  function showLogin() {
    location.replace("index.html");
  }

  async function start() {
    if (!api.token()) return showLogin();
    try {
      const me = await api.call("GET", "/api/admin/me");
      $("who").textContent = me.email;
      $("status").hidden = true;
      $("app").hidden = false;
      $("logout").hidden = false;
      await loadData();
    } catch (e) {
      if (e.status === 401 || e.status === 403) return showLogin();
      // 連不上後端(例如正在喚醒)時登入狀態還在,留在這一頁讓人重新整理。
      $("status-msg").textContent = e.error;
      $("status").hidden = false;
    }
  }

  // This browser is signed out first and the backend told after: its answer can take long or never come, and
  // whoever opens the site here meanwhile must not find the session. Without an answer the backend keeps it
  // until it expires.
  $("logout").onclick = async () => {
    const session = api.token();
    api.setToken(null);
    $("app").hidden = $("logout").hidden = true;
    $("status-msg").textContent = "Signing out…";
    $("status").hidden = false;
    try { await api.call("POST", "/api/admin/logout", undefined, { timeoutMs: 10000, session }); } catch { /* signed out here all the same */ }
    showLogin();
  };

  $("tabs").onclick = (ev) => {
    const tab = ev.target.dataset && ev.target.dataset.tab;
    if (!tab) return;
    for (const b of $("tabs").querySelectorAll("button")) b.classList.toggle("active", b.dataset.tab === tab);
    for (const t of ["data", "version", "feedback", "admins", "audit", "system"]) $("tab-" + t).hidden = t !== tab;
    ({ data: loadData, version: loadVersion, feedback: loadFeedback, admins: loadAdmins, audit: loadAudit, system: loadSystem })[tab]();
  };

  // ── 公用資料 ────────────────────────────────────────────
  async function loadData() {
    const mine = ++gen.data;
    await run(async () => {
      const fresh = await api.call("GET", "/api/admin/overview");
      if (mine !== gen.data) return;
      overview = fresh;
      renderData();
    });
  }

  function releaseLine(name, label) {
    const r = overview.releases[name];
    const dirty = r.has_changes ? '<span class="pill warn">Draft has unpublished changes</span>' : '<span class="pill">Same as published</span>';
    // The version is the time of publishing in UTC, so the Taipei time stands next to it.
    const current = r.version ? `${r.version} (${fmtTime(r.published_at)})` : "none";
    return `<div class="row release-line"><strong>${label}</strong><span class="muted">Published: ${esc(current)}</span>${dirty}
      <span class="grow"></span>
      <button data-publish="${name}" class="primary" ${r.has_changes ? "" : "disabled"}>Publish</button></div>`;
  }

  // The fields for adding an item, by the kind of item.
  const NEW_FIELDS = { groups: ["new-group-name", "new-group-emoji"], foods: ["new-food-name", "new-food-emoji"], units: ["new-unit-name"] };
  const isBox = (el) => el.matches("[type=checkbox], [type=radio]");
  const isText = (el) => el.matches("input") && !isBox(el);
  // The same field after a redraw; "" for a button.
  const fieldSelector = (el) => (el.id ? "#" + el.id : ["g", "food", "unit"].filter((k) => el.dataset[k])
    .map((k) => `[data-${k}="${el.dataset[k]}"][data-f="${el.dataset.f}"]`).join(""));
  // Changes to the lists that aren't saved: still on their way, or text that was refused. By field, with what the
  // field shows. An earlier edit can finish saving, and everything is drawn again, before they are answered.
  const unsaved = new Map();
  let redrawWaiting = false;

  function renderData() {
    // A redraw replaces every field. In the one being typed in, that would take away the cursor and a character
    // that is only half composed, so the redraw waits until that field is left.
    const focused = $("tab-data").contains(document.activeElement) ? document.activeElement : null;
    const typing = !!focused && isText(focused);
    if (typing && focused.value !== focused.defaultValue) {
      if (!redrawWaiting) {
        redrawWaiting = true;
        focused.addEventListener("blur", () => { redrawWaiting = false; loadData(); }, { once: true });
      }
      return;
    }
    redrawWaiting = false;
    const typed = Object.values(NEW_FIELDS).flat().map((id) => [id, $(id) ? $(id).value : ""]);
    const d = overview.draft;
    const groups = d.groups;
    // The group that was chosen may have been deleted: the menu and the list below it stay on the same one.
    if (!groups.some((g) => g.id === foodGroup)) foodGroup = groups.length ? groups[0].id : null;
    const cacheWarn = overview.cache_consistent ? "" :
      '<div class="banner warn">The cache does not match the database. Go to System and click Reload cache.</div>';
    const fbWarn = overview.feedback_table_mb >= overview.feedback_table_limit_mb ?
      `<div class="banner warn">Feedback data has reached ${overview.feedback_table_mb} MB (limit ${overview.feedback_table_limit_mb} MB); log files are not accepted for now.</div>` : "";
    // On a narrow screen there is no header row, so a field that its value doesn't explain has its name next to it.
    const named = (name, field) => `<label><span class="cell-label">${name}</span>${field}</label>`;
    const groupRows = groups.map((g) => `<tr>
        <td class="cell-id">${g.id}</td>
        <td class="grow"><input data-g="${g.id}" data-f="name" aria-label="Name" value="${esc(g.name)}" class="cell-name"></td>
        <td><input data-g="${g.id}" data-f="emoji" aria-label="Icon" value="${esc(g.emoji)}" class="field-emoji"></td>
        <td>${named("Order", `<input data-g="${g.id}" data-f="sort" aria-label="Order" value="${g.sort}" class="cell-sort" inputmode="numeric">`)}</td>
        <td><label><input type="checkbox" data-g="${g.id}" data-f="disabled" ${g.disabled ? "checked" : ""}> Disabled</label></td>
        <td class="aside">${g.published ? '<span class="muted">Published</span>' : `<button data-del-group="${g.id}" class="danger">Delete</button>`}</td>
      </tr>`).join("");
    const foods = d.foods.filter((f) => f.group_id === foodGroup);
    const foodRows = foods.map((f) => `<tr>
        <td class="cell-id">${f.id}</td>
        <td class="grow"><input data-food="${f.id}" data-f="name" aria-label="Name" value="${esc(f.name)}" class="cell-name"></td>
        <td><input data-food="${f.id}" data-f="emoji" aria-label="Icon" value="${esc(f.emoji)}" class="field-emoji"></td>
        <td>${named("Order", `<input data-food="${f.id}" data-f="sort" aria-label="Order" value="${f.sort}" class="cell-sort" inputmode="numeric">`)}</td>
        <td>${named("Group", `<select data-food="${f.id}" data-f="group_id" aria-label="Group">${groups.map((g) => `<option value="${g.id}" ${g.id === f.group_id ? "selected" : ""}>${esc(g.emoji + " " + g.name)}</option>`).join("")}</select>`)}</td>
        <td><label><input type="checkbox" data-food="${f.id}" data-f="disabled" ${f.disabled ? "checked" : ""}> Disabled</label></td>
        <td class="aside">${f.published ? '<span class="muted">Published</span>' : `<button data-del-food="${f.id}" class="danger">Delete</button>`}</td>
      </tr>`).join("");
    const unitRows = d.units.map((u) => `<tr>
        <td class="cell-id">${u.id}</td>
        <td class="grow"><input data-unit="${u.id}" data-f="name" aria-label="Name" value="${esc(u.name)}" class="cell-name"></td>
        <td>${named("Order", `<input data-unit="${u.id}" data-f="sort" aria-label="Order" value="${u.sort}" class="cell-sort" inputmode="numeric">`)}</td>
        <td><label><input type="radio" name="default-unit" data-unit="${u.id}" data-f="default" ${u.default ? "checked" : ""}> Default</label></td>
        <td><label><input type="checkbox" data-unit="${u.id}" data-f="disabled" ${u.disabled ? "checked" : ""}> Disabled</label></td>
        <td class="aside">${u.published ? '<span class="muted">Published</span>' : `<button data-del-unit="${u.id}" class="danger">Delete</button>`}</td>
      </tr>`).join("");
    $("tab-data").innerHTML = `${cacheWarn}${fbWarn}
      <div class="card">
        <p class="muted">Changes are saved as a draft first; a new version for the App to download is created only when you click Publish. IDs can never be changed, deleted or reused: published items can only be disabled.
        Food names are at most 3 Chinese characters; the icon must be exactly one emoji.</p>
        ${releaseLine("food_list", "Food list")}
        ${releaseLine("units", "Units")}
      </div>
      <div class="card"><h3 style="margin-top:0">Groups</h3>
        <div class="scroll-x"><table class="editing"><thead><tr><th>ID</th><th>Name</th><th>Icon</th><th>Order</th><th></th><th></th></tr></thead><tbody>${groupRows}</tbody></table></div>
        <div class="row fields" style="margin-top:8px"><label class="field field-name">Group name<input id="new-group-name"></label><label class="field">Icon<input id="new-group-emoji" class="field-emoji" placeholder="🍚"></label><button id="add-group">Add group</button></div>
      </div>
      <div class="card"><h3 style="margin-top:0">Foods</h3>
        <label class="row"><span class="muted">Group:</span><select id="food-group">${groups.map((g) => `<option value="${g.id}" ${g.id === foodGroup ? "selected" : ""}>${esc(g.emoji + " " + g.name)}</option>`).join("")}</select></label>
        <div class="scroll-x"><table class="editing"><thead><tr><th>ID</th><th>Name</th><th>Icon</th><th>Order</th><th>Group</th><th></th><th></th></tr></thead><tbody>${foodRows}</tbody></table></div>
        <div class="row fields" style="margin-top:8px"><label class="field field-name">Food name (up to 3 characters)<input id="new-food-name"></label><label class="field">Icon<input id="new-food-emoji" class="field-emoji" placeholder="🍎"></label><button id="add-food">Add to this group</button></div>
      </div>
      <div class="card"><h3 style="margin-top:0">Units</h3>
        <div class="scroll-x"><table class="editing"><thead><tr><th>ID</th><th>Name</th><th>Order</th><th></th><th></th><th></th></tr></thead><tbody>${unitRows}</tbody></table></div>
        <div class="row fields" style="margin-top:8px"><label class="field field-name">Unit name<input id="new-unit-name"></label><button id="add-unit">Add unit</button></div>
      </div>`;
    for (const [id, text] of typed) $(id).value = text;
    for (const [field, edit] of unsaved) {
      const el = $("tab-data").querySelector(field);
      if (!el) continue;  // a food of another group than the one shown
      if (isBox(el)) el.checked = edit.shown; else el.value = edit.shown;
      if (edit.refused) el.setAttribute("aria-invalid", "true");
    }
    bindData();
    const same = focused && fieldSelector(focused) && $("tab-data").querySelector(fieldSelector(focused));
    if (same) {
      same.focus({ preventScroll: true });
      if (typing) same.setSelectionRange(focused.selectionStart, focused.selectionEnd);
    }
  }

  // What was changed in a form since it was drawn and, as "was", what those fields held then. Fields that
  // weren't touched aren't sent, so a page that has been open for long can't put old values back; and the
  // backend doesn't save over a field that someone else has changed meanwhile.
  // `read` gives the fields as they are on the page, `loaded` is the backend's answer they were drawn from. A
  // field is compared with how it was drawn, not with `loaded`: an <input> drops line breaks.
  function changesIn(read, loaded) {
    const drawn = read();
    return () => {
      const now = read(), changes = { was: {} };
      for (const key of Object.keys(now)) {
        if (now[key] === drawn[key]) continue;
        changes[key] = now[key];
        changes.was[key] = loaded[key];
      }
      return changes;
    };
  }

  // Edits still on their way: changes, new items and deletions. Each waits for the ones before it, and a publish
  // waits for them all: requests sent together can arrive in any order, and an older text, or a publish without
  // the last edit, would win.
  const saving = new Set();
  function inTurn(save) {
    const turn = Promise.allSettled([...saving]).then(save);
    saving.add(turn);
    const done = () => saving.delete(turn);
    turn.then(done, done);
    return turn;
  }
  // 新增 has been pressed and not answered yet. Pressing it again must not add the same thing twice.
  let adding = false;

  function addOnce(kind, read, done) {
    return async () => {
      if (adding) return;
      adding = true;
      const item = read();
      const sent = NEW_FIELDS[kind].map((id) => [id, $(id).value]);
      await run(async () => {
        await inTurn(() => api.call("POST", "/api/admin/" + kind, item));
        // What was sent is an item of the list now. Text typed after that stays.
        for (const [id, text] of sent) if ($(id).value === text) $(id).value = "";
        await loadData();
      }, done);
      adding = false;
    };
  }

  function fieldValue(el) {
    if (el.type === "checkbox" || el.type === "radio") return el.checked;
    if (el.dataset.f === "sort") return sortNumber(el.value.trim());
    if (el.dataset.f === "group_id") return parseInt(el.value, 10);
    return el.value;
  }

  function bindData() {
    const box = $("tab-data");
    box.querySelectorAll("[data-g],[data-food],[data-unit]").forEach((el) => {
      el.onchange = () => {
        const kind = el.dataset.g ? "groups" : el.dataset.food ? "foods" : "units";
        const id = el.dataset.g || el.dataset.food || el.dataset.unit;
        const value = fieldValue(el);
        const field = fieldSelector(el);
        const edit = { shown: isBox(el) ? el.checked : el.value, refused: false };
        unsaved.set(field, edit);
        el.removeAttribute("aria-invalid");
        // Unless the field has been changed again since: that edit has its own answer coming.
        const isLatest = () => unsaved.get(field) === edit;
        run(async () => {
          try {
            if (value === null) throw { error: SORT_RULE };
            await inTurn(() => api.call("PATCH", `/api/admin/${kind}/${id}`, { [el.dataset.f]: value }));
          } catch (e) {
            // Text that was refused stays, marked, to be corrected. A box or a menu goes back to what is saved:
            // left as it is, it would look saved.
            if (isLatest() && isText(el)) {
              edit.refused = true;
              const now = $("tab-data").querySelector(field);
              if (now && now.value === edit.shown) now.setAttribute("aria-invalid", "true");
            } else if (isLatest()) {
              unsaved.delete(field);
              renderData();
            }
            throw e;
          }
          if (isLatest()) unsaved.delete(field);
          // Saved, so it no longer counts as text being typed. The cursor can still be in it (after Enter), and
          // the redraw would wait for a change that has been made already.
          if (isText(el)) el.defaultValue = edit.shown;
          await loadData();
        }, "Saved as draft");
      };
      // Leaving a marked field as it is tries again: the text can be right and only the connection was missing, and
      // a change event comes for different text only.
      el.onblur = () => { if (el.getAttribute("aria-invalid") === "true") el.onchange(); };
    });
    box.querySelectorAll("[data-del-group],[data-del-food],[data-del-unit]").forEach((el) => {
      el.onclick = () => {
        const [kind, id] = el.dataset.delGroup ? ["groups", el.dataset.delGroup] : el.dataset.delFood ? ["foods", el.dataset.delFood] : ["units", el.dataset.delUnit];
        if (!confirm("Delete this draft item that has never been published?")) return;
        run(async () => { await inTurn(() => api.call("DELETE", `/api/admin/${kind}/${id}`)); await loadData(); }, "Deleted");
      };
    });
    box.querySelectorAll("[data-publish]").forEach((el) => {
      el.onclick = () => {
        if (!confirm("Once published, the App downloads this version on its next check. Publish?")) return;
        run(async () => {
          const failed = (await Promise.allSettled([...saving])).find((edit) => edit.status === "rejected");
          if (failed) throw { ...failed.reason, error: `${failed.reason.error}. The edit just made was not saved, so nothing was published` };
          const r = await api.call("POST", `/api/admin/publish/${el.dataset.publish}`);
          await loadData();
          message(`Published version ${r.version}${r.cache_reloaded ? "" : CACHE_STALE}`, r.cache_reloaded ? "" : "warn");
        });
      };
    });
    $("food-group").onchange = (ev) => { foodGroup = parseInt(ev.target.value, 10); renderData(); };
    $("add-group").onclick = addOnce("groups", () => ({ name: $("new-group-name").value, emoji: $("new-group-emoji").value }), "Group added (draft)");
    $("add-food").onclick = addOnce("foods", () => ({ group_id: foodGroup, name: $("new-food-name").value, emoji: $("new-food-emoji").value }), "Food added (draft)");
    $("add-unit").onclick = addOnce("units", () => ({ name: $("new-unit-name").value }), "Unit added (draft)");
  }

  // ── App 版本 ────────────────────────────────────────────
  async function loadVersion() {
    const mine = ++gen.version;
    await run(async () => {
      const c = await api.call("GET", "/api/admin/app-config");
      if (mine !== gen.version) return;
      $("tab-version").innerHTML = `<div class="card">
        <p class="muted">Use required updates only for serious problems, legal conflicts or judgement-rule fixes. They only take effect on phones that are online and run the daily check.
        The reason written here is shown on the update screen.</p>
        <p><label>Minimum App version (x.y.z)<br><input id="cfg-min" value="${esc(c.min_app_version)}"></label></p>
        <p><label>Reason for the required update<br><textarea id="cfg-reason" maxlength="300">${esc(c.force_reason)}</textarea></label></p>
        <p><label>Update link (the app's website or GitHub release; can be left empty)<br><input id="cfg-url" value="${esc(c.update_url)}" style="width:100%"></label></p>
        <p><label>"New App version needed" notice<br><input id="cfg-notice" value="${esc(c.dataset_notice)}" style="width:100%"></label></p>
        <p class="muted">Last changed: ${esc(fmtTime(c.updated_at))} ${esc(c.updated_by)}</p>
        <button id="cfg-save" class="primary">Save</button></div>`;
      const read = () => ({
        min_app_version: $("cfg-min").value.trim(), force_reason: $("cfg-reason").value,
        update_url: $("cfg-url").value.trim(), dataset_notice: $("cfg-notice").value,
      });
      const changes = changesIn(read, c);
      // A blank reason that this save brings about: more phones have to update, or the reason there was is gone.
      const leavesReasonBlank = () => {
        const now = read();
        return !now.force_reason.trim() && (!!c.force_reason.trim() || newerVersion(now.min_app_version, c.min_app_version));
      };
      $("cfg-save").onclick = () => {
        if (!confirm("Changes take effect immediately. Save?")) return;
        if (leavesReasonBlank() && !confirm("No reason is given for the required update, so the update screen on phones will not explain it. Save anyway?")) return;
        run(async () => {
          const r = await api.call("PUT", "/api/admin/app-config", changes());
          message("Saved" + (r.cache_reloaded ? "" : CACHE_STALE), r.cache_reloaded ? "" : "warn");
          await loadVersion();
        });
      };
    });
  }

  // ── 意見回饋 ────────────────────────────────────────────
  const STATUS = { new: "New", in_progress: "In progress", done: "Done", wont_fix: "Won't fix" };
  const KIND = { suggestion: "Suggestion", problem: "Problem" };

  async function loadFeedback() {
    const mine = ++gen.feedback;
    await run(async () => {
      const q = new URLSearchParams(Object.entries(feedbackFilters).filter(([, v]) => v)).toString();
      const data = await api.call("GET", "/api/admin/feedback?" + q);
      if (mine !== gen.feedback) return;
      // 篩選的版本或機型已經沒有任何意見回饋(最後一則剛被刪掉)時,選單裡沒有它,畫面會寫「全部」、
      // 清單卻是空的。這時真的回到全部。
      const gone = [["app_version", data.app_versions], ["device_model", data.device_models]]
        .filter(([key, values]) => feedbackFilters[key] && !values.includes(feedbackFilters[key]));
      if (gone.length) {
        for (const [key] of gone) feedbackFilters[key] = "";
        feedbackFilters.page = 1;
        return loadFeedback();
      }
      // Past the last page: the only report on it was just deleted. The last page there is now, then.
      if (!data.items.length && data.page > 1) {
        feedbackFilters.page = Math.max(Math.ceil(data.total / data.per_page), 1);
        return loadFeedback();
      }
      const opt = (values, labels, current) => '<option value="">All</option>' +
        values.map((v) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(labels ? labels[v] : v)}</option>`).join("");
      $("tab-feedback").innerHTML = `<div class="card">
          <div class="row fields">
            <label class="field">Type<select id="f-kind">${opt(Object.keys(KIND), KIND, feedbackFilters.kind)}</select></label>
            <label class="field">Status<select id="f-status">${opt(Object.keys(STATUS), STATUS, feedbackFilters.status)}</select></label>
            <label class="field">Version<select id="f-ver">${opt(data.app_versions, null, feedbackFilters.app_version)}</select></label>
            <label class="field">Model<select id="f-model">${opt(data.device_models, null, feedbackFilters.device_model)}</select></label>
            <span class="muted">${data.total} total (kept up to 90 days)</span>
          </div>
          <div class="scroll-x"><table><thead><tr><th>Time</th><th>Type</th><th>Status</th><th>Description</th></tr></thead><tbody>
          ${data.items.map((i) => `<tr data-fb="${i.id}" style="cursor:pointer">
            <td class="nowrap aside minor">${esc(fmtTime(i.received_at))}</td><td class="nowrap">${esc(KIND[i.kind])}</td><td class="nowrap">${esc(STATUS[i.status])}</td>
            <td class="line breakable">${esc(i.description)}<span class="muted sub">App ${esc(i.app_version)} · ${esc(i.device_model)}</span></td></tr>`).join("")}
          </tbody></table></div>
          <div class="row" style="margin-top:8px">
            <button id="f-prev" ${data.page <= 1 ? "disabled" : ""}>Previous</button>
            <span class="muted">Page ${data.page}</span>
            <button id="f-next" ${data.page * data.per_page >= data.total ? "disabled" : ""}>Next</button>
          </div>
        </div>
        <div id="fb-detail"></div>
        <div class="card"><h3 style="margin-top:0">Personal data deletion request</h3>
          <p class="muted">Delete all feedback from one email address (Privacy Policy, Section 7).</p>
          <div class="row fields"><label class="field field-name">Email<input id="del-email" placeholder="email@example.com"></label><button id="del-email-btn" class="danger">Delete all</button></div>
        </div>`;
      const set = (k) => (ev) => { feedbackFilters[k] = ev.target.value; feedbackFilters.page = 1; loadFeedback(); };
      $("f-kind").onchange = set("kind");
      $("f-status").onchange = set("status");
      $("f-ver").onchange = set("app_version");
      $("f-model").onchange = set("device_model");
      $("f-prev").onclick = () => { feedbackFilters.page -= 1; loadFeedback(); };
      $("f-next").onclick = () => { feedbackFilters.page += 1; loadFeedback(); };
      document.querySelectorAll("[data-fb]").forEach((tr) => { tr.onclick = () => showFeedback(tr.dataset.fb); });
      $("del-email-btn").onclick = () => {
        const email = $("del-email").value.trim();
        if (!email || !confirm(`Delete all feedback from ${email}? This cannot be undone.`)) return;
        run(async () => {
          const r = await api.call("POST", "/api/admin/feedback/delete-by-email", { email });
          message(`Deleted ${r.deleted}`);
          await loadFeedback();
        });
      };
    });
  }

  function renderLogs(report) {
    let logs = report.logs;
    if (!logs) {
      // 資料量已滿、放不下記錄檔的那一則,後端會在快照裡註記。
      if (report.snapshot && report.snapshot.attachment_dropped) return '<p class="warn">Feedback storage was full, so the log files of this report were not kept.</p>';
      return `<p class="muted">No log files${report.kind === "suggestion" ? " (suggestions do not include logs)" : ""}.</p>`;
    }
    // 記錄檔是手機送來的任何東西。後端開始檢查形狀之前存下的意見回饋什麼都可能有,而且每一則都要打得開
    // (刪除鈕在這個畫面):不是陣列的 logs 不當成記錄行,不是物件的那一行原樣顯示 JSON。
    if (typeof logs !== "object" || Array.isArray(logs)) logs = { text: toJson(logs) };
    const lines = (Array.isArray(logs.logs) ? logs.logs : []).map((l) => {
      if (!l || typeof l !== "object" || Array.isArray(l)) return toJson(l);
      const { t, lv, c, ...rest } = l;
      return `${asText(t)} ${asText(lv).toUpperCase().padEnd(5)} ${asText(c)} ${Object.keys(rest).length ? toJson(rest) : ""}`;
    });
    return `<h4>Logs (${lines.length} lines)</h4><pre class="log">${esc(lines.join("\n"))}</pre>
      ${logs.exit_reasons && logs.exit_reasons.length ? `<h4>Last exit reasons</h4><pre class="log">${esc(toJson(logs.exit_reasons, 1))}</pre>` : ""}
      ${logs.logs !== undefined && !Array.isArray(logs.logs) ? `<pre class="log">${esc(toJson(logs.logs))}</pre>` : ""}
      ${logs.native_crash ? `<h4>Native crash</h4><pre class="log">${esc(asText(logs.native_crash))}</pre>` : ""}
      ${logs.logcat ? `<h4>logcat excerpt</h4><pre class="log">${esc(asText(logs.logcat))}</pre>` : ""}
      ${logs.text ? `<pre class="log">${esc(asText(logs.text))}</pre>` : ""}`;
  }

  async function showFeedback(id) {
    const mine = ++gen.detail;
    await run(async () => {
      const f = await api.call("GET", "/api/admin/feedback/" + id);
      if (mine !== gen.detail) return;
      $("fb-detail").innerHTML = `<div class="card">
        <div class="row"><strong>${esc(KIND[f.kind])}</strong><span class="muted">${esc(f.id)}</span><span class="grow"></span>
          <button id="fb-close">Close</button></div>
        <p>${esc(f.description).replace(/\n/g, "<br>")}</p>
        <p class="muted">Email: ${esc(f.email)} | Received: ${esc(fmtTime(f.received_at))} | Phone time: ${esc(fmtTime(f.device_time))}<br>
        App ${esc(f.app_version)}(${esc(f.build_number)})|${esc(f.device_model)}|${esc(f.os_version)} | Install ID ${esc(f.install_id)}</p>
        <div class="row fields">
          <label class="field">Status<select id="fb-status">${Object.keys(STATUS).map((s) => `<option value="${s}" ${s === f.status ? "selected" : ""}>${STATUS[s]}</option>`).join("")}</select></label>
          <label class="field grow">Admin note<input id="fb-note" value="${esc(f.admin_note)}"></label>
          <button id="fb-save" class="primary">Save</button>
          <button id="fb-delete" class="danger">Delete</button>
        </div>
        <h4>Snapshot</h4><pre class="log">${esc(toJson(f.snapshot, 1))}</pre>
        ${renderLogs(f)}
      </div>`;
      $("fb-close").onclick = () => { $("fb-detail").innerHTML = ""; };
      const changes = changesIn(() => ({ status: $("fb-status").value, admin_note: $("fb-note").value }), f);
      $("fb-save").onclick = () => run(async () => {
        await api.call("PATCH", "/api/admin/feedback/" + id, changes());
        await loadFeedback();
      }, "Saved");
      $("fb-delete").onclick = () => {
        if (!confirm("Delete this feedback?")) return;
        run(async () => { await api.call("DELETE", "/api/admin/feedback/" + id); await loadFeedback(); }, "Deleted");
      };
      $("fb-detail").scrollIntoView({ behavior: "smooth" });
    });
  }

  // ── 管理員 ──────────────────────────────────────────────
  async function loadAdmins() {
    const mine = ++gen.admins;
    await run(async () => {
      const data = await api.call("GET", "/api/admin/admins");
      if (mine !== gen.admins) return;
      $("tab-admins").innerHTML = `<div class="card">
        <div class="scroll-x"><table><thead><tr><th>Email</th><th>Note</th><th></th></tr></thead><tbody>
        ${data.admins.map((a) => `<tr><td class="lead">${esc(a.email)}</td><td class="line minor breakable">${esc(a.note)}</td>
          <td class="nowrap aside">${a.fixed ? '<span class="muted">Set by environment variable</span>' : `<button data-rm="${esc(a.email)}" class="danger">Remove</button>`}</td></tr>`).join("")}
        </tbody></table></div>
        <div class="row fields" style="margin-top:8px"><label class="field field-name">Email<input id="adm-email"></label><label class="field field-name">Note<input id="adm-note"></label><button id="adm-add" class="primary">Add admin</button></div>
      </div>`;
      $("adm-add").onclick = () => run(async () => {
        await api.call("POST", "/api/admin/admins", { email: $("adm-email").value.trim(), note: $("adm-note").value.trim() });
        await loadAdmins();
      }, "Added");
      document.querySelectorAll("[data-rm]").forEach((b) => {
        b.onclick = () => {
          if (!confirm(`Remove ${b.dataset.rm}?`)) return;
          run(async () => { await api.call("DELETE", "/api/admin/admins/" + encodeURIComponent(b.dataset.rm)); await loadAdmins(); }, "Removed");
        };
      });
    });
  }

  // ── 操作紀錄 ────────────────────────────────────────────
  // 只能看:誰在什麼時候做了什麼、對哪一筆、結果如何。後端(router-backend 的 shared/audit_log.py)記下
  // 這個後台的每一次修改(不論成功與否)、認得出帳號的拒絕,以及每一次打開單則意見回饋,保留 180 天;
  // 不記內容與 IP。
  // 動作是後端路由的名稱(apps/mama_fufood/admin_routes.py 的函式名稱);不認得的原樣顯示。
  const AUDIT_ACTIONS = {
    login: "Signed in", logout: "Signed out", logout_all: "Signed out everywhere",
    create_group: "Group added", update_group: "Group changed", delete_group: "Group deleted",
    create_food: "Food added", update_food: "Food changed", delete_food: "Food deleted",
    create_unit: "Unit added", update_unit: "Unit changed", delete_unit: "Unit deleted",
    publish: "Shared data published", reload_cache: "Cache reloaded", put_app_config: "App version settings changed",
    list_feedback: "Feedback list opened", get_feedback: "Feedback opened", update_feedback: "Feedback updated", delete_feedback: "Feedback deleted", delete_feedback_by_email: "Personal data deletion request",
    add_admin: "Admin added", remove_admin: "Admin removed",
  };
  const AUDIT_RESULTS = { ok: "OK", denied: "Denied", failed: "Failed" };
  const AUDIT_PAGE = 50;  // 和後端 GET /api/admin/audit 一頁的筆數一樣
  let auditRows = [];

  async function loadAudit(more) {
    const mine = ++gen.audit;
    await run(async () => {
      const last = more && auditRows.length ? auditRows[auditRows.length - 1].id : null;
      const data = await api.call("GET", "/api/admin/audit" + (last ? "?before=" + encodeURIComponent(last) : ""));
      if (mine !== gen.audit) return;
      auditRows = more ? auditRows.concat(data.items) : data.items;
      const label = (a) => AUDIT_ACTIONS[String(a).split(".").pop()] || a;
      const rows = auditRows.map((r) => `<tr><td class="nowrap line minor last">${esc(fmtTime(r.at))}</td><td class="line">${esc(r.actor || "-")}</td>
        <td class="lead">${esc(label(r.action))}</td><td class="line minor breakable${r.target ? "" : " empty"}">${esc(r.target || "-")}</td>
        <td class="nowrap aside${r.result === "ok" ? "" : " warn"}">${esc(AUDIT_RESULTS[r.result] || r.result)}</td></tr>`).join("");
      $("tab-audit").innerHTML = `<div class="card">
        <p class="muted">Read-only: entries can't be changed or deleted. Kept for 180 days; no content or IP addresses are recorded.</p>
        ${auditRows.length ? `<div class="scroll-x"><table><thead><tr><th>Time</th><th>Account</th><th>Action</th><th>Target</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">No entries yet.</p>'}
        ${data.items.length === AUDIT_PAGE ? '<p><button id="audit-more">Load older entries</button></p>' : ""}
      </div>`;
      const moreBtn = $("audit-more");
      if (moreBtn) moreBtn.onclick = () => loadAudit(true);
    });
  }

  // ── 系統 ────────────────────────────────────────────────
  const SESSIONS_CARD = `<div class="card"><h3 style="margin-top:0">Sign-in sessions</h3>
      <p class="muted">If you suspect an admin sign-in has leaked (for example, you signed in on someone else's computer), sign this account out of the admin console in every browser, including this one.</p>
      <button id="logout-all" class="danger">Sign out everywhere</button>
    </div>`;

  async function loadSystem() {
    const mine = ++gen.system;
    await run(async () => {
      const o = await api.call("GET", "/api/admin/overview");
      const f = await api.call("GET", "/api/admin/formats");
      if (mine !== gen.system) return;
      const cache = o.cache.loaded ? Object.entries(o.cache.datasets).map(([k, v]) => `${k}=${v}`).join(", ") : "not loaded yet";
      const db = Object.entries(o.releases).map(([k, v]) => `${k}=${v.version}`).join(", ");
      $("tab-system").innerHTML = `<div class="card">
        <p>Cache versions: ${esc(cache)}<br>Database versions: ${esc(db)}<br>
        App version settings in the cache: changed ${esc(o.cache.loaded ? fmtTime(o.cache.app_config_updated_at) : "not loaded yet")}<br>
        App version settings in the database: changed ${esc(fmtTime(o.app_config_updated_at))}<br>
        ${o.cache_consistent ? '<span class="ok">Consistent</span>' : '<span class="warn">Inconsistent</span>'}
        <span class="muted">(cache loaded at ${esc(fmtTime(o.cache.loaded_at))})</span></p>
        <button id="reload-cache">Reload cache</button>
        <p class="muted">If the data was ever changed directly with SQL, click this button or restart the backend.</p>
      </div>
      <div class="card"><h3 style="margin-top:0">Export format definitions (released with the backend code; read-only)</h3>
        ${f.formats.map((x) => `<details><summary>Version ${x.format_version} (${esc(x.status)}, minimum App ${esc(x.min_app_version)})</summary>
          <pre class="log">${esc(JSON.stringify(x.definition, null, 1))}</pre></details>`).join("")}
      </div>
      ${SESSIONS_CARD}`;
      $("reload-cache").onclick = () => run(async () => { await api.call("POST", "/api/admin/cache/reload"); await loadSystem(); }, "Reloaded");
      $("logout-all").onclick = () => {
        if (!confirm("Sign this account out of the admin console in every browser? This browser will be signed out too.")) return;
        run(async () => {
          await api.call("POST", "/api/admin/logout-all");
          api.setToken(null);
          showLogin();
        });
      };
    });
  }

  start();
})();
