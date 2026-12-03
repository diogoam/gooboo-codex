import json, re
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/7b56db8e-Gooboo_261103.txt').read().strip()
SCRIPT=open('/home/claude/gooboo-codex/dist/gooboo-codex.user.js').read()
DATA=open('/home/claude/gooboo-codex/data/codex-data.json').read()
K=json.load(open('/home/claude/gooboo-codex/data/keep-sources.json'))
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
    pers=pg.evaluate(f"Object.fromEntries(Object.entries({APP}.state.upgrade.item).map(([k,u])=>[k,u.persistent]))")
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(250)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    broken=lambda: pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].map(x=>x.textContent)")
    # every keepable upgrade: banner state = game, condition section present, no broken links, no stale reset line
    targets=sorted(set(x['target'] for x in K['src'])); bad=[]; badlinks=[]; stale=[]
    for t in targets:
        txt=go('upg:'+t)
        want='Kept when you prestige' if pers[t] else 'Goes back to 0 when you prestige'
        top=txt.split('internal id')[0]
        if want not in top or 'KEPT WHEN YOU PRESTIGE' not in txt.upper(): bad.append(t)
        if broken(): badlinks.append((t,broken()))
        if 'Goes back to 0 when you prestige this feature.' in txt: stale.append(t)
    ok(f'all {len(targets)} keepable upgrades: live banner = game persistent + condition on the page', not bad, bad[:5])
    ok('no broken links on them', not badlinks, badlinks[:3])
    ok('no stale "Goes back to 0." line', not stale, stale[:5])
    t=go('upg:mining_iridiumExpansion'); print(t[:500]); ok('Iridium expansion: needs Crystal safe 12, shows your level', 'Crystal safe level 12' in t and 'you have level' in t)
    t=go('upg:village_hut'); ok('Hut: relic Mud brick with where it comes from', 'relic Mud brick' in t or 'relic Mud Brick' in t, t[:400])
    t=go('upg:mining_smeltery'); ok('always-kept banner', 'Always kept when you prestige' in t)
    t=go('relic:mudBrick'); ok('relic giver banner + no "true"', 'Keeps when you prestige' in t and 'prestige true' not in t, t[:400])
    t=go('upg:mining_crystalSafe'); m=re.search(r'Keeps when you prestige \((\d+) of (\d+) kept now\)',t); real=sum(1 for x in K['src'] if x['src']=='mining_crystalSafe' and pers[x['target']])
    ok('Crystal safe giver banner count = game', m and int(m.group(1))==real and m.group(2)=='17', (m.groups() if m else None, real))
    t=go('ach:horde_blood'); ok('Vampire permanent rewards static', 'PERMANENT REWARDS' in t.upper() and 'Blood storage' in t)
    t=go('concept:keep'); print(t[:900])
    allT=len(targets); keptN=sum(1 for x in targets if pers[x])
    ok('concept:keep live counts = game', f'{keptN} / {allT}' in t, (keptN,allT))
    ok('concept:keep static lists', 'ALWAYS KEPT' in t.upper() and 'MINING: KEPT ONCE YOU GET' in t.upper()); ok('concept:keep links ok', not broken(), broken())
    pg.evaluate(f"{sr}.querySelector('#homeBtn').click()"); pg.wait_for_timeout(300); ok('home links keep page', 'Kept when you prestige' in pg.evaluate(f"{sr}.querySelector('#page').innerText"))
    pt=[]
    for pid in ['concept:keep','upg:mining_oreShelf','relic:mudBrick','ach:horde_blood']: pt+=re.findall(r'\b(você|não|nível|ainda|mantid\w*|reseta)\b',go(pid),re.I)
    ok('no Portuguese', not pt, pt)
    ok('0 dispatches', not pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    go('upg:mining_iridiumExpansion'); pg.screenshot(path='/home/claude/t/keep1.png'); go('concept:keep'); pg.screenshot(path='/home/claude/t/keep2.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
