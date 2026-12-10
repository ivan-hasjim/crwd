/* Views: Projects > Campaigns > KOL posts */
(function () {
  const CFG = window.CRWD_CONFIG, D = window.CRWD_DATA;
  const S = { all: [], posts: [], meta: null, charts: [], sorts: {}, filters: { key: "", platform: "", tier: "" }, avail: new Set() };
  const $ = (s) => document.querySelector(s);
  const app = $("#app");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const enc = encodeURIComponent;
  const lc = (s) => String(s || "").trim().toLowerCase();
  const uniq = (arr) => [...new Set(arr)];

  // ---------- Formatting ----------
  const nf = new Intl.NumberFormat(CFG.locale, { maximumFractionDigits: 0 });
  const cf = new Intl.NumberFormat(CFG.locale, { notation: "compact", maximumFractionDigits: 1 });
  const DASH = "–";
  const fmt = {
    int: (v) => (v == null ? DASH : nf.format(Math.round(v))),
    compact: (v) => (v == null ? DASH : Math.abs(v) < 10000 ? nf.format(Math.round(v)) : cf.format(v)),
    money: (v) => (v == null ? DASH : CFG.currencyPrefix + (Math.abs(v) < 10000 ? nf.format(Math.round(v)) : cf.format(v))),
    moneyFull: (v) => (v == null ? DASH : CFG.currencyPrefix + nf.format(Math.round(v))),
    moneySmall: (v) => (v == null ? DASH : CFG.currencyPrefix + (v < 10 ? v.toFixed(1) : nf.format(Math.round(v)))),
    pct: (v, d = 2) => (v == null ? DASH : (v * 100).toFixed(d) + "%"),
    x: (v) => (v == null ? DASH : v.toFixed(2) + "×"),
    date: (d) => (d ? d.toLocaleDateString(CFG.locale, { day: "numeric", month: "short", year: "numeric" }) : DASH),
    range(a, b) {
      if (!a) return "";
      if (!b || +a === +b) return fmt.date(a);
      return `${fmt.date(a)} – ${fmt.date(b)}`;
    },
  };

  // ---------- Metric catalogue ----------
  const baseLabel = { views: "views", reach: "reach", followers: "followers" }[CFG.erBase] || "views";
  let salesLabel = "Sales";
  let costKey = "cpm"; // or "cpv"
  const M = {
    posts: { label: "Posts", show: (a) => fmt.int(a.posts), note: (a) => `${fmt.int(a.kols)} KOL${a.kols === 1 ? "" : "s"}` },
    views: { label: "Views", show: (a) => fmt.compact(a.views), full: (a) => fmt.int(a.views) },
    engagement: { label: "Engagements", show: (a) => fmt.compact(a.engagement), full: (a) => fmt.int(a.engagement) },
    er: { label: "Engagement rate", show: (a) => fmt.pct(a.er), tip: `Engagements ÷ ${baseLabel}, from totals`, better: "high" },
    cost: { label: "Spend", show: (a) => fmt.money(a.cost), full: (a) => fmt.moneyFull(a.cost) },
    gmv: { label: "GMV", show: (a) => fmt.money(a.gmv), full: (a) => fmt.moneyFull(a.gmv), tip: "Gross merchandise value: sales value generated" },
    roas: { label: "ROAS", show: (a) => fmt.x(a.roas), tip: "Return on ad spend: GMV ÷ spend. Above 1.00× means sales exceeded spend.", better: "high",
      note: (a) => (a.roas == null ? "" : `Rp ${a.roas.toFixed(2)} back per Rp 1 spent`) },
    conversions: { label: "Sales", show: (a) => fmt.compact(a.conversions), full: (a) => fmt.int(a.conversions) },
    cpa: { label: "Cost per sale", show: (a) => fmt.money(a.cpa), full: (a) => fmt.moneyFull(a.cpa), tip: "CPA: spend ÷ sales", better: "low" },
    aov: { label: "Avg order value", show: (a) => fmt.money(a.aov), full: (a) => fmt.moneyFull(a.aov), tip: "GMV ÷ sales" },
    cpm: { label: "CPM", show: (a) => fmt.money(a.cpm), full: (a) => fmt.moneyFull(a.cpm), tip: "Cost per 1,000 views: spend ÷ views × 1,000", better: "low" },
    cpv: { label: "Cost per view", show: (a) => fmt.moneySmall(a.cpv), tip: "CPV: spend ÷ views", better: "low" },
    ctr: { label: "CTR", show: (a) => fmt.pct(a.ctr), tip: "Click-through rate: link clicks ÷ views", better: "high" },
  };
  const has = (k) => S.avail.has(k);

  function computeAvail(posts, fieldsFound) {
    const any = (f) => posts.some((p) => p[f] != null && p[f] !== "");
    const A = new Set(["posts"]);
    ["views", "reach", "impressions", "cost", "conversions", "gmv", "likes", "comments", "shares", "saves", "savesShares", "followers",
      "platform", "tier", "format", "hook", "date", "asOf", "url", "handle", "clicks"].forEach((f) => any(f) && A.add(f));
    if (any("engagement") || any("er") || any("likes")) { A.add("engagement"); A.add("er"); }
    if (any("roas") || (A.has("gmv") && A.has("cost"))) { A.add("roas"); A.add("gmv"); }
    if ((A.has("cost") && A.has("views")) || any("cpm") || any("cpv")) { A.add("cpm"); A.add("cpv"); }
    if (any("clicks") || any("ctr")) A.add("ctr");
    if ((A.has("cost") && A.has("conversions")) || any("cpa")) A.add("cpa");
    if (A.has("gmv") && A.has("conversions")) A.add("aov");
    costKey = CFG.costMetric === "cpv" || CFG.costMetric === "cpm" ? CFG.costMetric : fieldsFound.includes("cpv") ? "cpv" : "cpm";
    A.delete(costKey === "cpv" ? "cpm" : "cpv");
    return A;
  }

  // KPI groups: commerce first when the sheet has sales data
  function kpiGroups() {
    const commerce = ["cost", "gmv", "roas", "conversions", "cpa", "aov"].filter(has);
    const reach = ["posts", "views", costKey, "engagement", "er", "ctr"].filter(has);
    if (commerce.filter((k) => k !== "cost").length === 0) return [{ title: "", keys: ["posts", "views", "engagement", "er", "cost", costKey, "ctr"].filter(has) }];
    return [{ title: "Sales & return", keys: commerce }, { title: "Reach & engagement", keys: reach }];
  }

  function tile(k, a, compare) {
    const m = M[k];
    let note = m.note ? m.note(a) : m.full ? m.full(a) : "";
    if (note === m.show(a)) note = "";
    let cls = "";
    if (compare && m.better && a[k] != null && compare[k] != null && compare[k] !== 0) {
      const diff = a[k] / compare[k] - 1;
      const good = m.better === "high" ? diff >= 0 : diff <= 0;
      cls = Math.abs(diff) < 0.005 ? "" : good ? "good" : "bad";
      note = Math.abs(diff) < 0.005 ? `Same as campaign (${m.show(compare)})` : `${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff * 100).toFixed(0)}% ${diff >= 0 ? "above" : "below"} campaign (${m.show(compare)})`;
    }
    const hero = k === "roas" ? " kpi-hero" : "";
    const warn = k === "roas" && a.roas != null && a.roas < 1 ? `<div class="flag">▼ Below break-even (1.00×)</div>` : "";
    return `<div class="kpi${hero}"><div class="label">${esc(m.label)}${m.tip ? ` <span class="info" title="${esc(m.tip)}">i</span>` : ""}</div>
      <div class="value">${m.show(a)}</div>${warn}<div class="note ${cls}">${esc(note)}</div></div>`;
  }
  function kpiBlock(a, compare, skip = []) {
    return kpiGroups().map((g) => {
      const keys = g.keys.filter((k) => !skip.includes(k));
      if (!keys.length) return "";
      return `${g.title ? `<div class="group-title">${g.title}</div>` : ""}<section class="kpis">${keys.map((k) => tile(k, a, compare)).join("")}</section>`;
    }).join("");
  }

  // ---------- Helpers ----------
  const groupBy = (rows, key) => { const m = new Map(); rows.forEach((r) => { const k = r[key] || "(blank)"; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
  const TIER_ORDER = [...CFG.tiers.map((t) => t.name.toLowerCase()), "nano", "micro", "mid", "mid-tier", "midtier", "macro", "mega", "celebrity", "celeb"];
  const tierRank = (t) => { const i = TIER_ORDER.indexOf(lc(t)); return i < 0 ? 99 : i; };
  const sortTiers = (arr) => arr.sort((a, b) => tierRank(a) - tierRank(b) || a.localeCompare(b));
  const projectsList = () => uniq(S.posts.map((r) => r.project));
  const campaignsOf = (p) => uniq(S.posts.filter((r) => r.project === p).map((r) => r.campaign));
  const singleProject = () => projectsList().length === 1;
  const hrefProject = (p) => (singleProject() ? "#/" : `#/p/${enc(p)}`);
  const hrefCampaign = (p, c) => (singleProject() && campaignsOf(p).length === 1 ? "#/" : `#/p/${enc(p)}/c/${enc(c)}`);
  const hrefPost = (p, c, id) => `#/p/${enc(p)}/c/${enc(c)}/post/${id}`;
  const initials = (s) => String(s || "?").replace(/^@/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
  const kolName = (r) => r.kol || r.handle || "Unnamed";

  function crumbs(items) {
    $("#crumbs").innerHTML = items.length < 2 ? "" : items.map((it, i) =>
      i === items.length - 1 ? `<span class="here">${esc(it.label)}</span>` : `<a href="${it.href}">${esc(it.label)}</a><span class="sep">/</span>`
    ).join("");
  }
  // Breadcrumb trail that skips levels with only one choice
  function trail(project, campaign, last) {
    const t = [];
    if (!singleProject()) t.push({ label: "All projects", href: "#/" });
    if (project && (!singleProject() || campaignsOf(project).length > 1)) t.push({ label: project, href: hrefProject(project) });
    if (campaign && campaign !== project) t.push({ label: campaign, href: hrefCampaign(project, campaign) });
    else if (campaign && last && !t.length) t.push({ label: campaign, href: hrefCampaign(project, campaign) });
    if (last) t.push({ label: last });
    return t;
  }
  function notFound(what) {
    app.innerHTML = `<div class="empty">That ${what} isn't in the sheet any more. <a href="#/">Back to the start</a></div>`;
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
  function chartCard(id, title, sub, rows = 0) {
    const h = rows ? Math.round(Math.max(150, rows * 38 + 50)) : 220;
    return `<div class="chart-card"><h4>${esc(title)}</h4><div class="sub">${esc(sub || "")}</div><div class="chart-box" style="height:${h}px"><canvas id="${id}" role="img" aria-label="${esc(title)}"></canvas></div></div>`;
  }
  const tooltipStyle = () => ({
    backgroundColor: cssVar("--surface"), titleColor: cssVar("--ink"), bodyColor: cssVar("--ink"),
    borderColor: cssVar("--line"), borderWidth: 1, padding: 10, cornerRadius: 8, boxPadding: 4,
  });
  // Dashed reference line (e.g. ROAS break-even at 1.00x)
  const refLinePlugin = (value, label, horizontal) => ({
    id: "refline",
    afterDatasetsDraw(chart) {
      const sc = horizontal ? chart.scales.x : chart.scales.y;
      if (!sc || value < sc.min || value > sc.max) return;
      const pos = sc.getPixelForValue(value), { ctx, chartArea: ca } = chart;
      ctx.save();
      ctx.strokeStyle = cssVar("--ink-2"); ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(pos, ca.top); ctx.lineTo(pos, ca.bottom); } else { ctx.moveTo(ca.left, pos); ctx.lineTo(ca.right, pos); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = cssVar("--ink-2"); ctx.font = `11px ${cssVar("--font") || "system-ui"}`;
      if (horizontal) { ctx.textAlign = "left"; ctx.fillText(label, pos + 4, ca.top - 4); } else { ctx.textAlign = "right"; ctx.fillText(label, ca.right, pos - 4); }
      ctx.restore();
    },
  });
  function bars(id, labels, series, format, { horizontal = false, ref = null, legend = false } = {}) {
    const el = document.getElementById(id);
    if (!el) return;
    const valueAxis = { beginAtZero: true, grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { callback: (v) => format(v), maxTicksLimit: 5 } };
    if (ref) valueAxis.suggestedMax = ref.value * 1.15;
    const catAxis = { grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { autoSkip: false, color: cssVar("--ink"), callback(v) { const l = this.getLabelForValue(v); return l.length > 18 ? l.slice(0, 17) + "…" : l; } } };
    S.charts.push(new Chart(el, {
      type: "bar",
      data: { labels, datasets: series.map((s, i) => ({ label: s.label, data: s.data, backgroundColor: cssVar(`--series-${i + 1}`), borderRadius: 4, borderSkipped: "start", maxBarThickness: 22, categoryPercentage: 0.7, barPercentage: 0.9 })) },
      options: {
        indexAxis: horizontal ? "y" : "x", maintainAspectRatio: false,
        layout: { padding: { top: ref && horizontal ? 14 : 0 } },
        plugins: {
          legend: { display: legend, position: "top", align: "start", labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2, color: cssVar("--ink-2") } },
          tooltip: { ...tooltipStyle(), displayColors: series.length > 1, callbacks: { label: (c) => `${series.length > 1 ? c.dataset.label + ": " : ""}${format(c.raw)}` } },
        },
        scales: horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
      },
      plugins: ref ? [refLinePlugin(ref.value, ref.label, horizontal)] : [],
    }));
  }
  function line(id, points, format) {
    const el = document.getElementById(id);
    if (!el) return;
    S.charts.push(new Chart(el, {
      type: "line",
      data: { labels: points.map((p) => fmt.date(p.x)), datasets: [{ data: points.map((p) => p.y), borderColor: cssVar("--series-1"), backgroundColor: cssVar("--series-1"), borderWidth: 2, pointRadius: points.length > 30 ? 0 : 3, pointHoverRadius: 5, tension: 0 }] },
      options: {
        maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { ...tooltipStyle(), displayColors: false, callbacks: { label: (c) => format(c.raw) } } },
        scales: { x: { grid: { display: false }, border: { color: cssVar("--axis") }, ticks: { maxTicksLimit: 5, maxRotation: 0 } }, y: { beginAtZero: true, grid: { color: cssVar("--grid") }, border: { display: false }, ticks: { callback: (v) => format(v), maxTicksLimit: 5 } } },
      },
    }));
  }
  function destroyCharts() { S.charts.forEach((c) => c.destroy()); S.charts = []; }

  // One metric per group (platform, tier, campaign) from totals
  function byDim(rows, dim, metric, order) {
    const g = groupBy(rows.filter((r) => r[dim]), dim);
    let keys = [...g.keys()];
    keys = order ? order(keys) : keys.sort((a, b) => (D.aggregate(g.get(b))[metric] ?? 0) - (D.aggregate(g.get(a))[metric] ?? 0));
    const vals = keys.map((k) => D.aggregate(g.get(k))[metric]);
    const keep = keys.map((k, i) => (vals[i] != null ? i : -1)).filter((i) => i >= 0);
    return { labels: keep.map((i) => keys[i]), values: keep.map((i) => vals[i]) };
  }
  const metricFormat = (k) => ({ roas: fmt.x, er: (v) => fmt.pct(v, 1), ctr: (v) => fmt.pct(v, 1), cpv: fmt.moneySmall, cpm: fmt.money, cpa: fmt.money, gmv: fmt.money, cost: fmt.money }[k] || fmt.compact);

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
    const head = cols.map((c) => `<th class="${c.num ? "num" : ""} ${c.cls || ""}" aria-sort="${c.key === st.key ? (st.dir > 0 ? "ascending" : "descending") : "none"}">${c.nosort ? esc(c.label) : `<button data-sort="${c.key}" data-table="${id}">${esc(c.label)}${c.key === st.key ? `<span class="arrow">${st.dir > 0 ? "▲" : "▼"}</span>` : ""}</button>`}</th>`).join("");
    const body = sorted.map((r) => `<tr${rowHref ? ` class="clickable" data-href="${rowHref(r)}" tabindex="0"` : ""}>${cols.map((c) => `<td class="${c.num ? "num" : ""} ${c.cls || ""}">${c.render(r)}</td>`).join("")}</tr>`).join("");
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

  // Metric columns shared by every table; get(r) returns the row's aggregate
  const roasCell = (v) => (v == null ? DASH : v < 1 ? `<span class="below" title="Below break-even">${fmt.x(v)} ▼</span>` : fmt.x(v));
  function metricCols(get) {
    const c = (key, label, render) => ({ key, label, num: true, sort: (r) => get(r)[key], render: (r) => render(get(r)), foot: render, show: key });
    return [
      c("cost", "Spend", (a) => fmt.moneyFull(a.cost)),
      c("views", "Views", (a) => fmt.int(a.views)),
      c(costKey, costKey === "cpv" ? "CPV" : "CPM", (a) => (costKey === "cpv" ? fmt.moneySmall(a.cpv) : fmt.moneyFull(a.cpm))),
      c("engagement", "Engagements", (a) => fmt.int(a.engagement)),
      c("er", "ER", (a) => fmt.pct(a.er)),
      c("ctr", "CTR", (a) => fmt.pct(a.ctr)),
      c("conversions", salesLabel, (a) => fmt.int(a.conversions)),
      c("cpa", "Cost / sale", (a) => fmt.moneyFull(a.cpa)),
      c("gmv", "GMV", (a) => fmt.moneyFull(a.gmv)),
      c("roas", "ROAS", (a) => roasCell(a.roas)),
    ];
  }
  const showCols = (cols) => cols.filter((c) => !c.show || has(c.show));

  // ---------- Views ----------
  function viewHome() {
    const projects = projectsList();
    if (projects.length === 1) {
      const camps = campaignsOf(projects[0]);
      return camps.length === 1 ? viewCampaign(projects[0], camps[0]) : viewProject(projects[0]);
    }
    crumbs([]);
    const rows = S.posts;
    const a = D.aggregate(rows);
    const list = projects.map((name) => { const r = rows.filter((x) => x.project === name); return { name, a: D.aggregate(r), clients: uniq(r.map((x) => x.client)), campaigns: uniq(r.map((x) => x.campaign)).length }; })
      .sort((x, y) => (y.a.end || 0) - (x.a.end || 0) || x.name.localeCompare(y.name));
    const client = clientFilter();
    const stat = (label, v) => `<div><span>${label}</span><b>${v}</b></div>`;
    const cardStats = (p) => [
      has("gmv") ? stat("GMV", fmt.money(p.a.gmv)) : stat("Views", fmt.compact(p.a.views)),
      has("roas") ? stat("ROAS", fmt.x(p.a.roas)) : has("er") ? stat("ER", fmt.pct(p.a.er)) : stat("Posts", fmt.int(p.a.posts)),
      has(costKey) ? stat(costKey === "cpv" ? "CPV" : "CPM", M[costKey].show(p.a)) : stat("Spend", fmt.money(p.a.cost)),
    ].join("");
    app.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${esc(client || "Overview")}</div><h1>All projects</h1>
        <div class="sub">${list.length} projects${a.start ? " · " + fmt.range(a.start, a.end) : ""}</div></div></div>
      ${kpiBlock(a)}
      <div class="section-title">Projects</div>
      <div class="cards">${list.map((p) => `
        <a class="card" href="${hrefProject(p.name)}">
          <h3>${esc(p.name)}</h3>
          <div class="meta">${[p.clients.filter((c) => c !== p.name).map(esc).join(", "), `${p.campaigns} campaign${p.campaigns === 1 ? "" : "s"}`, fmt.range(p.a.start, p.a.end)].filter(Boolean).join(" · ")}</div>
          <div class="stats">${cardStats(p)}</div>
        </a>`).join("")}</div>
      ${has("date") && has("views") ? `<div class="section-title">Trend</div><div class="charts">${chartCard("c-month", "Views by posting month", "All projects, by the month each post went live")}</div>` : ""}
    `;
    if (has("date") && has("views")) {
      const g = new Map();
      rows.filter((r) => r.date && r.views != null).forEach((r) => { const k = `${r.date.getFullYear()}-${String(r.date.getMonth() + 1).padStart(2, "0")}`; g.set(k, (g.get(k) || 0) + r.views); });
      const keys = [...g.keys()].sort();
      bars("c-month", keys.map((k) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString(CFG.locale, { month: "short", year: "numeric" })), [{ data: keys.map((k) => g.get(k)) }], fmt.compact);
    }
  }

  function viewProject(project) {
    const rows = S.posts.filter((r) => r.project === project);
    if (!rows.length) return notFound("project");
    const camps = uniq(rows.map((r) => r.campaign)).map((name) => ({ name, a: D.aggregate(rows.filter((r) => r.campaign === name)) }));
    if (camps.length === 1) return viewCampaign(project, camps[0].name);
    crumbs(trail(project));
    const a = D.aggregate(rows);
    const clients = uniq(rows.map((r) => r.client)).filter((c) => c !== project);
    const cols = showCols([
      { key: "name", label: "Campaign", sort: (r) => r.name.toLowerCase(), render: (r) => `<span class="primary">${esc(r.name)}</span>${r.a.start ? `<div class="muted">${fmt.range(r.a.start, r.a.end)}</div>` : ""}` },
      { key: "posts", label: "Posts", num: true, sort: (r) => r.a.posts, render: (r) => fmt.int(r.a.posts), foot: (x) => fmt.int(x.posts) },
      ...metricCols((r) => r.a),
    ]);
    const vsKey = has("roas") ? "roas" : has(costKey) ? costKey : "er";
    app.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Project${clients.length ? " · " + esc(clients.join(", ")) : ""}</div><h1>${esc(project)}</h1>
        <div class="sub">${camps.length} campaigns${a.start ? " · " + fmt.range(a.start, a.end) : ""}</div></div></div>
      ${kpiBlock(a)}
      <div class="section-title">Campaigns</div>
      ${table("camps", cols, camps, { rowHref: (r) => hrefCampaign(project, r.name), footer: a, defaultSort: { key: has("cost") ? "cost" : "views", dir: -1 } })}
      <div class="section-title">Comparison</div><div class="charts">
        ${has("gmv") && has("cost") ? chartCard("c-cspend", "Spend vs GMV by campaign", "Total spend and the sales value it generated", camps.length * 1.6) : chartCard("c-cviews", "Views by campaign", "Total views", camps.length)}
        ${chartCard("c-cvs", `${M[vsKey].label} by campaign`, vsKey === "roas" ? "GMV ÷ spend · dashed line = break-even (1.00×)" : M[vsKey].tip || "", camps.length)}
      </div>
    `;
    const order = [...camps].sort((x, y) => (y.a.cost ?? y.a.views ?? 0) - (x.a.cost ?? x.a.views ?? 0));
    const L = order.map((c) => c.name);
    if (has("gmv") && has("cost")) bars("c-cspend", L, [{ label: "Spend", data: order.map((c) => c.a.cost) }, { label: "GMV", data: order.map((c) => c.a.gmv) }], fmt.money, { horizontal: true, legend: true });
    else bars("c-cviews", L, [{ data: order.map((c) => c.a.views) }], fmt.compact, { horizontal: true });
    bars("c-cvs", L, [{ data: order.map((c) => c.a[vsKey]) }], metricFormat(vsKey), { horizontal: true, ref: vsKey === "roas" ? { value: 1, label: "Break-even" } : null });
  }

  function postCols() {
    return showCols([
      { key: "kol", label: "KOL", sort: (r) => lc(kolName(r)), render: (r) => `<div class="primary">${esc(kolName(r))}</div>${r.handle && r.handle !== r.kol ? `<div class="muted">${esc(r.handle)}</div>` : ""}` },
      { key: "platform", label: "Content", sort: (r) => lc(r.platform + r.format), render: (r) => `${r.platform ? `<span class="tag">${esc(r.platform)}</span>` : ""}${r.format ? `<div class="muted">${esc(r.format)}</div>` : ""}`, show: has("platform") ? "platform" : "format" },
      { key: "hook", label: "Hook / angle", cls: "wrapcell", sort: (r) => lc(r.hook), render: (r) => esc(r.hook), show: "hook" },
      { key: "tier", label: "Tier", sort: (r) => tierRank(r.tier), render: (r) => (r.tier ? `<span class="tag">${esc(r.tier)}</span>` : ""), show: "tier" },
      { key: "date", label: "Posted", sort: (r) => r.date || r.asOf, render: (r) => `${r.date ? fmt.date(r.date) : ""}${r.ageDays != null ? `<div class="muted">stats at day ${r.ageDays}</div>` : r.asOf ? `<div class="muted">stats as of ${fmt.date(r.asOf)}</div>` : ""}`, show: has("date") ? "date" : "asOf" },
      { key: "followers", label: "Followers", num: true, render: (r) => fmt.compact(r.followers), show: "followers" },
      ...metricCols((r) => r.a),
      { key: "savesShares", label: "Saves / shares", num: true, render: (r) => fmt.int(r.savesShares), foot: (a) => fmt.int(a.savesShares), show: "savesShares" },
      { key: "url", label: "Link", nosort: true, render: (r) => (r.url ? `<a class="extlink" href="${esc(r.url)}" target="_blank" rel="noopener">View ↗</a>` : ""), show: "url" },
    ]);
  }

  function viewCampaign(project, campaign) {
    const base = S.posts.filter((r) => r.project === project && r.campaign === campaign);
    if (!base.length) return notFound("campaign");
    const fkey = project + "|" + campaign;
    if (S.filters.key !== fkey) S.filters = { key: fkey, platform: "", tier: "" };
    const F = S.filters;
    const rows = base.filter((r) => (!F.platform || r.platform === F.platform) && (!F.tier || r.tier === F.tier));
    crumbs(trail(project, campaign));
    const a = D.aggregate(rows);
    const platforms = uniq(base.map((r) => r.platform).filter(Boolean)).sort();
    const tiers = sortTiers(uniq(base.map((r) => r.tier).filter(Boolean)));
    const withAgg = rows.map((r) => ({ ...r, a: D.aggregate([r]) }));
    const opt = (vals, cur, all) => `<option value="">${all}</option>` + vals.map((v) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
    const filtered = F.platform || F.tier ? ` · filtered to ${[F.platform, F.tier].filter(Boolean).map(esc).join(", ")}` : "";
    const eyebrow = campaign === project ? "Campaign report" : `Campaign · ${esc(project)}`;

    // Per-KOL charts (top 10 by spend) - the core comparison inside a campaign
    const byKol = [...withAgg].sort((x, y) => (y.a.cost ?? y.a.views ?? 0) - (x.a.cost ?? x.a.views ?? 0)).slice(0, 10);
    const topNote = withAgg.length > 10 ? ` · top 10 of ${withAgg.length} by ${has("cost") ? "spend" : "views"}` : "";
    const n = byKol.length, names = byKol.map(kolName);
    const charts = [];
    if (has("gmv") && has("cost")) charts.push(["k-spend", "Spend vs GMV by KOL", `What each KOL cost and the sales value they drove${topNote}`, n * 1.6, () => bars("k-spend", names, [{ label: "Spend", data: byKol.map((r) => r.a.cost) }, { label: "GMV", data: byKol.map((r) => r.a.gmv) }], fmt.money, { horizontal: true, legend: true })]);
    else if (has("views")) charts.push(["k-views", "Views by KOL", `Total views${topNote}`, n, () => bars("k-views", names, [{ data: byKol.map((r) => r.a.views) }], fmt.compact, { horizontal: true })]);
    if (has("roas")) charts.push(["k-roas", "ROAS by KOL", `GMV ÷ spend · dashed line = break-even (1.00×)${topNote}`, n, () => bars("k-roas", names, [{ data: byKol.map((r) => r.a.roas) }], fmt.x, { horizontal: true, ref: { value: 1, label: "Break-even" } })]);
    if (has(costKey)) charts.push(["k-cost", `${M[costKey].label} by KOL`, `${M[costKey].tip} · lower is cheaper${topNote}`, n, () => bars("k-cost", names, [{ data: byKol.map((r) => r.a[costKey]) }], metricFormat(costKey), { horizontal: true })]);
    if (has("ctr")) charts.push(["k-ctr", "CTR by KOL", `Link clicks ÷ views${topNote}`, n, () => bars("k-ctr", names, [{ data: byKol.map((r) => r.a.ctr) }], (v) => fmt.pct(v, 1), { horizontal: true })]);
    else if (has("er")) charts.push(["k-er", "Engagement rate by KOL", `Engagements ÷ ${baseLabel}${topNote}`, n, () => bars("k-er", names, [{ data: byKol.map((r) => r.a.er) }], (v) => fmt.pct(v, 1), { horizontal: true })]);
    if (has("date") && has("views") && rows.some((r) => r.date)) charts.push(["c-time", "Cumulative views", "Running total by post date", 0, () => {
      const byDay = new Map();
      rows.filter((r) => r.date && r.views != null).forEach((r) => { const k = +r.date; byDay.set(k, (byDay.get(k) || 0) + r.views); });
      let run = 0;
      line("c-time", [...byDay.keys()].sort((x, y) => x - y).map((k) => ({ x: new Date(k), y: (run += byDay.get(k)) })), fmt.compact);
    }]);
    // Group charts only add something when each group holds several posts
    const grpMetric = has("roas") ? "roas" : has(costKey) ? costKey : "er";
    const grpRef = grpMetric === "roas" ? { value: 1, label: "Break-even" } : null;
    if (platforms.length > 1 && rows.length >= platforms.length * 2) charts.push(["c-plat", `${M[grpMetric].label} by platform`, M[grpMetric].tip || "", platforms.length, () => { const v = byDim(rows, "platform", grpMetric); bars("c-plat", v.labels, [{ data: v.values }], metricFormat(grpMetric), { horizontal: true, ref: grpRef }); }]);
    if (tiers.length > 1 && rows.length >= tiers.length * 2) charts.push(["c-tier", `${M[grpMetric].label} by tier`, M[grpMetric].tip || "", tiers.length, () => { const v = byDim(rows, "tier", grpMetric, sortTiers); bars("c-tier", v.labels, [{ data: v.values }], metricFormat(grpMetric), { horizontal: true, ref: grpRef }); }]);

    // One-sentence summary
    const best = has("roas") ? [...withAgg].filter((r) => r.a.roas != null).sort((x, y) => y.a.roas - x.a.roas)[0] : null;
    const headline = has("roas") && has("gmv")
      ? `<b>${fmt.moneyFull(a.cost)}</b> spent across ${fmt.int(a.kols)} KOL${a.kols === 1 ? "" : "s"} generated <b>${fmt.moneyFull(a.gmv)}</b> in GMV, a return of <b>${fmt.x(a.roas)}</b>.${best && rows.length > 1 ? ` Highest return: ${esc(kolName(best))} at ${fmt.x(best.a.roas)}.` : ""}`
      : `${fmt.int(a.posts)} posts by ${fmt.int(a.kols)} KOLs${has("views") ? ` reached <b>${fmt.int(a.views)}</b> views` : ""}${has("cost") ? ` for <b>${fmt.moneyFull(a.cost)}</b>` : ""}.`;

    app.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${esc(campaign)}</h1>
        <div class="sub">${fmt.int(a.posts)} posts · ${fmt.int(a.kols)} KOLs${platforms.length ? " · " + platforms.map(esc).join(", ") : ""}${a.start ? " · " + fmt.range(a.start, a.end) : ""}${a.asOf ? " · stats as of " + fmt.date(a.asOf) : ""}${filtered}</div></div>
        <button class="btn" id="dlCsv" type="button">Download CSV</button></div>
      <p class="headline">${headline}</p>
      ${a.ageMin != null && a.ageMax - a.ageMin > 7 ? `<p class="caveat">▲ Stats were captured between day ${a.ageMin} and day ${a.ageMax} after posting. Newer posts haven't finished collecting views and sales yet, so compare KOLs with care.</p>` : ""}
      ${platforms.length > 1 || tiers.length > 1 ? `<div class="filters">
        ${platforms.length > 1 ? `<label>Platform <select id="fPlatform">${opt(platforms, F.platform, "All platforms")}</select></label>` : ""}
        ${tiers.length > 1 ? `<label>Tier <select id="fTier">${opt(tiers, F.tier, "All tiers")}</select></label>` : ""}
        ${F.platform || F.tier ? `<button class="btn btn-ghost" id="fClear" type="button">Clear filters</button>` : ""}
      </div>` : ""}
      ${kpiBlock(a)}
      ${charts.length ? `<div class="section-title">KOL comparison</div><div class="charts">${charts.map(([id, t, sub, h]) => chartCard(id, t, sub, h)).join("")}</div>` : ""}
      <div class="section-title"><span>KOL posts</span><span class="hint">Select a row to see that post</span></div>
      ${rows.length ? table("posts", postCols(), withAgg, { rowHref: (r) => hrefPost(project, campaign, r.id), footer: a, defaultSort: { key: has("cost") ? "cost" : "views", dir: -1 } }) : `<div class="empty">No posts match these filters.</div>`}
    `;
    const bind = (id, key) => { const el = document.getElementById(id); if (el) el.onchange = () => { F[key] = el.value; render(); }; };
    bind("fPlatform", "platform"); bind("fTier", "tier");
    const clr = document.getElementById("fClear"); if (clr) clr.onclick = () => { F.platform = ""; F.tier = ""; render(); };
    document.getElementById("dlCsv").onclick = () => downloadCsv(campaign === project ? campaign : `${project} - ${campaign}`, rows);
    charts.forEach((c) => c[4]());
  }

  function viewPost(project, campaign, id) {
    const p = S.posts.find((r) => r.id === id && r.project === project && r.campaign === campaign);
    if (!p) return notFound("post");
    const campRows = S.posts.filter((r) => r.project === project && r.campaign === campaign);
    crumbs(trail(project, campaign, kolName(p)));
    const a = D.aggregate([p]);
    const camp = D.aggregate(campRows);
    const platInFormat = p.platform && p.format && new RegExp({ Instagram: "insta|\\big\\b", YouTube: "youtube|\\byt\\b" }[p.platform] || p.platform, "i").test(p.format);
    const meta = [!platInFormat && p.platform, p.format, p.tier && `${p.tier} tier`, p.followers != null && `${fmt.compact(p.followers)} followers`, p.date && `Posted ${fmt.date(p.date)}`, p.asOf && `Stats as of ${fmt.date(p.asOf)}${p.ageDays != null ? ` (day ${p.ageDays})` : ""}`, p.status].filter(Boolean).map(esc).join(" · ");
    const detail = [["Likes", p.likes], ["Comments", p.comments], ["Shares", p.shares], ["Saves", p.saves], ["Saves / shares", p.savesShares], ["Reach", p.reach], ["Impressions", p.impressions], ["Link clicks", p.clicks]].filter(([, v]) => v != null);
    let rank = "";
    if (has("roas") && campRows.length > 1 && a.roas != null) {
      const vals = campRows.map((r) => D.aggregate([r]).roas).filter((v) => v != null);
      rank = `Ranked <b>#${vals.filter((v) => v > a.roas).length + 1} of ${vals.length}</b> KOLs on ROAS in this campaign.`;
    }
    app.innerHTML = `
      <div class="page-head">
        <div class="post-head"><div class="avatar" aria-hidden="true">${esc(initials(kolName(p)))}</div>
          <div><div class="eyebrow">KOL post · ${esc(campaign)}</div><h1>${esc(kolName(p))}</h1>
          <div class="sub">${p.handle && p.handle !== p.kol ? esc(p.handle) + " · " : ""}${meta}</div></div></div>
        <div class="post-actions">${p.url ? `<a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener">Open post ↗</a>` : ""}<a class="btn" href="${hrefCampaign(project, campaign)}">Back to campaign</a></div>
      </div>
      ${p.hook ? `<blockquote class="hook"><span>Hook / angle</span>${esc(p.hook)}</blockquote>` : ""}
      ${rank ? `<p class="headline">${rank} Arrows compare this post with the campaign as a whole.</p>` : ""}
      ${kpiBlock(a, camp, ["posts"])}
      ${detail.length ? `<div class="group-title">Breakdown</div><section class="kpis kpis-fill">${detail.map(([l, v]) => `<div class="kpi"><div class="label">${l}</div><div class="value">${fmt.compact(v)}</div><div class="note">${fmt.int(v)}</div></div>`).join("")}</section>` : ""}
    `;
  }

  // ---------- CSV export ----------
  const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function downloadCsv(name, rows) {
    const g = (k) => (r) => D.aggregate([r])[k];
    const cols = [["Client", (r) => r.client], ["Project", (r) => r.project], ["Campaign", (r) => r.campaign], ["KOL", (r) => r.kol], ["Handle", (r) => r.handle], ["Platform", (r) => r.platform], ["Format", (r) => r.format], ["Hook / angle", (r) => r.hook], ["Tier", (r) => r.tier],
      ["Post date", (r) => (r.date ? isoDay(r.date) : "")], ["Data as of", (r) => (r.asOf ? isoDay(r.asOf) : "")], ["Days after posting", (r) => r.ageDays], ["Link", (r) => r.url], ["Followers", (r) => r.followers], ["Spend", (r) => r.cost], ["Views", (r) => r.views], ["CPV", g("cpv")], ["CPM", g("cpm")],
      ["Engagements", g("engagement")], ["ER", g("er")], ["Saves / shares", (r) => r.savesShares], ["CTR", g("ctr")], [salesLabel, (r) => r.conversions], ["Cost per sale", g("cpa")], ["GMV", g("gmv")], ["ROAS", g("roas")]];
    const used = cols.filter(([, f]) => rows.some((r) => f(r) != null && f(r) !== ""));
    const q = (v) => (v == null ? "" : typeof v === "number" ? String(Math.round(v * 10000) / 10000) : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const csv = [used.map((c) => c[0]).join(","), ...rows.map((r) => used.map((c) => q(c[1](r))).join(","))].join("\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    el.download = name.replace(/[^\w\- ]+/g, "").trim() + ".csv";
    el.click();
    setTimeout(() => URL.revokeObjectURL(el.href), 1000);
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

  function showBanner(res) {
    const banner = $("#banner");
    const parts = [];
    if (res.source === "demo") parts.push(`<strong>Showing sample data, not your Google Sheet.</strong>${res.error ? esc(res.error) : "Remove ?demo=1 from the address to load the live sheet."}`);
    if (new URLSearchParams(location.search).get("check") === "1") {
      const rowsHtml = res.checks.map((c) => {
        const sheetVal = c.example[{ CPV: "cpv", CPM: "cpm", ROAS: "roas", CPA: "cpa", ER: "er", CTR: "ctr" }[c.label]];
        const ex = c.calc != null ? ` differ from ${esc(c.formula)}, e.g. ${esc(kolName(c.example))}: sheet ${esc(String(sheetVal))}, calculated ${c.calc.toFixed(2)}` : `: ${esc(c.formula)}, e.g. ${esc(kolName(c.example))}`;
        return `<li>${esc(c.label)}: ${c.count} row${c.count === 1 ? "" : "s"}${ex}</li>`;
      }).join("");
      parts.push(`<strong>Data check (shown only with ?check=1)</strong>` +
        (res.checks.length ? `<ul>${rowsHtml}</ul><div>The site calculates ratios from the raw numbers and uses the sheet's ratio columns only where it can't.</div>` : `<div>No mismatches between the sheet's ratio columns and the raw numbers.</div>`) +
        `<div class="matched">Columns matched: ${Object.entries(res.headersUsed).map(([f, h]) => `${esc(h)} → ${esc(f)}`).join(" · ")}</div>`);
    }
    banner.hidden = !parts.length;
    banner.innerHTML = parts.join("<hr>");
  }

  async function boot() {
    document.title = `${CFG.siteTitle} · ${CFG.agencyName}`;
    $("#brandMark").textContent = CFG.agencyName;
    $("#brandTitle").textContent = CFG.siteTitle;
    app.innerHTML = `<div class="loading">Loading campaign data…</div>`;
    // Load the web font before charts draw on canvas, so axis labels use it too
    try { if (document.fonts) await Promise.all(["400", "600"].map((w) => document.fonts.load(`${w} 12px "Plus Jakarta Sans"`))); } catch (e) { /* fall back to system font */ }
    chartDefaults();
    try {
      const res = await D.load();
      S.meta = res;
      S.all = res.posts;
      const client = clientFilter();
      S.posts = client ? S.all.filter((r) => lc(r.client) === lc(client) || lc(r.project) === lc(client)) : S.all;
      S.avail = computeAvail(S.posts, res.fieldsFound);
      const sh = res.headersUsed.conversions;
      salesLabel = sh && sh.length <= 14 && !/[()]/.test(sh) ? sh.trim() : "Sales";
      M.conversions.label = salesLabel;
      const pill = $("#clientPill");
      pill.hidden = !client; pill.textContent = client;
      $("#updated").textContent = `Updated ${res.loadedAt.toLocaleTimeString(CFG.locale, { hour: "2-digit", minute: "2-digit" })}`;
      showBanner(res);
      if (res.checks.length) console.info("[CRWD] Data check:", res.checks);
      const notes = [res.source === "demo" ? "Sample data" : "Live from Google Sheets", `${S.all.length} posts`, "Ratios are calculated from totals, e.g. ROAS = total GMV ÷ total spend"];
      if (has("er")) notes.push(`ER = engagements ÷ ${baseLabel}`);
      $("#footNote").textContent = notes.join(" · ");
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
