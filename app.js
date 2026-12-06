const $ = (selector) => document.querySelector(selector);
const statuses = {
  error: "טעות",
  context: "חסר הקשר",
  supported: "הטענה נתמכת",
  unclear: "אין מספיק ראיות",
};
const dates = new Intl.DateTimeFormat("he-IL", {
  timeZone: "Asia/Jerusalem",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const times = new Intl.DateTimeFormat("he-IL", {
  timeZone: "Asia/Jerusalem",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayKey = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Jerusalem",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const pages = ["home", "detail", "stats", "method"];
let checks = [];

function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

function dateTime(value, includeTime = false) {
  const d = new Date(value);
  return isNaN(d)
    ? esc(value)
    : dates.format(d) + (includeTime ? " · " + times.format(d) : "");
}

function external(url, label) {
  try {
    const target = new URL(url);
    if (["https:", "http:"].includes(target.protocol)) {
      return '<a href="' + esc(target.href) + '">' + esc(label) + "</a>";
    }
  } catch {}
  return esc(label);
}

const link = (check) => "#check/" + encodeURIComponent(check.id);
const pill = (check) =>
  '<span class="pill ' +
  esc(check.status) +
  '">' +
  esc(statuses[check.status]) +
  "</span>";
const countLabel = (n) => (n === 1 ? "בדיקה אחת" : n + " בדיקות");
const checkLink = (c) => '<a href="' + link(c) + '">' + esc(c.title) + "</a>";

function renderLatest() {
  const c = checks[0];
  $("#latest").innerHTML = c
    ? '<article class="latest-card"><div class="latest-top"><span class="eyebrow">הבדיקה האחרונה</span>' +
      pill(c) +
      "<span>" +
      dateTime(c.checkedAt) +
      "</span></div><h2>" +
      checkLink(c) +
      '</h2><a class="action" href="' +
      link(c) +
      '">לבדיקה המלאה <span class="arrow" aria-hidden="true">←</span></a></article>'
    : '<p class="empty">הבדיקה הראשונה תופיע כאן עם פרסומה.</p>';
}

function filterChecks() {
  const topic = $("#topic-filter").value,
    status = $("#status-filter").value,
    date = $("#date-filter").value;
  const visible = checks.filter(
    (c) =>
      (!topic || c.topic === topic) &&
      (!status || c.status === status) &&
      (!date || dayKey.format(new Date(c.checkedAt)) === date),
  );
  $("#archive-count").textContent = countLabel(visible.length);
  $("#clear-filters").hidden = !topic && !status && !date;
  $("#check-list").innerHTML =
    visible
      .map(
        (c) =>
          '<article class="check-card"><div class="metadata">' +
          pill(c) +
          '<time datetime="' +
          esc(c.checkedAt) +
          '">' +
          dateTime(c.checkedAt) +
          '</time></div><div><div class="paper-label">' +
          [c.topic, c.region, ...new Set(c.originals.map((o) => o.outlet))]
            .filter(Boolean)
            .map(esc)
            .join(" · ") +
          "</div><h3>" +
          checkLink(c) +
          "</h3><p>" +
          esc(c.conclusion) +
          '</p></div><a class="row-arrow" aria-label="' +
          esc("לבדיקה: " + c.title) +
          '" href="' +
          link(c) +
          '">←</a></article>',
      )
      .join("") ||
    '<p class="empty">' +
      (checks.length
        ? "אין בדיקות שמתאימות לסינון שבחרת."
        : "טרם פורסמו בדיקות.") +
      "</p>";
}

function renderDetail(c) {
  if (!c) {
    $("#detail").innerHTML =
      '<a href="#archive">→ לכל הבדיקות</a><h1>הבדיקה לא נמצאה</h1>';
    return;
  }
  const refs = new Map(c.evidence.map((e, i) => [e.id, i + 1]));
  const citation = (id) => {
    const source = c.evidence.find((e) => e.id === id);
    return source
      ? '<span class="citation">' +
          external(source.url, source.publisher + " [" + refs.get(id) + "]") +
          "</span>"
      : "";
  };
  const updates = (items, sourceLink) =>
    '<ul class="updates">' +
    items
      .map(
        (item) =>
          '<li><time datetime="' +
          esc(item.date) +
          '">' +
          dateTime(item.date, true) +
          "</time>" +
          esc(item.text) +
          (sourceLink && item.url
            ? " · " + external(item.url, "לתיקון במקור")
            : "") +
          "</li>",
      )
      .join("") +
    "</ul>";
  $("#detail").innerHTML =
    '<a class="back" href="#archive">→ לארכיון הבדיקות</a><div class="metadata">' +
    [c.topic, c.region]
      .filter(Boolean)
      .map((s) => "<span>" + esc(s) + "</span>")
      .join("") +
    "</div><h1>" +
    esc(c.title) +
    '</h1><p class="paper-label">נבדק ב־' +
    dateTime(c.checkedAt, true) +
    " לפי שעון ישראל</p><h2>הטענה שפורסמה</h2><blockquote>״" +
    esc(c.quote) +
    '״</blockquote><h2>הדיווח המקורי</h2><ul class="provenance">' +
    c.originals
      .map(
        (o) =>
          "<li><small>" +
          esc(o.outlet) +
          " · " +
          dateTime(o.published, true) +
          "</small>" +
          external(o.url, o.title) +
          "</li>",
      )
      .join("") +
    '</ul><div class="verdict">' +
    pill(c) +
    "<strong>" +
    esc(c.conclusion) +
    "</strong></div><h2>מה עולה מהראיות</h2>" +
    c.explanation
      .map(
        (p) =>
          "<p>" +
          esc(p.text) +
          " " +
          p.sources.map(citation).join(" ") +
          "</p>",
      )
      .join("") +
    '<h2>מקורות לעיון</h2><ol class="evidence">' +
    c.evidence
      .map(
        (e, i) =>
          "<li><small>" +
          esc(e.publisher) +
          " · מקור " +
          (i + 1) +
          "</small>" +
          external(e.url, e.title) +
          "</li>",
      )
      .join("") +
    "</ol>" +
    (c.corrections.length
      ? "<h2>תיקונים בדיווח המקורי</h2>" + updates(c.corrections, true)
      : "") +
    "<h2>היסטוריית הבדיקה</h2>" +
    updates(c.history, false);
}

function renderStats() {
  const outlets = new Map();
  for (const c of checks) {
    for (const outlet of new Set(c.originals.map((o) => o.outlet))) {
      const row = outlets.get(outlet) || {
        total: 0,
        error: 0,
        context: 0,
        supported: 0,
        unclear: 0,
      };
      row.total++;
      row[c.status]++;
      outlets.set(outlet, row);
    }
  }
  const labels = Object.entries(statuses);
  const tiles = labels
    .map(
      ([key, label]) =>
        `<div class="stat"><b>${checks.filter((c) => c.status === key).length}</b><span>${label}</span></div>`,
    )
    .join("");
  const columns = labels
    .map(([, label]) => `<th scope="col">${label}</th>`)
    .join("");
  const rows = [...outlets]
    .sort(([a], [b]) => a.localeCompare(b, "he"))
    .map(
      ([outlet, row]) =>
        `<tr><th scope="row">${esc(outlet)}</th><td>${row.total}</td>${labels.map(([key]) => `<td>${row[key]}</td>`).join("")}</tr>`,
    )
    .join("");
  $("#stats").innerHTML = `<a class="back" href="#home">→ לדף הבית</a>
    <h1>הבדיקות במספרים</h1><p class="lead">בארכיון ${countLabel(checks.length)}. כל טענה נספרת פעם אחת, גם כשהופיעה בכמה דיווחים.</p>
    <div class="stats-grid">${tiles}</div><h2>כלי התקשורת במדגם</h2>
    <p>הטבלה מציגה את המסקנות לגבי הטענות שנבחרו מכל מקור. טענה שהופיעה בשני דיווחים נכללת בשתי השורות. בחירה ממוקדת של טענות מגבילה את היכולת להכליל מהמדגם.</p>
    ${rows ? `<div class="table-wrap"><table><thead><tr><th scope="col">כלי תקשורת</th><th scope="col">בדיקות</th>${columns}</tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">טרם פורסמו בדיקות.</p>'}`;
}

function navigate(initial = false) {
  const hash = location.hash.slice(1);
  if (hash === "main" && !initial) {
    $("#main").focus();
    return;
  }
  let page = "home",
    title = "אטלס בדיקות העובדות של ישראל";
  if (hash.startsWith("check/")) {
    page = "detail";
    let id;
    try {
      id = decodeURIComponent(hash.substring(6));
    } catch {}
    const c = checks.find((item) => item.id === id);
    renderDetail(c);
    title = c?.title || "הבדיקה לא נמצאה";
  } else if (hash === "stats") {
    page = "stats";
    title = "הבדיקות במספרים";
    renderStats();
  } else if (hash === "method" || hash === "map-sources") {
    page = "method";
    title = "שיטת הבדיקה";
  }
  pages.forEach((id) => ($("#" + id).hidden = id !== page));
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === (page === "detail" ? "home" : page))
      a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.title = title + " | קו בדיקה";
  const target =
    hash === "archive" || hash === "map-sources" ? $("#" + hash) : $("#main");
  if (!initial) {
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }
  if (target !== $("#main")) target.scrollIntoView();
  else if (!initial) window.scrollTo(0, 0);
}

async function start() {
  const r = await fetch("checks.json", { cache: "no-cache" });
  if (!r.ok) throw new Error("checks.json unavailable");
  const data = await r.json();
  checks = [...data.checks].sort(
    (a, b) =>
      Date.parse(b.checkedAt) - Date.parse(a.checkedAt) ||
      a.id.localeCompare(b.id),
  );
  for (const t of [...new Set(checks.map((c) => c.topic))].sort((a, b) =>
    a.localeCompare(b, "he"),
  ))
    $("#topic-filter").add(new Option(t, t));
  const days = new Map(
    checks.map((c) => [
      dayKey.format(new Date(c.checkedAt)),
      dateTime(c.checkedAt),
    ]),
  );
  for (const [key, label] of days)
    $("#date-filter").add(new Option(label, key));
  $(".filters").addEventListener("change", filterChecks);
  $("#clear-filters").addEventListener("click", () => {
    document
      .querySelectorAll(".filters select")
      .forEach((el) => (el.value = ""));
    filterChecks();
    $("#topic-filter").focus();
  });
  renderLatest();
  filterChecks();
  navigate(true);
  $("#app-status").hidden = true;
  document.body.dataset.ready = "true";
  window.addEventListener("hashchange", () => navigate());
}

start().catch(() => {
  $("#app-status").innerHTML =
    'טעינת הבדיקות נכשלה. <a href="">לטעינה מחדש</a>';
});
