// 很小的 Markdown 轉換器,只處理 legal/*.md 用到的語法:標題、段落、清單、粗體、連結、表格、引言、分隔線。
// 不用第三方函式庫;內容來自我們自己的 legal/*.md,仍然先跳脫 HTML。
// 引號也要跳脫:連結網址會放進 href="…",網址裡的 " 不跳脫就能跳出屬性、加上別的屬性。
(function () {
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function inline(s) {
    let t = esc(s);
    // Email 也要點得下去(和 App 一樣):先換成 mailto: 連結,下面的網址規則不會碰到它。
    t = t.replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '<a href="mailto:$1">$1</a>');
    t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener" target="_blank">$1</a>');
    t = t.replace(/&lt;(https?:\/\/[^&\s]+)&gt;/g, '<a href="$1" rel="noopener" target="_blank">$1</a>');
    return t;
  }
  // Lines that start a block of their own. render() has one branch for each, and the paragraph branch
  // stops at them. A line that only looks like one (#標籤, ##### 五個井號, ---文字) is ordinary text.
  const HEADING = /^(#{1,4})\s+(.*)$/;
  const RULE = /^\s*---+\s*$/;
  const LIST_ITEM = /^\s*([-*]|\d+\.)\s+/;
  const isQuote = (line) => line.startsWith(">");
  const isTable = (line) => line.trim().startsWith("|");
  const startsBlock = (line) => HEADING.test(line) || RULE.test(line) || LIST_ITEM.test(line) || isQuote(line) || isTable(line);

  function render(md) {
    const lines = md.split(/\r?\n/);
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      let m;
      if ((m = line.match(HEADING))) {
        const level = Math.min(m[1].length + 1, 4);
        out.push(`<h${level}>${inline(m[2])}</h${level}>`);
        i++;
      } else if (RULE.test(line)) {
        out.push("<hr>");
        i++;
      } else if (isQuote(line)) {
        const buf = [];
        while (i < lines.length && isQuote(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
        out.push(`<blockquote>${render(buf.join("\n"))}</blockquote>`);
      } else if (isTable(line)) {
        const rows = [];
        while (i < lines.length && isTable(lines[i])) { rows.push(lines[i].trim()); i++; }
        const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        const head = cells(rows[0]);
        const body = rows.slice(2).map(cells);
        out.push('<div class="scroll-x"><table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join("") +
          "</tr></thead><tbody>" + body.map((r) => "<tr>" + r.map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>").join("") +
          "</tbody></table></div>");
      } else if (LIST_ITEM.test(line)) {
        const ordered = /^\s*\d+\./.test(line);
        const items = [];
        while (i < lines.length && LIST_ITEM.test(lines[i])) {
          items.push(lines[i].replace(LIST_ITEM, ""));
          i++;
        }
        const tag = ordered ? "ol" : "ul";
        out.push(`<${tag}>` + items.map((x) => `<li>${inline(x)}</li>`).join("") + `</${tag}>`);
      } else {
        // ★ The first line is always taken: a branch that can leave i where it was loops forever and
        //   freezes the page.
        const buf = [line];
        i++;
        while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) { buf.push(lines[i]); i++; }
        out.push(`<p>${inline(buf.join(" "))}</p>`);
      }
    }
    return out.join("\n");
  }
  window.renderMarkdown = render;
})();
