/*
 * CRWD campaign reports - site settings.
 * This is the only file you normally need to edit.
 */
window.CRWD_CONFIG = {
  // Name shown in the header and browser tab
  siteTitle: "Campaign Performance",
  agencyName: "CRWD",

  // --- Google Sheet connection -------------------------------------------
  // The ID is the long code in the sheet's URL: docs.google.com/spreadsheets/d/<ID>/edit
  // The sheet must be shared as "Anyone with the link - Viewer".
  sheetId: "1rW0RsGI2Kzp1W-FaqIfukyFgoTBEwDoQyLmCvmU0SJY",

  // Name of the tab that has ONE ROW PER KOL POST (e.g. "Posts", "KOL Tracker").
  // Leave blank to use the first tab.
  postsTab: "",

  // Optional, and more reliable: File > Share > Publish to web > (choose the posts tab) > CSV.
  // Paste that link here and it is used instead of sheetId/postsTab.
  csvUrl: "",

  // Show the sample data if the sheet can't be loaded (a banner says so)
  useDemoIfUnavailable: true,

  // Name used when the sheet has no Project / Campaign columns
  defaultProjectName: "KOL Performance",

  // --- Metrics ---------------------------------------------------------------
  // Cost efficiency shown: "cpv" (cost per view), "cpm" (per 1,000 views),
  // or "auto" (CPV if the sheet has a CPV column, otherwise CPM)
  costMetric: "auto",

  // What engagement rate is divided by: "views", "reach" or "followers"
  erBase: "views",

  // Dates written like 03/11/2026: "DMY" (day first) or "MDY" (month first)
  dateOrder: "DMY",

  // Number display
  locale: "en-US",
  currencyPrefix: "Rp ",

  // Used to fill in Tier when the sheet has Followers but no Tier column
  tiers: [
    { name: "Nano", maxFollowers: 10000 },
    { name: "Micro", maxFollowers: 100000 },
    { name: "Macro", maxFollowers: 1000000 },
    { name: "Mega", maxFollowers: Infinity },
  ],

  // --- Column names ----------------------------------------------------------
  // Columns are matched automatically (e.g. "Views", "Total Views", "KOL Fee").
  // If one isn't picked up, map it here: field: "Exact header in your sheet".
  // Fields: client, project, campaign, kol, handle, platform, tier, format, date, url,
  //   hook, followers, views, reach, impressions, likes, comments, shares, saves, savesShares,
  //   engagement, er, clicks, conversions (sales), cost, gmv, roas, cpm, cpv, ctr, cpa, status
  columns: {
    // views: "Views (7 days)",
    // cost: "Harga KOL",
  },

  // Clients can be sent a link filtered to them: https://<site>/?client=Brand%20Name
  // This is a convenience filter, NOT security - anyone can remove it from the URL.
};
