// A month to look through: arrows, a year and a month to pick, and a cell for every day, Monday first.
(function () {
  const { h } = window.cloudView;
  const two = (n) => String(n).padStart(2, "0");
  const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

  // Days are written 2026-11-10, which sorts as text; a day has no time zone.
  const weekday = (day) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
  const dayLabel = (day) => `${day.replaceAll("-", "/")}（${WEEKDAYS[weekday(day)]}）`;
  const today = () => { const t = new Date(); return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`; };

  // `cell(day)`: what a day shows, {href, label, mark, content}, or null for a day with nothing.
  // `moved()`: another month was picked.
  function openCalendar(box, { cell, moved }) {
    let month = today().slice(0, 7), years = [];
    const step = (by) => {
      const [y, m] = month.split("-").map(Number), t = new Date(Date.UTC(y, m - 1 + by, 1));
      go(`${t.getUTCFullYear()}-${two(t.getUTCMonth() + 1)}`);
    };
    const go = (to) => { month = to; draw(); moved(); };
    const year = h("select", { "aria-label": "年", onchange: () => go(`${year.value}-${month.slice(5)}`) });
    const which = h("select", { "aria-label": "月", onchange: () => go(`${month.slice(0, 4)}-${which.value}`) },
      Array.from({ length: 12 }, (_, i) => h("option", { value: two(i + 1) }, `${i + 1} 月`)));
    const cells = h("div", { class: "days" });
    box.replaceChildren(
      h("div", { class: "month" }, h("button", { type: "button", "aria-label": "上個月", onclick: () => step(-1) }, "‹"), year, which,
        h("button", { type: "button", "aria-label": "下個月", onclick: () => step(1) }, "›")),
      h("div", { class: "days weekdays", "aria-hidden": "true" }, WEEKDAYS.map((d) => h("span", null, d))), cells);

    function draw() {
      const [y, m] = month.split("-").map(Number);
      const from = Math.min(y, ...years), to = Math.max(y, ...years);
      year.replaceChildren(...Array.from({ length: to - from + 1 }, (_, i) => h("option", { value: String(from + i) }, `${from + i} 年`)));
      year.value = String(y);
      which.value = two(m);
      const lead = weekday(`${month}-01`), length = new Date(Date.UTC(y, m, 0)).getUTCDate(), now = today();
      cells.replaceChildren(...Array.from({ length: lead }, () => h("span")), ...Array.from({ length }, (_, i) => {
        const day = `${month}-${two(i + 1)}`, c = cell(day);
        const number = h("span", { class: day === now ? "number today" : "number" }, String(i + 1));
        if (!c) return h("span", { class: "day" }, number);
        return h("a", { class: `day ${c.mark || ""}`, href: c.href, "aria-label": c.label, "aria-current": c.open ? "true" : null }, number, c.content);
      }));
    }
    return {
      draw,
      get month() { return month; },
      // Shows this month, without calling moved(). `all`: the days there is something on, for the years to pick from.
      show(to, all) { month = to; years = [...new Set(all.map((d) => Number(d.slice(0, 4))))]; draw(); },
    };
  }

  Object.assign(window.cloudView, { openCalendar, dayLabel, today });
})();
