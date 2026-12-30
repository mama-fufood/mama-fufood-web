// 看雲端的紀錄(cloud.html):App 備份在使用者自己的雲端硬碟裡的寶寶與紀錄,只能看。
//
// App 在隱藏區放一份寶寶清單,每筆紀錄一個 JSON 檔,版本寫在檔案的屬性裡(b:寶寶序號、u:最後修改、d:已刪除);
// 照片放在看得到的資料夾。讀法跟 App 一樣:同名的檔案有兩份時用較晚存的,刪除的不算。
(function () {
  const { $, h, startPage, tell, openMedia, openCalendar, dayLabel, today } = window.cloudView;
  const cfg = window.MFF_CONFIG;
  const drive = window.openDrive({ clientId: cfg.googleClientId, storageKey: "mff_cloud" });
  const media = openMedia(drive);

  const RECORD = "mff_rec_", BABIES = "mff_babies.json";
  const ALLERGY = { none: "沒有過敏狀況", same_day: "當天發生過敏", next_day: "隔天發生過敏" };
  const REACTION = { reject: "排斥", accept: "接受", like: "喜歡" };
  const DIGESTIVE = { normal: "正常", diarrhea: "腹瀉", vomiting: "嘔吐", diarrhea_vomiting: "腹瀉、嘔吐" };

  let turn = 0; // 每次清掉就加一:前一輪還沒回來的東西,回來時丟掉。
  let files, babies, records, unreadable, last, reading, baby;
  let drawn; // 右邊現在畫的是什麼;沒變就不重畫,照片才不會重抓。

  const calendar = openCalendar($("calendar"), { cell, moved: () => draw() });

  function clear() {
    turn++;
    if (reading) reading.stop();
    media.forget();
    files = reading = null;
    babies = [];
    records = new Map();
    unreadable = 0;
    baby = null;
    drawn = undefined;
    $("babies").replaceChildren();
    $("entry").replaceChildren();
    $("panes").classList.remove("empty");
  }

  // ── 食材、分組與單位的名稱 ────────────────────────────────

  // 紀錄只存編號。先用網站內建的那一份,再換成後台現在發布的:App 發版之後才新增的食材只有後台有。
  let foods = new Map(), groups = new Map(), units = new Map();
  function useNames(foodList, unitList) {
    const byId = (list) => new Map((list || []).map((x) => [x.id, x]));
    foods = byId(foodList.foods);
    groups = byId(foodList.groups);
    units = byId(unitList.units);
    drawn = undefined;
    draw();
  }
  async function loadNames() {
    let published = false;
    const json = async (url, options) => { const r = await fetch(url, options); if (!r.ok) throw new Error(); return r.json(); };
    Promise.all([json("data/food_list.json"), json("data/units.json")])
      .then(([f, u]) => { if (!published) useNames(f.content, u.content); }).catch(() => {});
    // 後端可能在休眠,剛醒來時也還沒有資料:多試幾次。不帶任何使用者的資料。
    for (let n = 0; n < 4 && !published; n++) {
      try {
        const d = await json(cfg.apiBase + "/api/v1/datasets", { signal: AbortSignal.timeout(75000), credentials: "omit" });
        published = true;
        useNames(d.food_list, d.units);
      } catch (e) { await new Promise((done) => setTimeout(done, 5000)); }
    }
  }
  const foodOf = (r) => foods.get(r.food) || { emoji: "❔", name: `不認得的食材（編號 ${r.food}）` };
  const unitOf = (id) => (units.get(id) || { name: `（單位編號 ${id}）` }).name;

  // ── 讀取 ──────────────────────────────────────────────────

  // 同名、同時間的兩份,用較晚建立的,跟 App 一樣。
  const later = (a, b) => (a.created !== b.created ? (a.created > b.created ? 1 : -1) : a.id > b.id ? 1 : -1);

  async function load() {
    clear();
    const mine = turn;
    tell({});
    let list;
    try {
      const all = await drive.hidden("mff_");
      files = [...window.newestFiles(all.filter((f) => f.name.startsWith(RECORD) && f.name.endsWith(".json")), later).values()]
        .filter((f) => f.props.d !== "1").sort((a, b) => (Number(b.props.u) || 0) - (Number(a.props.u) || 0));
      // 兩支手機同時建立時可能有兩份清單,同一個寶寶以較晚改的為準。
      list = await Promise.all(all.filter((f) => f.name === BABIES).map((f) => drive.read(f.id)));
    } catch (e) {
      if (mine !== turn) return;
      files = null;
      if (e.why !== "expired") tell({ problem: e.message, retry: load });
      return;
    }
    if (mine !== turn) return;
    const bySeq = new Map();
    for (const b of list.flatMap((m) => (m && Array.isArray(m.babies) ? m.babies : []))) {
      const had = bySeq.get(b.seq);
      if (typeof b.name === "string" && (!had || b.updated_at > had.updated_at)) bySeq.set(b.seq, b);
    }
    // 清單讀不到或還沒有這個寶寶時,紀錄照樣看得到,只是沒有名字。
    for (const seq of new Set(files.map((f) => Number(f.props.b)))) if (seq > 0 && !bySeq.has(seq)) bySeq.set(seq, { seq, name: `第 ${seq} 個寶寶` });
    babies = [...bySeq.values()].filter((b) => !b.deleted).sort((a, b) => a.seq - b.seq);
    files = files.filter((f) => babies.some((b) => String(b.seq) === f.props.b));
    if (!files.length) {
      $("panes").classList.add("empty");
      $("found").replaceChildren(
        "這個帳號的雲端硬碟裡沒有紀錄的備份。在手機 App 的設定打開「紀錄與雲端同步」，就會開始備份。備份在別的 Google 帳號時，請登出後換那個帳號登入。");
      return;
    }
    last = Number(files[0].props.u) || 0;
    const open = opened(), has = (seq) => files.some((f) => f.props.b === String(seq));
    baby = open && babies.some((b) => b.seq === open.seq) ? open.seq : Number(files[0].props.b);
    $("babies").replaceChildren(...babies.map((b) => h("button", { type: "button", "data-seq": String(b.seq), onclick: () => pick(b.seq) }, b.name, has(b.seq) ? "" : "（沒有紀錄）")));
    let settled = false; // 一開始顯示的月份:網址指定的那天,或最近改過的那一筆所在的月份。
    if (open) { calendar.show(open.day.slice(0, 7), [open.day]); settled = true; }
    reading = drive.readAll([...files].sort((a, b) => (b.props.b === String(baby)) - (a.props.b === String(baby))), (file, m) => {
      take(file, m);
      const r = records.get(file.name);
      if (!settled && r) { calendar.show(r.day.slice(0, 7), [r.day]); settled = true; }
    }, soon);
    draw();
  }

  function take(file, m) {
    const time = m && Date.parse(m.time), offset = m && /^([+-])(\d{2}):(\d{2})$/.exec(m.tz_offset);
    if (!time || !offset || !Number.isInteger(m.food_id) || !Number.isInteger(m.baby_seq)) { unreadable++; return; }
    if (m.deleted) return;
    // 日期與時間照記錄當時的時區,出國也不會跑掉。
    const there = new Date(time + (offset[1] === "-" ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3])) * 60000).toISOString();
    const known = (names, code) => (Object.prototype.hasOwnProperty.call(names, code) ? code : null);
    records.set(file.name, {
      baby: m.baby_seq, time, day: there.slice(0, 10), clock: there.slice(11, 16), food: m.food_id,
      prepared: [m.prepared_amount, m.prepared_unit_id], eaten: [m.eaten_amount, m.eaten_unit_id],
      allergy: known(ALLERGY, m.allergy), reaction: known(REACTION, m.reaction), digestive: known(DIGESTIVE, m.digestive),
      note: typeof m.note === "string" ? m.note : "",
      photos: (Array.isArray(m.photos) ? m.photos : []).filter((id) => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id)),
    });
  }

  function resume() {
    if (!files) return load();
    if (reading) reading.go();
    media.resume();
    draw();
  }

  function pick(seq) {
    baby = seq;
    if (reading) reading.first(new Set(files.filter((f) => f.props.b === String(seq)).map((f) => f.id)));
    if (opened()) location.hash = "";
    draw();
  }

  // ── 月曆 ──────────────────────────────────────────────────

  const nextDay = (day) => new Date(Date.parse(day + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
  let days = new Map(), allergic = new Set(), upset = new Set();

  // 顏色跟 App 的月曆一樣:當天過敏標那一天,隔天過敏標下一天;有腹瀉或嘔吐標那一天。只是標出紀錄,不是判斷。
  function sortDays() {
    days = new Map();
    allergic = new Set();
    upset = new Set();
    for (const r of [...records.values()].filter((r) => r.baby === baby).sort((a, b) => a.time - b.time)) {
      if (!days.has(r.day)) days.set(r.day, []);
      days.get(r.day).push(r);
      if (r.allergy === "same_day") allergic.add(r.day);
      if (r.allergy === "next_day") allergic.add(nextDay(r.day));
      if (r.digestive && r.digestive !== "normal") upset.add(r.day);
    }
  }

  function cell(day) {
    const here = days.get(day) || [];
    const mark = allergic.has(day) && upset.has(day) ? "both" : allergic.has(day) ? "allergy" : upset.has(day) ? "digestive" : "";
    if (!here.length && !mark) return null;
    const shown = here.length <= 3 ? here : here.slice(0, 2), open = opened();
    return {
      href: `#day/${baby}/${day}`, mark, open: !!open && open.day === day,
      label: `${dayLabel(day)}，${here.length} 筆紀錄${allergic.has(day) ? "，有過敏" : ""}${upset.has(day) ? "，有腹瀉或嘔吐" : ""}`,
      content: [...shown.map((r) => h("span", { class: "entry-line" }, `${foodOf(r).emoji}${foodOf(r).name}`)), here.length > 3 && h("span", { class: "entry-line" }, "…")],
    };
  }

  // ── 一天的紀錄 ────────────────────────────────────────────

  function opened() {
    const m = /^#day\/(\d{1,9})\/(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
    return m && { seq: Number(m[1]), day: m[2] };
  }

  function drawDay() {
    const open = opened();
    $("panes").classList.toggle("open", !!open);
    const here = (open && days.get(open.day)) || [];
    const now = !open ? "選一天來看。" : here.length ? `${open.seq} ${open.day} ${here.length}` : reading.busy ? "正在讀取這一天的紀錄…" : "這一天沒有紀錄。";
    if (now === drawn) return;
    drawn = now;
    media.release();
    const line = (name, value) => (value ? [h("dt", null, name), h("dd", null, value)] : []);
    const amount = ([n, unit]) => (typeof n === "number" ? `${n} ${unitOf(unit)}` : "");
    $("entry").replaceChildren(h("div", null,
      open && h("a", { class: "back", href: "#" }, "← 回月曆"),
      open && h("h1", null, dayLabel(open.day)),
      here.length ? here.map((r) => {
        const food = foodOf(r), group = groups.get(food.group_id);
        return h("article", { class: "record" },
          h("h2", null, `${r.clock}　${food.emoji} ${food.name}`),
          h("dl", null, line("分組", group && `${group.emoji} ${group.name}`), line("準備量", amount(r.prepared)), line("食用量", amount(r.eaten)),
            line("過敏狀況", ALLERGY[r.allergy]), line("用食反應", REACTION[r.reaction]), line("腹瀉或嘔吐", DIGESTIVE[r.digestive]), line("備註", r.note)),
          r.photos.length > 0 && h("div", { class: "photos" }, r.photos.map((id) => media.picture({ name: `${id}.jpg`, width: 264, height: 264, thumb: true, label: "照片" }))));
      }) : h("p", { class: "muted" }, now)));
  }

  // ── 畫面 ──────────────────────────────────────────────────

  function draw() {
    if (!reading) return;
    const open = opened();
    if (open && babies.some((b) => b.seq === open.seq)) baby = open.seq;
    sortDays();
    for (const b of $("babies").children) b.classList.toggle("active", b.dataset.seq === String(baby));
    calendar.show(calendar.month, [today(), ...days.keys()]);
    drawDay();
    tell({ what: "紀錄", unit: "筆", total: files.length, last, q: reading, unreadable });
  }
  // 一秒會讀到好幾個檔案:畫面一秒重畫幾次就好。
  let drawing = null;
  function soon() {
    drawing ||= setTimeout(() => { drawing = null; draw(); }, 200);
  }

  let scrolled = 0; // 窄螢幕一次只顯示一邊:回來時停在原本的位置。
  addEventListener("hashchange", () => {
    if (!$("panes").classList.contains("open")) scrolled = scrollY;
    draw();
    scrollTo(0, opened() ? 0 : scrolled);
  });

  clear();
  startPage(drive, { load, resume, clear });
  loadNames();
})();
