"""Builds category-manager-dashboard.html, the page that goes in the root of the DFL portal repo (dflimporters/app).

    python3 cm-dashboard-src/build.py            -> writes category-manager-dashboard.html at the repo root

The page is portal-native: it loads the shared Supabase client and sign-in guard from /shared/, so it only works when served
from the portal's site root (dflhq.com), and every request carries the signed-in person's token. There is no key in the file.
Who may open it is decided in two places: DFL_PAGE_ROLES in the portal's shared/routes.js (page) and can_view_cmd() in the
database (data). See supabase/migrations/20261208000000_cmd_access_scott_only.sql.
"""
import os

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)


def read(name):
    with open(os.path.join(here, name), encoding='utf-8') as f:
        return f.read()


css = read('styles.css')
js = ''.join(read(f) + '\n' for f in ['core.js', 'ui.js', 'tabs2.js', 'today.js', 'sales.js', 'views.js', 'store.js','pen.js','stock.js','product.js','orders.js','margin.js','returns2.js','give.js','ask.js','mobile.js', 'app.js'])

html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0D1B3E">
<link rel="icon" href="/favicon.ico">
<title>Category Manager Hub — DFL Importers</title>
<style>body {{ visibility: hidden; }}</style>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800&family=Open+Sans:wght@400;600;700&display=swap">
<!--
  Category Manager Hub (file name still category-manager-dashboard.html). Standalone portal page, shared by direct link only (not in the rail or the hub).
  Access: sign-in guard + DFL_PAGE_ROLES['/category-manager-dashboard.html'] (page), can_view_cmd() (data).
  Data: cmd_* cache tables (filled by cmd_refresh()) and cmd_open_orders() for live open orders. Source: SC-Temp repo, cm-dashboard-src/.
-->
<style>
{css}
</style></head><body>
<div class="ldr" id="ldr"><div class="lbox"><div class="lring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" fill="none" stroke="#C9D6F2" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round"/><circle class="lspin" cx="60" cy="60" r="55" fill="none" stroke="#3B63D4" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/></svg><img src="/icon-192x192.png" alt="DFL"></div><h2 id="ldrH">Bringing you all the good stuff</h2><p id="ldrMsg">Loading…</p></div></div>
<div class="wrap">
<div class="topbar"><div class="grow"><div class="ttl"><img class="tlogo" src="/icon-192x192.png" alt="DFL"><h1>Category Manager Hub</h1></div><div class="sub" id="pgS"></div></div>
<div class="tctl"><div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="gq" type="text" autocomplete="off" placeholder="Look up order, customer, product, rep" aria-label="Look up order, customer, product, rep"><kbd>/</kbd><div id="qres" hidden></div></div>
<div class="mfrow" id="mfrow"></div><div class="scopebox" id="scope"></div></div></div>
<nav class="ptabs" id="nav" role="tablist" aria-label="Sections"></nav>
<div class="asrow"><div class="asofline" id="asof"></div><button type="button" class="btn ghost sm" data-reload="1">↺<span class="rl"> Refresh</span></button></div>
<div id="segs"></div><main id="app"></main></div>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="/shared/supabase-client.js"></script>
<script src="/shared/routes.js"></script>
<script src="/shared/auth-guard.js"></script>
<script>
{js}
</script></body></html>
'''

out = os.path.join(root, 'category-manager-dashboard.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print(out, len(html))
