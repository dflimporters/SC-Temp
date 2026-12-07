import re,sys,io
src='/home/user/SC-Temp/cm-dashboard-src/'
rc=open('/home/user/SC-Temp/rc-check.html').read()
key=re.search(r"ANON_KEY\s*=\s*'([^']+)'",rc).group(1)
up=open('/root/.claude/uploads/4a5e7a67-76ea-58f4-8fe8-9e0029db95cd/33a48937-category_manager_dashboard_2.html').read()
logo=re.search(r'<img src="(data:image/png;base64,[^"]+)"',up).group(1)
css=open(src+'styles.css').read()
js=''.join(open(src+f).read()+'\n' for f in ['core.js','ui.js','tabs2.js','today.js','app.js']).replace('__ANON_KEY__',key)
html=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Category Manager Dashboard — DFL Importers</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800&family=Open+Sans:wght@400;600;700&display=swap">
<style>
{css}
</style></head><body>
<div class="ldr" id="ldr"><div><div class="spin"></div><p id="ldrMsg">Loading…</p></div></div>
<div class="wrap">
<div class="topbar"><div class="grow"><h1>Category Manager Dashboard</h1><div class="sub" id="pgS"></div></div>
<div class="tctl"><div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="gq" type="text" autocomplete="off" placeholder="Look up order, customer, product, rep" aria-label="Look up order, customer, product, rep"><kbd>/</kbd><div id="qres" hidden></div></div>
<div class="scopebox" id="scope"></div><button type="button" class="btn ghost sm" data-reload="1">↺ Refresh</button></div></div>
<nav class="ptabs" id="nav" role="tablist" aria-label="Sections"></nav>
<div class="asofline" id="asof"></div>
<div id="segs"></div><main id="app"></main></div>
<script>
{js}
</script></body></html>
'''
open('/home/user/SC-Temp/category-manager-dashboard.html','w').write(html)
print(len(html))
