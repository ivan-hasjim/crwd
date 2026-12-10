/* Views: Projects > Campaigns > KOL posts */
(function () {
  const CFG = window.CRWD_CONFIG, D = window.CRWD_DATA;
  const S = { all: [], posts: [], meta: null, charts: [], sorts: {}, filters: { key: "", platform: "", tier: "" }, avail: new Set() };
  const $ = (s) => document.querySelector(s);
  const app = $("#app");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const enc = encodeURIComponent;
  const lc = (s) => String(s || "").trim().toLowerCase();

  // ---------- Formatting ----------
  const nf = new Intl.NumberFormat(CFG.locale, { maximumFractionDigits: 0 });
  const cf = new Intl.NumberFormat(CFG.locale, { notation: "compact", maximumFractionDigits: 1 });
  const DASH = "–";
  const fmt = {
    int: (v) => (v == null ? DASH : nf.format(Math.round(v))),
    compact: (v) => (v == null ? DASH : v < 10000 ? nf.format(Math.round(v)) : cf.format(v)),
    money: (v) => (v == null ? DASH : CFG.currencyPrefix + (v < 10000 ? nf.format(Math.round(v)) : cf.format(v))),
    moneyFull: (v) => (v == null ? DASH : CFG.currencyPrefix + nf.format(Math.round(v))),
    pct: (v, d = 2) => (v == null ? DASH : (v * 100).toFixed(d) + "%"),
    date: (d) => (d ? d.toLocaleDateString(CFG.locale, { day: "numeric", month: "short", year: "numeric" }) : DASH),
    range(a, b) {
      if (!a) return "No post dates";
      if (!b || +a === +b) return fmt.date(a);
      return `${fmt.date(a)} – ${fmt.date(b)}`;
    },
  };

  // ---------- Metric catalogue ----------
  const baseLabel = { views: "views", reach: "reach", followers: "followers" }[CFG.erBase] || "views";
  const M = {
    posts: { label: "Posts", show: (a) => fmt.int(a.posts), note: (a) => `${fmt.int(a.kols)} KOLs` },
    views: { label: "Views", show: (a) => fmt.compact(a.views), full: (a) => fmt.int(a.views) },
    reach: { label: "Reach", show: (a) => fmt.compact(a.reach) },
    impressions: { label: "Impressions", show: (a) => fmt.compact(a.impressions) },
    engagement: { label: "Engagements", show: (a) => fmt.compact(a.engagement), tip: "Likes + comments + shares + saves (or the sheet's Engagement column)" },
    er: { label: "Engagement rate", show: (a) => fmt.pct(a.er), tip: `Engagements ÷ ${baseLabel}, from totals`, better: "high" },
    cost: { label: "Spend", show: (a) => fmt.money(a.cost), full: (a) => fmt.moneyFull(a.cost) },
    cpm: { label: "CPM", show: (a) => fmt.money(a.cpm), tip: "Cost per 1,000 views: spend ÷ views × 1,000", better: "low" },
    cpv: { label: "Cost per view", show: (a) => (a.cpv == null ? DASH : CFG.currencyPrefix + a.cpv.toFixed(a.cpv < 10 ? 1 : 0)), tip: "Spend ÷ views", better: "low" },
    clicks: { label: "Link clicks", show: (a) => fmt.compact(a.clicks) },
    ctr: { label: "CTR", show: (a) => fmt.pct(a.ctr), tip: "Link clicks ÷ views", better: "high" },
    conversions: { label: "Conversions", show: (a) => fmt.compact(a.conversions) },
    cpa: { label: "CPA", show: (a) => fmt.money(a.cpa), tip: "Spend ÷ conversions", better: "low" },
  };
  function computeAvail(posts) {
    const has = (f) => posts.some((p) => p[f] != null);
    const A = new Set(["posts"]);
    ["views", "reach", "impressions", "engagement", "cost", "clicks", "conversions"].forEach((f) => has(f) && A.add(f));
    if (A.has("engagement") || has("er")) A.add("er");
    if ((A.has("cost") && (A.has("views") || A.has("impressions"))) || has("cpm")) A.add("cpm");
    if ((A.has("clicks") && A.has("views")) || has("ctr")) A.add("ctr");
    if ((A.has("cost") && A.has("conversions")) || has("cpa")) A.add("cpa");
    ["platform", "tier", "format", "date", "url", "followers", "likes", "comments", "shares", "saves", "handle"].forEach((f) => has(f) && posts.some((p) => p[f]) && A.add(f));
    return A;
  }
  const KPI_ORDER = ["posts", "views", "engagement", "er", "cost", "cpm", "ctr", "conversions", "cpa"];

  function kpiTiles(a, compare, skip = []) {
    return `<section class="kpis">${KPI_ORDER.filter((k) => S.avail.has(k) && !skip.includes(k)).map((k) => {
      const m = M[k];
      let note = m.note ? m.note(a) : m.full ? m.full(a) : "";
      let cls = "";
      if (compare && m.better && a[k] != null && compare[k] != null && compare[k] !== 0) {
        const diff = a[k] / compare[k] - 1;
        const good = m.better === "high" ? diff >= 0 : diff <= 0;
        cls = Math.abs(diff) < 0.005 ? "" : good ? "good" : "bad";
        note = `${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff * 100).toFixed(0)}% ${diff >= 0 ? "above" : "below"} campaign (${m.show(compare)})`;
      }
      return `<div class="kpi"><div class="label">${m.label}${m.tip ? ` <span class="info" title="${esc(m.tip)}">i</span>` : ""}</div>
        <div class="value">${m.show(a)}</div><div class="note ${cls}">${esc(note)}</div></div>`;
    }).join("")}</section>`;
  }

  // ---------- Helpers ----------
  const groupBy = (rows, key) => { const m = new Map(); rows.forEach((r) => { const k = r[key] || "(blank)"; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
  const TIER_ORDER = [...CFG.tiers.map((t) => t.name.toLowerCase()), "nano", "micro", "mid", "mid-tier", "midtier", "macro", "mega", "celebrity", "celeb"];
  const tierRank = (t) => { const i = TIER_ORDER.indexOf(lc(t)); return i < 0 ? 99 : i; };
  const sortTiers = (arr) => arr.sort((a, b) => tierRank(a) - tierRank(b) || a.localeCompare(b));
  const hrefProject = (p) => `#/p/${enc(p)}`;
  const hrefCampaign = (p, c) => `#/p/${enc(p)}/c/${enc(c)}`;
  const hrefPost = (p, c, id) => `#/p/${enc(p)}/c/${enc(c)}/post/${id}`;
  const initials = (s) => String(s || "?").replace(/^@/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

  function crumbs(items) {
    $("#crumbs").innerHTML = items.map((it, i) =>
      i === items.length - 1 ? `<span class="here">${esc(it.label)}</span>` : `<a href="${it.href}">${esc(it.label)}</a><span class="sep">/</span>`
    ).join("");
  }
  function notFound(what) {
    app.innerHTML = `<div class="empty">That ${what} isn't in the sheet any more. <a href="#/">Back to all projects</a></div>`;
  }

  // ---------- Charts ----------
  const cssVar = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function chartDefaults() {
    Chart.defaults.font.family = cssVar("--font") || "system-ui";
    Chart.defaults.font.size = 12;
    Chart.defaults.color = cssVar("--ink-2");
    Chart.defaults.borderColor = cssVar("--grid");
    Chart.defaults.animation.duration = 300;
  }
  function chartCard(id, title, sub) {
    return `<div class="chart-card"><h4>${esc(title)}</h4><div class="sub">${esc(sub || "")}</div><div class="chart-box"><canvas id="${id}" role="img" aria-label="${esc(title)}"></canvas></div></div>`;
  }
  const tooltipStyle = () => ({
    backgroundColor: cssVar("--surface"), titleColor: cssVar("--ink"), bodyColor: cssVar("--ink"),
    borderColor: cssVar("--line"), borderWidth: 1, padding: 10, displayColors: false, cornerRadius: 8,
  });
  function bar(id, labels, values, format, { horizontal = false } = {}) {
    const el = document.getElementById(id);
    if (!el) return;
    const valueAxis = { beginAtZero: true, grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { callback: (v) => format(v), maxTicksLimit: 5 } };
    const catAxis = { grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { autoSkip: false, callback(v) { const l = this.getLabelForValue(v); return l.length > 18 ? l.slice(0, 17) + "…" : l; } } };
    S.charts.push(new Chart(el, {
      type: "bar",
      data: { labels, datasets: [{ data: values, backgroundColor: cssVar("--accent"), borderRadius: 4, borderSkipped: "start", maxBarThickness: 28 }] },
      options: {
        indexAxis: horizontal ? "y" : "x", maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { ...tooltipStyle(), callbacks: { label: (c) => format(c.raw) } } },
        scales: horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
      },
    }));
  }
  function line(id, points, format) {
    const el = document.getElementById(id);
    if (!el) return;
    S.charts.push(new Chart(el, {
      type: "line",
      data: { labels: points.map((p) => fmt.date(p.x)), datasets: [{ data: points.map((p) => p.y), borderColor: cssVar("--accent"), backgroundColor: cssVar("--accent"), borderWidth: 2, pointRadius: points.length > 30 ? 0 : 3, pointHoverRadius: 5, tension: 0, stepped: false, fill: false }] },
      options: {
        maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { ...tooltipStyle(), callbacks: { label: (c) => format(c.raw) } } },
        scales: { x: { grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { beginAtZero: true, grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { callback: (v) => format(v), maxTicksLimit: 5 } } },
      },
    }));
  }
  function destroyCharts() { S.charts.forEach((c) => c.destroy()); S.charts = []; }

  // Bars by a dimension for one metric
  function byDim(rows, dim, metric, order) {
    const g = groupBy(rows.filter((r) => r[dim]), dim);
    let keys = [...g.keys()];
    keys = order ? order(keys) : keys.sort((a, b) => (D.aggregate(g.get(b))[metric] ?? 0) - (D.aggregate(g.get(a))[metric] ?? 0));
    const vals = keys.map((k) => D.aggregate(g.get(k))[metric]);
    const keep = keys.map((k, i) => (vals[i] != null ? i : -1)).filter((i) => i >= 0);
    return { labels: keep.map((i) => keys[i]), values: keep.map((i) => vals[i]) };
  }

  // ---------- Sortable table ----------
  function table(id, cols, rows, { rowHref, footer, defaultSort } = {}) {
    const st = S.sorts[id] || (S.sorts[id] = defaultSort || { key: cols.find((c) => c.num)?.key, dir: -1 });
    const col = cols.find((c) => c.key === st.key);
    const sorted = [...rows];
    if (col) sorted.sort((a, b) => {
      const x = col.sort ? col.sort(a) : a[col.key], y = col.sort ? col.sort(b) : b[col.key];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x > y ? 1 : x < y ? -1 : 0) * st.dir;
    });
    const head = cols.map((c) => `<th class="${c.num ? "num" : ""}" aria-sort="${c.key === st.key ? (st.dir > 0 ? "ascending" : "descending") : "none"}">${c.nosort ? esc(c.label) : `<button data-sort="${c.key}" data-table="${id}">${esc(c.label)}${c.key === st.key ? `<span class="arrow">${st.dir > 0 ? "▲" : "▼"}</span>` : ""}</button>`}</th>`).join("");
    const body = sorted.map((r) => `<tr${rowHref ? ` class="clickable" data-href="${rowHref(r)}" tabindex="0"` : ""}>${cols.map((c) => `<td class="${c.num ? "num" : ""}">${c.render(r)}</td>`).join("")}</tr>`).join("");
    const foot = footer ? `<tfoot><tr>${cols.map((c, i) => `<td class="${c.num ? "num" : ""}">${i === 0 ? "Total" : c.foot ? c.foot(footer) : ""}</td>`).join("")}</tr></tfoot>` : "";
    return `<div class="table-wrap" id="tbl-${id}"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;
  }
  document.addEventListener("click", (e) => {
    const s = e.target.closest("button[data-sort]");
    if (s) {
      const st = S.sorts[s.dataset.table];
      if (st.key === s.dataset.sort) st.dir *= -1; else { st.key = s.dataset.sort; st.dir = -1; }
      render();
      return;
    }
    if (e.target.closest("a")) return;
    const tr = e.target.closest("tr[data-href]");
    if (tr) location.hash = tr.dataset.href;
  });
  document.addEventListener("keydown", (e) => {
    const tr = e.target.closest && e.target.closest("tr[data-href]");
    if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); location.hash = tr.dataset.href; }
  });

  // Columns for aggregated rows (projects/campaigns)
  function aggCols(first) {
    const cols = [first,
      { key: "start", label: "Dates", sort: (r) => r.a.start, render: (r) => `<span class="muted">${fmt.range(r.a.start, r.a.end)}</span>`, show: "date" },
      { key: "posts", label: "Posts", num: true, sort: (r) => r.a.posts, render: (r) => fmt.int(r.a.posts), foot: (a) => fmt.int(a.posts) },
      { key: "views", label: "Views", num: true, sort: (r) => r.a.views, render: (r) => fmt.int(r.a.views), foot: (a) => fmt.int(a.views), show: "views" },
      { key: "engagement", label: "Engagements", num: true, sort: (r) => r.a.engagement, render: (r) => fmt.int(r.a.engagement), foot: (a) => fmt.int(a.engagement), show: "engagement" },
      { key: "er", label: "ER", num: true, sort: (r) => r.a.er, render: (r) => fmt.pct(r.a.er), foot: (a) => fmt.pct(a.er), show: "er" },
      { key: "cost", label: "Spend", num: true, sort: (r) => r.a.cost, render: (r) => fmt.moneyFull(r.a.cost), foot: (a) => fmt.moneyFull(a.cost), show: "cost" },
      { key: "cpm", label: "CPM", num: true, sort: (r) => r.a.cpm, render: (r) => fmt.moneyFull(r.a.cpm), foot: (a) => fmt.moneyFull(a.cpm), show: "cpm" },
      { key: "ctr", label: "CTR", num: true, sort: (r) => r.a.ctr, render: (r) => fmt.pct(r.a.ctr), foot: (a) => fmt.pct(a.ctr), show: "ctr" },
      { key: "cpa", label: "CPA", num: true, sort: (r) => r.a.cpa, render: (r) => fmt.moneyFull(r.a.cpa), foot: (a) => fmt.moneyFull(a.cpa), show: "cpa" },
    ];
    return cols.filter((c) => !c.show || S.avail.has(c.show));
  }

  // ---------- Views ----------
  function viewHome() {
    crumbs([{ label: "All projects" }]);
    const rows = S.posts;
    if (!rows.length) { app.innerHTML = `<div class="empty">No posts to show yet.</div>`; return; }
    const a = D.aggregate(rows);
    const projects = [...groupBy(rows, "project")].map(([name, r]) => ({ name, rows: r, a: D.aggregate(r), clients: [...new Set(r.map((x) => x.client))], campaigns: new Set(r.map((x) => x.campaign)).size }))
      .sort((x, y) => (y.a.end || 0) - (x.a.end || 0) || x.name.localeCompare(y.name));
    const client = clientFilter();
    const statCell = (label, v) => `<div><span>${label}</span><b>${v}</b></div>`;
    app.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${esc(client || "Overview")}</div><h1>All projects</h1>
        <div class="sub">${projects.length} project${projects.length === 1 ? "" : "s"} · ${fmt.range(a.start, a.end)}</div></div></div>
      ${kpiTiles(a)}
      <div class="section-title">Projects</div>
      <div class="cards">${projects.map((p) => `
        <a class="card" href="${hrefProject(p.name)}">
          <h3>${esc(p.name)}</h3>
          <div class="meta">${p.clients.filter((c) => c !== p.name).map(esc).join(", ") || "&nbsp;"}${p.clients.some((c) => c !== p.name) ? " · " : ""}${p.campaigns} campaign${p.campaigns === 1 ? "" : "s"} · ${fmt.range(p.a.start, p.a.end)}</div>
          <div class="stats">
            ${statCell("Views", fmt.compact(p.a.views))}
            ${S.avail.has("er") ? statCell("ER", fmt.pct(p.a.er)) : statCell("Posts", fmt.int(p.a.posts))}
            ${S.avail.has("cpm") ? statCell("CPM", fmt.money(p.a.cpm)) : S.avail.has("cost") ? statCell("Spend", fmt.money(p.a.cost)) : statCell("KOLs", fmt.int(p.a.kols))}
          </div>
        </a>`).join("")}</div>
      ${S.avail.has("date") && S.avail.has("views") ? `<div class="section-title">Trend</div><div class="charts">${chartCard("c-month", "Views by posting month", "All projects, by the month each post went live")}</div>` : ""}
    `;
    if (S.avail.has("date") && S.avail.has("views")) {
      const g = new Map();
      rows.filter((r) => r.date && r.views != null).forEach((r) => { const k = `${r.date.getFullYear()}-${String(r.date.getMonth() + 1).padStart(2, "0")}`; g.set(k, (g.get(k) || 0) + r.views); });
      const keys = [...g.keys()].sort();
      bar("c-month", keys.map((k) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString(CFG.locale, { month: "short", year: "numeric" })), keys.map((k) => g.get(k)), fmt.compact);
    }
  }

  function viewProject(project) {
    const rows = S.posts.filter((r) => r.project === project);
    if (!rows.length) return notFound("project");
    crumbs([{ label: "All projects", href: "#/" }, { label: project }]);
    const a = D.aggregate(rows);
    const camps = [...groupBy(rows, "campaign")].map(([name, r]) => ({ name, rows: r, a: D.aggregate(r) }));
    const clients = [...new Set(rows.map((r) => r.client))].filter((c) => c !== project);
    const cols = aggCols({ key: "name", label: "Campaign", sort: (r) => r.name.toLowerCase(), render: (r) => `<span class="primary">${esc(r.name)}</span>` });
    app.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Project${clients.length ? " · " + esc(clients.join(", ")) : ""}</div><h1>${esc(project)}</h1>
        <div class="sub">${camps.length} campaign${camps.length === 1 ? "" : "s"} · ${fmt.range(a.start, a.end)}</div></div></div>
      ${kpiTiles(a)}
      <div class="section-title">Campaigns</div>
      ${table("camps", cols, camps, { rowHref: (r) => hrefCampaign(project, r.name), footer: a, defaultSort: { key: "start", dir: 1 } })}
      ${camps.length > 1 ? `<div class="section-title">Comparison</div><div class="charts">
        ${S.avail.has("views") ? chartCard("c-cviews", "Views by campaign", "Total views") : ""}
        ${S.avail.has("cpm") ? chartCard("c-ccpm", "CPM by campaign", "Spend ÷ views × 1,000 · lower is cheaper") : S.avail.has("er") ? chartCard("c-cer", "Engagement rate by campaign", `Engagements ÷ ${baseLabel}`) : ""}
      </div>` : ""}
    `;
    if (camps.length > 1) {
      const v = byDim(rows, "campaign", "views");
      bar("c-cviews", v.labels, v.values, fmt.compact, { horizontal: true });
      if (S.avail.has("cpm")) { const c = byDim(rows, "campaign", "cpm"); bar("c-ccpm", c.labels, c.values, fmt.money, { horizontal: true }); }
      else if (S.avail.has("er")) { const c = byDim(rows, "campaign", "er"); bar("c-cer", c.labels, c.values, (x) => fmt.pct(x, 1), { horizontal: true }); }
    }
  }

  function postCols(project, campaign) {
    const cols = [
      { key: "kol", label: "KOL", sort: (r) => lc(r.kol), render: (r) => `<div class="primary">${esc(r.kol || r.handle || "Unnamed")}</div>${r.handle && r.handle !== r.kol ? `<div class="muted">${esc(r.handle)}</div>` : ""}` },
      { key: "platform", label: "Platform", render: (r) => esc(r.platform) + (r.format ? `<div class="muted">${esc(r.format)}</div>` : ""), show: "platform" },
      { key: "tier", label: "Tier", sort: (r) => tierRank(r.tier), render: (r) => (r.tier ? `<span class="tag">${esc(r.tier)}</span>` : ""), show: "tier" },
      { key: "date", label: "Posted", render: (r) => `<span class="muted">${fmt.date(r.date)}</span>`, show: "date" },
      { key: "followers", label: "Followers", num: true, render: (r) => fmt.compact(r.followers), show: "followers" },
      { key: "views", label: "Views", num: true, render: (r) => fmt.int(r.views), foot: (a) => fmt.int(a.views), show: "views" },
      { key: "likes", label: "Likes", num: true, render: (r) => fmt.int(r.likes), foot: (a) => fmt.int(a.likes), show: "likes" },
      { key: "comments", label: "Comments", num: true, render: (r) => fmt.int(r.comments), foot: (a) => fmt.int(a.comments), show: "comments" },
      { key: "shares", label: "Shares", num: true, render: (r) => fmt.int(r.shares), foot: (a) => fmt.int(a.shares), show: "shares" },
      { key: "saves", label: "Saves", num: true, render: (r) => fmt.int(r.saves), foot: (a) => fmt.int(a.saves), show: "saves" },
      { key: "er", label: "ER", num: true, sort: (r) => r.a.er, render: (r) => fmt.pct(r.a.er), foot: (a) => fmt.pct(a.er), show: "er" },
      { key: "cost", label: "Cost", num: true, render: (r) => fmt.moneyFull(r.cost), foot: (a) => fmt.moneyFull(a.cost), show: "cost" },
      { key: "cpm", label: "CPM", num: true, sort: (r) => r.a.cpm, render: (r) => fmt.moneyFull(r.a.cpm), foot: (a) => fmt.moneyFull(a.cpm), show: "cpm" },
      { key: "ctr", label: "CTR", num: true, sort: (r) => r.a.ctr, render: (r) => fmt.pct(r.a.ctr), foot: (a) => fmt.pct(a.ctr), show: "ctr" },
      { key: "conversions", label: "Conv.", num: true, render: (r) => fmt.int(r.conversions), foot: (a) => fmt.int(a.conversions), show: "conversions" },
      { key: "cpa", label: "CPA", num: true, sort: (r) => r.a.cpa, render: (r) => fmt.moneyFull(r.a.cpa), foot: (a) => fmt.moneyFull(a.cpa), show: "cpa" },
      { key: "url", label: "Link", nosort: true, render: (r) => (r.url ? `<a class="extlink" href="${esc(r.url)}" target="_blank" rel="noopener">View ↗</a>` : ""), show: "url" },
    ];
    return cols.filter((c) => !c.show || S.avail.has(c.show));
  }

  function viewCampaign(project, campaign) {
    const base = S.posts.filter((r) => r.project === project && r.campaign === campaign);
    if (!base.length) return notFound("campaign");
    const fkey = project + "|" + campaign;
    if (S.filters.key !== fkey) S.filters = { key: fkey, platform: "", tier: "" };
    const F = S.filters;
    const rows = base.filter((r) => (!F.platform || r.platform === F.platform) && (!F.tier || r.tier === F.tier));
    crumbs([{ label: "All projects", href: "#/" }, { label: project, href: hrefProject(project) }, { label: campaign }]);
    const a = D.aggregate(rows);
    const platforms = [...new Set(base.map((r) => r.platform).filter(Boolean))].sort();
    const tiers = sortTiers([...new Set(base.map((r) => r.tier).filter(Boolean))]);
    const withAgg = rows.map((r) => ({ ...r, a: D.aggregate([r]) }));
    const opt = (vals, cur, all) => `<option value="">${all}</option>` + vals.map((v) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
    const showTime = S.avail.has("date") && S.avail.has("views") && rows.some((r) => r.date);
    const filtered = F.platform || F.tier ? ` · filtered to ${[F.platform, F.tier].filter(Boolean).map(esc).join(", ")}` : "";
    app.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Campaign · ${esc(project)}</div><h1>${esc(campaign)}</h1>
        <div class="sub">${fmt.int(a.posts)} posts by ${fmt.int(a.kols)} KOLs · ${fmt.range(a.start, a.end)}${filtered}</div></div></div>
      ${platforms.length > 1 || tiers.length > 1 ? `<div class="filters">
        ${platforms.length > 1 ? `<label>Platform <select id="fPlatform">${opt(platforms, F.platform, "All platforms")}</select></label>` : ""}
        ${tiers.length > 1 ? `<label>Tier <select id="fTier">${opt(tiers, F.tier, "All tiers")}</select></label>` : ""}
        ${F.platform || F.tier ? `<button class="btn btn-ghost" id="fClear" type="button">Clear filters</button>` : ""}
      </div>` : ""}
      ${kpiTiles(a)}
      <div class="charts">
        ${showTime ? chartCard("c-time", "Cumulative views", "Running total by post date") : ""}
        ${platforms.length > 1 && S.avail.has("views") ? chartCard("c-plat", "Views by platform", "Total views") : ""}
        ${tiers.length > 1 && S.avail.has("cpm") ? chartCard("c-tcpm", "CPM by tier", "Spend ÷ views × 1,000 · lower is cheaper") : ""}
        ${tiers.length > 1 && S.avail.has("er") ? chartCard("c-ter", "Engagement rate by tier", `Engagements ÷ ${baseLabel}`) : ""}
      </div>
      <div class="section-title"><span>KOL posts</span><button class="btn" id="dlCsv" type="button">Download CSV</button></div>
      ${rows.length ? table("posts", postCols(project, campaign), withAgg, { rowHref: (r) => hrefPost(project, campaign, r.id), footer: a, defaultSort: { key: "views", dir: -1 } }) : `<div class="empty">No posts match these filters.</div>`}
    `;
    const bind = (id, key) => { const el = document.getElementById(id); if (el) el.onchange = () => { F[key] = el.value; render(); }; };
    bind("fPlatform", "platform"); bind("fTier", "tier");
    const clr = document.getElementById("fClear"); if (clr) clr.onclick = () => { F.platform = ""; F.tier = ""; render(); };
    document.getElementById("dlCsv").onclick = () => downloadCsv(`${project} - ${campaign}`, rows);

    if (showTime) {
      const byDay = new Map();
      rows.filter((r) => r.date && r.views != null).forEach((r) => { const k = +r.date; byDay.set(k, (byDay.get(k) || 0) + r.views); });
      let run = 0;
      const pts = [...byDay.keys()].sort((x, y) => x - y).map((k) => ({ x: new Date(k), y: (run += byDay.get(k)) }));
      line("c-time", pts, fmt.compact);
    }
    if (platforms.length > 1) { const v = byDim(rows, "platform", "views"); bar("c-plat", v.labels, v.values, fmt.compact); }
    if (tiers.length > 1) {
      if (S.avail.has("cpm")) { const c = byDim(rows, "tier", "cpm", sortTiers); bar("c-tcpm", c.labels, c.values, fmt.money); }
      if (S.avail.has("er")) { const c = byDim(rows, "tier", "er", sortTiers); bar("c-ter", c.labels, c.values, (x) => fmt.pct(x, 1)); }
    }
  }

  function viewPost(project, campaign, id) {
    const p = S.posts.find((r) => r.id === id && r.project === project && r.campaign === campaign);
    if (!p) return notFound("post");
    crumbs([{ label: "All projects", href: "#/" }, { label: project, href: hrefProject(project) }, { label: campaign, href: hrefCampaign(project, campaign) }, { label: p.kol || p.handle || "Post" }]);
    const a = D.aggregate([p]);
    const camp = D.aggregate(S.posts.filter((r) => r.project === project && r.campaign === campaign));
    const meta = [p.platform, p.format, p.tier && `${p.tier} tier`, p.followers != null && `${fmt.compact(p.followers)} followers`, p.date && `Posted ${fmt.date(p.date)}`, p.status].filter(Boolean).map(esc).join(" · ");
    const detail = [["Likes", p.likes], ["Comments", p.comments], ["Shares", p.shares], ["Saves", p.saves], ["Reach", p.reach], ["Impressions", p.impressions], ["Link clicks", p.clicks]].filter(([, v]) => v != null);
    app.innerHTML = `
      <div class="page-head">
        <div class="post-head"><div class="avatar" aria-hidden="true">${esc(initials(p.kol || p.handle))}</div>
          <div><div class="eyebrow">KOL post · ${esc(campaign)}</div><h1>${esc(p.kol || p.handle)}</h1>
          <div class="sub">${p.handle && p.handle !== p.kol ? esc(p.handle) + " · " : ""}${meta}</div></div></div>
        <div class="post-actions">${p.url ? `<a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener">Open post ↗</a>` : ""}<a class="btn" href="${hrefCampaign(project, campaign)}">Back to campaign</a></div>
      </div>
      ${kpiTiles(a, camp, ["posts"])}
      ${detail.length ? `<div class="section-title">Breakdown</div><section class="kpis">${detail.map(([l, v]) => `<div class="kpi"><div class="label">${l}</div><div class="value">${fmt.compact(v)}</div><div class="note">${fmt.int(v)}</div></div>`).join("")}</section>` : ""}
    `;
  }

  // ---------- CSV export ----------
  function downloadCsv(name, rows) {
    const cols = [["Client", (r) => r.client], ["Project", (r) => r.project], ["Campaign", (r) => r.campaign], ["KOL", (r) => r.kol], ["Handle", (r) => r.handle], ["Platform", (r) => r.platform], ["Tier", (r) => r.tier], ["Format", (r) => r.format],
      ["Post date", (r) => (r.date ? r.date.toISOString().slice(0, 10) : "")], ["Link", (r) => r.url], ["Followers", (r) => r.followers], ["Views", (r) => r.views], ["Likes", (r) => r.likes], ["Comments", (r) => r.comments], ["Shares", (r) => r.shares], ["Saves", (r) => r.saves],
      ["Engagements", (r) => r.engagement], ["ER", (r) => D.aggregate([r]).er], ["Cost", (r) => r.cost], ["CPM", (r) => D.aggregate([r]).cpm], ["Clicks", (r) => r.clicks], ["CTR", (r) => D.aggregate([r]).ctr], ["Conversions", (r) => r.conversions], ["CPA", (r) => D.aggregate([r]).cpa]];
    const q = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const csv = [cols.map((c) => c[0]).join(","), ...rows.map((r) => cols.map((c) => q(c[1](r))).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = name.replace(/[^\w\- ]+/g, "").trim() + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- Boot ----------
  function clientFilter() { return new URLSearchParams(location.search).get("client") || ""; }
  function render() {
    destroyCharts();
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
    if (parts[0] === "p" && parts[2] === "c" && parts[4] === "post") viewPost(parts[1], parts[3], +parts[5]);
    else if (parts[0] === "p" && parts[2] === "c") viewCampaign(parts[1], parts[3]);
    else if (parts[0] === "p") viewProject(parts[1]);
    else viewHome();
  }
  let lastHash = location.hash;
  window.addEventListener("hashchange", () => { render(); if (location.hash !== lastHash) window.scrollTo(0, 0); lastHash = location.hash; });

  async function boot() {
    document.title = `${CFG.siteTitle} · ${CFG.agencyName}`;
    $("#brandMark").textContent = CFG.agencyName;
    $("#brandTitle").textContent = CFG.siteTitle;
    chartDefaults();
    app.innerHTML = `<div class="loading">Loading campaign data…</div>`;
    try {
      const res = await D.load();
      S.meta = res;
      S.all = res.posts;
      const client = clientFilter();
      S.posts = client ? S.all.filter((r) => lc(r.client) === lc(client) || lc(r.project) === lc(client)) : S.all;
      S.avail = computeAvail(S.posts);
      const pill = $("#clientPill");
      pill.hidden = !client; pill.textContent = client;
      $("#updated").textContent = `Updated ${res.loadedAt.toLocaleTimeString(CFG.locale, { hour: "2-digit", minute: "2-digit" })}`;
      const banner = $("#banner");
      if (res.source === "demo") {
        banner.hidden = false;
        banner.innerHTML = `<strong>Showing sample data, not your Google Sheet.</strong>${res.error ? esc(res.error) : "Remove ?demo=1 from the address to load the live sheet."}`;
      } else banner.hidden = true;
      $("#footNote").textContent = `${res.source === "demo" ? "Sample data" : "Live from Google Sheets"} · ${S.all.length} posts · Ratios are calculated from totals (e.g. campaign CPM = total spend ÷ total views × 1,000). ER = engagements ÷ ${baseLabel}.`;
      if (client && !S.posts.length) { app.innerHTML = `<div class="empty">No projects found for “${esc(client)}”.</div>`; $("#crumbs").innerHTML = ""; return; }
      render();
    } catch (e) {
      app.innerHTML = `<div class="error-box"><strong>Couldn't load the data.</strong><p>${esc(e.message || e)}</p></div>`;
    }
  }
  $("#refreshBtn").onclick = boot;
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { chartDefaults(); render(); });
  boot();
})();
