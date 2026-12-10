/* Data layer: load the sheet, find the columns, clean numbers, compute metrics. */
(function () {
  const CFG = window.CRWD_CONFIG;

  // Header aliases, matched after lowercasing and removing spaces/punctuation.
  const FIELDS = {
    client: ["client", "clientname", "brand", "brandname", "company", "advertiser"],
    project: ["project", "projectname", "projecttitle", "program", "programme"],
    campaign: ["campaign", "campaignname", "campaigntitle", "activation", "wave", "phase"],
    kol: ["kol", "kolname", "namakol", "influencer", "influencername", "creator", "creatorname", "talent", "talentname", "name"],
    handle: ["kolhandle", "handle", "username", "igusername", "tiktokusername", "accounthandle", "socialhandle", "account"],
    platform: ["platform", "channel", "socialplatform", "socialmedia", "media"],
    tier: ["tier", "koltier", "influencertier", "kolcategory", "size"],
    hook: ["hookangle", "hook", "angle", "creativeangle", "contentangle", "concept", "hookcontent"],
    format: ["format", "contenttype", "contentformat", "posttype", "deliverable", "type"],
    asOf: ["dataasof", "asof", "asofdate", "statsasof", "datacapturedate", "capturedate", "datecaptured", "snapshotdate", "reportingdate", "datapertanggal"],
    date: ["postdate", "date", "publishdate", "postingdate", "dateposted", "livedate", "golivedate", "uploaddate", "tanggal", "tanggalposting"],
    url: ["postlink", "posturl", "link", "url", "contentlink", "linkpost", "linkkonten", "linkpostingan"],
    followers: ["followers", "follower", "followercount", "totalfollowers", "subscribers"],
    views: ["views", "view", "totalviews", "videoviews", "viewcount", "plays"],
    reach: ["reach", "accountsreached"],
    impressions: ["impressions", "impression"],
    likes: ["likes", "like", "hearts"],
    comments: ["comments", "comment", "komentar"],
    shares: ["shares", "share", "reposts"],
    savesShares: ["savesshares", "sharessaves", "savesandshares", "savesshare"],
    saves: ["saves", "save", "saved", "bookmarks", "favorites"],
    engagement: ["engagement", "engagements", "totalengagement", "totalengagements", "interactions"],
    er: ["er", "engagementrate", "erpct"],
    clicks: ["clicks", "click", "linkclicks", "linkclick", "swipeups"],
    conversions: ["conversions", "conversion", "purchases", "orders", "sales", "signups", "acquisitions", "leads", "installs"],
    cost: ["totalspend", "cost", "fee", "kolfee", "ratecard", "rate", "spend", "totalcost", "price", "harga", "hargakol", "amount"],
    gmv: ["gmv", "grossmerchandisevalue", "grossmerchandisevaluegmv", "salesvalue", "revenue", "omzet"],
    roas: ["roas", "roasreturnonadspend", "returnonadspend"],
    cpm: ["cpm", "costpermille", "costperthousand"],
    cpv: ["cpv", "costperview", "costperviewcpv"],
    ctr: ["ctr", "clickthroughrate", "clickthroughratectr"],
    cpa: ["cpa", "costperacquisition", "costperacquisitioncpa", "costpersale"],
    status: ["status", "poststatus"],
  };
  const NUMERIC = ["followers", "views", "reach", "impressions", "likes", "comments", "shares", "saves", "savesShares", "engagement", "er", "clicks", "conversions", "cost", "gmv", "roas", "cpm", "cpv", "ctr", "cpa"];
  const RATIO = ["er", "ctr"]; // stored as fractions (0.045 = 4.5%)

  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
  }

  // ---------- Numbers: "Rp 5.000.000", "1,2 jt", "12.5K", "4,5%" ----------
  function parseNum(v) {
    if (v == null) return null;
    let s = String(v).trim();
    if (!s || /^(-|–|n\/?a|tbc|tba|null)$/i.test(s)) return null;
    const pct = s.includes("%");
    s = s.replace(/rp\.?|idr|usd|sgd|aud|\$|%|\s/gi, "");
    let mult = 1;
    const suf = s.match(/(k|rb|ribu|jt|juta|mn|m|bn|b|miliar|t)$/i);
    if (suf) {
      const k = suf[1].toLowerCase();
      mult = { k: 1e3, rb: 1e3, ribu: 1e3, jt: 1e6, juta: 1e6, mn: 1e6, m: 1e6, bn: 1e9, b: 1e9, miliar: 1e9, t: 1e12 }[k];
      s = s.slice(0, -suf[1].length);
    }
    const neg = /^\(.*\)$/.test(s) || s.startsWith("-");
    s = s.replace(/[()\-+]/g, "");
    const dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
    if (dots && commas) {
      // whichever comes last is the decimal mark
      if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (dots + commas > 1) {
      s = s.replace(/[.,]/g, ""); // 1.234.567 or 1,234,567
    } else if (dots + commas === 1) {
      const sep = dots ? "." : ",";
      const [before, after] = s.split(sep);
      // one separator + exactly 3 digits and no suffix = thousands (1.500 / 1,500), but 0.045 is a decimal
      if (after.length === 3 && mult === 1 && !pct && before !== "" && before !== "0") s = s.replace(sep, "");
      else s = s.replace(",", ".");
    }
    let n = parseFloat(s);
    if (!isFinite(n)) return null;
    n *= mult;
    if (neg) n = -n;
    return pct ? n / 100 : n;
  }

  // ---------- Dates ----------
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, mei: 4, jun: 5, jul: 6, aug: 7, agu: 7, agt: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, des: 11 };
  function parseDate(v) {
    if (!v) return null;
    const s = String(v).trim();
    let m;
    if ((m = s.match(/^Date\((\d+),(\d+),(\d+)/))) return new Date(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return new Date(+m[1], +m[2] - 1, +m[3]);
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) {
      let [a, b, y] = [+m[1], +m[2], +m[3]];
      if (y < 100) y += 2000;
      let d = a, mo = b;
      if (CFG.dateOrder === "MDY") { d = b; mo = a; }
      if (mo > 12 && d <= 12) [d, mo] = [mo, d];
      return new Date(y, mo - 1, d);
    }
    if ((m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[A-Za-z]*[\s\-,]+(\d{2,4})/))) {
      const mo = MONTHS[m[2].toLowerCase()];
      if (mo != null) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], mo, +m[1]);
    }
    if ((m = s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/))) {
      const mo = MONTHS[m[1].toLowerCase()];
      if (mo != null) return new Date(+m[3], mo, +m[2]);
    }
    if (/^\d{5}$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + +s * 864e5); // sheet serial
    const d = new Date(s);
    return isNaN(d) ? null : d;
  }

  // ---------- Column mapping ----------
  function mapHeaders(header) {
    const n = header.map(norm);
    const map = {}, used = new Set();
    // 1) manual overrides from config
    for (const [f, h] of Object.entries(CFG.columns || {})) {
      const i = n.indexOf(norm(h));
      if (i >= 0) { map[f] = i; used.add(i); }
    }
    // 2) exact alias match
    for (const [f, aliases] of Object.entries(FIELDS)) {
      if (f in map) continue;
      for (const a of aliases) {
        const i = n.findIndex((h, j) => h === a && !used.has(j));
        if (i >= 0) { map[f] = i; used.add(i); break; }
      }
    }
    // 3) header starts with an alias, e.g. "Views (7 days)", "KOL Fee (IDR)"
    for (const [f, aliases] of Object.entries(FIELDS)) {
      if (f in map) continue;
      for (const a of aliases) {
        if (a.length < 3 || a === "name" || a === "type" || a === "rate") continue;
        const i = n.findIndex((h, j) => h.startsWith(a) && !used.has(j));
        if (i >= 0) { map[f] = i; used.add(i); break; }
      }
    }
    return map;
  }

  // Header row = the first row (of the first 15) that matches the most known columns
  function findHeader(rows) {
    let best = { idx: -1, score: 0, map: {} };
    rows.slice(0, 15).forEach((r, idx) => {
      const map = mapHeaders(r);
      const score = Object.keys(map).length;
      if (score > best.score) best = { idx, score, map };
    });
    return best;
  }

  const sum = (...xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const div = (a, b) => (a != null && b ? a / b : null);

  function tierFor(followers) {
    if (followers == null) return null;
    for (const t of CFG.tiers) if (followers < t.maxFollowers) return t.name;
    return null;
  }

  function buildPosts(rows) {
    const h = findHeader(rows);
    if (h.idx < 0 || !("views" in h.map || "likes" in h.map) || !("kol" in h.map || "handle" in h.map || "url" in h.map)) {
      const seen = rows[0] ? rows[0].filter(Boolean).slice(0, 12).join(", ") : "(empty)";
      throw new Error(`Couldn't find a KOL post table. Expected columns like "KOL", "Platform", "Views", "Likes". First row found: ${seen}. Set postsTab or columns in assets/js/config.js.`);
    }
    const M = h.map;
    const header = rows[h.idx];
    const get = (r, f) => (f in M ? (r[M[f]] ?? "").trim() : "");
    const posts = [];
    rows.slice(h.idx + 1).forEach((r) => {
      const kol = get(r, "kol") || get(r, "handle");
      // skip total / subtotal rows wherever the word sits
      if (r.slice(0, 6).some((c) => /^\s*(grand\s*)?(sub)?total\b/i.test(c || ""))) return;
      const p = { id: posts.length };
      for (const f of ["client", "project", "campaign", "kol", "handle", "platform", "tier", "format", "hook", "status"]) p[f] = get(r, f);
      p.kol = kol;
      const link = get(r, "url");
      // accept "instagram.com/p/..." without https://
      p.url = /^https?:\/\//i.test(link) ? link : /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i.test(link) ? "https://" + link : "";
      p.date = parseDate(get(r, "date"));
      p.asOf = parseDate(get(r, "asOf"));
      // how many days after posting the stats were captured
      p.ageDays = p.date && p.asOf && p.asOf >= p.date ? Math.round((p.asOf - p.date) / 864e5) : null;
      for (const f of NUMERIC) {
        let v = parseNum(get(r, f));
        if (v != null && RATIO.includes(f) && v > 1) v = v / 100; // "4.5" in an ER column means 4.5%
        p[f] = v;
      }
      if (!p.kol && !p.url) return; // a post must name a KOL or link to the content
      // fill hierarchy gaps
      p.project = p.project || p.client || CFG.defaultProjectName || "All posts";
      p.client = p.client || p.project;
      p.campaign = p.campaign || p.project;
      p.platform = normalisePlatform(p.platform) || platformFromFormat(p.format);
      p.tier = p.tier || tierFor(p.followers) || "";
      if (p.handle && !p.handle.startsWith("@") && !/\s/.test(p.handle) && !/^https?:/.test(p.handle)) p.handle = "@" + p.handle;
      if (!get(r, "kol")) p.kol = p.handle || p.kol;
      // derived metrics (sheet values win when present)
      p.engagementCalc = sum(p.likes, p.comments, p.shares, p.saves);
      if (p.engagement == null) p.engagement = p.engagementCalc;
      posts.push(p);
    });
    const fieldsFound = Object.keys(M);
    const headersUsed = Object.fromEntries(Object.entries(M).map(([f, i]) => [f, header[i]]));
    return { posts, fieldsFound, headersUsed };
  }

  // "TikTok Video (45s)" -> TikTok, "IG Reels (30s)" -> Instagram, "YouTube Dedicated" -> YouTube
  function platformFromFormat(f) {
    const s = " " + String(f || "").toLowerCase() + " ";
    if (/tiktok|\btt\b/.test(s)) return "TikTok";
    if (/instagram|\big\b|reel|story|stories|feed/.test(s)) return "Instagram";
    if (/youtube|\byt\b|shorts/.test(s)) return "YouTube";
    if (/twitter|\bx\b/.test(s)) return "X";
    if (/facebook|\bfb\b/.test(s)) return "Facebook";
    return "";
  }

  function normalisePlatform(s) {
    const n = norm(s);
    if (!n) return "";
    if (n.startsWith("ig") || n.includes("instagram")) return "Instagram";
    if (n.startsWith("tt") || n.includes("tiktok")) return "TikTok";
    if (n.startsWith("yt") || n.includes("youtube")) return "YouTube";
    if (n === "x" || n.includes("twitter")) return "X";
    if (n.startsWith("fb") || n.includes("facebook")) return "Facebook";
    return s.trim();
  }

  // ---------- Aggregation: ratios come from totals, never averages of ratios ----------
  function erBaseOf(p) {
    const b = CFG.erBase;
    if (b === "followers") return p.followers;
    if (b === "reach") return p.reach ?? p.views;
    return p.views ?? p.reach ?? p.impressions;
  }
  function pairSum(rows, num, den) {
    let a = 0, b = 0, n = 0;
    for (const r of rows) {
      const x = num(r), y = den(r);
      if (x != null && y) { a += x; b += y; n++; }
    }
    return n ? a / b : null;
  }
  // Raw amounts, back-filled from a ratio only when the raw column is missing
  const audienceOf = (r) => r.views ?? r.impressions;
  const engagementOf = (r) => r.engagement ?? (r.er != null && erBaseOf(r) ? r.er * erBaseOf(r) : null);
  const clicksOf = (r) => r.clicks ?? (r.ctr != null && audienceOf(r) ? r.ctr * audienceOf(r) : null);
  const gmvOf = (r) => r.gmv ?? (r.roas != null && r.cost != null ? r.roas * r.cost : null);

  function aggregate(rows) {
    const s = (f) => sum(...rows.map((r) => r[f]));
    const sf = (fn) => sum(...rows.map(fn));
    const a = {
      posts: rows.length,
      kols: new Set(rows.map((r) => (r.kol || r.handle).toLowerCase()).filter(Boolean)).size,
      views: s("views"), reach: s("reach"), impressions: s("impressions"), followers: s("followers"),
      likes: s("likes"), comments: s("comments"), shares: s("shares"), saves: s("saves"), savesShares: s("savesShares"),
      engagement: sf(engagementOf), clicks: sf(clicksOf), conversions: s("conversions"), cost: s("cost"), gmv: sf(gmvOf),
    };
    const one = rows.length === 1 ? rows[0] : null;
    const per = (num, den, k = 1) => { const v = pairSum(rows, num, den); return v == null ? null : v * k; };
    // Ratios always come from totals (consistent at every level); a sheet ratio is used only if it can't be calculated
    a.er = per(engagementOf, erBaseOf) ?? one?.er ?? null;
    a.cpm = per((r) => r.cost, audienceOf, 1000) ?? one?.cpm ?? null;
    a.cpv = per((r) => r.cost, (r) => r.views) ?? one?.cpv ?? null;
    a.cpe = per((r) => r.cost, engagementOf);
    a.ctr = per(clicksOf, audienceOf) ?? one?.ctr ?? null;
    a.cpa = per((r) => r.cost, (r) => r.conversions) ?? one?.cpa ?? null;
    a.roas = per(gmvOf, (r) => r.cost) ?? one?.roas ?? null;
    a.aov = per(gmvOf, (r) => r.conversions);
    const dates = rows.map((r) => r.date).filter(Boolean).sort((x, y) => x - y);
    a.start = dates[0] || null;
    a.end = dates[dates.length - 1] || null;
    const asOfs = rows.map((r) => r.asOf).filter(Boolean).sort((x, y) => x - y);
    a.asOf = asOfs[asOfs.length - 1] || null;
    const ages = rows.map((r) => r.ageDays).filter((v) => v != null);
    a.ageMin = ages.length ? Math.min(...ages) : null;
    a.ageMax = ages.length ? Math.max(...ages) : null;
    return a;
  }

  // Where the sheet's own ratio columns disagree with the raw numbers (shown with ?check=1)
  function dataChecks(posts) {
    const tests = [
      ["CPV", "cpv", (r) => (r.cost != null && r.views ? r.cost / r.views : null), "Spend ÷ Views"],
      ["CPM", "cpm", (r) => (r.cost != null && audienceOf(r) ? (r.cost / audienceOf(r)) * 1000 : null), "Spend ÷ Views × 1,000"],
      ["ROAS", "roas", (r) => (r.gmv != null && r.cost ? r.gmv / r.cost : null), "GMV ÷ Spend"],
      ["CPA", "cpa", (r) => (r.cost != null && r.conversions ? r.cost / r.conversions : null), "Spend ÷ Sales"],
      ["ER", "er", (r) => (r.engagement != null && erBaseOf(r) ? r.engagement / erBaseOf(r) : null), "Engagement ÷ " + CFG.erBase],
      ["CTR", "ctr", (r) => (r.clicks != null && audienceOf(r) ? r.clicks / audienceOf(r) : null), "Clicks ÷ Views"],
    ];
    const out = [];
    for (const [label, f, calc, formula] of tests) {
      const bad = posts.filter((r) => { const c = calc(r); return r[f] != null && c != null && Math.abs(r[f] - c) / Math.max(Math.abs(c), 1e-9) > 0.05; });
      if (bad.length) out.push({ label, formula, count: bad.length, example: bad[0], calc: calc(bad[0]) });
    }
    const highEr = posts.filter((r) => { const b = erBaseOf(r), e = engagementOf(r); return e != null && b && e / b > 0.15; });
    const badAsOf = posts.filter((r) => r.date && r.asOf && r.asOf < r.date);
    if (badAsOf.length) out.push({ label: "Data As Of before Post Date", formula: "the capture date should be on or after the post date", count: badAsOf.length, example: badAsOf[0] });
    if (highEr.length) out.push({ label: "ER above 15%", formula: "unusually high; check the Engagement column", count: highEr.length, example: highEr[0] });
    return out;
  }

  // ---------- Loading ----------
  function sheetUrl() {
    if (CFG.csvUrl) return CFG.csvUrl;
    if (!CFG.sheetId) return null;
    let u = `https://docs.google.com/spreadsheets/d/${CFG.sheetId}/gviz/tq?tqx=out:csv`;
    if (CFG.postsTab) u += `&sheet=${encodeURIComponent(CFG.postsTab)}`;
    return u;
  }
  async function fetchText(url) {
    let res;
    try {
      res = await fetch(url, { cache: "no-store" });
    } catch (e) {
      throw new Error(`Couldn't reach the Google Sheet. Make sure it is shared as "Anyone with the link - Viewer" (or set csvUrl in assets/js/config.js), then press Refresh.`);
    }
    if (!res.ok) throw new Error(`The sheet returned HTTP ${res.status}. Check it is shared as "Anyone with the link".`);
    const text = await res.text();
    if (/^\s*<(!doctype|html)/i.test(text)) throw new Error(`Google returned a sign-in page, so the sheet isn't public yet. Share it as "Anyone with the link - Viewer".`);
    return text;
  }

  async function load() {
    const params = new URLSearchParams(location.search);
    const wantDemo = params.get("demo") === "1";
    const url = sheetUrl();
    let source = "sheet", error = null, text;
    if (!wantDemo && url) {
      try {
        text = await fetchText(url);
        const built = buildPosts(parseCSV(text));
        if (!built.posts.length) throw new Error("The sheet loaded but has no KOL post rows yet.");
        return { ...built, checks: dataChecks(built.posts), source, loadedAt: new Date() };
      } catch (e) {
        error = e.message || String(e);
        if (!CFG.useDemoIfUnavailable) throw e;
      }
    } else if (!url) error = "No Google Sheet is set in assets/js/config.js.";
    text = await fetchText("data/demo.csv");
    const built = buildPosts(parseCSV(text));
    return { ...built, checks: dataChecks(built.posts), source: "demo", error: wantDemo ? null : error, loadedAt: new Date() };
  }

  window.CRWD_DATA = { load, aggregate, parseNum, parseDate, parseCSV, buildPosts };
})();
