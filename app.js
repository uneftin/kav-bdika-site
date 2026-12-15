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
const numbers = new Intl.NumberFormat("he-IL");
const scanPageSize = 25;
let checks = [];
const reviewedArticles = new Map();
let scanCatalog;
let scanResults = [];
let scanPage = 0;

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
    '״</blockquote><h2>' +
    (c.originals.length === 1 ? "הדיווח המקורי" : "הדיווחים שנבדקו") +
    '</h2><ul class="provenance">' +
    c.originals
      .map(
        (o) =>
          "<li><small>" +
          esc(o.outlet) +
          " · " +
          dateTime(o.published, true) +
          "</small>" +
          external(o.url, o.title) +
          (o.quote ? '<p class="original-quote">״' + esc(o.quote) + '״</p>' : "") +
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

function articleFindings(article) {
  const counts = { error: 0, context: 0, supported: 0, unclear: 0 };
  for (const check of article.checks) counts[check.status]++;
  const labels = {
    error: counts.error === 1 ? "טעות" : "טעויות",
    context: "חסר הקשר",
    supported: "נתמכו",
    unclear: "אין מספיק ראיות",
  };
  const summary = Object.keys(counts)
    .filter((status) => status === "error" || counts[status])
    .map((status) => `<span class="pill ${counts[status] ? status : "unclear"}">${counts[status]} ${labels[status]}</span>`)
    .join("");
  const links = article.checks.map((check) => `<li>${checkLink(check)}</li>`).join("");
  return `<div class="article-verdicts">${summary}</div><ul class="article-checks">${links}</ul>`;
}

function renderStats() {
  const outlets = new Map();
  for (const c of checks) {
    const uniqueOriginals = new Map(c.originals.map((o) => [o.url, o]));
    for (const [url, original] of uniqueOriginals) {
      const article = reviewedArticles.get(url) || { ...original, checks: [], errors: 0 };
      article.checks.push(c);
      article.errors += Number(c.status === "error");
      reviewedArticles.set(url, article);
    }
    for (const outlet of new Set([...uniqueOriginals.values()].map((o) => o.outlet))) {
      const row = outlets.get(outlet) || {
        total: 0,
        articles: new Set(),
        error: 0,
        context: 0,
        supported: 0,
        unclear: 0,
      };
      row.total++;
      for (const [url, original] of uniqueOriginals) {
        if (original.outlet === outlet) row.articles.add(url);
      }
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
        `<tr><th scope="row">${esc(outlet)}</th><td>${row.articles.size}</td><td>${row.total}</td>${labels.map(([key]) => `<td>${row[key]}</td>`).join("")}</tr>`,
    )
    .join("");
  $("#stats-summary").textContent =
    `פורסמו ${countLabel(checks.length)} מתוך ${numbers.format(reviewedArticles.size)} כתבות.`;
  $("#verdict-stats").innerHTML = tiles;
  $("#outlet-stats").innerHTML = rows
    ? `<div class="table-wrap"><table><thead><tr><th scope="col">כלי תקשורת</th><th scope="col">כתבות שנבדקו</th><th scope="col">בדיקות</th>${columns}</tr></thead><tbody>${rows}</tbody></table></div>`
    : '<p class="empty">טרם פורסמו בדיקות.</p>';

  $("#reviewed-articles").innerHTML = [...reviewedArticles.values()]
    .sort((a, b) => b.errors - a.errors || Date.parse(b.published) - Date.parse(a.published))
    .map((article) => `<li class="article-result">
        <div><p class="paper-label">${esc(article.outlet)} · ${dateTime(article.published)}</p>
          <h3>${external(article.url, article.title)}</h3></div>
        <div>${articleFindings(article)}</div>
      </li>`)
    .join("") || '<li class="empty">טרם פורסמו בדיקות.</li>';
}

function scanSearchText(text) {
  return text.normalize("NFKC").replace(/\p{M}/gu, "").toLocaleLowerCase("he-IL");
}

function filterScan() {
  const query = scanSearchText($("#scan-query").value.trim());
  const outlet = $("#scan-outlet").value;
  const status = $("#scan-reviewed").value;
  scanResults = scanCatalog.filter((article) =>
    (!outlet || article.outlet === outlet) &&
    (!status || (status === "yes") === Boolean(article.review)) &&
    (!query || article.search.includes(query)),
  );
  scanPage = 0;
  renderScanPage();
}

function renderScanPage() {
  const start = scanPage * scanPageSize;
  const page = scanResults.slice(start, start + scanPageSize);
  const total = numbers.format(scanResults.length);
  const pages = Math.ceil(scanResults.length / scanPageSize);
  $("#scan-results-count").innerHTML = scanResults.length
    ? `פרסומים <bdi dir="ltr">${numbers.format(start + 1)}–${numbers.format(start + page.length)}</bdi> מתוך ${total}`
    : "אין פרסומים שמתאימים לחיפוש.";
  $("#scan-pagination").hidden = pages <= 1;
  $("#scan-prev").disabled = scanPage === 0;
  $("#scan-next").disabled = scanPage + 1 >= pages;
  $("#scan-page").textContent = `עמוד ${numbers.format(scanPage + 1)} מתוך ${numbers.format(pages)}`;
  $("#scan-results").innerHTML = page.map((article) => `<li class="article-result">
      <div><p class="paper-label">${esc(article.outlet)} · ${dateTime(article.day)}
        ${article.modifiedOnly ? " · תאריך עדכון באינדקס" : ""}</p>
        <h3>${external(article.url, article.title || "לפרסום המקורי")}</h3></div>
      <div><p class="paper-label">${article.readable ? "חולץ טקסט" : "טקסט לא זמין"}</p>
        ${article.review ? articleFindings(article.review) : '<span class="scan-note">ללא בדיקה שפורסמה</span>'}</div>
    </li>`).join("");
}

async function loadScanCatalog() {
  if (scanCatalog) return;
  const status = $("#scan-load-status");
  if (status.getAttribute("aria-busy") === "true") return;
  $("#scan-retry").hidden = true;
  status.setAttribute("aria-busy", "true");
  status.textContent = "טוען את רשימת הפרסומים…";
  try {
    const response = await fetch("scanned-articles.json");
    if (!response.ok) throw new Error("Scan catalog unavailable");
    const { articles, aliases } = await response.json();
    scanCatalog = articles.map(([url, outlet, title, day, readable, modifiedOnly]) => ({
      url, outlet, title, day, readable, modifiedOnly,
      review: reviewedArticles.get(url) || reviewedArticles.get(aliases[url]),
      search: scanSearchText(`${title} ${url} ${outlet}`),
    }));
    for (const outlet of [...new Set(scanCatalog.map((article) => article.outlet))].sort((a, b) => a.localeCompare(b, "he"))) {
      $("#scan-outlet").add(new Option(outlet, outlet));
    }
    const readable = scanCatalog.filter((article) => article.readable).length;
    status.textContent = `נסרקו ${numbers.format(scanCatalog.length)} פרסומים. חולץ טקסט מ־${numbers.format(readable)} מהם.`;
    $("#scan-content").hidden = false;
    filterScan();
  } catch {
    status.textContent = "רשימת הפרסומים לא נטענה.";
    $("#scan-retry").hidden = false;
  } finally {
    status.removeAttribute("aria-busy");
  }
}

function startScanCatalog() {
  const catalog = $("#scan-catalog");
  catalog.addEventListener("toggle", () => {
    if (catalog.open) loadScanCatalog();
  });
  $("#scan-retry").addEventListener("click", loadScanCatalog);
  $("#scan-query").addEventListener("input", filterScan);
  $("#scan-outlet").addEventListener("change", filterScan);
  $("#scan-reviewed").addEventListener("change", filterScan);
  $("#scan-pagination").addEventListener("click", (event) => {
    if (!["scan-prev", "scan-next"].includes(event.target.id)) return;
    scanPage += event.target.id === "scan-prev" ? -1 : 1;
    renderScanPage();
    const results = $("#scan-results-count");
    results.setAttribute("tabindex", "-1");
    results.focus();
  });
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
  } else if (hash === "stats" || hash === "stats/scanned") {
    page = "stats";
    title = "הבדיקות במספרים";
    if (hash === "stats/scanned") $("#scan-catalog").open = true;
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
  const target = hash === "stats/scanned"
    ? $("#scanned")
    : ["archive", "map-sources"].includes(hash) ? $("#" + hash) : $("#main");
  if (!initial) {
    const focusTarget = hash === "stats/scanned" ? $("#scan-title") : target;
    focusTarget.setAttribute("tabindex", "-1");
    focusTarget.focus({ preventScroll: true });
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
  renderStats();
  startScanCatalog();
  navigate(true);
  $("#app-status").hidden = true;
  document.body.dataset.ready = "true";
  window.addEventListener("hashchange", () => navigate());
}

start().catch(() => {
  $("#app-status").innerHTML =
    'טעינת הבדיקות נכשלה. <a href="">לטעינה מחדש</a>';
});
