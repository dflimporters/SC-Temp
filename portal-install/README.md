# Putting the Category Manager Dashboard into the portal (dflimporters/app, served at dflhq.com)

Everything on the database side is already applied (`supabase/migrations/20261207000000_*` and `20261208000000_*`).
Only these steps are left, all in the `dflimporters/app` repo:

1. **Copy the page** `category-manager-dashboard.html` (repo root of SC-Temp, built by `python3 cm-dashboard-src/build.py`)
   to the **root** of the `app` repo. It must sit at the site root: it loads `/shared/supabase-client.js`, `/shared/routes.js`
   and `/shared/auth-guard.js`.

2. **Add one line to `DFL_PAGE_ROLES` in `shared/routes.js`** (next to `/category-budget.html`):

   ```js
   '/category-manager-dashboard.html': ['admin'],
   ```

   That only decides who can open the page. Four people hold `admin`, so the real limit to one person is in the database:
   `can_view_cmd()` = `is_price_approver()` (Scott). Anyone else who opens the page sees "This dashboard is not open to your
   account yet" and no data is requested.

3. **Optionally add a row to the Pages table in `CLAUDE.md`:**

   `| /category-manager-dashboard.html | admin (page) / **price approver only** (data) | Category Manager Dashboard: today's priorities, orders to fix before shipping, sales, stock, margin and returns by category manager. Direct link only, not in the rail or hub. Data: cmd_* tables (cmd_refresh()) + cmd_open_orders(). Source: SC-Temp repo, cm-dashboard-src/. |`

Then open `https://dflhq.com/category-manager-dashboard.html` while signed in to the portal as the price approver.

To open it to category managers later: change `can_view_cmd()` (one function) and add their role to the line in step 2.
Keeping the data fresh: schedule `select cmd_refresh();` (see the end of `20261207000000_category_manager_dashboard.sql`).
