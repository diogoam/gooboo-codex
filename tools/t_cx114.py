import json, re
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/7b56db8e-Gooboo_261103.txt').read().strip()
SCRIPT=open('/home/claude/gooboo-codex/dist/gooboo-codex.user.js').read()
DATA=open('/home/claude/gooboo-codex/data/codex-data.json').read()
P=json.load(open('/home/claude/gooboo-codex/data/progress-rewards.json'))
R=[]
def ok(n,c,x=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,str(x)[:400])
APP="document.querySelector('#app').__vue__.$store"
sr="document.querySelector('#gooboo-codex').shadowRoot"
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':950})
    ctx.add_init_script("if(!localStorage.getItem('goobooSavefile'))localStorage.setItem('goobooSavefile',%s);"%json.dumps(SAVE))
    ctx.route(re.compile(r'.*codex-data\.json.*'),lambda r:r.fulfill(status=200,body=DATA,content_type='application/json'))
    ctx.route('**/codex.user.js',lambda r:r.fulfill(status=200,body=SCRIPT,content_type='text/javascript'))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.meta?.globalLevel",timeout=90000)
    pg.evaluate(f"""()=>{{const s={APP};window.__cx=[];for(const f of ['dispatch','commit']){{const o=s[f].bind(s);s[f]=(...a)=>{{if((new Error().stack||'').includes('codex.user.js'))window.__cx.push(f+':'+a[0]);return o(...a)}}}}}}""")
    pg.add_script_tag(url='http://localhost:8765/codex.user.js'); pg.wait_for_selector('#ga-dock .ga-chip:has-text("Codex")',timeout=60000)
    pg.click('#ga-dock .ga-chip:has-text("Codex")'); pg.wait_for_timeout(3000)
    st=pg.evaluate(f"(()=>{{const S={APP}.state,G={APP}.getters;return {{d0:S.stat.mining_maxDepth0.total,z:S.stat.horde_maxZone.total,bp:G['horde/battlePassCurrentLevel'],crop:Math.max(...Object.values(S.farm.crop).map(c=>Math.max(c.level,c.levelMax))),unl:Object.fromEntries(Object.entries(S.unlock).map(([k,u])=>[k,u.use]))}}}})()")
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(400)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    broken=lambda: pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].map(x=>x.textContent)")
    def got(track, now):
        return sum(1 for it in track['items'] if any(r and r['t']=='unl' and st['unl'].get(r['id']) for r in it['r']) or (it['need'] is not None and now>=it['need']))
    rowOf=lambda t,name: next((l for l in t.split('\n') if l.startswith(name)),'')
    for k in P['subs']:
        t=go('sub:'+k); n=t.upper().count('REWARDS: ')
        ok(f'{k}: reward sections + live table', n>=1 and 'PROGRESS REWARDS: WHAT COMES NEXT' in t.upper(), n)
        b2=broken(); ok(f'{k}: no broken links', not b2, b2)
    tr=lambda k,key: next(x for x in P['subs'][k]['tracks'] if x['key']==key)
    t=go('sub:mining.0'); row=rowOf(t,'Record depth (Ore mine)'); g=got(tr('mining.0','mining_maxDepth0'),st['d0']); ok('Ore mine depth: got = game', f"\t{g} / {len(tr('mining.0','mining_maxDepth0')['items'])}" in row, (row,g))
    t=go('sub:horde.0'); row=rowOf(t,'Record zone'); g=got(tr('horde.0','horde_maxZone'),st['z']); ok('Horde zone: got = game', f"\t{g} / " in row, (row,g))
    t=go('sub:horde.1'); row=rowOf(t,'Battle pass level'); g=got(tr('horde.1','custom_hordeBattlepass'),st['bp']); ok('Battle pass: got = game', f"\t{g} / " in row, (row,g))
    ok('Classes: unobtainable classes listed', 'Shaman' in t and 'NOT OBTAINABLE YET' in t.upper())
    t=go('sub:farm.0'); row=rowOf(t,'Highest crop level'); g=got(tr('farm.0','cropLevel'),st['crop']); ok('Crop level: got = game', f"\t{g} / " in row, (row,g))
    ok('Farm gem upgrades rule', 'each gem level needs one more level' in t)
    t=go('sub:gallery.0'); ok('Gallery: first color opens upgrades', 'The first time you get Red: opens' in t or 'first time you get Red' in t, t[t.find('WHAT OPENS'):][:200])
    t=go('sub:village.1'); ok('Crafting milestones listed', 'CRAFTING MILESTONES' in t.upper() and 'recipe Pouch' in t)
    t=go('sub:village.0'); ok('Village: buildings opened by unlocks', 'opens Hut' in t)
    for f in ['mining','village','horde','farm','gallery']:
        t=go('feat:'+f); ok(f'feat:{f} points to parts + achievements', 'PROGRESS REWARDS' in t.upper() and 'ACHIEVEMENTS' in t.upper() and not broken())
    pt=[]
    for k in ['mining.0','horde.1','village.1','gallery.0']: pt+=re.findall(r'\b(você|não|nível|ainda|quando|abre)\b',go('sub:'+k),re.I)
    ok('no Portuguese', not pt, pt)
    ok('0 dispatches', not pg.evaluate("window.__cx"), pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    go('sub:mining.0'); pg.evaluate(f"{sr}.querySelector('#main').scrollTop=900"); pg.wait_for_timeout(200); pg.screenshot(path='/home/claude/t/prog1.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
