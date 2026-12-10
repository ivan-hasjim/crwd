# CRWD – Campaign Performance site

A static website that reads a Google Sheet and shows clients their KOL campaign results:

**All projects → Project → Campaign → KOL post**, with spend, GMV, ROAS, sales, cost per sale, views, CPV/CPM, engagement, ER, CTR, hook/angle, tier and platform. Levels with only one entry are skipped. For example, a sheet with no Project or Campaign columns opens straight on the campaign report. Hosted free on GitHub Pages. You don't need to build anything: edit the sheet and the site updates on the next page load.

## 1. Connect the Google Sheet (one-time)

1. Open the sheet → **Share** → General access: **Anyone with the link** → **Viewer**.
2. Open `assets/js/config.js` and check:
   - `sheetId` – already set to your sheet.
   - `postsTab` – the name of the tab with **one row per KOL post**. Leave it blank to use the first tab.
3. Commit. The yellow "sample data" banner disappears once the sheet loads.

**More reliable option:** In Google Sheets, go to **File → Share → Publish to web**, pick the posts tab and **CSV**, then publish. Paste the link into `csvUrl` in `config.js`. Published CSV keeps every value exactly as shown in the sheet. The other method (link sharing) can drop cells when a column mixes text and numbers, for example `12,5K` alongside `12500`.

## 2. How the sheet should look

One row per post. Column names are matched automatically, in English or Indonesian, and title rows above the headers are fine. Typical columns:

| Field | Headers it recognises (examples) |
|---|---|
| Client | Client, Brand, Company |
| Project | Project, Project Name, Program |
| Campaign | Campaign, Campaign Name, Wave, Phase |
| KOL | KOL, KOL Name, Nama KOL, Influencer, Creator, Talent |
| Handle | Handle, Username, IG Username |
| Platform | Platform, Channel (IG/TT/YT are understood) |
| Tier | Tier, KOL Tier (if missing, worked out from Followers) |
| Format | Format, Content Type, Deliverable (Platform is read from it when there's no Platform column, e.g. "IG Reels (30s)" → Instagram) |
| Hook / angle | Hook / Angle, Hook, Creative Angle |
| Post date | Post Date, Date, Tanggal Posting |
| Data as of | Data As Of, Stats As Of, Capture Date: the date the row's stats were captured |
| Link | Post Link, Link Konten, URL (`https://` optional) |
| Numbers | Followers, Views, Reach, Impressions, Likes, Comments/Komentar, Shares, Saves, Saves / Shares, Engagement, Link Clicks, Sales/Orders/Conversions |
| Spend | Total Spend, KOL Fee, Cost, Rate Card, Harga KOL |
| Sales value | Gross Merchandise Value (GMV), GMV, Revenue, Omzet |
| Ratios | ROAS, CTR, CPV, CPM, CPA, ER. Used only when the site can't calculate them from the raw columns, e.g. CTR when there's no Clicks column |

- Numbers can be written as `Rp 5.000.000`, `1.234.567`, `12,5K`, `1,2 jt`, `150rb` or `4,5%`.
- Dates are read as day first (`03/11/2026`). Change `dateOrder` in `config.js` if needed.
- **Data As Of** shows as "stats at day N" next to each post. If posts in one campaign were captured more than 7 days apart (e.g. day 2 vs day 19), the campaign page shows a warning, because newer posts are still collecting views and sales.
- Rows that start with "Total" are skipped, so totals aren't counted twice.
- If a column isn't picked up, map it in `config.js` under `columns`, for example `views: "Views (7 days)"`.
- Project and campaign are taken from the post rows. If there's no Project column, Client is used.

## 3. How the metrics are calculated

- **Engagements** = likes + comments + shares + saves, or the sheet's own Engagement column if it has one.
- **ER** = engagements ÷ views. Change `erBase` to `"reach"` or `"followers"` if you report it differently.
- **ROAS** = GMV ÷ spend (break-even = 1.00×) · **Cost per sale (CPA)** = spend ÷ sales · **Avg order value** = GMV ÷ sales.
- **CPV** = spend ÷ views, or **CPM** = spend ÷ views × 1,000. The site shows CPV if the sheet has a CPV column, otherwise CPM (`costMetric` in `config.js`).
- **CTR** = clicks ÷ views. If the sheet only has a CTR %, it is weighted by views when posts are combined.
- Campaign and project figures are worked out from **totals**, not by averaging each post's ratio. For example, campaign CPM = total spend ÷ total views × 1,000. Posts missing either number are left out of that ratio.
- Ratio columns typed into the sheet are **not** used when the raw numbers are there. This keeps every level consistent. To see where the sheet's own ratios disagree with the raw numbers, open the site with **`?check=1`**. It also lists which header was matched to which field.

## 4. Sharing with clients

- Full site: `https://ivan-hasjim.github.io/crwd/`
- One client only: `https://ivan-hasjim.github.io/crwd/?client=Brand%20Name`. This matches the Client (or Project) column.
- Sample data preview: add `?demo=1`.
- Data check for your team: add `?check=1`.

⚠️ **This is not private.** Anyone with the site link, or the sheet link (the sheet ID is in `config.js`), can see **all** rows and **all** tabs of the sheet, including other clients and KOL fees. The `?client=` filter is a convenience, not security. Until the login portal exists:
- connect a separate reporting sheet that holds only client-safe data, not the internal tracker with margins or rate cards, and
- avoid sending the site link to clients who shouldn't see each other's campaigns.

## 5. Brand look

- Font: **Plus Jakarta Sans**, bundled in `assets/fonts/` so it doesn't depend on Google Fonts.
- Colours are set at the top of `assets/css/style.css`:

| Role | Light | Dark |
|---|---|---|
| Brand / accent (logo, ROAS) | `#A8322D` brick red | `#E0726A` |
| Accent tint | `#FAF0EE` | `#2E1C1A` |
| Text | `#1F1B1A` | `#F2EDEB` |
| Secondary text | `#6B625F` | `#A39893` |
| Page / cards | `#F7F5F3` / `#FFFFFF` | `#141110` / `#1C1817` |
| Chart: spend and single-metric bars | `#2F5C96` navy | `#5F8FD0` |
| Chart: GMV | `#A8322D` brick red | `#E0726A` |

The chart pair passes colourblind-separation checks in both modes. Warnings like "below break-even" also use red, but always with a ▼ arrow and text, so they don't rely on colour alone.

## 6. Custom domain later

When the domain is ready: Repo **Settings → Pages → Custom domain**. Enter e.g. `reports.yourdomain.com`, then add a CNAME DNS record pointing to `ivan-hasjim.github.io`.

## Files

```
index.html               page shell
assets/js/config.js      ← settings (sheet, tab, columns, metric options)
assets/js/data.js        loads the sheet, matches columns, cleans numbers, calculates metrics
assets/js/app.js         pages, charts, tables, CSV download
assets/css/style.css     styling: brand palette at the top (light + dark mode)
assets/fonts/            Plus Jakarta Sans (bundled, SIL Open Font License)
assets/vendor/           Chart.js (bundled, no CDN)
data/demo.csv            sample data (fictional), shown when the sheet can't load
```

## Next step: client login portal

GitHub Pages can only host public files, so a real portal needs a small backend. For example, Supabase or Firebase Auth plus a data API, or Google Apps Script checking a signed-in Google account. That backend serves each client only their own rows. The pages here can be reused as they are; only `data.js` changes, to fetch from the authenticated API.
